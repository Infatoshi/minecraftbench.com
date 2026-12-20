/* Standalone Layer-0 public declarations for raw keyboard/mouse mode and screen IDs. */
#ifndef MCBENCH_RLRAW_API_H
#define MCBENCH_RLRAW_API_H

#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/* Agent window dimensions and vanilla GUI scale used by neth_rl_raw(h, 1). */
enum { RLRAW_W = 854, RLRAW_H = 480, RLRAW_SCALE = 2 };

/* Open screen kinds reported in struct neth_rl_result.screen. */
enum pool_screen {
    PS_NONE = 0,
    PS_INVENTORY,
    PS_CRAFTING,
    PS_CHEST,
    PS_FURNACE,
    PS_MERCHANT,
    PS_DISPENSER,
    PS_HOPPER,
    PS_GAMEOVER,
    PS_SLEEP,
    PS_CHAT,
    PS_CREDITS
};

struct nwrl;

/* Enable (on=1) or disable (on=0) pure vanilla 1.7.10 raw keyboard & GUI mouse input.
 * When enabled and a container screen is open, look_mode=2 deltas move the GUI cursor
 * (1 count = 0.15 deg = 0.5 GUI px at 854x480 scale 2), attack/use press LMB/RMB,
 * sneak holds Shift, and press[PK_INVENTORY/PK_DROP/PK_HOTBAR1..9] type keys. */
int neth_rl_raw(struct nwrl *h, int on);

/* Read 8 ints per env: pointer x, y (GUI px), screen left, top, width, height,
 * slot under pointer (-1 none, -999 outside), and container-screen-up flag (0/1). */
int neth_rl_raw_state(struct nwrl *h, const int *ids, int k, int32_t *out);

/* Write per-tick JSONL of raw GUI clicks/closes for env id (NULL stops). */
int neth_rl_raw_log(struct nwrl *h, int id, const char *path);

#ifdef __cplusplus
}
#endif

#endif /* MCBENCH_RLRAW_API_H */
