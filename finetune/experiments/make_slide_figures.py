"""Extra figures for the slides/report: Sengtha vs Seanghay (both LoRA + replay) and a redesigned pipeline.

Run from the KhmerSOS folder:  python finetune/experiments/make_slide_figures.py
Reads finetune/results/heldout*/ ; writes finetune/results/report_figures/fig7_*.png and fig1_pipeline_v2.png
"""
import json
from pathlib import Path

import jiwer
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, Circle

ROOT = Path(__file__).resolve().parents[2]
RES = ROOT / "finetune" / "results"
OUT = RES / "report_figures"
INK, INK2, GRID, SURFACE = "#0b0b0b", "#52514e", "#e4e3df", "#ffffff"
EMERALD, SLATE, RED, BLUE, ORANGE, YELLOW = "#059669", "#334155", "#dc2626", "#2a78d6", "#eb6834", "#eda100"
plt.rcParams.update({"font.family": "DejaVu Sans", "axes.edgecolor": GRID, "xtick.color": INK2, "ytick.color": INK2,
                     "figure.facecolor": SURFACE, "axes.facecolor": SURFACE, "savefig.facecolor": SURFACE,
                     "axes.spines.top": False, "axes.spines.right": False})


def held_scores(folder, method):
    """CER / exact from the metrics file, or from the predictions file if the run has not written metrics yet."""
    m = RES / folder / f"metrics_{method}.json"
    if m.exists():
        h = json.load(open(m, encoding="utf-8"))["heldout"]
        return h["cer"], h["exact_match_pct"]
    rows = [json.loads(l) for l in open(RES / folder / f"predictions_{method}.jsonl", encoding="utf-8")]
    cer = 100 * jiwer.cer([r["reference"] for r in rows], [r["text"] for r in rows])
    exact = 100 * sum(r["reference"] == r["text"] for r in rows) / len(rows)
    return round(cer, 2), round(exact, 2)


def comparison():
    s_cer, s_ex = held_scores("heldout", "lora_replay")
    g_cer, g_ex = held_scores("heldout_seanghay", "lora_replay")
    fig, axes = plt.subplots(1, 2, figsize=(11, 4.6))
    models = ["Sengtha\nwhisper-base-khmer\n72.6M weights", "Seanghay\nwhisper-small-khmer-v2\n248M weights"]
    for ax, vals, title, better, ymax in [
        (axes[0], [s_cer, g_cer], "Character error rate on 15 unseen sentences", "Lower is better", 18),
        (axes[1], [s_ex, g_ex], "Sentences transcribed perfectly", "Higher is better", 30)]:
        bars = ax.bar([0, 1], vals, width=0.55, color=[EMERALD, "#94a3b8"], edgecolor=SURFACE, linewidth=2)
        for b, v in zip(bars, vals):
            ax.text(b.get_x() + b.get_width() / 2, v + ymax * 0.02, f"{v:.1f}%", ha="center", fontsize=15, fontweight="bold", color=INK)
        ax.set_xticks([0, 1], models, fontsize=10)
        ax.set_ylim(0, ymax)
        ax.yaxis.grid(True, color=GRID); ax.set_axisbelow(True); ax.spines["left"].set_visible(False); ax.tick_params(axis="y", length=0)
        ax.set_title(title, loc="left", fontsize=12, fontweight="bold", color=INK, pad=22)
        ax.text(0, 1.02, better, transform=ax.transAxes, fontsize=9, color=INK2)
    fig.suptitle("Bigger is not always better: same training (LoRA + replay), same test", x=0.01, ha="left",
                 fontsize=14, fontweight="bold", color=INK)
    fig.tight_layout(rect=(0, 0, 1, 0.93))
    fig.savefig(OUT / "fig7_sengtha_vs_seanghay.png", dpi=200, bbox_inches="tight")
    plt.close(fig)
    return s_cer, s_ex, g_cer, g_ex


def pipeline():
    fig, ax = plt.subplots(figsize=(13, 6.2))
    ax.set_xlim(0, 130); ax.set_ylim(0, 62); ax.axis("off")

    def lane(y, h, label, col):
        ax.add_patch(FancyBboxPatch((0.5, y), 129, h, boxstyle="round,pad=0,rounding_size=2", facecolor=col + "10", edgecolor=col + "55", linewidth=1.2))
        ax.text(2.5, y + h - 2.2, label, fontsize=11, fontweight="bold", color=col, va="top")

    def step(x, y, n, title, lines, col, w=22.5):
        ax.add_patch(FancyBboxPatch((x, y), w, 17, boxstyle="round,pad=0.3,rounding_size=1.5", facecolor="white", edgecolor=col, linewidth=1.6))
        ax.add_patch(Circle((x + 2.8, y + 14.2), 2.0, color=col))
        ax.text(x + 2.8, y + 14.2, str(n), ha="center", va="center", color="white", fontsize=10, fontweight="bold")
        ax.text(x + 5.6, y + 14.2, title, va="center", fontsize=10.5, fontweight="bold", color=INK)
        ax.text(x + 1.6, y + 10.6, "\n".join(lines), va="top", fontsize=8.6, color=INK2, linespacing=1.5)

    def arrow(x1, y1, x2, y2):
        ax.annotate("", xy=(x2, y2), xytext=(x1, y1), arrowprops=dict(arrowstyle="-|>", color=SLATE, lw=1.6))

    lane(33, 28, "TRAINING  (offline, once)", BLUE)
    xs = [3, 28.5, 54, 79.5, 105]
    step(xs[0], 36, 1, "Dataset", ["VoxPocket Khmer TTS", "75 sentences, 3,609 clips", "+ tuk-tuk noise (1,362)"], BLUE)
    step(xs[1], 36, 2, "Split data", ["60 sentences: training", "15 sentences: hidden test", "0 sentences shared"], BLUE)
    step(xs[2], 36, 3, "Audio prep", ["mono, 16 kHz", "trim silence, normalise", "log-Mel 80 x 3000"], BLUE)
    step(xs[3], 36, 4, "Text prep", ["Unicode NFC", "remove zero-width spaces", "Whisper tokenizer (km)"], BLUE)
    step(xs[4], 36, 5, "LoRA + replay", ["Sengtha Whisper-base", "+ 1,000 FLEURS clips", "2.2M of 72.6M weights"], BLUE)
    for a, b in zip(xs, xs[1:]):
        arrow(a + 23.2, 44.5, b - 0.4, 44.5)

    lane(1, 28, "IN THE APP  (live, every phrase)", EMERALD)
    ys = 4
    step(xs[0], ys, 6, "Microphone", ["browser listens", "voice detection finds", "start + end of a phrase"], EMERALD)
    step(xs[1], ys, 7, "Model server", ["same preprocessing", "fine-tuned Whisper", "beam search, loop stopper"], EMERALD)
    step(xs[2], ys, 8, "Khmer text", ["e.g. \"he has a knife,", "call the police!\"", "(in Khmer)"], EMERALD)
    step(xs[3], ys, 9, "SOS matcher", ["remove safe phrases", "find emergency keywords", "pick the hotline"], EMERALD)
    step(xs[4], ys, 10, "Alert", ["5-second cancel", "call 117 / 119 / 118", "+ GPS location"], RED)
    for a, b in zip(xs, xs[1:]):
        arrow(a + 23.2, 12.5, b - 0.4, 12.5)
    arrow(116, 35.7, 45, 21.4)   # trained model -> model server
    ax.text(98, 25.5, "trained model (8.7 MB adapter)", fontsize=8.6, color=SLATE, style="italic", ha="center")
    fig.savefig(OUT / "fig1_pipeline_v2.png", dpi=200, bbox_inches="tight")
    plt.close(fig)


if __name__ == "__main__":
    print("scores (sengtha cer, exact, seanghay cer, exact):", comparison())
    pipeline()
    print("saved to", OUT)
