#!/usr/bin/env python3
"""
Phnom Penh Transit SOS - Synthetic Voice Data Generator
Generates emergency and non-emergency voice audio using khmerttsopensource/khmer-tts (VITS).
Includes resume capability and small-batch testing.
"""

import os
import sys
import json
import random
import datetime
import argparse
import warnings
from pathlib import Path

# Suppress noisy deprecation and Python 3.14 FutureWarnings
warnings.filterwarnings("ignore", category=FutureWarning)
warnings.filterwarnings("ignore", category=UserWarning)

import pandas as pd
import torch
from scipy.io.wavfile import write as wav_write
from transformers import AutoTokenizer, VitsModel
from tqdm import tqdm

# Configuration
TEST_LIMIT_PER_CAT = 10
FULL_TARGETS = {
    "police": 350,
    "fire": 250,
    "ambulance": 350,
    "hospital": 250,
    "transit_sos": 150,
    "control": 350
}

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = PROJECT_ROOT / "Data"
OUTPUT_DIR = DATA_DIR / "sos_voice"
AUDIO_DIR = OUTPUT_DIR / "audio"
METADATA_PATH = OUTPUT_DIR / "metadata.jsonl"
CHECKPOINT_PATH = OUTPUT_DIR / "checkpoint.json"

PREFIXES = ["", "ជួយផង! ", "ពូ! ", "លោកអើយ! ", "អាឡូ! ", "អ្នកទាំងអស់គ្នា! "]
SUFFIXES = ["", " ភ្លាមមក!", " ជាបន្ទាន់!", " ជួយផង!", " ឱ្យលឿនឡើង!", " ឥឡូវនេះ!"]

def load_phrases():
    csv_path = DATA_DIR / "khmer_emergency_phrases.csv"
    if csv_path.exists():
        df = pd.read_csv(csv_path)
        print(f"Loaded {len(df)} base phrases from {csv_path.name}")
        return df
    else:
        print("Using embedded base emergency phrases.")
        return pd.DataFrame([
            {"category": "police", "khmer_phrase": "ជួយផង! ចោរឆក់កាបូបខ្ញុំ!", "urgency": "CRITICAL", "action_hotline": "117"},
            {"category": "fire", "khmer_phrase": "ភ្លើងឆេះហើយ ហៅឡានទឹកមកភ្លាម!", "urgency": "CRITICAL", "action_hotline": "118"},
            {"category": "ambulance", "khmer_phrase": "ហៅឡានពេទ្យមកសង្គ្រោះ មានគ្រោះថ្នាក់បុកឡាន!", "urgency": "CRITICAL", "action_hotline": "119"},
            {"category": "hospital", "khmer_phrase": "ជូនទៅមន្ទីរពេទ្យកាល់ម៉ែតភ្លាម!", "urgency": "CRITICAL", "action_hotline": "119"},
            {"category": "transit_sos", "khmer_phrase": "ពូឈប់ឡានភ្លាម ឱ្យខ្ញុំចុះ!", "urgency": "HIGH", "action_hotline": "117"},
            {"category": "control", "khmer_phrase": "ពូជួយបត់ស្តាំត្រង់ស្តុបខាងមុខ", "urgency": "NORMAL", "action_hotline": None}
        ])

def generate_phrases_for_category(df_phrases, category, target_count):
    base_phrases = df_phrases[df_phrases["category"] == category]["khmer_phrase"].tolist()
    if not base_phrases:
        base_phrases = ["ជួយផង"] if category != "control" else ["ឈប់ត្រង់នេះ"]
    
    pool = []
    for p in base_phrases:
        pool.append(p.strip())
        
    random.seed(42)
    while len(pool) < target_count:
        base = random.choice(base_phrases).strip()
        pre = random.choice(PREFIXES)
        suf = random.choice(SUFFIXES)
        var = f"{pre}{base}{suf}".strip()
        if var not in pool:
            pool.append(var)
        elif len(pool) >= len(base_phrases) * 10:
            pool.append(var)
            
    return pool[:target_count]

def load_checkpoint():
    completed_ids = set()
    category_counts = {cat: 0 for cat in FULL_TARGETS.keys()}
    
    if METADATA_PATH.exists():
        with open(METADATA_PATH, "r", encoding="utf-8") as f:
            for line in f:
                if line.strip():
                    record = json.loads(line)
                    audio_file = Path(record["audio_filepath"])
                    if audio_file.exists():
                        completed_ids.add(record["sample_id"])
                        cat = record["category"]
                        category_counts[cat] = category_counts.get(cat, 0) + 1
                        
    return completed_ids, category_counts

def main():
    parser = argparse.ArgumentParser(description="Generate synthetic voice data for Khmer SOS")
    parser.add_argument("--mode", choices=["TEST", "FULL"], default="TEST", help="Batch mode: TEST (~60 samples) or FULL (1500 samples)")
    args = parser.parse_args()

    AUDIO_DIR.mkdir(parents=True, exist_ok=True)

    if torch.cuda.is_available():
        device = "cuda"
    elif torch.backends.mps.is_available():
        device = "mps"
    else:
        device = "cpu"

    print(f"Device: {device} | Batch Mode: {args.mode}")

    completed_ids, category_counts = load_checkpoint()
    print(f"Existing completed samples on disk: {len(completed_ids)}")

    active_limits = {
        cat: (TEST_LIMIT_PER_CAT if args.mode == "TEST" else FULL_TARGETS[cat])
        for cat in FULL_TARGETS.keys()
    }

    df_phrases = load_phrases()

    MODEL_REPO = "khmerttsopensource/khmer-tts"
    print(f"Loading '{MODEL_REPO}'...")
    tokenizer = AutoTokenizer.from_pretrained(MODEL_REPO)
    model = VitsModel.from_pretrained(MODEL_REPO)

    try:
        model = model.to(device)
    except Exception as e:
        print(f"Warning placing on {device} ({e}), falling back to cpu")
        device = "cpu"
        model = model.to("cpu")

    model.eval()
    sampling_rate = model.config.sampling_rate

    generated_in_this_session = 0
    with open(METADATA_PATH, "a", encoding="utf-8") as meta_out:
        for category, target_count in active_limits.items():
            current_count = category_counts.get(category, 0)
            if current_count >= target_count:
                print(f"[SKIP] {category}: Already reached target ({current_count}/{target_count})")
                continue

            phrases_pool = generate_phrases_for_category(df_phrases, category, target_count)
            print(f"[RUNNING] {category}: Resuming from #{current_count} to #{target_count}...")

            for idx in range(current_count, target_count):
                sample_id = f"{category}_{idx+1:04d}"
                wav_filename = f"{sample_id}.wav"
                wav_filepath = AUDIO_DIR / wav_filename
                text_prompt = phrases_pool[idx % len(phrases_pool)]

                inputs = tokenizer(text_prompt, return_tensors="pt").to(device)
                noise_scale = 0.667 if idx % 2 == 0 else 0.75

                with torch.no_grad():
                    output = model(**inputs, noise_scale=noise_scale)
                    waveform = output.waveform[0].squeeze().cpu().numpy()

                wav_write(str(wav_filepath), rate=sampling_rate, data=waveform)
                duration_sec = round(len(waveform) / sampling_rate, 2)

                record = {
                    "sample_id": sample_id,
                    "category": category,
                    "is_emergency": (category != "control"),
                    "text": text_prompt,
                    "audio_filename": wav_filename,
                    "audio_filepath": str(wav_filepath),
                    "sampling_rate": sampling_rate,
                    "duration_seconds": duration_sec,
                    "created_at": str(datetime.datetime.now())
                }

                meta_out.write(json.dumps(record, ensure_ascii=False) + "\n")
                meta_out.flush()

                completed_ids.add(sample_id)
                category_counts[category] = category_counts.get(category, 0) + 1
                generated_in_this_session += 1

    checkpoint_data = {
        "last_updated": str(datetime.datetime.now()),
        "batch_mode": args.mode,
        "total_completed": len(completed_ids),
        "category_counts": category_counts,
        "completed_ids": list(completed_ids)
    }
    with open(CHECKPOINT_PATH, "w", encoding="utf-8") as cp_file:
        json.dump(checkpoint_data, cp_file, indent=2, ensure_ascii=False)

    print(f"\nDone! Newly generated: {generated_in_this_session} audio files.")
    print(f"Total audio files saved: {len(completed_ids)}")
    print(f"Checkpoint saved to: {CHECKPOINT_PATH}")

if __name__ == "__main__":
    main()
