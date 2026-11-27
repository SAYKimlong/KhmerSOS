#!/usr/bin/env python3
"""
================================================================================
KHMERSOS - VOXPOCKET-TTS-KHMER EMERGENCY VOICE TEST SCRIPT
================================================================================
Tests VoxPocket (muyleanging/VoxPocket-TTS-Khmer) for generating realistic:
- Female panicked screaming
- Male loud emergency shouting
- Breathless transit forced stop
- Elderly trembling medical distress
- Natural calm transit negative control
- (Optional) Zero-shot voice cloning from a reference audio clip

Prerequisites:
    pip install voxcpm soundfile torchaudio

Outputs:
    Data/test_vox_samples/ (saves both 44.1kHz master & 16kHz Whisper WAVs)
================================================================================
"""

import os
import sys
import time
from pathlib import Path

# Paths
PROJECT_ROOT = Path(__file__).resolve().parent.parent
OUTPUT_DIR = PROJECT_ROOT / "Data" / "test_vox_samples"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

# Test cases representing distinct emergency acoustics
TEST_CASES = [
    {
        "id": "f1_screaming_robbery",
        "name": "Young Female (Terrified Screaming Panic)",
        "persona_prompt": "(A young Cambodian woman, high pitch, terrified screaming loudly in panic)",
        "khmer_text": "ជួយផង! ចោរឆក់កាបូបខ្ញុំ!",
        "english": "Help! A thief snatched my bag!",
        "category": "Police (117)"
    },
    {
        "id": "m1_shouting_weapon",
        "name": "Young Male (Loud Urgent Shouting)",
        "persona_prompt": "(A young Cambodian man, loud aggressive shouting voice, high urgency)",
        "khmer_text": "ហៅប៉ូលីសមកភ្លាម គេមានកាំភ្លើង!",
        "english": "Call the police immediately, they have a gun!",
        "category": "Police (117)"
    },
    {
        "id": "f2_breathless_transit",
        "name": "Female Passenger (Breathless / Gasps for Air)",
        "persona_prompt": "(A breathless Cambodian woman, gasping for air, frantic voice)",
        "khmer_text": "ពូឈប់ឡានភ្លាម ឱ្យខ្ញុំចុះ!",
        "english": "Uncle, stop the vehicle immediately, let me out!",
        "category": "Transit SOS"
    },
    {
        "id": "m2_elderly_medical",
        "name": "Elderly Male (Weak Trembling Medical Distress)",
        "persona_prompt": "(An elderly Cambodian grandfather, weak trembling voice, groaning in pain)",
        "khmer_text": "ជួយខ្ញុំផង គាត់ដួលសន្លប់អត់ដកដង្ហើមទេ!",
        "english": "Please help me, he collapsed and is not breathing!",
        "category": "Ambulance (119)"
    },
    {
        "id": "f3_calm_control",
        "name": "Female Passenger (Natural Calm Control)",
        "persona_prompt": "(A young Cambodian woman, natural calm casual conversational tone)",
        "khmer_text": "ពូជួយបត់ស្តាំត្រង់ស្តុបខាងមុខ",
        "english": "Uncle, please turn right at the traffic light ahead.",
        "category": "Negative Control"
    }
]

def main():
    print("=" * 75)
    print("  KHMERSOS - VOXPOCKET KHMER TTS EMERGENCY SYNTHESIS TEST")
    print("=" * 75)

    # 1. Check voxcpm library
    try:
        from voxcpm.core import VoxCPM
        import soundfile as sf
        import torch
        import torchaudio
    except ImportError as e:
        print(f"\n[ERROR] Missing required library: {e}")
        print("Please install voxcpm and dependencies:")
        print("    pip install voxcpm soundfile torchaudio")
        print("\nNote: On Google Colab, simply run:")
        print("    !pip install -q voxcpm soundfile torchaudio")
        sys.exit(1)

    # 2. Check Device (CUDA / MPS / CPU)
    if torch.cuda.is_available():
        device = "cuda"
        print(f"Device: CUDA GPU ({torch.cuda.get_device_name(0)})")
    elif torch.backends.mps.is_available():
        device = "mps"
        print("Device: Apple Silicon (MPS)")
    else:
        device = "cpu"
        print("Device: CPU (Generation will be slower; GPU is recommended)")

    # 3. Load VoxPocket model
    model_id = "muyleanging/VoxPocket-TTS-Khmer"
    print(f"\nLoading model '{model_id}'...")
    start_load = time.time()
    try:
        m = VoxCPM.from_pretrained(hf_model_id=model_id, load_denoiser=False)
    except Exception as e:
        print(f"[ERROR] Failed to load VoxPocket model: {e}")
        sys.exit(1)
    
    sr_vox = getattr(m.tts_model, "sample_rate", 44100)
    print(f"Model loaded in {time.time() - start_load:.1f}s! Native Sample Rate: {sr_vox} Hz")

    # Resampler to 16,000 Hz Mono for Whisper ASR
    resampler = torchaudio.transforms.Resample(orig_freq=sr_vox, new_freq=16000)

    print(f"\nOutput directory: {OUTPUT_DIR.resolve()}\n")
    print("-" * 75)

    results = []

    # 4. Generate Voice Design Test Cases
    for idx, tc in enumerate(TEST_CASES, 1):
        print(f"\n[{idx}/{len(TEST_CASES)}] Synthesizing: {tc['name']}")
        print(f"  Category:  {tc['category']}")
        print(f"  Style:     {tc['persona_prompt']}")
        print(f"  Khmer:     {tc['khmer_text']}")
        print(f"  English:   {tc['english']}")

        full_prompt = f"{tc['persona_prompt']}{tc['khmer_text']}"
        t0 = time.time()

        try:
            # Generate audio using VoxPocket
            wav_44k = m.generate(
                text=full_prompt,
                cfg_value=2.0,
                inference_timesteps=15
            )
            gen_time = time.time() - t0

            # Save 44.1kHz High-Fidelity Master
            master_filename = f"{tc['id']}_44k.wav"
            master_path = OUTPUT_DIR / master_filename
            sf.write(master_path, wav_44k, sr_vox)

            # Resample to 16kHz Mono for Whisper
            wav_tensor = torch.tensor(wav_44k, dtype=torch.float32)
            if wav_tensor.ndim == 1:
                wav_tensor = wav_tensor.unsqueeze(0)
            wav_16k = resampler(wav_tensor).squeeze(0).numpy()

            whisper_filename = f"{tc['id']}_16k.wav"
            whisper_path = OUTPUT_DIR / whisper_filename
            sf.write(whisper_path, wav_16k, 16000)

            duration = len(wav_16k) / 16000.0
            rtf = gen_time / duration if duration > 0 else 0

            print(f"  Done in {gen_time:.2f}s (Duration: {duration:.2f}s | RTF: {rtf:.2f}x)")
            print(f"  -> Saved Whisper 16kHz: {whisper_filename}")

            results.append({
                "id": tc["id"],
                "name": tc["name"],
                "duration": f"{duration:.2f}s",
                "gen_time": f"{gen_time:.2f}s",
                "file": whisper_filename
            })

        except Exception as err:
            print(f"  [ERROR] Generation failed for {tc['id']}: {err}")

    # 5. Optional Test: Voice Cloning (if sample_001.wav exists)
    sample_ref = PROJECT_ROOT / "Data" / "real_voice" / "raw" / "sample_001.wav"
    if sample_ref.exists():
        print("\n" + "=" * 75)
        print("[BONUS] Testing Zero-Shot Voice Cloning from real recording:")
        print(f"  Reference Audio: {sample_ref.name}")
        clone_text = "(screaming in panic)ភ្លើងឆេះហើយ! ហៅឡានទឹកមកពន្លត់!"
        prompt_text = "ជួយផង! ជួយខ្ញុំផង!"
        
        try:
            t0 = time.time()
            cloned_wav = m.generate(
                text=clone_text,
                prompt_wav_path=str(sample_ref),
                prompt_text=prompt_text,
                cfg_value=2.0,
                inference_timesteps=15
            )
            gen_time = time.time() - t0

            clone_16k = resampler(torch.tensor(cloned_wav).unsqueeze(0)).squeeze(0).numpy()
            clone_path = OUTPUT_DIR / "test_cloned_voice_screaming_16k.wav"
            sf.write(clone_path, clone_16k, 16000)

            duration = len(clone_16k) / 16000.0
            print(f"  Done in {gen_time:.2f}s (Duration: {duration:.2f}s)")
            print(f"  -> Saved Cloned Voice: {clone_path.name}")
            results.append({
                "id": "cloned_sample_001",
                "name": "Cloned Voice (Screaming Fire Distress)",
                "duration": f"{duration:.2f}s",
                "gen_time": f"{gen_time:.2f}s",
                "file": clone_path.name
            })
        except Exception as e:
            print(f"  [NOTE] Voice cloning skipped: {e}")

    # 6. Summary Table
    print("\n" + "=" * 75)
    print("                    VOXPOCKET GENERATION SUMMARY")
    print("=" * 75)
    print(f"{'Sample ID':<26} | {'Voice Persona':<32} | {'Duration':<8} | {'Latency'}")
    print("-" * 75)
    for r in results:
        print(f"{r['file']:<26} | {r['name']:<32} | {r['duration']:<8} | {r['gen_time']}")
    print("=" * 75)
    print(f"\nAll generated samples are saved in:\n  {OUTPUT_DIR.resolve()}\n")
    print("Listen to the WAV files to verify emotional screaming, panic, and voice clarity!")

if __name__ == "__main__":
    main()
