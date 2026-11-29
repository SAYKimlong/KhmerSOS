"""KhmerSOS speech-to-text server: runs our fine-tuned Whisper model (LoRA + replay) for the web app.

Start it (from the KhmerSOS folder), then start the app with `npm run dev` in a second terminal:
    python server/asr_server.py
The app sends each spoken phrase here and gets Khmer text back.

Endpoints (port 8765):
    GET  /health      -> {"ok": true, "model": ..., "device": ...}
    POST /transcribe  body = raw 16 kHz mono float32 samples (little-endian)  -> {"text": ..., "ms": ...}

Options: --port 8765   --adapter finetune/app_model   --base sengtha/whisper-base-khmer
"""
import argparse
import json
import re
import threading
import time
import unicodedata
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import numpy as np
import torch
from peft import PeftModel
from transformers import StoppingCriteria, StoppingCriteriaList, WhisperForConditionalGeneration, WhisperProcessor

ROOT = Path(__file__).resolve().parents[1]
ap = argparse.ArgumentParser()
ap.add_argument("--port", type=int, default=8765)
ap.add_argument("--base", default="sengtha/whisper-base-khmer")
ap.add_argument("--adapter", default=str(ROOT / "finetune" / "app_model"),
                help="LoRA adapter folder; use --adapter none to run the base model without fine-tuning")
args = ap.parse_args()

DEVICE = "cuda" if torch.cuda.is_available() else ("mps" if torch.backends.mps.is_available() else "cpu")
DTYPE = torch.float16 if DEVICE == "cuda" else torch.float32

if args.adapter.lower() != "none" and not (Path(args.adapter) / "adapter_config.json").exists():
    raise SystemExit(f"No trained model found in {args.adapter}\n"
                     "Pull the latest code (the adapter is in git) or train it with:\n"
                     "  python finetune/experiments/run_heldout_experiment.py --method lora_replay --final --epochs 2")

print(f"Loading {args.base} + adapter {args.adapter} on {DEVICE} ...", flush=True)
# Language/task are set on the tokenizer afterwards: passing them to from_pretrained breaks on some transformers versions
processor = WhisperProcessor.from_pretrained(args.base)
processor.tokenizer.set_prefix_tokens(language="km", task="transcribe")
model = WhisperForConditionalGeneration.from_pretrained(args.base)
if args.adapter.lower() != "none":
    # Merge the LoRA weights into the model once, so every request runs at full speed.
    model = PeftModel.from_pretrained(model, args.adapter).merge_and_unload()
forced = processor.get_decoder_prompt_ids(language="km", task="transcribe")
for cfg in (model.config, model.generation_config):
    cfg.forced_decoder_ids = forced
    cfg.suppress_tokens = []
model = model.to(DEVICE, dtype=DTYPE).eval()
LOCK = threading.Lock()   # one transcription at a time on the GPU


def preprocess(wav: np.ndarray) -> np.ndarray:
    """Same steps as training: trim silence (keep 0.1 s) and peak-normalise to 0.9."""
    peak = float(np.max(np.abs(wav))) if len(wav) else 0.0
    if peak > 1e-4:
        active = np.where(np.abs(wav) > peak * 0.015)[0]
        if len(active):
            wav = wav[max(0, active[0] - 1600):active[-1] + 1600]
        wav = wav / (np.max(np.abs(wav)) + 1e-8) * 0.90
    return wav


class StopOnLoop(StoppingCriteria):
    """Stop a sequence once its last tokens repeat the same short pattern 3 times (e.g. "សុំសុំសុំ...").
    Whisper sometimes loops on unclear real-world audio. We cannot use no_repeat_ngram_size or
    repetition_penalty: Khmer is split into byte pieces that repeat naturally, and those settings corrupt it."""

    def __call__(self, input_ids, scores, **kwargs):
        done = torch.zeros(input_ids.shape[0], dtype=torch.bool, device=input_ids.device)
        for row, seq in enumerate(input_ids.tolist()):
            for p in range(1, 13):
                # Khmer letters share byte pieces, so short patterns repeat naturally (e.g. "១១៩").
                # Only call it a loop when the repeated stretch is long: >= 3 repeats AND >= 15 tokens.
                reps = max(3, -(-15 // p))
                if len(seq) >= reps * p + 4 and all(seq[-p:] == seq[-(k + 1) * p:-k * p] for k in range(1, reps)):
                    done[row] = True
                    break
        return done


def clean(text: str) -> str:
    text = unicodedata.normalize("NFC", text).replace("​", "").replace("�", "")
    # Collapse anything the loop stopper let through: "ឈប់ឈប់ឈប់" -> "ឈប់"
    text = re.sub(r"(.{1,20}?)(?:\s*\1){2,}", r"\1", text)
    return re.sub(r"\s+", " ", text).strip()


@torch.no_grad()
def transcribe(wav: np.ndarray) -> str:
    feats = processor.feature_extractor(preprocess(wav), sampling_rate=16000, return_tensors="pt").input_features
    with LOCK:
        ids = model.generate(feats.to(DEVICE, dtype=DTYPE), num_beams=3, max_new_tokens=128,
                             stopping_criteria=StoppingCriteriaList([StopOnLoop()]))
    return clean(processor.tokenizer.decode(ids[0], skip_special_tokens=True))


# Warm-up so the first real request is fast
transcribe(np.zeros(16000, dtype=np.float32))


class Handler(BaseHTTPRequestHandler):
    def _send(self, code: int, payload: dict):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self._send(204, {})

    def do_GET(self):
        if self.path.rstrip("/") in ("/health", ""):
            self._send(200, {"ok": True, "model": args.base, "adapter": Path(args.adapter).name, "device": DEVICE})
        else:
            self._send(404, {"error": "not found"})

    def do_POST(self):
        if self.path.rstrip("/") != "/transcribe":
            return self._send(404, {"error": "not found"})
        n = int(self.headers.get("Content-Length", 0))
        if n == 0 or n % 4 or n > 16000 * 4 * 30:        # 1 sample = 4 bytes; max 30 s (Whisper's limit)
            return self._send(400, {"error": "send 16 kHz mono float32 audio, up to 30 s"})
        wav = np.frombuffer(self.rfile.read(n), dtype="<f4").astype(np.float32)
        t0 = time.time()
        text = transcribe(wav)
        ms = round(1000 * (time.time() - t0))
        print(f"[{len(wav) / 16000:.1f}s audio, {ms} ms] {text}", flush=True)
        self._send(200, {"text": text, "ms": ms})

    def log_message(self, *a):   # keep the console quiet; transcripts are printed above
        pass


print(f"KhmerSOS speech server ready on http://127.0.0.1:{args.port}  (device: {DEVICE})", flush=True)
ThreadingHTTPServer(("127.0.0.1", args.port), Handler).serve_forever()
