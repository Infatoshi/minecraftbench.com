# minecraft-agent

Native C/CUDA Minecraft 1.7.10 simulator (`csrc/`, prebuilt macro-free library in `engine/`) and pixel-to-raw-input agent workspace.

- `docs/simulator.md`: simulator layout, training vs deployment contract, and raw keyboard/mouse action mapping.
- `docs/policy-abi.md`: `submission/libpolicy.so` C ABI and vanilla runtime requirements.
- `csrc/`: writable, buildable C/CUDA simulator source (`make -C csrc/runtime rlbind -j$(nproc)`).
- `engine/`: prebuilt macro-free `libneth.so`, C headers, and 64 fresh-spawn dev worlds (`engine/dev_starts/`).
- `starter/`: minimal random policy implementing `mcbench_policy.h` (`make -C starter` builds `submission/libpolicy.so`).
- `submission/`: output directory for `libpolicy.so` and `weights/`.
