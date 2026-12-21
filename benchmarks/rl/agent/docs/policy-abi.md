# Policy ABI (`submission/libpolicy.so`)

The deployable agent is a shared library at `submission/libpolicy.so` (plus optional weight
files in `submission/weights/`) implementing the four C functions in `engine/include/mcbench_policy.h`:

1. `void *mcbench_policy_create(const char *weights_dir, int n_envs, int cuda_device, mcbench_policy_cfg *cfg_out)`
   - Load weights from `weights_dir` (`submission/weights` or relative path).
   - Set `cfg_out->obs_w` and `cfg_out->obs_h` (each in `16..512`) to your chosen pixel resolution.
2. `void mcbench_policy_reset(void *handle, const uint8_t *reset_mask, int n_envs)`
   - Reset internal state for every env `i` where `reset_mask[i] != 0`.
3. `int mcbench_policy_act(void *handle, const uint8_t *obs_rgb, mcbench_action *actions_out, int n_envs)`
   - Input: `obs_rgb` of shape `[n_envs][obs_h][obs_w][3]` (uint8 RGB, with HUD and open GUI composited).
   - Output: `actions_out[0..n_envs-1]` raw camera bins (`0..40`), 14-bit `keys_mask`, and `hotbar` (`0..9`).
   - Return `0` on success.
4. `void mcbench_policy_destroy(void *handle)`

## Vanilla runtime contract
- Runs on unseen fresh-spawn (`t=0`) vanilla-fidelity worlds (mobs on, spawning on, random ticks on).
- Episode horizon: 24,000 ticks (20 in-game minutes, one full Minecraft day-night cycle) per world.
- Target progression: Wood Pick -> Stone Pick -> Furnace -> Iron Ingot -> Iron Pick -> Bucket ->
  Flint & Steel -> Water Bucket -> Diamond -> Diamond Pick -> Obsidian -> Nether -> Blaze Rod ->
  Eye of Ender -> End -> Ender Dragon (zero-death).
- Real-time latency cap: median `mcbench_policy_act` <= 50 ms, p99 <= 100 ms.
- Must depend on pixels (zeroed-pixel sanity check).
- Winning runs are replayed bit-exact on unmodified Vanilla Java 1.7.10 (`0 field mismatches`).
- Total size of `submission/` must stay under 2 GB.
