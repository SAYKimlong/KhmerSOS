#!/usr/bin/env python3
"""
================================================================================
KHMERSOS - NATIVE KHMER MALE SYNTHETIC VOICE GENERATOR (EDGE-TTS)
================================================================================
Voice: km-KH-PisethNeural (Microsoft Neural Male Khmer Voice)
Purpose: Generates unique, authentic male voice samples to perfectly balance
         the existing female-only training dataset (1:1 gender balance).
Features:
- Unique Naming: All sample IDs start with `male_` and files with `male_...wav`
  (or `noisy_male_...wav` for tuk-tuk augmented samples).
- 16,000 Hz Mono WAV: Auto-converted using macOS native `afconvert` (Whisper spec).
- 40% Tuk-Tuk Noise Augmentation: Integrated acoustic engine (11-17 dB SNR).
- Asynchronous Concurrency: High-throughput batch generation (~10-15 mins for 1,448 clips).
- Idempotent Checkpoint: Safely resumes if interrupted; skips completed files.
- Metadata Manifest: Produces `male_train.jsonl` and merges into `train_balanced.jsonl`.
================================================================================
"""

import os
import sys
import time
import json
import random
import asyncio
import subprocess
import shutil
from pathlib import Path
import numpy as np
import warnings
from scipy.io.wavfile import read as wav_read, write as wav_write, WavFileWarning
import wave
import argparse

warnings.filterwarnings("ignore", category=WavFileWarning)

try:
    import edge_tts
except ImportError:
    print("Error: 'edge-tts' is not installed. Please run: pip install edge-tts")
    sys.exit(1)

# -------------------------------------------------------------------------
# Path Configuration
# -------------------------------------------------------------------------
PROJECT_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = PROJECT_ROOT / "Data" / "sos_voice"
AUDIO_DIR = DATA_DIR / "audio"
NOISY_AUDIO_DIR = DATA_DIR / "audio_noisy"
TRAIN_JSONL = DATA_DIR / "train.jsonl"
VAL_JSONL = DATA_DIR / "val.jsonl"

MALE_TRAIN_JSONL = DATA_DIR / "male_train.jsonl"
MALE_VAL_JSONL = DATA_DIR / "male_val.jsonl"
BALANCED_TRAIN_JSONL = DATA_DIR / "train_balanced.jsonl"
BALANCED_VAL_JSONL = DATA_DIR / "val_balanced.jsonl"

AUDIO_DIR.mkdir(parents=True, exist_ok=True)
NOISY_AUDIO_DIR.mkdir(parents=True, exist_ok=True)

VOICE_NAME = "km-KH-PisethNeural"

# -------------------------------------------------------------------------
# Tuk-Tuk Noise Acoustic Synthesizer (Matching augment_tuktuk_noise.py)
# -------------------------------------------------------------------------
def generate_tuktuk_background(duration_samples: int, sample_rate: int = 16000) -> np.ndarray:
    """Synthesizes Phnom Penh tuk-tuk cabin rumble: engine combustion + road friction."""
    t = np.linspace(0, duration_samples / sample_rate, duration_samples, endpoint=False)
    engine_rpm_freq = random.uniform(32.0, 48.0)
    
    engine_sound = (
        0.50 * np.sin(2 * np.pi * engine_rpm_freq * t) +
        0.35 * np.sin(2 * np.pi * engine_rpm_freq * 2 * t) +
        0.25 * np.sin(2 * np.pi * engine_rpm_freq * 3 * t) +
        0.15 * np.sin(2 * np.pi * engine_rpm_freq * 4 * t)
    )
    jitter = np.sin(2 * np.pi * 3.5 * t) * 0.1
    engine_sound = engine_sound * (1.0 + jitter)
    
    white_noise = np.random.normal(0, 1, duration_samples)
    road_noise = np.cumsum(white_noise)
    road_noise -= np.mean(road_noise)
    max_road = np.max(np.abs(road_noise))
    if max_road > 0:
        road_noise = road_noise / max_road
        
    tuktuk_noise = (0.65 * engine_sound) + (0.35 * road_noise)
    return tuktuk_noise

def mix_audio_with_snr(speech: np.ndarray, noise: np.ndarray, target_snr_db: float = 14.0) -> np.ndarray:
    """Mixes speech with noise at a target Signal-to-Noise Ratio (SNR) in dB."""
    speech_float = speech.astype(np.float32)
    max_speech = np.max(np.abs(speech_float))
    if max_speech > 0:
        speech_float = speech_float / max_speech

    if len(noise) < len(speech_float):
        repeats = int(np.ceil(len(speech_float) / len(noise)))
        noise = np.tile(noise, repeats)[:len(speech_float)]
    else:
        noise = noise[:len(speech_float)]

    speech_rms = np.sqrt(np.mean(speech_float ** 2)) + 1e-8
    noise_rms = np.sqrt(np.mean(noise ** 2)) + 1e-8

    desired_noise_rms = speech_rms / (10 ** (target_snr_db / 20.0))
    scaled_noise = noise * (desired_noise_rms / noise_rms)

    mixed = speech_float + scaled_noise
    max_val = np.max(np.abs(mixed))
    if max_val > 0.95:
        mixed = mixed / max_val * 0.95

    return (mixed * 32767).astype(np.int16)

# -------------------------------------------------------------------------
# Audio Conversion Helper
# -------------------------------------------------------------------------
def convert_to_wav16k(input_path: Path, output_path: Path) -> bool:
    """Converts audio to 16,000 Hz Mono 16-bit PCM WAV using macOS afconvert or ffmpeg."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    if shutil.which("afconvert"):
        cmd = ["afconvert", "--no-filler", "-f", "WAVE", "-d", "LEI16@16000", "-c", "1", str(input_path), str(output_path)]
        res = subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if res.returncode == 0 and output_path.exists() and output_path.stat().st_size > 100:
            return True
    if shutil.which("ffmpeg"):
        cmd = ["ffmpeg", "-y", "-i", str(input_path), "-ar", "16000", "-ac", "1", "-c:a", "pcm_s16le", str(output_path)]
        res = subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if res.returncode == 0 and output_path.exists() and output_path.stat().st_size > 100:
            return True
    return False

def get_audio_duration(wav_path: Path) -> float:
    try:
        with wave.open(str(wav_path), "rb") as wf:
            return round(wf.getnframes() / float(wf.getframerate()), 2)
    except Exception:
        return 0.0

# -------------------------------------------------------------------------
# Asynchronous Worker for EdgeTTS Generation
# -------------------------------------------------------------------------
async def generate_single_sample(
    sem: asyncio.Semaphore,
    item: dict,
    rate: str,
    temp_dir: Path
) -> dict:
    async with sem:
        sample_id = item["sample_id"]
        clean_wav = AUDIO_DIR / item["clean_filename"]
        noisy_wav = NOISY_AUDIO_DIR / item["noisy_filename"]
        target_path = noisy_wav if item["has_tuktuk_noise"] else clean_wav

        # 1. Check if already generated (Idempotent Resume)
        if target_path.exists() and target_path.stat().st_size > 1000:
            duration = get_audio_duration(target_path)
            item["duration_seconds"] = duration
            item["audio_filepath"] = str(target_path.resolve())
            return item

        # 2. Generate clean MP3 with edge-tts
        temp_mp3 = temp_dir / f"{sample_id}.mp3"
        retries = 3
        success = False
        for attempt in range(retries):
            try:
                comm = edge_tts.Communicate(item["text"], VOICE_NAME, rate=rate)
                await comm.save(str(temp_mp3))
                if temp_mp3.exists() and temp_mp3.stat().st_size > 200:
                    success = True
                    break
            except Exception as e:
                if attempt == retries - 1:
                    print(f"      [ERROR] Failed to synthesize {sample_id}: {e}")
                await asyncio.sleep(1.0 * (attempt + 1))

        if not success:
            return None

        # 3. Convert MP3 to 16kHz Mono WAV (Clean)
        temp_clean_wav = temp_dir / f"{sample_id}_clean.wav"
        if not convert_to_wav16k(temp_mp3, temp_clean_wav):
            return None

        # Always save the clean version
        shutil.copy(str(temp_clean_wav), str(clean_wav))

        # 4. Apply Tuk-Tuk Noise Augmentation if designated
        if item["has_tuktuk_noise"]:
            sr, speech_data = wav_read(str(temp_clean_wav))
            tuktuk_bg = generate_tuktuk_background(len(speech_data), sample_rate=sr)
            noisy_speech = mix_audio_with_snr(speech_data, tuktuk_bg, target_snr_db=item["snr_db"])
            wav_write(str(noisy_wav), sr, noisy_speech)
            item["audio_filepath"] = str(noisy_wav.resolve())
            item["audio_filename"] = item["noisy_filename"]
            item["environment"] = "tuktuk"
            final_wav = noisy_wav
        else:
            item["audio_filepath"] = str(clean_wav.resolve())
            item["audio_filename"] = item["clean_filename"]
            item["environment"] = "clean"
            final_wav = clean_wav

        # Cleanup temp files
        if temp_mp3.exists():
            temp_mp3.unlink()
        if temp_clean_wav.exists():
            temp_clean_wav.unlink()

        item["duration_seconds"] = get_audio_duration(final_wav)
        return item

# -------------------------------------------------------------------------
# Batch Pipeline Processor
# -------------------------------------------------------------------------
async def process_split(
    source_jsonl: Path,
    out_male_jsonl: Path,
    split_name: str,
    concurrency: int = 5,
    rate: str = "+10%",
    noise_ratio: float = 0.40,
    limit: int = None
):
    print("\n" + "=" * 70)
    print(f" PROCESSING {split_name.upper()} SPLIT (Source: {source_jsonl.name})")
    print("=" * 70)

    if not source_jsonl.exists():
        print(f"Error: Source file '{source_jsonl}' does not exist.")
        return []

    # Read original female records to mirror text & categories
    records = []
    with open(source_jsonl, "r", encoding="utf-8") as f:
        for line in f:
            if line.strip():
                records.append(json.loads(line))

    if limit:
        records = records[:limit]

    total_samples = len(records)
    print(f"Total Target Samples: {total_samples}")
    print(f"Voice Profile:        {VOICE_NAME} (Male)")
    print(f"Noise Augmentation:   {int(noise_ratio * 100)}% Tuk-Tuk Cabin Rumble")
    print(f"Concurrency:          {concurrency} workers")
    print("-" * 70)

    # Category-based numbering for clean unique IDs
    cat_counters = {}
    items_to_generate = []
    random.seed(42)  # Deterministic noise selection

    for i, orig in enumerate(records):
        cat = orig.get("category", "emergency")
        cat_counters[cat] = cat_counters.get(cat, 0) + 1
        num_str = f"{cat_counters[cat]:04d}"

        # Distinct Unique Naming
        sample_id = f"male_{cat}_{num_str}"
        clean_name = f"male_{cat}_{num_str}.wav"
        noisy_name = f"noisy_male_{cat}_{num_str}.wav"

        # Determine if this sample gets tuk-tuk noise (matching ~40% ratio)
        has_noise = (random.random() < noise_ratio)
        snr_db = round(random.uniform(11.0, 17.0), 1) if has_noise else None

        items_to_generate.append({
            "sample_id": sample_id,
            "category": cat,
            "is_emergency": orig.get("is_emergency", (cat != "control")),
            "text": orig["text"].strip(),
            "clean_filename": clean_name,
            "noisy_filename": noisy_name,
            "audio_filename": noisy_name if has_noise else clean_name,
            "audio_filepath": "",
            "sampling_rate": 16000,
            "duration_seconds": 0.0,
            "split": split_name,
            "gender": "male",
            "speaker_id": "piseth_neural",
            "voice_model": VOICE_NAME,
            "has_tuktuk_noise": has_noise,
            "snr_db": snr_db,
            "environment": "tuktuk" if has_noise else "clean",
            "emotion": orig.get("emotion", "urgent")
        })

    temp_dir = DATA_DIR / ".temp_tts"
    temp_dir.mkdir(parents=True, exist_ok=True)
    sem = asyncio.Semaphore(concurrency)

    # Execute batch generation
    start_time = time.time()
    completed_records = []
    tasks = [generate_single_sample(sem, item, rate, temp_dir) for item in items_to_generate]

    print(f"Generating audio clips via edge-tts...")
    results = await asyncio.gather(*tasks)

    for res in results:
        if res:
            completed_records.append(res)

    # Save to male-specific manifest
    with open(out_male_jsonl, "w", encoding="utf-8") as f_out:
        for r in completed_records:
            f_out.write(json.dumps(r, ensure_ascii=False) + "\n")

    elapsed = time.time() - start_time
    print(f"\n[DONE] Successfully generated {len(completed_records)}/{total_samples} male samples in {elapsed:.1f}s!")
    print(f"Manifest written to: {out_male_jsonl.resolve()}")

    # Cleanup temp directory
    try:
        shutil.rmtree(temp_dir)
    except Exception:
        pass

    return completed_records

# -------------------------------------------------------------------------
# Merge Balanced Dataset
# -------------------------------------------------------------------------
def create_balanced_manifests(train_records, val_records):
    """Merges original female dataset with new male dataset to create 50/50 balance."""
    print("\n" + "=" * 70)
    print(" CREATING UNIFIED BALANCED MANIFESTS (50% FEMALE / 50% MALE)")
    print("=" * 70)

    # 1. Merge Training Set
    orig_train = [json.loads(line) for line in open(TRAIN_JSONL, encoding="utf-8") if line.strip()]
    unified_train = orig_train + train_records

    with open(BALANCED_TRAIN_JSONL, "w", encoding="utf-8") as f:
        for r in unified_train:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")

    print(f"Training Set (train_balanced.jsonl):")
    print(f"  • Original Female: {len(orig_train)} samples")
    print(f"  • New Male Piseth: {len(train_records)} samples")
    print(f"  • Total Balanced:  {len(unified_train)} samples")

    # 2. Merge Validation Set (if generated)
    if val_records:
        orig_val = [json.loads(line) for line in open(VAL_JSONL, encoding="utf-8") if line.strip()]
        unified_val = orig_val + val_records
        with open(BALANCED_VAL_JSONL, "w", encoding="utf-8") as f:
            for r in unified_val:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")
        print(f"\nValidation Set (val_balanced.jsonl):")
        print(f"  • Original Female: {len(orig_val)} samples")
        print(f"  • New Male Piseth: {len(val_records)} samples")
        print(f"  • Total Balanced:  {len(unified_val)} samples")

    print("\n" + "=" * 70)
    print(" DATASET BALANCING COMPLETED SUCCESSFULLY!")
    print("=" * 70)

# -------------------------------------------------------------------------
# Main Controller
# -------------------------------------------------------------------------
def main():
    parser = argparse.ArgumentParser(description="Generate Native Male Khmer Voice Dataset using edge-tts")
    parser.add_argument("--limit", type=int, default=None, help="Generate small batch for verification (e.g. --limit 10)")
    parser.add_argument("--concurrency", type=int, default=6, help="Concurrent async TTS requests (default: 6)")
    parser.add_argument("--rate", type=str, default="+10%", help="Speaking rate offset (default: +10 percent for urgency)")
    parser.add_argument("--include-val", action="store_true", help="Also generate male audio for validation set (252 samples)")
    args = parser.parse_args()

    # Step 1: Process Training Split
    train_results = asyncio.run(process_split(
        source_jsonl=TRAIN_JSONL,
        out_male_jsonl=MALE_TRAIN_JSONL,
        split_name="train",
        concurrency=args.concurrency,
        rate=args.rate,
        limit=args.limit
    ))

    # Step 2: Process Validation Split (Optional)
    val_results = []
    if args.include_val:
        val_limit = args.limit if args.limit else None
        val_results = asyncio.run(process_split(
            source_jsonl=VAL_JSONL,
            out_male_jsonl=MALE_VAL_JSONL,
            split_name="validation",
            concurrency=args.concurrency,
            rate=args.rate,
            limit=val_limit
        ))

    # Step 3: Merge Balanced Manifests
    if train_results:
        create_balanced_manifests(train_results, val_results)

if __name__ == "__main__":
    main()
