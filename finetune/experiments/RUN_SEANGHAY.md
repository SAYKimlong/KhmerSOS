# Running the held-out experiments on Seanghay (whisper-small-khmer-v2)

These are the same experiments already done for Sengtha (results in `finetune/results/heldout/`),
repeated for `seanghay/whisper-small-khmer-v2` so both models can be compared fairly.

| Experiment | What it answers |
|---|---|
| `base` | How good is Seanghay with no training? |
| `lora` | Does LoRA training on 60 sentences help on 15 sentences it never heard? |
| `lora_replay` | Does the "replay" fix (general Khmer mixed in, gentler training) stop it forgetting normal Khmer? |
| `full` (optional) | Is full fine-tuning (every weight) better or worse than LoRA? |

Every run also does the **FLEURS forgetting check** (general Khmer speech) automatically.

---

## 1. One-time setup

```bash
cd KhmerSOS
git pull

# Fresh Python environment with the SAME library versions used for the Sengtha results
python3 -m venv ../.venv-exp
source ../.venv-exp/bin/activate            # Windows: ..\.venv-exp\Scripts\activate
pip install torch torchaudio
pip install "transformers==4.57.6" "peft==0.17.1" "accelerate==1.16.0" "datasets==4.0.0" \
            "huggingface_hub==0.36.2" jiwer soundfile matplotlib numpy tqdm
```

Use these exact versions. Newer transformers (5.x) and peft (0.2x) change how Whisper and saved
adapters work, and results would not be comparable.

**Dataset:** the `Data/` folder must be in `KhmerSOS/` (same as for the notebooks):
`Data/sos_voice/train.jsonl`, `val.jsonl`, `audio/`, `audio_noisy/`.
The 60/15 split is rebuilt automatically from `heldout_split_info.json`, so it is identical to the Sengtha runs.

**FLEURS (general Khmer speech, downloads to `../external/fleurs_km/`):**
```bash
python finetune/experiments/download_fleurs.py --only test   # ~0.6 GB, enough for base / lora / full
python finetune/experiments/download_fleurs.py               # test + train, ~2.3 GB, needed for lora_replay
```

## 2. Run the experiments (one at a time, in this order)

On a Mac, `caffeinate -i` stops the laptop from sleeping during a run, and the MPS fallback avoids
errors from operations the Apple GPU does not support.

```bash
export PYTORCH_ENABLE_MPS_FALLBACK=1
M=seanghay/whisper-small-khmer-v2

caffeinate -i python finetune/experiments/run_heldout_experiment.py --method base        --model-id $M --batch 4
caffeinate -i python finetune/experiments/run_heldout_experiment.py --method lora        --model-id $M --batch 4
caffeinate -i python finetune/experiments/run_heldout_experiment.py --method lora_replay --model-id $M --batch 4 --epochs 2 --replay-n 1000
# optional, needs a lot of memory (16 GB+), skip if short on time:
caffeinate -i python finetune/experiments/run_heldout_experiment.py --method full        --model-id $M --batch 2
```

- `--batch 4` keeps memory low. Gradient accumulation keeps the effective batch at 16, the same as Sengtha.
- If a run crashes with "out of memory", lower `--batch` (4 → 2 → 1) and run it again.
- Rough time on an Apple-silicon Mac (Seanghay is 3.4x bigger than Sengtha):
  - `base`: ~30–60 min
  - `lora` / `lora_replay`: ~1.5–2.5 h each
  - `full`: 2–4 h
- Quick test first (2 minutes) to check everything works:
  `python finetune/experiments/run_heldout_experiment.py --method lora --model-id $M --batch 4 --max-steps 5 --heldout-n 10 --fleurs-n 5`
  (then delete `finetune/results/heldout_seanghay/` before the real runs).

## 3. App test (does the app pick the right hotline?)

Needs Node.js (`npm install` in KhmerSOS once):
```bash
for m in base lora lora_replay full; do
  npx tsx finetune/experiments/eval_app_matcher.ts \
     finetune/results/heldout_seanghay/predictions_$m.jsonl finetune/results/heldout_seanghay/metrics_$m.json
done
```

## 4. What to send back

The folder **`finetune/results/heldout_seanghay/`**: `metrics_*.json` + `predictions_*.jsonl`
(small text files; commit them, or zip and send). The trained models stay in `../experiment_models/seanghay/`.
They are only for the experiment, so they don't need to be shared.

## What each number means

In `metrics_<method>.json`:
- `heldout.cer`: character error rate on the 15 unseen emergency sentences (lower is better)
- `fleurs.cer_no_spaces`: error rate on general Khmer; if it rises a lot after training, the model forgot normal Khmer
- `app.correct_hotline_pct`: % of test clips where the app chose the right hotline (higher is better)
