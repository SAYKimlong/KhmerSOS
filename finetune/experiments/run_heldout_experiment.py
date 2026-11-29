"""
KhmerSOS - Held-out sentence experiment: Base vs LoRA vs LoRA + replay
=====================================================================
1. Trains on 60 of the 75 unique sentences (Data/sos_voice/train_split.jsonl) and evaluates on
   the 15 sentences the model has NEVER seen (Data/sos_voice/heldout_split.jsonl).
2. Compares the methods under identical conditions (same data, steps, batch size, decoding):
     base  - sengtha/whisper-base-khmer, no training
     lora  - LoRA adapters (r=16, alpha=32, attention + FFN), lr 1.5e-4  (same as the notebooks)
     lora_replay - fix for forgetting: same LoRA, but lr 5e-5 and general Khmer clips from the FLEURS
                   TRAIN split mixed into training ("replay"). Run with --epochs 2.
3. Forgetting check: CER on general Khmer speech (Google FLEURS km_kh test set) before/after.

Usage (from the KhmerSOS folder):
    python finetune/experiments/run_heldout_experiment.py --method base
    python finetune/experiments/run_heldout_experiment.py --method lora
    python finetune/experiments/run_heldout_experiment.py --method lora_replay --epochs 2 --replay-n 1000
Options: --fleurs-dir PATH (folder with test.tsv + test/*.wav), --fleurs-n 150, --epochs 4
Outputs: finetune/results/heldout/metrics_<method>.json and predictions_<method>.jsonl
"""
import argparse, json, re, sys, time, unicodedata, warnings
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List

import numpy as np
import soundfile as sf
import torch
import torchaudio.functional as AF
import jiwer
from torch.utils.data import Dataset
from transformers import (EarlyStoppingCallback, Seq2SeqTrainer, Seq2SeqTrainingArguments,
                          WhisperForConditionalGeneration, WhisperProcessor)
from peft import LoraConfig, get_peft_model

warnings.filterwarnings("ignore")

ROOT = Path(__file__).resolve().parents[2]          # KhmerSOS/
DATA = ROOT / "Data" / "sos_voice"
DEFAULT_MODEL = "sengtha/whisper-base-khmer"

ap = argparse.ArgumentParser()
ap.add_argument("--method", choices=["base", "lora", "lora_replay"], required=True)
ap.add_argument("--model-id", default=DEFAULT_MODEL,
                help="e.g. seanghay/whisper-small-khmer-v2 (results go to finetune/results/heldout_seanghay/)")
ap.add_argument("--batch", type=int, default=8, help="clips per step; gradient accumulation keeps 16 per update")
ap.add_argument("--epochs", type=float, default=4)
ap.add_argument("--fleurs-dir", default=str(ROOT.parent / "external" / "fleurs_km"))
ap.add_argument("--fleurs-n", type=int, default=150)
ap.add_argument("--heldout-n", type=int, default=0, help="0 = all held-out clips")
ap.add_argument("--max-steps", type=int, default=-1, help="for smoke tests only")
ap.add_argument("--model-dir", default="", help="where trained experiment models are saved (default: ../experiment_models)")
ap.add_argument("--lr", type=float, default=0, help="0 = method default")
ap.add_argument("--replay-n", type=int, default=1000, help="lora_replay: FLEURS train clips mixed into training")
ap.add_argument("--final", action="store_true",
                help="train the APP model on all 75 sentences (no held-out test); saves the adapter to finetune/app_model/ (app_model_seanghay/ for Seanghay)")
ap.add_argument("--train-only", action="store_true",
                help="train and save the model, then stop (test it afterwards with --eval-only in a fresh process, "
                     "which avoids running out of GPU memory with big models such as Seanghay)")
ap.add_argument("--eval-only", action="store_true",
                help="load the already-trained model and run all tests (held-out + FLEURS) in a fresh process")
ap.add_argument("--fleurs-only", action="store_true",
                help="load the already-trained model and only run the FLEURS forgetting check")
args = ap.parse_args()
MODEL_ID = args.model_id
# Sengtha keeps the original folders; any other model gets its own, e.g. heldout_seanghay/
TAG = "" if MODEL_ID == DEFAULT_MODEL else MODEL_ID.split("/")[0]
OUT = ROOT / "finetune" / "results" / ("heldout" + (f"_{TAG}" if TAG else ""))
OUT.mkdir(parents=True, exist_ok=True)
args.model_dir = args.model_dir or str(ROOT.parent / "experiment_models" / TAG)

# Keep a Windows laptop awake while this runs (released automatically when the process exits).
if sys.platform == "win32":
    import ctypes
    ctypes.windll.kernel32.SetThreadExecutionState(0x80000000 | 0x00000001)

DEVICE = "cuda" if torch.cuda.is_available() else ("mps" if torch.backends.mps.is_available() else "cpu")
torch.manual_seed(42)
print(f"method={args.method} device={DEVICE}", flush=True)

# ---------------------------------------------------------------- model (same setup as the notebooks)
processor = WhisperProcessor.from_pretrained(MODEL_ID, language="km", task="transcribe")
fe, tok = processor.feature_extractor, processor.tokenizer
model = WhisperForConditionalGeneration.from_pretrained(MODEL_ID)
forced = processor.get_decoder_prompt_ids(language="km", task="transcribe")
for cfg in (model.config, model.generation_config):
    cfg.forced_decoder_ids = forced
    cfg.suppress_tokens = []
model.config.apply_spec_augment = True
model.config.mask_time_prob = 0.05
model.config.mask_feature_prob = 0.04


def norm(text: str) -> str:
    text = unicodedata.normalize("NFC", str(text)).replace("​", "").strip()
    text = re.sub(r"[!?,.;:។៕៖()\[\]'\"]", "", text)
    return re.sub(r"\s+", " ", text).strip()


def preprocess(path: Path) -> np.ndarray:
    wav, sr = sf.read(str(path), dtype="float32")
    if wav.ndim > 1:
        wav = wav.mean(axis=1)
    if sr != 16000:
        wav = AF.resample(torch.tensor(wav), sr, 16000).numpy()
    peak = np.max(np.abs(wav)) if len(wav) else 0
    if peak > 1e-4:
        active = np.where(np.abs(wav) > peak * 0.015)[0]
        if len(active):
            wav = wav[max(0, active[0] - 1600):active[-1] + 1600]
        wav = wav / (np.max(np.abs(wav)) + 1e-8) * 0.90
    return wav


def audio_path(rec) -> Path:
    for folder in (DATA / "audio", DATA / "audio_noisy"):
        if (folder / rec["audio_filename"]).exists():
            return folder / rec["audio_filename"]
    raise FileNotFoundError(rec["audio_filename"])


def load(name):
    return [json.loads(l) for l in open(DATA / name, encoding="utf-8") if l.strip()]


def make_split():
    """Rebuild train_split / heldout_split from train.jsonl + val.jsonl using the committed sentence list,
    so every laptop gets exactly the same 60/15 split."""
    info = json.load(open(Path(__file__).parent / "heldout_split_info.json", encoding="utf-8"))
    held_sents = {s for sents in info["heldout_sentence_list"].values() for s in sents}
    recs = load("train.jsonl") + load("val.jsonl")
    for name, keep in (("train_split.jsonl", False), ("heldout_split.jsonl", True)):
        with open(DATA / name, "w", encoding="utf-8") as f:
            for r in recs:
                if (r["text"] in held_sents) == keep:
                    f.write(json.dumps(r, ensure_ascii=False) + "\n")


if not (DATA / "train_split.jsonl").exists() or not (DATA / "heldout_split.jsonl").exists():
    make_split()
train_recs, held_recs = load("train_split.jsonl"), load("heldout_split.jsonl")
print(f"split: {len(train_recs)} train clips / {len(held_recs)} held-out clips", flush=True)
assert not ({r["text"] for r in train_recs} & {r["text"] for r in held_recs}), "sentence leak!"
if args.final:
    # App model: learn from every sentence. Nothing is held out, so only the FLEURS check is run.
    train_recs, held_recs = load("train.jsonl") + load("val.jsonl"), []
if args.heldout_n:
    held_recs = held_recs[:args.heldout_n]


def read_fleurs(split):
    """(filename, transcript, wav path) for every FLEURS clip of a split that is on disk."""
    fdir, out = Path(args.fleurs_dir), []
    if (fdir / f"{split}.tsv").exists():
        for line in open(fdir / f"{split}.tsv", encoding="utf-8"):
            cols = line.rstrip("\n").split("\t")
            if len(cols) >= 3:
                wav = next((p for p in (fdir / split / cols[1], fdir / cols[1]) if p.exists()), None)
                if wav:
                    out.append((cols[1], cols[2], wav))
    return sorted(out)


class LazyDS(Dataset):
    def __init__(self, recs, extra=()):
        # Training labels keep punctuation, exactly like the notebooks' normalize_khmer_text(strip_punct=False)
        clean = lambda t: re.sub(r"\s+", " ", unicodedata.normalize("NFC", str(t)).replace("​", "").strip())
        self.items = [(audio_path(r), tok(clean(r["text"])).input_ids) for r in recs]
        # Replay clips (wav path, transcript); skip labels too long for Whisper's 448-token decoder
        self.items += [(w, ids) for w, t in extra if len(ids := tok(clean(t)).input_ids) < 440]
    def __len__(self): return len(self.items)
    def __getitem__(self, i):
        p, labels = self.items[i]
        return {"input_features": fe(preprocess(p), sampling_rate=16000).input_features[0], "labels": labels}


@dataclass
class Collator:
    processor: Any
    def __call__(self, feats: List[Dict]) -> Dict[str, torch.Tensor]:
        batch = self.processor.feature_extractor.pad([{"input_features": f["input_features"]} for f in feats], return_tensors="pt")
        lab = self.processor.tokenizer.pad([{"input_ids": f["labels"]} for f in feats], return_tensors="pt")
        labels = lab["input_ids"].masked_fill(lab.attention_mask.ne(1), -100)
        if (labels[:, 0] == self.processor.tokenizer.bos_token_id).all():
            labels = labels[:, 1:]
        batch["labels"] = labels
        return batch


# ---------------------------------------------------------------- training
train_info = {"trainable_params": 0, "total_params": sum(p.numel() for p in model.parameters()), "train_minutes": 0.0}
if (args.fleurs_only or args.eval_only) and args.method != "base":
    from peft import PeftModel
    model = PeftModel.from_pretrained(model, str(Path(args.model_dir) / f"model_{args.method}"))
elif args.method != "base":
    model.config.use_cache = False
    model.enable_input_require_grads()
    model = get_peft_model(model, LoraConfig(r=16, lora_alpha=32, lora_dropout=0.05, bias="none", task_type=None,
                                             target_modules=["q_proj", "k_proj", "v_proj", "out_proj", "fc1", "fc2"]))
    lr = args.lr or (5e-5 if args.method == "lora_replay" else 1.5e-4)
    replay = []
    if args.method == "lora_replay":
        # FLEURS TRAIN clips only; any sentence that also appears in the FLEURS TEST check is excluded.
        import random
        test_sents = {norm(t).replace(" ", "") for _, t, _ in read_fleurs("test")}
        # Whisper sees at most 30 s of audio, so longer clips would be cut off mid-sentence.
        pool = [(w, t) for _, t, w in read_fleurs("train")
                if norm(t).replace(" ", "") not in test_sents and sf.info(str(w)).duration < 29.5]
        assert pool, "FLEURS train split not found in --fleurs-dir"
        replay = random.Random(42).sample(pool, min(args.replay_n, len(pool)))
        train_info["replay_clips"] = len(replay)
        print(f"replay: {len(replay)} FLEURS train clips (pool {len(pool)})", flush=True)
    train_info["learning_rate"] = lr
    train_info["epochs"] = args.epochs
    train_info["trainable_params"] = sum(p.numel() for p in model.parameters() if p.requires_grad)
    print(f"trainable params: {train_info['trainable_params']:,} / {train_info['total_params']:,}", flush=True)

    targs = Seq2SeqTrainingArguments(
        output_dir=str(Path(args.model_dir) / f"ckpt_{args.method}"), per_device_train_batch_size=args.batch,
        gradient_accumulation_steps=max(1, 16 // args.batch), per_device_eval_batch_size=args.batch, learning_rate=lr, lr_scheduler_type="cosine",
        warmup_steps=75, weight_decay=0.01, num_train_epochs=args.epochs, max_steps=args.max_steps,
        fp16=(DEVICE == "cuda"), gradient_checkpointing=True,
        gradient_checkpointing_kwargs={"use_reentrant": False},
        # Held-out LOSS is logged every 100 steps only to draw an over-fitting curve. It is NOT used to pick
        # a checkpoint (no early stopping / best-model selection), so the held-out test stays untouched.
        eval_strategy="no" if args.final else "steps", eval_steps=100, prediction_loss_only=True, save_strategy="no",
        logging_steps=25, remove_unused_columns=False, report_to=["none"], seed=42)
    trainer = Seq2SeqTrainer(model=model, args=targs, train_dataset=LazyDS(train_recs, replay), eval_dataset=None if args.final else LazyDS(held_recs),
                             data_collator=Collator(processor), processing_class=fe)
    t0 = time.time()
    trainer.train()
    train_info["train_minutes"] = round((time.time() - t0) / 60, 1)
    train_info["log_history"] = trainer.state.log_history
    save_dir = ROOT / "finetune" / ("app_model" + (f"_{TAG}" if TAG else "")) if args.final else Path(args.model_dir) / f"model_{args.method}"
    model.save_pretrained(str(save_dir))
    train_info["saved_size_mb"] = round(sum(f.stat().st_size for f in save_dir.rglob("*") if f.is_file()) / 1e6, 1)
    model.config.use_cache = True
    if args.train_only:
        json.dump(train_info, open(OUT / f"training_{args.method}.json", "w", encoding="utf-8"), ensure_ascii=False, indent=2)
        print(f"saved model to {save_dir}; test it with --eval-only", flush=True)
        sys.exit(0)


# ---------------------------------------------------------------- evaluation
@torch.no_grad()
def transcribe(wav: np.ndarray, max_new_tokens: int, beams: int) -> str:
    feats = fe(wav, sampling_rate=16000, return_tensors="pt").input_features.to(DEVICE)
    ids = model.generate(feats, num_beams=beams, max_new_tokens=max_new_tokens)
    return tok.decode(ids[0], skip_special_tokens=True)


model.eval().to(DEVICE)
rows, t0 = [], time.time()
for i, r in enumerate([] if args.fleurs_only else held_recs):
    pred = transcribe(preprocess(audio_path(r)), 96, 3)             # same decoding as the fixed notebooks
    rows.append({"sample_id": r["sample_id"], "category": r["category"], "is_emergency": r["is_emergency"],
                 "noisy": r["has_tuktuk_noise"], "gender": r["gender"], "reference": norm(r["text"]),
                 "text": norm(pred)})
    if i % 100 == 0:
        print(f"held-out {i}/{len(held_recs)}", flush=True)
held_secs = time.time() - t0


def cer(rs): return round(100 * jiwer.cer([x["reference"] for x in rs], [x["text"] for x in rs]), 2) if rs else None
def wer(rs): return round(100 * jiwer.wer([x["reference"] for x in rs], [x["text"] for x in rs]), 2) if rs else None


heldout = None if not rows else {"clips": len(rows), "sentences": len({x["reference"] for x in rows}), "cer": cer(rows), "wer": wer(rows),
           "exact_match_pct": round(100 * np.mean([x["reference"] == x["text"] for x in rows]), 2),
           "cer_clean": cer([x for x in rows if not x["noisy"]]), "cer_noisy": cer([x for x in rows if x["noisy"]]),
           "cer_female": cer([x for x in rows if x["gender"] == "female"]), "cer_male": cer([x for x in rows if x["gender"] == "male"]),
           "cer_by_category": {c: cer([x for x in rows if x["category"] == c]) for c in sorted({x["category"] for x in rows})},
           "avg_latency_ms": round(1000 * held_secs / max(len(rows), 1), 1)}
if rows:
    with open(OUT / f"predictions_{args.method}.jsonl", "w", encoding="utf-8") as f:
        for x in rows:
            f.write(json.dumps(x, ensure_ascii=False) + "\n")

# Forgetting check on general Khmer speech (FLEURS). CER ignores spaces because Khmer word spacing
# is inconsistent between transcribers.
fleurs = None
fdir = Path(args.fleurs_dir)
if (fdir / "test.tsv").exists():
    entries = read_fleurs("test")[:args.fleurs_n]
    if entries:
        refs, hyps = [], []
        for j, (_, ref, wav) in enumerate(entries):
            hyps.append(norm(transcribe(preprocess(wav), 440, 1)).replace(" ", ""))
            refs.append(norm(ref).replace(" ", ""))
            if j % 50 == 0:
                print(f"fleurs {j}/{len(entries)}", flush=True)
        fleurs = {"utterances": len(entries), "cer_no_spaces": round(100 * jiwer.cer(refs, hyps), 2),
                  "examples": [{"reference": r, "prediction": h} for r, h in list(zip(refs, hyps))[:3]]}
else:
    print(f"FLEURS not found in {fdir} - skipping forgetting check", flush=True)

metrics_path = OUT / ("metrics_app_model.json" if args.final else f"metrics_{args.method}.json")
if args.fleurs_only:
    # Only add the FLEURS result to the metrics already produced by the training run.
    result = json.load(open(metrics_path, encoding="utf-8"))
    result["fleurs"] = fleurs
    train_info = result.get("training", {})
else:
    if args.eval_only:
        saved_info = OUT / f"training_{args.method}.json"
        train_info = json.load(open(saved_info, encoding="utf-8")) if saved_info.exists() else {"note": "tested from the saved model with --eval-only"}
    result = {"method": args.method, "model_id": MODEL_ID, "device": DEVICE, "train_sentences": len({r['text'] for r in train_recs}),
              "train_clips": len(train_recs), "heldout": heldout, "fleurs": fleurs, "training": train_info}
json.dump(result, open(metrics_path, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
print(json.dumps({k: v for k, v in result.items() if k != "training"} | {"training": {k: v for k, v in train_info.items() if k != "log_history"}},
                 ensure_ascii=False, indent=1), flush=True)
