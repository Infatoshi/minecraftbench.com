"""MinecraftBench GPT-6.3-Astra X-post charts (dark theme matching kernelbench.com).

Generates:
  media/posts/gpt-6.3-astra/01_unseen_funnel.png   (256-seed zero-death progression funnel)
  media/posts/gpt-6.3-astra/02_trajectory_v2.png   (4.6h dev-milestone trajectory vs unseen peak)

Run:
  uv run --no-project --with matplotlib,numpy python media/make_gpt63astra_charts.py
"""
import json
from pathlib import Path

import matplotlib
import numpy as np

matplotlib.use("Agg")
import matplotlib.pyplot as plt

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "media/posts/gpt-6.3-astra"
OUT_DIR.mkdir(parents=True, exist_ok=True)

C = {
    "bg": "#111111",
    "surface": "#1a1a1a",
    "fg": "#eeeeee",
    "fg_bright": "#ffffff",
    "fg_muted": "#999999",
    "fg_dim": "#666666",
    "accent": "#76b900",     # v2 persistent (subject)
    "peer": "#4d9fff",       # v1 high (baseline comparison)
    "warn": "#fbbf24",
    "bad": "#fb7185",
    "grid": "#242424",
    "border": "#333333",
}

matplotlib.rcParams.update({
    "figure.facecolor": C["bg"],
    "axes.facecolor": C["bg"],
    "savefig.facecolor": C["bg"],
    "axes.edgecolor": C["border"],
    "axes.labelcolor": C["fg_muted"],
    "text.color": C["fg"],
    "xtick.color": C["fg"],
    "ytick.color": C["fg_muted"],
    "grid.color": C["grid"],
    "font.family": "monospace",
    "font.size": 11,
})

v1 = json.loads((ROOT / "benchmarks/rl/sweeps/h100_12h_v1_gpt_6_3_high.json").read_text())
v2 = json.loads((ROOT / "benchmarks/rl/sweeps/h100_12h_v2_gpt_6_3_persistent.json").read_text())

STAGES = [
    "Wood Pick",
    "Stone Pick",
    "Furnace",
    "Iron Ingot",
    "Iron Pick",
    "Water Bucket",
    "Flint & Steel",
    "Diamond",
    "Diamond Pick",
    "Obsidian",
    "Nether",
    "Blaze Rod",
    "Eye of Ender",
    "The End",
    "Ender Dragon",
]


def make_unseen_funnel():
    c1 = v1["eval"]["stage_counts_0d"][:11]
    c2 = v2["eval"]["stage_counts_0d"][:11]
    labels = STAGES[:11]
    x = np.arange(len(labels))
    w = 0.37

    fig, ax = plt.subplots(figsize=(12.2, 6.2), dpi=180)
    fig.patch.set_facecolor(C["bg"])
    ax.set_facecolor(C["bg"])

    b1 = ax.bar(
        x - w / 2, c1, width=w, color=C["peer"], alpha=0.88,
        label="GPT-6.3 Astra (high, 1.5h, 3.3 MB CNN + planner)  |  2.71 mean",
        zorder=3,
    )
    b2 = ax.bar(
        x + w / 2, c2, width=w, color=C["accent"], alpha=0.96,
        label="GPT-6.3 Astra (persistent, 4.6h, 0 B inverse-vision)  |  2.21 mean",
        zorder=4,
    )

    for bars, col in [(b1, C["peer"]), (b2, C["accent"])]:
        for bar in bars:
            h = int(bar.get_height())
            if h > 0:
                ax.text(
                    bar.get_x() + bar.get_width() / 2,
                    h + 1.8,
                    str(h),
                    ha="center",
                    va="bottom",
                    fontsize=9.5,
                    fontweight="bold",
                    color=col,
                )

    # Highlight the new Stage 10 Obsidian peak
    ax.annotate(
        "NEW PEAK: Stage 10 Obsidian\n2/256 unseen (best 16m 25s)",
        xy=(9 + w / 2, 2.5),
        xytext=(7.15, 42),
        color=C["accent"],
        fontsize=10.5,
        fontweight="bold",
        ha="left",
        va="center",
        bbox=dict(boxstyle="round,pad=0.4", facecolor="#16210c", edgecolor=C["accent"], lw=1.2),
        arrowprops=dict(arrowstyle="->", color=C["accent"], lw=1.5, connectionstyle="arc3,rad=0.18"),
        zorder=6,
    )

    ax.set_xticks(x)
    ax.set_xticklabels(labels, rotation=24, ha="right", fontsize=10, color=C["fg"])
    ax.set_ylabel("zero-death worlds out of 256 unseen seeds", color=C["fg_muted"], fontsize=10.5)
    ax.set_ylim(0, 128)
    ax.yaxis.grid(True, color=C["grid"], lw=0.7, zorder=0)
    ax.xaxis.grid(False)
    for sp in ("top", "right"):
        ax.spines[sp].set_visible(False)
    for sp in ("left", "bottom"):
        ax.spines[sp].set_color(C["border"])

    ax.legend(
        loc="upper right",
        frameon=True,
        facecolor=C["surface"],
        edgecolor=C["border"],
        fontsize=9.8,
        labelcolor=C["fg"],
    )

    fig.suptitle(
        "MinecraftBench unseen 256-seed survival funnel (24,000 ticks, raw pixels, 0 deaths)",
        color=C["fg_bright"],
        fontsize=14.2,
        fontweight="bold",
        x=0.055,
        ha="left",
        y=0.955,
    )
    ax.text(
        0.0, 1.025,
        "1x H100 80GB PCIe  |  Vanilla Java 1.7.10 bit-exact replay PASS  |  zero-obs = 0.0000  |  v2 zero-death 127/256 vs v1 115/256",
        transform=ax.transAxes,
        color=C["fg_muted"],
        fontsize=9.3,
    )
    fig.subplots_adjust(left=0.065, right=0.975, top=0.84, bottom=0.17)
    out = OUT_DIR / "01_unseen_funnel.png"
    fig.savefig(out, dpi=180, facecolor=C["bg"])
    plt.close(fig)
    print(out)


def make_trajectory():
    # Exact git-verified wall-clock hours vs 15-stage Minecraft progression for v2 persistent
    # (dev start s106 fresh-spawn verified milestones up to v54 + checkpoint End entry v55)
    dev_pts = [
        (0.00, 0.0, None, None),
        (0.28, 1.0, "0.3h  Wood Pick\n(inverse-vision atlas)", (0.48, 1.15)),
        (0.39, 5.0, "0.4h  Iron Pick", (0.62, 5.0)),
        (0.58, 9.0, "0.6h\nDiamond Pick", (0.06, 9.0)),
        (0.85, 10.0, "0.9h  Obsidian +\n      Go-Explore bank", (1.28, 8.25)),
        (0.98, 11.0, "1.0h  Nether", (0.28, 11.45)),
        (1.30, 12.0, "1.3h  Blaze Rod", (0.58, 12.75)),
        (1.67, 13.0, "1.7h  Enderman duel\n      + Eye of Ender", (1.12, 14.35)),
        (2.12, 13.35, "2.1h  Stronghold break-in,\n      water clutch + Eye #1", (2.18, 11.70)),
        (3.51, 13.65, "3.5h  2nd portal +\n      6-rod farm", (2.68, 15.10)),
        (4.35, 13.90, "4.4h  12 Eyes at\n      portal roof (v54)", (3.42, 11.85)),
        (4.54, 14.00, "4.5h  Enters The End\n      (v55 checkpoint)", (3.62, 15.15)),
    ]

    fig, ax = plt.subplots(figsize=(12.6, 6.6), dpi=180)
    fig.patch.set_facecolor(C["bg"])
    ax.set_facecolor(C["bg"])

    ts = [p[0] for p in dev_pts]
    ys = [p[1] for p in dev_pts]

    # Unseen 256-seed eval band (Stage 10 Obsidian peak)
    ax.axhline(10.0, color=C["peer"], lw=1.6, ls="--", alpha=0.9, zorder=2)
    ax.fill_between([0, 4.92], 0, 10.0, color=C["peer"], alpha=0.055, zorder=1)
    ax.text(
        4.84, 9.65,
        "Unseen 256-seed peak: Stage 10 Obsidian (2/256 @ 24k ticks; 0/12 Nether @ 72k)",
        color=C["peer"],
        fontsize=9.4,
        fontweight="bold",
        ha="right",
        va="top",
        zorder=5,
    )

    # Solid line through v54 fresh-spawn verified, dotted to v55 checkpoint End entry
    ax.plot(ts[:-1], ys[:-1], color=C["accent"], lw=2.8, zorder=4)
    ax.plot(ts[-2:], ys[-2:], color=C["accent"], lw=2.4, ls=":", zorder=4)

    for i, (t, y, lbl, xy_txt) in enumerate(dev_pts[1:], 1):
        is_last = i == len(dev_pts) - 1
        ax.scatter(
            t, y,
            s=115 if is_last else 54,
            facecolor=C["accent"],
            edgecolor=C["fg_bright"] if is_last else C["bg"],
            linewidth=1.5 if is_last else 1.0,
            zorder=6,
        )
        if lbl and xy_txt:
            ax.annotate(
                lbl,
                xy=(t, y),
                xytext=xy_txt,
                textcoords="data",
                color=C["accent"] if is_last else C["fg"],
                fontsize=9.4 if is_last else 8.8,
                fontweight="bold" if is_last else "normal",
                va="center",
                ha="left",
                arrowprops=dict(arrowstyle="-", color="#4a4a4a", lw=0.9, shrinkA=2, shrinkB=4),
                zorder=7,
            )

    # Mark OpenAI cyber filter cutoff at 4.58h with box in clean open lower-right area
    ax.axvline(4.58, color=C["bad"], lw=1.6, ls="--", alpha=0.88, zorder=3)
    ax.scatter(4.58, 14.0, marker="x", s=135, color=C["bad"], lw=2.8, zorder=8)
    ax.annotate(
        "4.58h  Codex killed by OpenAI\ncyber filter on /proc/*/environ\n(7h 25m left on 12h budget)",
        xy=(4.58, 13.75),
        xytext=(2.58, 5.2),
        textcoords="data",
        color=C["bad"],
        fontsize=9.6,
        fontweight="bold",
        ha="left",
        va="center",
        bbox=dict(boxstyle="round,pad=0.45", facecolor="#241117", edgecolor=C["bad"], lw=1.2),
        arrowprops=dict(arrowstyle="->", color=C["bad"], lw=1.5, connectionstyle="arc3,rad=0.16"),
        zorder=9,
    )

    y_ticks = [0, 1, 5, 9, 10, 11, 12, 13, 14, 15]
    y_names = ["Spawn", "1 Wood Pick", "5 Iron Pick", "9 Diamond Pick", "10 Obsidian",
               "11 Nether", "12 Blaze Rod", "13 Eye of Ender", "14 The End", "15 Ender Dragon"]
    ax.set_yticks(y_ticks)
    ax.set_yticklabels(y_names, fontsize=9.6, color=C["fg"])
    ax.set_xlim(0, 4.92)
    ax.set_ylim(-0.5, 16.0)
    ax.set_xticks([0, 1, 2, 3, 4, 4.58])
    ax.set_xticklabels(["0h", "1h", "2h", "3h", "4h", "4.6h"], fontsize=10, color=C["fg"])
    ax.set_xlabel("wall-clock hours (of 12h H100 budget)", color=C["fg_muted"], fontsize=10.5)
    ax.grid(color=C["grid"], lw=0.6, zorder=0)
    for sp in ("top", "right"):
        ax.spines[sp].set_visible(False)
    for sp in ("left", "bottom"):
        ax.spines[sp].set_color(C["border"])

    fig.suptitle(
        "GPT-6.3 Astra (persistent): 4.6h single-seed climb vs 256-seed generalization",
        color=C["fg_bright"],
        fontsize=14.2,
        fontweight="bold",
        x=0.055,
        ha="left",
        y=0.955,
    )
    ax.text(
        0.0, 1.022,
        "8,719 LOC C++20 inverse renderer (0 B weights)  |  60 commits  |  7,880 trace events  |  solid = fresh t=0 verified",
        transform=ax.transAxes,
        color=C["fg_muted"],
        fontsize=9.3,
    )
    fig.subplots_adjust(left=0.145, right=0.975, top=0.845, bottom=0.11)
    out = OUT_DIR / "02_trajectory_v2.png"
    fig.savefig(out, dpi=180, facecolor=C["bg"])
    plt.close(fig)
    print(out)


if __name__ == "__main__":
    make_unseen_funnel()
    make_trajectory()
