#include <stdint.h>
#include <stdlib.h>
#include <string.h>

#include "mcbench_policy.h"

struct random_policy {
    int n_envs;
    uint64_t *rng;
};

static uint64_t xs64(uint64_t *s)
{
    uint64_t x = *s;
    x ^= x << 13;
    x ^= x >> 7;
    x ^= x << 17;
    return *s = x;
}

static int coin(uint64_t *s, int per1024)
{
    return (int)(xs64(s) % 1024) < per1024;
}

void *mcbench_policy_create(
    const char *weights_dir,
    int n_envs,
    int cuda_device,
    mcbench_policy_cfg *cfg_out)
{
    (void)weights_dir;
    (void)cuda_device;
    if (cfg_out) {
        cfg_out->obs_w = 64;
        cfg_out->obs_h = 64;
    }
    struct random_policy *p = calloc(1, sizeof *p);
    if (!p) return NULL;
    p->n_envs = n_envs;
    p->rng = calloc((size_t)n_envs, sizeof *p->rng);
    if (!p->rng) { free(p); return NULL; }
    for (int i = 0; i < n_envs; ++i)
        p->rng[i] = 0x9e3779b97f4a7c15ull ^ ((uint64_t)(i + 1) * 0xbf58476d1ce4e5b9ull);
    return p;
}

void mcbench_policy_reset(void *handle, const uint8_t *reset_mask, int n_envs)
{
    struct random_policy *p = (struct random_policy *)handle;
    if (!p || !reset_mask) return;
    for (int i = 0; i < n_envs && i < p->n_envs; ++i)
        if (reset_mask[i])
            p->rng[i] = 0x9e3779b97f4a7c15ull ^ ((uint64_t)(i + 1) * 0xbf58476d1ce4e5b9ull);
}

int mcbench_policy_act(
    void *handle,
    const uint8_t *obs_rgb,
    mcbench_action *actions_out,
    int n_envs)
{
    struct random_policy *p = (struct random_policy *)handle;
    if (!p || !actions_out) return -1;
    (void)obs_rgb;
    static const int key_prob[MCBENCH_NUM_KEYS] = {
        700, 40, 60, 60, 200, 100, 20, 500, 80, 20, 10, 100, 0, 0
    };
    for (int i = 0; i < n_envs && i < p->n_envs; ++i) {
        uint64_t *s = &p->rng[i];
        actions_out[i].pitch_bin = coin(s, 512) ? 20 : 16 + (int)(xs64(s) % 9);
        actions_out[i].yaw_bin   = coin(s, 512) ? 20 : 16 + (int)(xs64(s) % 9);
        uint32_t mask = 0;
        for (int j = 0; j < MCBENCH_NUM_KEYS; ++j)
            if (coin(s, key_prob[j])) mask |= (1u << j);
        actions_out[i].keys_mask = mask;
        actions_out[i].hotbar = 0;
    }
    return 0;
}

void mcbench_policy_destroy(void *handle)
{
    struct random_policy *p = (struct random_policy *)handle;
    if (!p) return;
    free(p->rng);
    free(p);
}
