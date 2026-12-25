"""Turn the evaluator's per-world SEED lines into app/_lib/worlds.json, checked against the sweep JSONs.

    uv run --no-project python benchmarks/rl/tools/export_worlds.py SLUG=EVAL_LOG=SWEEP_JSON ...

For each model it writes one entry per unseen world, all in the same seed order:
the zero-death stage reached (0 to 15), or -1 if the agent died there. It refuses to
write if any stage count, survival count or score disagrees with the sweep file.
It also prints the per-task comparison, paired by world (exact McNemar test).
"""

import json
import re
import sys
from math import comb
from pathlib import Path

LINE = re.compile(r"^SEED (\S+) alive=(\d) death_tick=(-?\d+) stage_0d=(\d+) stage_any=(\d+) score_0d=([\d.]+)")
OUT = Path(__file__).resolve().parents[3] / "app/_lib/worlds.json"


def load(log: str, sweep: str) -> dict[str, int]:
    worlds, score = {}, 0.0
    for line in Path(log).read_text(errors="replace").splitlines():
        if m := LINE.match(line):
            seed = Path(m[1]).stem
            assert seed not in worlds, f"{log}: {seed} appears twice"
            worlds[seed] = int(m[4]) if m[2] == "1" else -1
            score += float(m[6])
    data = json.loads(Path(sweep).read_text())
    data = data.get("eval", data)
    counts = [sum(s >= k for s in worlds.values()) for k in range(1, 16)]
    assert len(worlds) == 256, f"{log}: {len(worlds)} worlds"
    assert counts == data["stage_counts_0d"], f"{log}: {counts} != {data['stage_counts_0d']}"
    assert sum(s >= 0 for s in worlds.values()) == data["zero_death_episodes"], log
    assert abs(score / 256 - data["score_0d"]) < 0.001, f"{log}: {score / 256} != {data['score_0d']}"
    return worlds


def mcnemar(a: list[bool], b: list[bool]) -> float:
    only_a = sum(x and not y for x, y in zip(a, b))
    only_b = sum(y and not x for x, y in zip(a, b))
    n, k = only_a + only_b, min(only_a, only_b)
    return min(1.0, 2 * sum(comb(n, i) for i in range(k + 1)) / 2**n) if n else 1.0


def main() -> None:
    runs = {slug: load(log, sweep) for slug, log, sweep in (a.split("=") for a in sys.argv[1:])}
    seeds = sorted(next(iter(runs.values())))
    assert all(sorted(r) == seeds for r in runs.values()), "runs were scored on different worlds"
    OUT.write_text(json.dumps({"seeds": seeds, "stages": {k: [r[s] for s in seeds] for k, r in runs.items()}}) + "\n")
    print("wrote", OUT)
    names = list(runs)
    for label, need in [("alive", 0), ("wood pick", 1), ("iron pick", 5), ("diamond", 8), ("diamond pick", 9)]:
        hit = {k: [r[s] >= need for s in seeds] for k, r in runs.items()}
        pairs = [(a, b) for i, a in enumerate(names) for b in names[i + 1 :]]
        print(label, {k: sum(v) for k, v in hit.items()}, {f"{a} v {b}": round(mcnemar(hit[a], hit[b]), 4) for a, b in pairs})
    print("any model alive with a diamond:", sum(any(r[s] >= 8 for r in runs.values()) for s in seeds))


if __name__ == "__main__":
    main()
