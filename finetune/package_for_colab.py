#!/usr/bin/env python3
"""
================================================================================
KHMERSOS - GOOGLE COLAB TRAINING PACKAGER
================================================================================
Packages the unified dataset and optimized Colab notebook into a single,
self-contained ZIP bundle (`khmer_sos_colab_bundle.zip`) ready to upload to
Google Drive or Google Colab.

Included Components:
1. Data/sos_voice/train.jsonl (3,016 samples, relative paths)
2. Data/sos_voice/val.jsonl   (504 samples, relative paths)
3. Data/sos_voice/audio/      (Clean synthetic WAVs)
4. Data/sos_voice/audio_noisy/(Tuk-tuk noise augmented WAVs)
5. Data/real_voice/test.jsonl (24 real test clips, relative paths)
6. Data/real_voice/audio/     (Real human phone WAVs)
7. finetune/train_whisper_lora_colab.ipynb (Pre-configured for Colab T4 GPU with fp16)
================================================================================
"""

import os
import sys
import json
import zipfile
import shutil
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = PROJECT_ROOT / "Data"
FINETUNE_DIR = PROJECT_ROOT / "finetune"
BUNDLE_ZIP = PROJECT_ROOT / "khmer_sos_colab_bundle.zip"

def create_relative_jsonl(src_path: Path, out_path: Path):
    """Converts absolute local Mac paths to relative paths for Colab portability."""
    with open(src_path, "r", encoding="utf-8") as f_in, open(out_path, "w", encoding="utf-8") as f_out:
        for line in f_in:
            if not line.strip():
                continue
            rec = json.loads(line)
            # Make path relative to project root
            orig_path = Path(rec["audio_filepath"])
            
            # Identify relative path under Data/
            parts = orig_path.parts
            if "Data" in parts:
                idx = parts.index("Data")
                rel_parts = parts[idx:]
                rec["audio_filepath"] = str(Path(*rel_parts))
            else:
                rec["audio_filepath"] = f"Data/sos_voice/audio/{rec['audio_filename']}"
                
            f_out.write(json.dumps(rec, ensure_ascii=False) + "\n")

def build_colab_notebook():
    """Builds a Google Colab optimized version of the training notebook."""
    base_nb_path = FINETUNE_DIR / "train_whisper_lora.ipynb"
    out_nb_path = FINETUNE_DIR / "train_whisper_lora_colab.ipynb"
    
    with open(base_nb_path, "r", encoding="utf-8") as f:
        nb = json.load(f)
        
    # 1. Prepend Google Colab Setup Cell
    colab_setup_cell = {
        "cell_type": "code",
        "execution_count": None,
        "id": "colab_setup_header",
        "metadata": {},
        "outputs": [],
        "source": [
            "# ======================================================================\n",
            "# 1. GOOGLE COLAB GPU & DATASET UNPACKING SETUP\n",
            "# ======================================================================\n",
            "# Ensure GPU runtime is selected (Runtime -> Change runtime type -> T4 GPU)\n",
            "import os\n",
            "import torch\n",
            "from pathlib import Path\n",
            "\n",
            "print(\"PyTorch Version:\", torch.__version__)\n",
            "print(\"CUDA Available: \", torch.cuda.is_available())\n",
            "if torch.cuda.is_available():\n",
            "    print(f\"Active GPU Device: {torch.cuda.get_device_name(0)}\")\n",
            "else:\n",
            "    print(\"WARNING: Running on CPU! Enable T4 GPU in Runtime settings.\")\n",
            "\n",
            "# Unpack khmer_sos_colab_bundle.zip if uploaded directly or from Drive\n",
            "bundle_locations = [\n",
            "    Path(\"/content/khmer_sos_colab_bundle.zip\"),\n",
            "    Path(\"/content/drive/MyDrive/khmer_sos_colab_bundle.zip\")\n",
            "]\n",
            "\n",
            "for b in bundle_locations:\n",
            "    if b.exists() and not Path(\"/content/Data\").exists():\n",
            "        print(f\"Unpacking {b.name} to /content/...\")\n",
            "        !unzip -q {b} -d /content/\n",
            "        print(\"Dataset successfully unpacked!\")\n",
            "        break\n"
        ]
    }
    nb["cells"].insert(0, colab_setup_cell)
    
    # 2. Update Path Resolution Cell (formerly cell 6)
    for cell in nb["cells"]:
        src = "".join(cell.get("source", []))
        if "TRAIN_JSONL = " in src and "REAL_TEST_JSONL" in src:
            cell["source"] = [
                "# Dynamic Path Resolution (Works in Colab /content or local)\n",
                "possible_roots = [Path(\"/content\"), Path(\"..\").resolve(), Path(\".\").resolve()]\n",
                "DATA_DIR = None\n",
                "for r in possible_roots:\n",
                "    if (r / \"Data\" / \"sos_voice\").exists():\n",
                "        DATA_DIR = r / \"Data\"\n",
                "        break\n",
                "\n",
                "if not DATA_DIR:\n",
                "    raise FileNotFoundError(\"Could not locate 'Data' directory! Did you unpack the zip?\")\n",
                "\n",
                "TRAIN_JSONL = DATA_DIR / \"sos_voice\" / \"train.jsonl\"\n",
                "VAL_JSONL = DATA_DIR / \"sos_voice\" / \"val.jsonl\"\n",
                "REAL_TEST_JSONL = DATA_DIR / \"real_voice\" / \"test.jsonl\"\n",
                "\n",
                "print(f\"Using DATA_DIR:        {DATA_DIR}\")\n",
                "print(f\"Training Manifest:    {TRAIN_JSONL.name}\")\n",
                "print(f\"Validation Manifest:  {VAL_JSONL.name}\")\n",
                "\n",
                "data_files = {\n",
                "    \"train\": str(TRAIN_JSONL),\n",
                "    \"validation\": str(VAL_JSONL)\n",
                "}\n",
                "if REAL_TEST_JSONL.exists():\n",
                "    data_files[\"test\"] = str(REAL_TEST_JSONL)\n",
                "    print(f\"Found Real Test Set:  {REAL_TEST_JSONL.name}\")\n",
                "\n",
                "raw_datasets = load_dataset(\"json\", data_files=data_files)\n",
                "print(\"\\n=== Full Dataset Summary ===\")\n",
                "print(raw_datasets)\n"
            ]
            
        # 3. Update Audio Preprocessing to resolve relative paths
        if "def prepare_dataset(batch):" in src:
            cell["source"] = [
                "def resolve_audio_path(rec_path, filename):\n",
                "    p = Path(rec_path)\n",
                "    if p.exists():\n",
                "        return p\n",
                "    # Resolve relative to DATA_DIR\n",
                "    for sub in [DATA_DIR / \"sos_voice\" / \"audio\", DATA_DIR / \"sos_voice\" / \"audio_noisy\", DATA_DIR / \"real_voice\" / \"audio\"]:\n",
                "        cand = sub / filename\n",
                "        if cand.exists():\n",
                "            return cand\n",
                "    # Fallback rglob\n",
                "    for m in DATA_DIR.rglob(filename):\n",
                "        if m.is_file():\n",
                "            return m\n",
                "    raise FileNotFoundError(f\"Cannot find audio file: {filename}\")\n",
                "\n",
                "def prepare_dataset(batch):\n",
                "    audio_path = resolve_audio_path(batch[\"audio_filepath\"], batch[\"audio_filename\"])\n",
                "    audio_data, sr = sf.read(str(audio_path))\n",
                "    \n",
                "    if sr != 16000:\n",
                "        import torchaudio.functional as F\n",
                "        audio_tensor = torch.tensor(audio_data, dtype=torch.float32)\n",
                "        audio_tensor = F.resample(audio_tensor, sr, 16000)\n",
                "        audio_data = audio_tensor.numpy()\n",
                "\n",
                "    batch[\"input_features\"] = feature_extractor(audio_data, sampling_rate=16000).input_features[0]\n",
                "    batch[\"labels\"] = tokenizer(batch[\"text\"]).input_ids\n",
                "    return batch\n",
                "\n",
                "print(\"Preprocessing dataset (computing Mel-spectrograms & tokenizing text)... Please wait a moment.\")\n",
                "processed_datasets = raw_datasets.map(\n",
                "    prepare_dataset,\n",
                "    remove_columns=raw_datasets[\"train\"].column_names,\n",
                "    desc=\"Processing audio batches\"\n",
                ")\n",
                "print(\"Dataset preprocessing completed!\")\n"
            ]
            
        # 4. Enable fp16 and 800 steps for Colab T4 GPU
        if "Seq2SeqTrainingArguments(" in src:
            cell["source"] = [
                "OUTPUT_MODEL_DIR = Path(\"./saved_whisper_lora\").resolve()\n",
                "\n",
                "# T4 GPU acceleration: fp16=True cuts training time by ~60%\n",
                "use_fp16 = torch.cuda.is_available()\n",
                "\n",
                "training_args = Seq2SeqTrainingArguments(\n",
                "    output_dir=str(OUTPUT_MODEL_DIR),\n",
                "    per_device_train_batch_size=8,\n",
                "    gradient_accumulation_steps=2,\n",
                "    learning_rate=3e-4,\n",
                "    warmup_steps=50,\n",
                "    max_steps=800,  # ~4.2 epochs over 3,016 balanced samples\n",
                "    fp16=use_fp16,\n",
                "    gradient_checkpointing=True,\n",
                "    eval_strategy=\"steps\",\n",
                "    eval_steps=100,\n",
                "    save_steps=100,\n",
                "    logging_steps=25,\n",
                "    predict_with_generate=True,\n",
                "    generation_max_length=128,  # Prevents mid-sentence truncation\n",
                "    report_to=[\"tensorboard\"],\n",
                "    load_best_model_at_end=True,\n",
                "    metric_for_best_model=\"cer\",\n",
                "    greater_is_better=False,\n",
                "    save_total_limit=2,\n",
                "    dataloader_num_workers=2 if torch.cuda.is_available() else 0\n",
                ")\n",
                "\n",
                "print(f\"Training Config: max_steps=800 | fp16={use_fp16} | Target: {OUTPUT_MODEL_DIR}\")\n"
            ]

    with open(out_nb_path, "w", encoding="utf-8") as f:
        json.dump(nb, f, indent=1)
    print(f"Generated Colab Notebook: {out_nb_path.name}")
    return out_nb_path

def package_bundle():
    print("=" * 70)
    print(" BUILDING GOOGLE COLAB TRAINING BUNDLE")
    print("=" * 70)
    
    temp_dir = PROJECT_ROOT / ".colab_staging"
    if temp_dir.exists():
        shutil.rmtree(temp_dir)
    temp_dir.mkdir(parents=True, exist_ok=True)

    # 1. Build optimized Colab notebook
    colab_nb = build_colab_notebook()
    (temp_dir / "finetune").mkdir(parents=True, exist_ok=True)
    shutil.copy(str(colab_nb), str(temp_dir / "finetune" / "train_whisper_lora_colab.ipynb"))

    # 2. Stage Data directories
    (temp_dir / "Data" / "sos_voice").mkdir(parents=True, exist_ok=True)
    (temp_dir / "Data" / "real_voice").mkdir(parents=True, exist_ok=True)

    print("Formatting relative JSONL manifests...")
    create_relative_jsonl(DATA_DIR / "sos_voice" / "train.jsonl", temp_dir / "Data" / "sos_voice" / "train.jsonl")
    create_relative_jsonl(DATA_DIR / "sos_voice" / "val.jsonl", temp_dir / "Data" / "sos_voice" / "val.jsonl")
    create_relative_jsonl(DATA_DIR / "real_voice" / "test.jsonl", temp_dir / "Data" / "real_voice" / "test.jsonl")

    # 3. Add README instructions
    readme_content = """# KhmerSOS - Google Colab Training Package

## Quickstart on Google Colab (Free T4 GPU)
1. Open Google Colab (https://colab.research.google.com).
2. Go to **Runtime -> Change runtime type -> Select T4 GPU**.
3. Upload `khmer_sos_colab_bundle.zip` directly to the Colab files panel (left sidebar)
   OR place it in your Google Drive.
4. Upload and open `finetune/train_whisper_lora_colab.ipynb`.
5. Run all cells! The first cell will automatically unpack the zip into `/content/Data`.
6. Training on T4 GPU takes only ~10-12 minutes for 800 steps (3,016 balanced samples)!
"""
    with open(temp_dir / "COLAB_INSTRUCTIONS.md", "w", encoding="utf-8") as f:
        f.write(readme_content)

    # 4. Create ZIP Archive
    print(f"\nCompressing files into {BUNDLE_ZIP.name} (this takes ~30-45 seconds)...")
    with zipfile.ZipFile(BUNDLE_ZIP, "w", zipfile.ZIP_DEFLATED) as zf:
        # Add notebook and instructions
        zf.write(temp_dir / "COLAB_INSTRUCTIONS.md", "COLAB_INSTRUCTIONS.md")
        zf.write(temp_dir / "finetune" / "train_whisper_lora_colab.ipynb", "finetune/train_whisper_lora_colab.ipynb")
        zf.write(temp_dir / "Data" / "sos_voice" / "train.jsonl", "Data/sos_voice/train.jsonl")
        zf.write(temp_dir / "Data" / "sos_voice" / "val.jsonl", "Data/sos_voice/val.jsonl")
        zf.write(temp_dir / "Data" / "real_voice" / "test.jsonl", "Data/real_voice/test.jsonl")

        # Add Audio Files from Data/sos_voice/audio
        clean_audio = list((DATA_DIR / "sos_voice" / "audio").glob("*.wav"))
        print(f"Adding {len(clean_audio)} clean audio files...")
        for wav in clean_audio:
            zf.write(wav, f"Data/sos_voice/audio/{wav.name}")

        # Add Noisy Audio Files from Data/sos_voice/audio_noisy
        noisy_audio = list((DATA_DIR / "sos_voice" / "audio_noisy").glob("*.wav"))
        print(f"Adding {len(noisy_audio)} tuk-tuk noise audio files...")
        for wav in noisy_audio:
            zf.write(wav, f"Data/sos_voice/audio_noisy/{wav.name}")

        # Add Real Audio Files from Data/real_voice/audio
        real_audio = list((DATA_DIR / "real_voice" / "audio").glob("*.wav"))
        print(f"Adding {len(real_audio)} real voice audio files...")
        for wav in real_audio:
            zf.write(wav, f"Data/real_voice/audio/{wav.name}")

    shutil.rmtree(temp_dir)
    zip_size_mb = BUNDLE_ZIP.stat().st_size / (1024 * 1024)
    print("\n" + "=" * 70)
    print(f" SUCCESS: Bundle created at: {BUNDLE_ZIP.resolve()}")
    print(f" Bundle Size: {zip_size_mb:.1f} MB (Easily uploads to Drive/Colab in ~1-2 mins)")
    print("=" * 70)

if __name__ == "__main__":
    package_bundle()

