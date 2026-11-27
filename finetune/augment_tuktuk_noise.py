#!/usr/bin/env python3
"""
Phnom Penh Transit SOS - Tuk-Tuk & Street Noise Augmentation
Applies realistic tuk-tuk engine rumble, road friction, and ambient traffic noise
to a percentage of the training dataset.
"""

import os
import json
import random
import numpy as np
from pathlib import Path
from scipy.io.wavfile import read as wav_read, write as wav_write

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = PROJECT_ROOT / "Data" / "sos_voice"
AUDIO_DIR = DATA_DIR / "audio"
NOISY_AUDIO_DIR = DATA_DIR / "audio_noisy"
METADATA_PATH = DATA_DIR / "metadata.jsonl"
TRAIN_PATH = DATA_DIR / "train.jsonl"
VAL_PATH = DATA_DIR / "val.jsonl"

NOISY_AUDIO_DIR.mkdir(parents=True, exist_ok=True)

def generate_tuktuk_background(duration_samples: int, sample_rate: int = 16000) -> np.ndarray:
    """
    Synthesizes authentic Phnom Penh tuk-tuk cabin noise:
    - Low-frequency multi-harmonic 2-stroke/4-stroke engine pulses (35-70 Hz fundamental)
    - Road friction / tire rumble (low-pass filtered brown noise)
    - Wind turbulence
    """
    t = np.linspace(0, duration_samples / sample_rate, duration_samples, endpoint=False)
    
    # Engine combustion fundamental frequency (~35-45 Hz idle / light throttle)
    engine_rpm_freq = random.uniform(32.0, 48.0)
    
    # Harmonics of the engine piston firing
    engine_sound = (
        0.50 * np.sin(2 * np.pi * engine_rpm_freq * t) +
        0.35 * np.sin(2 * np.pi * engine_rpm_freq * 2 * t) +
        0.25 * np.sin(2 * np.pi * engine_rpm_freq * 3 * t) +
        0.15 * np.sin(2 * np.pi * engine_rpm_freq * 4 * t)
    )
    
    # Add random slight RPM jitter (engine vibration)
    jitter = np.sin(2 * np.pi * 3.5 * t) * 0.1
    engine_sound = engine_sound * (1.0 + jitter)
    
    # Road friction & wind noise (integrated Gaussian / Brown noise)
    white_noise = np.random.normal(0, 1, duration_samples)
    road_noise = np.cumsum(white_noise)
    road_noise -= np.mean(road_noise)
    max_road = np.max(np.abs(road_noise))
    if max_road > 0:
        road_noise = road_noise / max_road
        
    # Combine: 60% engine rumble + 40% road/wind noise
    tuktuk_noise = (0.65 * engine_sound) + (0.35 * road_noise)
    return tuktuk_noise

def mix_audio_with_snr(speech: np.ndarray, noise: np.ndarray, target_snr_db: float = 14.0) -> np.ndarray:
    """Mixes speech with noise at a specific Signal-to-Noise Ratio (SNR) in dB."""
    # Ensure float32 normalized
    speech_float = speech.astype(np.float32)
    max_speech = np.max(np.abs(speech_float))
    if max_speech > 0:
        speech_float = speech_float / max_speech

    # Match length
    if len(noise) < len(speech_float):
        repeats = int(np.ceil(len(speech_float) / len(noise)))
        noise = np.tile(noise, repeats)[:len(speech_float)]
    else:
        noise = noise[:len(speech_float)]

    # RMS calculation
    speech_rms = np.sqrt(np.mean(speech_float ** 2)) + 1e-8
    noise_rms = np.sqrt(np.mean(noise ** 2)) + 1e-8

    # Calculate desired noise scalar for target SNR: SNR = 20 * log10(speech_rms / noise_rms)
    desired_noise_rms = speech_rms / (10 ** (target_snr_db / 20.0))
    scaled_noise = noise * (desired_noise_rms / noise_rms)

    mixed = speech_float + scaled_noise

    # Normalize to prevent clipping
    max_val = np.max(np.abs(mixed))
    if max_val > 0.95:
        mixed = mixed / max_val * 0.95

    return (mixed * 32767).astype(np.int16)

def main(noise_percentage: float = 0.40):
    """Augments noise_percentage of samples in train and val sets."""
    print(f"=== TUK-TUK NOISE AUGMENTATION ENGINE ===")
    print(f"Target Augmentation Ratio: {int(noise_percentage * 100)}% of dataset")

    for split_name, split_file in [("train", TRAIN_PATH), ("validation", VAL_PATH)]:
        if not split_file.exists():
            continue

        records = [json.loads(line) for line in open(split_file, encoding="utf-8") if line.strip()]
        augmented_records = []
        noisy_count = 0

        # Choose samples to augment
        random.seed(42)
        indices_to_augment = set(random.sample(range(len(records)), int(len(records) * noise_percentage)))

        for i, rec in enumerate(records):
            if i in indices_to_augment:
                clean_path = Path(rec["audio_filepath"])
                if clean_path.exists():
                    sr, speech_data = wav_read(str(clean_path))
                    
                    # Generate authentic tuk-tuk background
                    snr_db = random.uniform(11.0, 17.0)  # Moderate real-world transit noise
                    tuktuk_bg = generate_tuktuk_background(len(speech_data), sample_rate=sr)
                    noisy_speech = mix_audio_with_snr(speech_data, tuktuk_bg, target_snr_db=snr_db)

                    noisy_filename = f"noisy_{rec['audio_filename']}"
                    noisy_filepath = NOISY_AUDIO_DIR / noisy_filename
                    wav_write(str(noisy_filepath), rate=sr, data=noisy_speech)

                    # Update record
                    rec["audio_filename"] = noisy_filename
                    rec["audio_filepath"] = str(noisy_filepath)
                    rec["has_tuktuk_noise"] = True
                    rec["snr_db"] = round(snr_db, 1)
                    noisy_count += 1
                else:
                    rec["has_tuktuk_noise"] = False
                    rec["snr_db"] = None
            else:
                rec["has_tuktuk_noise"] = False
                rec["snr_db"] = None

            augmented_records.append(rec)

        # Save back updated split file
        with open(split_file, "w", encoding="utf-8") as f:
            for r in augmented_records:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")

        print(f"[{split_name.upper()}]: Injected tuk-tuk noise into {noisy_count} / {len(records)} samples ({int(noisy_count/len(records)*100)}%)")

    print(f"\nNoisy audio saved to: {NOISY_AUDIO_DIR}")
    print("Dataset splits updated with tuk-tuk acoustic background annotations!")

if __name__ == "__main__":
    main()
