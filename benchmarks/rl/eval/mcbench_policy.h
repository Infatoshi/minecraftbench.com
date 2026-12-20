#ifndef MCBENCH_POLICY_H
#define MCBENCH_POLICY_H

#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define MCBENCH_ABI_VERSION 2
#define MCBENCH_CAM_BINS    41
#define MCBENCH_NUM_KEYS    14

/* Policy declares its preferred legal client camera resolution at init.
 * Valid range: 16..512 for both width and height (0 defaults to 64). */
typedef struct {
    int32_t obs_w;
    int32_t obs_h;
} mcbench_policy_cfg;

/* Raw vanilla client controls (zero macros, zero craft-plan picks). */
typedef struct {
    int32_t  pitch_bin;     /* 0..40 (20 = 0 deg, mu-law camera bins) */
    int32_t  yaw_bin;       /* 0..40 (20 = 0 deg, mu-law camera bins) */
    uint32_t keys_mask;     /* bit j (0..13): raw key j held/pressed */
    int32_t  hotbar;        /* 0 = keep current slot, 1..9 = select slot 0..8 */
} mcbench_action;

typedef void *(*mcbench_policy_create_fn)(
                  const char *weights_dir,
                  int n_envs,
                  int cuda_device,
                  mcbench_policy_cfg *cfg_out);
typedef void  (*mcbench_policy_reset_fn)(
                  void *handle,
                  const uint8_t *reset_mask,
                  int n_envs);
typedef int   (*mcbench_policy_act_fn)(
                  void *handle,
                  const uint8_t *obs_rgb,    /* [n_envs][obs_h][obs_w][3] uint8 RGB+HUD */
                  mcbench_action *actions_out,
                  int n_envs);
typedef void  (*mcbench_policy_destroy_fn)(void *handle);

void *mcbench_policy_create(
          const char *weights_dir,
          int n_envs,
          int cuda_device,
          mcbench_policy_cfg *cfg_out);
void  mcbench_policy_reset(void *handle, const uint8_t *reset_mask, int n_envs);
int   mcbench_policy_act(
          void *handle,
          const uint8_t *obs_rgb,
          mcbench_action *actions_out,
          int n_envs);
void  mcbench_policy_destroy(void *handle);

#ifdef __cplusplus
}
#endif

#endif /* MCBENCH_POLICY_H */
