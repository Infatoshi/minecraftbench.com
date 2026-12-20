# Simulator API (Macro-Free Minecraft 1.7.10)

This repo includes a fast, bit-exact native Minecraft 1.7.10 C/CUDA simulator compiled without
macros (`MACROS=0`), along with its stripped simulator source code in `csrc/`.

## Layout
- `engine/lib/libneth.so` (read-only) : pre-built C/CUDA simulator library (`MACROS=0`)
- `engine/include/` (read-only) : C headers (`rlbind.h`, `rlgui.h`, `rlraw_api.h`, `walkto.h`, `mcbench_policy.h`)
- `engine/dev_starts/` (read-only) : 64 fresh-spawn (`t=0`) vanilla dev worlds
- `engine/dev_eval.yaml` (read-only) : sample 64x64 raycast config (any resolution `16..512` is valid)
- `csrc/` (writable) : stripped, macro-free simulator source (`csrc/engine/`, `csrc/cuda/`, `csrc/runtime/`).
  Build with `make -C csrc/runtime rlbind -j$(nproc)` (produces `out/var/nomacros/libneth.so`).
- `starter/` : minimal random policy implementing `mcbench_policy.h` (`make` builds `submission/libpolicy.so`)

## Training vs deployment
- During training you have full access to the GPU, CPU, `csrc/`, and `neth_rl_state` (privileged simulator state).
  You may write any training code, CUDA kernels, custom training macros, simulator edits, neural architecture,
  reward function, curriculum, world model, planner, or state bank in this repo.
- At deployment, only `submission/libpolicy.so` (and weight files inside `submission/weights/`) is loaded
  against the unmodified vanilla-fidelity `MACROS=0` `libneth.so` on unseen `t=0` worlds with `neth_rl_raw(h, 1)`.
  The deployed library receives only rendered RGB pixels with open container GUI overlays composited via
  `neth_rl_screen_layers`, and outputs only raw camera/mouse bins, 14 raw keys, and hotbar slot selection.

## Raw action contract (vanilla keyboard and mouse mapping)
Pure vanilla keyboard and mouse mode is enabled via `neth_rl_raw(h, 1)` (`engine/include/rlraw_api.h`):
- `keys_mask` bits `0..8` map 1-to-1 to `hold` (`PK_FORWARD..PK_USE`):
  Bit 0: forward (W), Bit 1: back (S), Bit 2: left (A), Bit 3: right (D),
  Bit 4: jump (Space), Bit 5: sneak (Shift), Bit 6: sprint (Ctrl),
  Bit 7: attack / LMB, Bit 8: use / RMB
- Rising edges (`keys_mask & ~prev_keys`) trigger key presses:
  Bit 7 -> `press[7]` (attack/LMB), Bit 8 -> `press[8]` (use/RMB), Bit 9 -> `press[9]` (drop Q),
  Bit 12 -> `press[10]` (inventory E), Bit 13 -> `press[11]` (pick/aux)
- Camera / GUI mouse bins: `pitch_bin` and `yaw_bin` in `0..40` (`20` = 0 deg, mu-law spacing
  `sign(x) * (21^|x| - 1) / 20 * 90` deg with `x = (bin - 20) / 20`). Passed as `look_mode = 2`,
  `look[0] = cam_deg[yaw_bin]`, `look[1] = cam_deg[pitch_bin]`. When a container GUI is open,
  `neth_rl_raw(h, 1)` translates these deltas into vanilla 1.7.10 GUI pointer motion (1 count = 0.15 deg = 0.5 GUI px at 854x480 GUI scale 2) and LMB/RMB clicks.
- `hotbar`: `0` = unchanged, `1..9` = select hotbar slot `0..8` in 3D view (or number-key swap `press[12 + slot]` inside an open GUI). Rising Bit 10 / Bit 11 cycle hotbar prev/next in 3D view.
