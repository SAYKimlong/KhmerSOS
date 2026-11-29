"""Download the Khmer part of Google FLEURS (general Khmer speech) for the forgetting check and the replay fix.

Run from the KhmerSOS folder:   python finetune/experiments/download_fleurs.py
Only the test part (enough for base / lora / full):   python finetune/experiments/download_fleurs.py --only test
Saves to ../external/fleurs_km/  (outside the repo):  test.tsv + test/*.wav  and  train.tsv + train/*.wav
Size: about 0.6 GB (test) + 1.7 GB (train). Safe to re-run; finished parts are skipped.
"""
import argparse
import shutil
import tarfile
import time
from pathlib import Path

from huggingface_hub import hf_hub_download

DEST = Path(__file__).resolve().parents[2].parent / "external" / "fleurs_km"
DEST.mkdir(parents=True, exist_ok=True)

ap = argparse.ArgumentParser()
ap.add_argument("--only", choices=["test", "train"], help="download one part only (train is needed only for lora_replay)")
args = ap.parse_args()

for split in [args.only] if args.only else ["test", "train"]:
    out = DEST / split
    if (DEST / f"{split}.tsv").exists() and out.exists() and any(out.glob("*.wav")):
        print(f"{split}: already downloaded")
        continue
    for fn in (f"data/km_kh/{split}.tsv", f"data/km_kh/audio/{split}.tar.gz"):
        for attempt in range(30):          # the download sometimes stalls; retry until it completes
            try:
                hf_hub_download("google/fleurs", fn, repo_type="dataset", local_dir=str(DEST))
                break
            except Exception as e:
                print(f"retry {attempt + 1}: {fn} ({type(e).__name__})")
                time.sleep(10)
        else:
            raise SystemExit(f"download failed: {fn}")
    shutil.copy(DEST / f"data/km_kh/{split}.tsv", DEST / f"{split}.tsv")
    out.mkdir(exist_ok=True)
    with tarfile.open(DEST / f"data/km_kh/audio/{split}.tar.gz") as t:
        for m in t.getmembers():
            if m.isfile() and m.name.endswith(".wav"):
                m.name = Path(m.name).name          # flatten folders inside the archive
                t.extract(m, out)
    print(f"{split}: {len(list(out.glob('*.wav')))} clips in {out}")
