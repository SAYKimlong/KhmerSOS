"""Make the result charts used in the final report.

Run from the KhmerSOS folder (after the held-out experiments):
    python finetune/experiments/make_report_figures.py
Reads  finetune/results/heldout/metrics_<method>.json  and  Data/sos_voice/*.jsonl
Writes finetune/results/report_figures/*.png
A method whose metrics file does not exist yet is drawn as an empty dashed bar marked "finishing soon".
"""
import json
from collections import Counter
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch

ROOT = Path(__file__).resolve().parents[2]
HELD = ROOT / "finetune" / "results" / "heldout"
OLD = ROOT / "finetune" / "results"
OUT = ROOT / "finetune" / "results" / "report_figures"
OUT.mkdir(parents=True, exist_ok=True)

# Validated categorical palette (fixed order), text inks and surface
BLUE, ORANGE, AQUA, YELLOW, VIOLET = "#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#6250d6"
INK, INK2, MUTED, GRID, SURFACE = "#0b0b0b", "#52514e", "#8a8984", "#e4e3df", "#fcfcfb"
plt.rcParams.update({
    "font.family": "DejaVu Sans", "font.size": 10, "axes.edgecolor": GRID, "axes.labelcolor": INK2,
    "xtick.color": INK2, "ytick.color": INK2, "axes.titlecolor": INK, "axes.titlesize": 11,
    "axes.titleweight": "bold", "figure.facecolor": SURFACE, "axes.facecolor": SURFACE,
    "savefig.facecolor": SURFACE, "axes.spines.top": False, "axes.spines.right": False,
})

METHODS = [("base", "Base\n(no training)", BLUE), ("lora", "LoRA", ORANGE),
           ("full", "Full\nfine-tune", AQUA), ("lora_replay", "LoRA +\nreplay fix", YELLOW)]


def load(m):
    p = HELD / f"metrics_{m}.json"
    return json.load(open(p, encoding="utf-8")) if p.exists() else None


def style_axis(ax, ylabel=None, ymax=None):
    ax.yaxis.grid(True, color=GRID, linewidth=0.8)
    ax.set_axisbelow(True)
    ax.spines["left"].set_visible(False)
    ax.tick_params(axis="y", length=0)
    if ylabel:
        ax.set_ylabel(ylabel)
    if ymax:
        ax.set_ylim(0, ymax)


def bar_panel(ax, values, title, ylabel, ymax, better):
    """values: list of (label, colour, value-or-None)."""
    x = range(len(values))
    for i, (lab, col, v) in enumerate(values):
        if v is None:
            ax.bar(i, ymax * 0.35, width=0.62, color="none", edgecolor=MUTED, linestyle="--", linewidth=1.2)
            ax.text(i, ymax * 0.175, "finishing\nsoon", ha="center", va="center", fontsize=8.5, color=INK2, style="italic")
        else:
            ax.bar(i, v, width=0.62, color=col, edgecolor=SURFACE, linewidth=2)
            ax.text(i, v + ymax * 0.015, f"{v:.1f}%", ha="center", va="bottom", fontsize=9, color=INK)
    ax.set_xticks(list(x), [v[0] for v in values], fontsize=8.5)
    ax.set_title(title, loc="left", pad=20)
    ax.text(0, 1.0, better, transform=ax.transAxes, fontsize=8.5, color=INK2, va="bottom")
    style_axis(ax, ylabel, ymax)


# ---------------------------------------------------------------- 1. pipeline diagram
def pipeline():
    fig, ax = plt.subplots(figsize=(11, 6.2))
    ax.set_xlim(0, 110); ax.set_ylim(0, 62); ax.axis("off")

    def box(x, y, w, h, title, lines, col):
        ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.4,rounding_size=1.2",
                                    facecolor=col + "1f", edgecolor=col, linewidth=1.6))
        ax.text(x + w / 2, y + h - 2.2, title, ha="center", va="top", fontsize=10, fontweight="bold", color=INK)
        ax.text(x + w / 2, y + h - 6.0, "\n".join(lines), ha="center", va="top", fontsize=8.3, color=INK2, linespacing=1.45)

    def arrow(x1, y1, x2, y2, label=None):
        ax.annotate("", xy=(x2, y2), xytext=(x1, y1), arrowprops=dict(arrowstyle="-|>", color=INK2, lw=1.4))
        if label:
            ax.text((x1 + x2) / 2, (y1 + y2) / 2 + 1.2, label, ha="center", fontsize=7.8, color=INK2, style="italic")

    # row 1: data
    box(1, 44, 24, 16, "1. Dataset", ["VoxPocket Khmer TTS", "75 sentences, 3,609 clips", "10 voices, many emotions"], BLUE)
    box(29, 44, 24, 16, "2. Augmentation", ["+ tuk-tuk engine noise", "1,362 noisy copies", "SNR 5-16 dB"], BLUE)
    box(57, 44, 24, 16, "3. Split by sentence", ["60 sentences -> training", "15 sentences -> testing", "(0 shared sentences)"], BLUE)
    box(85, 44, 24, 16, "Extra: FLEURS", ["general Khmer speech", "test: forgetting check", "train: replay fix"], MUTED)
    arrow(25.8, 52, 28.2, 52); arrow(53.8, 52, 56.2, 52)

    # row 2: preprocessing
    box(1, 22, 34, 18, "4a. Audio preprocessing", ["mono -> resample 16 kHz", "trim silence (keep 0.1 s)", "peak-normalise volume",
                                                     "log-Mel spectrogram 80 x 3000"], ORANGE)
    box(39, 22, 34, 18, "4b. Text preprocessing", ["Unicode NFC normalisation", "remove zero-width spaces",
                                                    "Whisper tokenizer (Khmer)", "pad labels with -100"], ORANGE)
    box(77, 22, 32, 18, "5. Model training", ["sengtha/whisper-base-khmer", "+ LoRA adapters (r=16)",
                                               "2.2M of 72.6M weights", "fp16 on RTX 3060"], AQUA)
    arrow(69, 43.5, 18, 40.6); arrow(69, 43.5, 56, 40.6)
    # audio and text preprocessing run side by side and both feed training
    ax.plot([18, 18, 81], [21.4, 19.9, 19.9], color=INK2, lw=1.4)
    arrow(81, 19.9, 81, 21.5); arrow(73.8, 31, 76.2, 31)

    # row 3: inference + app
    box(77, 1, 32, 17, "6. Speech-to-text", ["beam search (3 beams)", "max 96 tokens", "-> Khmer text"], AQUA)
    box(39, 1, 34, 17, "7. SOS keyword matcher", ["normalise + fold spellings", "blank out safe phrases",
                                                   "find keywords, pick most specific"], VIOLET)
    box(1, 1, 34, 17, "8. Emergency action", ["5-second cancel countdown", "call 117 police / 119 ambulance",
                                               "/ 118 fire + GPS location"], VIOLET)
    arrow(100, 21.4, 100, 18.6); arrow(76.2, 9.5, 73.8, 9.5, "text"); arrow(38.2, 9.5, 35.8, 9.5, "hotline")
    fig.savefig(OUT / "fig1_pipeline.png", dpi=200, bbox_inches="tight")
    plt.close(fig)


# ---------------------------------------------------------------- 2. dataset
def dataset():
    recs = [json.loads(l) for f in ("train", "val") for l in open(ROOT / "Data" / "sos_voice" / f"{f}.jsonl", encoding="utf-8")]
    sentences = Counter(r["category"] for r in {r["text"]: r for r in recs}.values())
    c = Counter((r["category"], r["has_tuktuk_noise"]) for r in recs)
    cats = sorted(sentences, key=lambda k: -(c[(k, False)] + c[(k, True)]))
    names = {"police": "Police (117)", "transit_sos": "Transit SOS (117)", "control": "Normal chat (no call)",
             "fire": "Fire (118)", "ambulance": "Ambulance (119)", "hospital": "Hospital (119)"}
    fig, ax = plt.subplots(figsize=(8.5, 4))
    y = list(range(len(cats)))[::-1]
    clean = [c[(k, False)] for k in cats]
    noisy = [c[(k, True)] for k in cats]
    ax.barh(y, clean, color=BLUE, edgecolor=SURFACE, linewidth=2, height=0.62, label="Clean audio")
    ax.barh(y, noisy, left=clean, color=ORANGE, edgecolor=SURFACE, linewidth=2, height=0.62, label="With tuk-tuk noise")
    for yi, k, a, b in zip(y, cats, clean, noisy):
        ax.text(a + b + 12, yi, f"{a + b} clips  ·  {sentences[k]} sentences", va="center", fontsize=8.8, color=INK)
    ax.set_yticks(y, [names[k] for k in cats])
    ax.set_xlim(0, 1250)
    ax.xaxis.grid(True, color=GRID); ax.set_axisbelow(True)
    ax.spines["bottom"].set_visible(False); ax.tick_params(axis="x", length=0)
    ax.set_xlabel("Number of clips")
    ax.set_title("Dataset: 3,609 clips of 75 sentences, unevenly spread across categories", loc="left")
    ax.legend(frameon=False, loc="lower right", fontsize=9)
    fig.savefig(OUT / "fig2_dataset.png", dpi=200, bbox_inches="tight")
    plt.close(fig)


# ---------------------------------------------------------------- 3. memorisation vs reality
def memorisation():
    old = json.load(open(OLD / "metrics_sengtha_whisper-base-khmer.json", encoding="utf-8"))
    b, l = load("base"), load("lora")
    groups = ["Old test set\n(same sentences as training)", "New test set\n(15 sentences never seen)"]
    base_v = [old["before_val"]["cer_overall"], b["heldout"]["cer"]]
    lora_v = [old["after_val"]["cer_overall"], l["heldout"]["cer"]]
    fig, ax = plt.subplots(figsize=(7.5, 4.2))
    w = 0.34
    for i in range(2):
        ax.bar(i - w / 2 - 0.01, base_v[i], w, color=BLUE, edgecolor=SURFACE, linewidth=2, label="Base model" if i == 0 else None)
        ax.bar(i + w / 2 + 0.01, lora_v[i], w, color=ORANGE, edgecolor=SURFACE, linewidth=2, label="Fine-tuned (LoRA)" if i == 0 else None)
        ax.text(i - w / 2 - 0.01, base_v[i] + 0.4, f"{base_v[i]:.1f}%", ha="center", fontsize=9.5, color=INK)
        ax.text(i + w / 2 + 0.01, lora_v[i] + 0.4, f"{lora_v[i]:.1f}%", ha="center", fontsize=9.5, color=INK)
    ax.annotate("looks perfect,\nbut it is memorising", xy=(0 + w / 2, 1.2), xytext=(0.42, 9.5), fontsize=8.8, color=INK2,
                arrowprops=dict(arrowstyle="->", color=INK2), ha="center")
    ax.set_xticks([0, 1], groups)
    style_axis(ax, "Character error rate (CER)", 22)
    ax.set_title("Same model, two test sets: memorisation vs. real performance", loc="left", pad=20)
    ax.text(0, 1.0, "Lower is better", transform=ax.transAxes, fontsize=8.5, color=INK2, va="bottom")
    ax.legend(frameon=False, loc="upper center", ncol=2)
    fig.savefig(OUT / "fig3_memorisation_vs_real.png", dpi=200, bbox_inches="tight")
    plt.close(fig)


# ---------------------------------------------------------------- 4. main comparison
def comparison():
    data = {m: load(m) for m, _, _ in METHODS}
    get = lambda m, f: (f(data[m]) if data[m] is not None else None)
    panels = [
        ("Emergency speech: CER on\n15 unseen sentences", "Lower is better", 22,
         lambda d: d["heldout"]["cer"]),
        ("App picks the right hotline\n(714 test clips)", "Higher is better", 100,
         lambda d: d["app"]["correct_hotline_pct"] if d.get("app") else None),
        ("General Khmer: CER on FLEURS\n(forgetting check)", "Lower is better", 65,
         lambda d: d["fleurs"]["cer_no_spaces"] if d.get("fleurs") else None),
    ]
    fig, axes = plt.subplots(1, 3, figsize=(13, 4.6))
    for ax, (title, better, ymax, f) in zip(axes, panels):
        bar_panel(ax, [(lab, col, get(m, f)) for m, lab, col in METHODS], title, None, ymax, better)
    fig.suptitle("Base vs. LoRA vs. full fine-tuning vs. LoRA + replay fix (all trained on the same 60 emergency sentences)", x=0.01, ha="left",
                 fontsize=12, fontweight="bold", color=INK)
    fig.tight_layout(rect=(0, 0, 1, 0.95))
    fig.savefig(OUT / "fig4_model_comparison.png", dpi=200, bbox_inches="tight")
    plt.close(fig)


# ---------------------------------------------------------------- 5. CER by category
def by_category():
    shown = [(m, lab.replace("\n", " "), col) for m, lab, col in METHODS if load(m)]
    cats = ["police", "transit_sos", "fire", "ambulance", "hospital", "control"]
    names = ["Police", "Transit SOS", "Fire", "Ambulance", "Hospital", "Normal chat"]
    fig, ax = plt.subplots(figsize=(10, 4.2))
    w = 0.8 / len(shown)
    for j, (m, lab, col) in enumerate(shown):
        d = load(m)
        vals = [d["heldout"]["cer_by_category"][c] for c in cats]
        xs = [i + (j - (len(shown) - 1) / 2) * (w + 0.01) for i in range(len(cats))]
        ax.bar(xs, vals, w, color=col, edgecolor=SURFACE, linewidth=2, label=lab)
        for x, v in zip(xs, vals):
            ax.text(x, v + 0.3, f"{v:.0f}", ha="center", fontsize=7, color=INK2)
    ax.set_xticks(range(len(cats)), names)
    style_axis(ax, "CER on unseen sentences (%)", 28)
    ax.set_title("Error rate by category on unseen sentences", loc="left", pad=20)
    ax.text(0, 1.0, "Lower is better", transform=ax.transAxes, fontsize=8.5, color=INK2, va="bottom")
    ax.legend(frameon=False, ncol=4, loc="upper right", fontsize=8.5)
    fig.savefig(OUT / "fig5_cer_by_category.png", dpi=200, bbox_inches="tight")
    plt.close(fig)


# ---------------------------------------------------------------- 6. keyword matcher before/after
def matcher():
    # Measured with finetune/experiments/eval_app_matcher.ts on val.jsonl transcripts (old matcher vs new matcher)
    labels = ["Normal chat that\ntriggered an alarm", "Emergency sent to\nthe wrong hotline", "Emergency missed"]
    before, after = [60.0, 23.0, 8.0], [0.0, 0.0, 1.3]
    fig, ax = plt.subplots(figsize=(8, 4))
    w = 0.34
    for i in range(3):
        ax.bar(i - w / 2 - 0.01, before[i], w, color=MUTED, edgecolor=SURFACE, linewidth=2, label="Original matcher" if i == 0 else None)
        ax.bar(i + w / 2 + 0.01, after[i], w, color=VIOLET, edgecolor=SURFACE, linewidth=2, label="Improved matcher" if i == 0 else None)
        ax.text(i - w / 2 - 0.01, before[i] + 1, f"{before[i]:.0f}%", ha="center", fontsize=9.5, color=INK)
        ax.text(i + w / 2 + 0.01, after[i] + 1, f"{after[i]:g}%", ha="center", fontsize=9.5, color=INK)
    ax.set_xticks(range(3), labels)
    style_axis(ax, "Share of test sentences", 70)
    ax.set_title("Keyword matcher: before vs. after the fix", loc="left", pad=20)
    ax.text(0, 1.0, "Lower is better · on correct transcripts", transform=ax.transAxes, fontsize=8.5, color=INK2, va="bottom")
    ax.legend(frameon=False, loc="upper right")
    fig.savefig(OUT / "fig6_matcher_before_after.png", dpi=200, bbox_inches="tight")
    plt.close(fig)


for fn in (pipeline, dataset, memorisation, comparison, by_category, matcher):
    fn()
    print("ok", fn.__name__)
print("saved to", OUT)
