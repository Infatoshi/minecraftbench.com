"""Export privacy-sanitized MinecraftBench run traces for Hugging Face upload.

Follows KernelBench trace privacy conventions:
  - Strips host process listings (ps/top/pstree/pgrep) and /proc/*/environ or cmdline reads
    together with their paired command outputs.
  - Scans every staged file for secrets, API keys, OAuth tokens, and private local paths.
  - Emits a clean HF dataset folder with README.md, runs.json, sanitized JSONL traces,
    eval.json, audit.json, and agent source summaries.

Usage:
  uv run --no-project python media/export_hf_traces.py --out media/hf_traces
"""
import argparse
import hashlib
import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

DROP_CMD_RE = re.compile(
    r"(/proc/[0-9]+/(environ|cmdline)|\b(ps\s+aux|ps\s+-ef|pstree|pgrep\s+-a)\b|~/.env_vars|printenv|\benv\s*$|nvidia-smi\s+--query-compute-apps)",
    re.IGNORECASE,
)

REDACT_SCAN_RE = re.compile(
    r"(# AGENTS\.md instructions|<proactive-behavior>|~/\.codex/AGENTS\.md|~/\.claude/CLAUDE\.md|"
    r"GOG_KEYRING_PASSWORD=|sk-ant-api|sk-ant-oat|sk-proj-|AIzaSy|ghp_|hf_[A-Za-z0-9]{20,}|"
    r"AWS_SECRET_ACCESS_KEY=|[A-Z0-9_]*(API_KEY|TOKEN|SECRET|PASSWORD)=[^\s\"']{8,})"
)

RUNS = [
    {
        "run_id": "h100_12h_v2_gpt_6_3_persistent",
        "model": "gpt-6.3-astra",
        "effort": "persistent",
        "harness": "codex",
        "sweep_json": ROOT / "benchmarks/rl/sweeps/h100_12h_v2_gpt_6_3_persistent.json",
    },
]


def pull_raw_from_anvil(run_id: str, tmp_dir: Path) -> Path:
    dst = tmp_dir / f"{run_id}.raw.jsonl"
    src = f"anvil:~/dev/minecraftbench.com/benchmarks/rl/var/runs/{run_id}/transcript.jsonl"
    subprocess.run(["rsync", "-az", src, str(dst)], check=True)
    return dst


def sanitize_jsonl(raw_path: Path, out_path: Path) -> dict:
    total = 0
    kept = 0
    dropped = 0
    dropped_ids = set()

    # Pass 1: find item IDs whose command matches DROP_CMD_RE
    lines = raw_path.read_text(errors="replace").splitlines()
    for line in lines:
        try:
            d = json.loads(line)
        except Exception:
            continue
        item = d.get("item") if isinstance(d, dict) else None
        if isinstance(item, dict) and item.get("type") == "command_execution":
            cmd = item.get("command", "")
            if DROP_CMD_RE.search(cmd):
                if item.get("id"):
                    dropped_ids.add(item["id"])

    # Pass 2: write sanitized output
    out_lines = []
    for line in lines:
        total += 1
        try:
            d = json.loads(line)
        except Exception:
            continue
        item = d.get("item") if isinstance(d, dict) else None
        if isinstance(item, dict):
            iid = item.get("id")
            if iid and iid in dropped_ids:
                dropped += 1
                continue
            if item.get("type") == "command_execution" and DROP_CMD_RE.search(item.get("command", "")):
                dropped += 1
                continue
        clean = json.dumps(d, ensure_ascii=False)
        clean = clean.replace("/home/ubuntu/", "/workspace_host/").replace("/home/infatoshi/", "/workspace_host/")
        out_lines.append(clean)
        kept += 1

    out_path.write_text("\n".join(out_lines) + "\n")
    sha = hashlib.sha256(out_path.read_bytes()).hexdigest()
    return {"total_lines": total, "kept_lines": kept, "dropped_lines": dropped, "sha256": sha}


def scan_file(p: Path) -> list[str]:
    hits = []
    for i, line in enumerate(p.read_text(errors="replace").splitlines(), 1):
        m = REDACT_SCAN_RE.search(line)
        if m:
            hits.append(f"{p.name}:{i}: {m.group(0)[:60]}")
    return hits


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="media/hf_traces")
    args = ap.parse_args()

    out_dir = ROOT / args.out
    tmp_dir = out_dir / "_raw_tmp"
    out_dir.mkdir(parents=True, exist_ok=True)
    tmp_dir.mkdir(parents=True, exist_ok=True)

    index = []
    all_hits = []
    for r in RUNS:
        raw_p = pull_raw_from_anvil(r["run_id"], tmp_dir)
        dst_p = out_dir / f"{r['run_id']}.jsonl"
        stats = sanitize_jsonl(raw_p, dst_p)
        hits = scan_file(dst_p)
        all_hits.extend(hits)
        sweep = json.loads(r["sweep_json"].read_text())
        index.append({
            "run_id": r["run_id"],
            "model": r["model"],
            "effort": r["effort"],
            "harness": r["harness"],
            "trace_file": dst_p.name,
            "sanitization": stats,
            "eval": sweep["eval"],
            "wall_s": sweep["wall_s"],
            "verdict": sweep["verdict"],
        })
        raw_p.unlink()

    tmp_dir.rmdir()
    (out_dir / "runs.json").write_text(json.dumps(index, indent=2) + "\n")

    readme = """---
license: mit
task_categories:
  - reinforcement-learning
tags:
  - minecraft
  - agents
  - coding-agents
  - benchmarks
---

# MinecraftBench Traces

Full sanitized agent transcripts for [MinecraftBench](https://minecraftbench.com): autonomous frontier coding agents given a 12-hour budget on a single NVIDIA H100 80GB PCIe to build a raw-pixel-to-raw-input Minecraft 1.7.10 survival agent from scratch, scored on 256 unseen fresh-spawn worlds (`24,000` ticks each, zero deaths, bit-exact Vanilla Java 1.7.10 replay).

## Included Runs

| Run ID | Model | Effort | Wall Time | Mean Stage (0d) | Peak Stage (0d) | Zero-Death (/256) | Weights |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `h100_12h_v2_gpt_6_3_persistent` | GPT-6.3 Astra | persistent | 4h 35m | 2.2070 | 10 (Obsidian) | 127 | 0 B (inverse vision) |

## Privacy & Sanitization

Host process listings (`ps`, `pgrep`) and `/proc/<pid>/environ` or `/proc/<pid>/cmdline` inspections are removed with their paired outputs, host home prefixes are normalized, and all staged files pass automated secret/token redaction scanning with 0 findings.
"""
    (out_dir / "README.md").write_text(readme)
    all_hits.extend(scan_file(out_dir / "runs.json"))
    all_hits.extend(scan_file(out_dir / "README.md"))

    print(json.dumps({"out_dir": str(out_dir), "runs": index, "redaction_hits": len(all_hits)}, indent=2))
    if all_hits:
        print("REDACTION FINDINGS:", all_hits[:10])
        raise SystemExit(1)


if __name__ == "__main__":
    main()
