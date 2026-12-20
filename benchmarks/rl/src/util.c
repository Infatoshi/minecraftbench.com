/* util.c: POSIX process, filesystem, JSON, duration, and FIPS 180-4 SHA-256 helpers. */
#include "mcb.h"

#include <ctype.h>
#include <dirent.h>
#include <fcntl.h>
#include <signal.h>
#include <stdarg.h>
#include <sys/stat.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

void fmt(char *buf, size_t n, const char *f, ...)
{
    va_list ap;
    va_start(ap, f);
    int r = vsnprintf(buf, n, f, ap);
    va_end(ap);
    if (r < 0 || (size_t)r >= n) {
        fprintf(stderr, "mcb: formatted string truncated (buf=%zu)\n", n);
        exit(2);
    }
}

bool path_exists(const char *path)
{
    struct stat st;
    return lstat(path, &st) == 0;
}

bool is_dir(const char *path)
{
    struct stat st;
    return stat(path, &st) == 0 && S_ISDIR(st.st_mode);
}

bool is_regular(const char *path)
{
    struct stat st;
    return stat(path, &st) == 0 && S_ISREG(st.st_mode);
}

int mkdir_p(const char *path)
{
    char tmp[PATH_MAX];
    fmt(tmp, sizeof tmp, "%s", path);
    size_t len = strlen(tmp);
    while (len > 1 && tmp[len - 1] == '/') tmp[--len] = '\0';
    for (char *p = tmp + 1; *p; ++p) {
        if (*p == '/') {
            *p = '\0';
            if (mkdir(tmp, 0775) != 0 && errno != EEXIST) return -1;
            *p = '/';
        }
    }
    if (mkdir(tmp, 0775) != 0 && errno != EEXIST) return -1;
    return 0;
}

int rm_rf(const char *path)
{
    struct stat st;
    if (lstat(path, &st) != 0) return errno == ENOENT ? 0 : -1;
    if (!S_ISDIR(st.st_mode)) return unlink(path);
    chmod(path, 0755);
    DIR *d = opendir(path);
    if (!d) return -1;
    struct dirent *e;
    while ((e = readdir(d)) != NULL) {
        if (strcmp(e->d_name, ".") == 0 || strcmp(e->d_name, "..") == 0) continue;
        char child[PATH_MAX];
        fmt(child, sizeof child, "%s/%s", path, e->d_name);
        if (rm_rf(child) != 0) {
            closedir(d);
            return -1;
        }
    }
    closedir(d);
    return rmdir(path);
}

int copy_file(const char *src, const char *dst, int mode)
{
    int in = open(src, O_RDONLY);
    if (in < 0) return -1;
    struct stat st;
    if (fstat(in, &st) != 0) { close(in); return -1; }
    int perm = mode > 0 ? mode : (int)(st.st_mode & 0777);
    int out = open(dst, O_WRONLY | O_CREAT | O_TRUNC, perm);
    if (out < 0) { close(in); return -1; }
    char buf[65536];
    ssize_t r;
    while ((r = read(in, buf, sizeof buf)) > 0) {
        ssize_t off = 0;
        while (off < r) {
            ssize_t w = write(out, buf + off, (size_t)(r - off));
            if (w <= 0) { close(in); close(out); return -1; }
            off += w;
        }
    }
    close(in);
    close(out);
    chmod(dst, (mode_t)perm);
    return r < 0 ? -1 : 0;
}

int symlink_force(const char *target, const char *linkpath)
{
    struct stat st;
    if (lstat(linkpath, &st) == 0) {
        if (S_ISDIR(st.st_mode)) rm_rf(linkpath);
        else unlink(linkpath);
    }
    return symlink(target, linkpath);
}

char *read_file_all(const char *path, size_t *len_out)
{
    FILE *fp = fopen(path, "rb");
    if (!fp) return NULL;
    if (fseek(fp, 0, SEEK_END) != 0) { fclose(fp); return NULL; }
    long sz = ftell(fp);
    if (sz < 0) { fclose(fp); return NULL; }
    rewind(fp);
    char *buf = malloc((size_t)sz + 1);
    if (!buf) { fclose(fp); return NULL; }
    size_t got = fread(buf, 1, (size_t)sz, fp);
    fclose(fp);
    buf[got] = '\0';
    if (len_out) *len_out = got;
    return buf;
}

int write_file_all(const char *path, const char *data, size_t len)
{
    FILE *fp = fopen(path, "wb");
    if (!fp) return -1;
    size_t put = fwrite(data, 1, len, fp);
    int rc = fclose(fp);
    return (put == len && rc == 0) ? 0 : -1;
}

int replace_in_file(const char *path, const char *needle, const char *repl, bool required)
{
    size_t len = 0;
    char *src = read_file_all(path, &len);
    if (!src) {
        fprintf(stderr, "mcb: cannot read %s: %s\n", path, strerror(errno));
        return -1;
    }
    size_t nlen = strlen(needle);
    size_t rlen = strlen(repl);
    size_t count = 0;
    for (char *p = src; (p = strstr(p, needle)) != NULL; p += nlen) count++;
    if (count == 0) {
        free(src);
        if (required) {
            fprintf(stderr, "mcb: expected pattern not found in %s\n", path);
            return -1;
        }
        return 0;
    }
    size_t new_len = len + count * rlen - count * nlen;
    char *out = malloc(new_len + 1);
    if (!out) { free(src); return -1; }
    char *w = out;
    char *cur = src;
    char *hit;
    while ((hit = strstr(cur, needle)) != NULL) {
        size_t chunk = (size_t)(hit - cur);
        memcpy(w, cur, chunk);
        w += chunk;
        memcpy(w, repl, rlen);
        w += rlen;
        cur = hit + nlen;
    }
    size_t tail = (size_t)(src + len - cur);
    memcpy(w, cur, tail);
    w[tail] = '\0';
    int rc = write_file_all(path, out, (size_t)(w + tail - out));
    free(src);
    free(out);
    return rc;
}

int prepend_to_file(const char *path, const char *prefix)
{
    size_t len = 0;
    char *src = read_file_all(path, &len);
    if (!src) return -1;
    size_t plen = strlen(prefix);
    char *out = malloc(plen + len + 1);
    if (!out) { free(src); return -1; }
    memcpy(out, prefix, plen);
    memcpy(out + plen, src, len);
    out[plen + len] = '\0';
    int rc = write_file_all(path, out, plen + len);
    free(src);
    free(out);
    return rc;
}

void sh_quote(char *out, size_t n, const char *s)
{
    size_t pos = 0;
    if (pos + 2 >= n) return;
    out[pos++] = '\'';
    for (; *s && pos + 5 < n; ++s) {
        if (*s == '\'') {
            memcpy(out + pos, "'\\''", 4);
            pos += 4;
        } else {
            out[pos++] = *s;
        }
    }
    if (pos + 2 <= n) out[pos++] = '\'';
    out[pos] = '\0';
}

static void print_argv(char *const argv[])
{
    fprintf(stderr, "[mcb] $");
    for (int i = 0; argv[i]; ++i) {
        bool need_q = (*argv[i] == '\0');
        for (const char *p = argv[i]; *p; ++p) {
            if (!isalnum((unsigned char)*p) && !strchr("/._-:=,@+", *p)) {
                need_q = true;
                break;
            }
        }
        if (need_q) {
            char qbuf[512];
            sh_quote(qbuf, sizeof qbuf, argv[i]);
            fprintf(stderr, " %s", qbuf);
        } else {
            fprintf(stderr, " %s", argv[i]);
        }
    }
    fprintf(stderr, "\n");
}

int run_argv(char *const argv[], const char *cwd, bool quiet)
{
    if (!quiet) print_argv(argv);
    fflush(stdout);
    fflush(stderr);
    pid_t pid = fork();
    if (pid < 0) return -1;
    if (pid == 0) {
        if (cwd && *cwd && chdir(cwd) != 0) _exit(127);
        execvp(argv[0], argv);
        fprintf(stderr, "mcb: exec %s failed: %s\n", argv[0], strerror(errno));
        _exit(127);
    }
    int status = 0;
    while (waitpid(pid, &status, 0) < 0) {
        if (errno != EINTR) return -1;
    }
    if (WIFEXITED(status)) return WEXITSTATUS(status);
    if (WIFSIGNALED(status)) return 128 + WTERMSIG(status);
    return 1;
}

int run_argv_redir(char *const argv[], const char *cwd, const char *out_path,
                   const char *err_path, int timeout_sec, const char *ct_kill_name)
{
    print_argv(argv);
    fflush(stdout);
    fflush(stderr);
    pid_t pid = fork();
    if (pid < 0) return -1;
    if (pid == 0) {
        setpgid(0, 0);
        if (cwd && *cwd && chdir(cwd) != 0) _exit(127);
        int devnull = open("/dev/null", O_RDONLY);
        if (devnull >= 0) { dup2(devnull, STDIN_FILENO); close(devnull); }
        if (out_path && *out_path) {
            int fd = open(out_path, O_WRONLY | O_CREAT | O_TRUNC, 0664);
            if (fd < 0) _exit(126);
            dup2(fd, STDOUT_FILENO);
            close(fd);
        }
        if (err_path && *err_path) {
            int fd = open(err_path, O_WRONLY | O_CREAT | O_TRUNC, 0664);
            if (fd < 0) _exit(126);
            dup2(fd, STDERR_FILENO);
            close(fd);
        } else if (out_path && *out_path) {
            dup2(STDOUT_FILENO, STDERR_FILENO);
        }
        execvp(argv[0], argv);
        _exit(127);
    }

    int status = 0;
    if (timeout_sec <= 0) {
        while (waitpid(pid, &status, 0) < 0) {
            if (errno != EINTR) return -1;
        }
        if (WIFEXITED(status)) return WEXITSTATUS(status);
        if (WIFSIGNALED(status)) return 128 + WTERMSIG(status);
        return 1;
    }

    struct timespec t0, now;
    clock_gettime(CLOCK_MONOTONIC, &t0);
    bool timed_out = false;
    bool sent_term = false;
    struct timespec t_term = {0, 0};

    for (;;) {
        pid_t w = waitpid(pid, &status, WNOHANG);
        if (w == pid) break;
        if (w < 0) {
            if (errno == EINTR) continue;
            return -1;
        }
        clock_gettime(CLOCK_MONOTONIC, &now);
        double elapsed = (double)(now.tv_sec - t0.tv_sec) + 1e-9 * (double)(now.tv_nsec - t0.tv_nsec);
        if (!sent_term && elapsed >= (double)timeout_sec) {
            timed_out = true;
            sent_term = true;
            t_term = now;
            fprintf(stderr, "[mcb] budget reached (%ds); terminating process group\n", timeout_sec);
            kill(-pid, SIGTERM);
            if (ct_kill_name && *ct_kill_name) {
                char *rm_argv[] = {"docker", "rm", "-f", (char *)ct_kill_name, NULL};
                run_argv(rm_argv, NULL, true);
            }
        } else if (sent_term) {
            double grace = (double)(now.tv_sec - t_term.tv_sec) + 1e-9 * (double)(now.tv_nsec - t_term.tv_nsec);
            if (grace >= 30.0) {
                kill(-pid, SIGKILL);
                waitpid(pid, &status, 0);
                break;
            }
        }
        struct timespec ts = {0, 200000000L}; /* 200ms */
        nanosleep(&ts, NULL);
    }
    if (timed_out) return 124;
    if (WIFEXITED(status)) return WEXITSTATUS(status);
    if (WIFSIGNALED(status)) return 128 + WTERMSIG(status);
    return 1;
}

int run_sh(const char *cmd, const char *cwd, bool quiet)
{
    char *argv[] = {"bash", "-euo", "pipefail", "-c", (char *)cmd, NULL};
    return run_argv(argv, cwd, quiet);
}

int run_capture(const char *cmd, char *out, size_t out_n)
{
    if (!out || out_n == 0) return -1;
    out[0] = '\0';
    FILE *fp = popen(cmd, "r");
    if (!fp) return -1;
    size_t pos = 0;
    while (pos + 1 < out_n) {
        size_t r = fread(out + pos, 1, out_n - 1 - pos, fp);
        if (r == 0) break;
        pos += r;
    }
    out[pos] = '\0';
    while (pos > 0 && (out[pos - 1] == '\n' || out[pos - 1] == '\r')) out[--pos] = '\0';
    int st = pclose(fp);
    if (WIFEXITED(st)) return WEXITSTATUS(st);
    return 1;
}

int parse_duration_sec(const char *s)
{
    if (!s || !*s) return -1;
    char *end = NULL;
    double val = strtod(s, &end);
    if (end == s || val <= 0.0) return -1;
    if (*end == '\0' || strcmp(end, "m") == 0 || strcmp(end, "min") == 0)
        return (int)(val * 60.0 + 0.5);
    if (strcmp(end, "h") == 0 || strcmp(end, "hr") == 0)
        return (int)(val * 3600.0 + 0.5);
    if (strcmp(end, "s") == 0 || strcmp(end, "sec") == 0)
        return (int)(val + 0.5);
    return -1;
}

void now_iso8601(char *buf, size_t n)
{
    time_t t = time(NULL);
    struct tm tm;
    gmtime_r(&t, &tm);
    strftime(buf, n, "%Y-%m-%dT%H:%M:%SZ", &tm);
}

void now_compact(char *buf, size_t n)
{
    time_t t = time(NULL);
    struct tm tm;
    localtime_r(&t, &tm);
    strftime(buf, n, "%Y%m%d_%H%M%S", &tm);
}

void json_write_escaped(FILE *fp, const char *s)
{
    fputc('"', fp);
    for (; s && *s; ++s) {
        unsigned char c = (unsigned char)*s;
        if (c == '"') fputs("\\\"", fp);
        else if (c == '\\') fputs("\\\\", fp);
        else if (c == '\n') fputs("\\n", fp);
        else if (c == '\r') fputs("\\r", fp);
        else if (c == '\t') fputs("\\t", fp);
        else if (c < 0x20) fprintf(fp, "\\u%04x", c);
        else fputc(c, fp);
    }
    fputc('"', fp);
}

bool wants_help(int argc, char **argv)
{
    for (int i = 1; i < argc; ++i) {
        if (strcmp(argv[i], "-h") == 0 || strcmp(argv[i], "--help") == 0) return true;
    }
    return false;
}

int nproc_count(void)
{
    long n = sysconf(_SC_NPROCESSORS_ONLN);
    return n > 0 ? (int)n : 4;
}

/* --- Pure C11 FIPS 180-4 SHA-256 --- */
struct sha256_ctx {
    uint32_t h[8];
    uint64_t bits;
    uint8_t  buf[64];
    size_t   len;
};

static const uint32_t SHA_K[64] = {
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
};

static inline uint32_t rotr32(uint32_t x, uint32_t n) { return (x >> n) | (x << (32 - n)); }

static void sha256_init(struct sha256_ctx *c)
{
    c->h[0] = 0x6a09e667; c->h[1] = 0xbb67ae85; c->h[2] = 0x3c6ef372; c->h[3] = 0xa54ff53a;
    c->h[4] = 0x510e527f; c->h[5] = 0x9b05688c; c->h[6] = 0x1f83d9ab; c->h[7] = 0x5be0cd19;
    c->bits = 0;
    c->len = 0;
}

static void sha256_block(struct sha256_ctx *c, const uint8_t b[64])
{
    uint32_t w[64];
    for (int i = 0; i < 16; ++i)
        w[i] = ((uint32_t)b[4*i]<<24) | ((uint32_t)b[4*i+1]<<16) | ((uint32_t)b[4*i+2]<<8) | b[4*i+3];
    for (int i = 16; i < 64; ++i) {
        uint32_t s0 = rotr32(w[i-15], 7) ^ rotr32(w[i-15], 18) ^ (w[i-15] >> 3);
        uint32_t s1 = rotr32(w[i-2], 17) ^ rotr32(w[i-2], 19) ^ (w[i-2] >> 10);
        w[i] = w[i-16] + s0 + w[i-7] + s1;
    }
    uint32_t a=c->h[0], b0=c->h[1], cc=c->h[2], d=c->h[3], e=c->h[4], f=c->h[5], g=c->h[6], h=c->h[7];
    for (int i = 0; i < 64; ++i) {
        uint32_t S1 = rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25);
        uint32_t ch = (e & f) ^ ((~e) & g);
        uint32_t t1 = h + S1 + ch + SHA_K[i] + w[i];
        uint32_t S0 = rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22);
        uint32_t maj = (a & b0) ^ (a & cc) ^ (b0 & cc);
        uint32_t t2 = S0 + maj;
        h = g; g = f; f = e; e = d + t1;
        d = cc; cc = b0; b0 = a; a = t1 + t2;
    }
    c->h[0]+=a; c->h[1]+=b0; c->h[2]+=cc; c->h[3]+=d;
    c->h[4]+=e; c->h[5]+=f; c->h[6]+=g; c->h[7]+=h;
}

static void sha256_update(struct sha256_ctx *c, const void *data, size_t n)
{
    const uint8_t *p = (const uint8_t *)data;
    c->bits += (uint64_t)n * 8;
    while (n > 0) {
        size_t take = 64 - c->len;
        if (take > n) take = n;
        memcpy(c->buf + c->len, p, take);
        c->len += take;
        p += take;
        n -= take;
        if (c->len == 64) {
            sha256_block(c, c->buf);
            c->len = 0;
        }
    }
}

static void sha256_final_hex(struct sha256_ctx *c, char hex_out[65])
{
    uint64_t bits = c->bits;
    uint8_t pad = 0x80;
    sha256_update(c, &pad, 1);
    uint8_t zero = 0;
    while (c->len != 56) sha256_update(c, &zero, 1);
    uint8_t lenb[8];
    for (int i = 0; i < 8; ++i) lenb[i] = (uint8_t)(bits >> (56 - 8*i));
    sha256_update(c, lenb, 8);
    static const char HEX[] = "0123456789abcdef";
    for (int i = 0; i < 8; ++i) {
        for (int j = 7; j >= 0; --j) {
            hex_out[i*8 + (7-j)] = HEX[(c->h[i] >> (j*4)) & 0xf];
        }
    }
    hex_out[64] = '\0';
}

int sha256_file(const char *path, char hex_out[65])
{
    FILE *fp = fopen(path, "rb");
    if (!fp) { strcpy(hex_out, "missing"); return -1; }
    struct sha256_ctx c;
    sha256_init(&c);
    uint8_t buf[65536];
    size_t r;
    while ((r = fread(buf, 1, sizeof buf, fp)) > 0) sha256_update(&c, buf, r);
    fclose(fp);
    sha256_final_hex(&c, hex_out);
    return 0;
}

struct strvec { char **items; size_t len, cap; };

static void sv_push(struct strvec *v, const char *s)
{
    if (v->len == v->cap) {
        v->cap = v->cap ? v->cap * 2 : 64;
        v->items = realloc(v->items, v->cap * sizeof(char *));
    }
    v->items[v->len++] = strdup(s);
}

static int cmp_strp(const void *a, const void *b)
{
    return strcmp(*(const char *const *)a, *(const char *const *)b);
}

static void collect_files(const char *base, const char *rel, struct strvec *v)
{
    char full[PATH_MAX];
    if (*rel) fmt(full, sizeof full, "%s/%s", base, rel);
    else fmt(full, sizeof full, "%s", base);
    DIR *d = opendir(full);
    if (!d) return;
    struct dirent *e;
    while ((e = readdir(d)) != NULL) {
        if (strcmp(e->d_name, ".") == 0 || strcmp(e->d_name, "..") == 0) continue;
        char nrel[PATH_MAX], nfull[PATH_MAX];
        if (*rel) fmt(nrel, sizeof nrel, "%s/%s", rel, e->d_name);
        else fmt(nrel, sizeof nrel, "%s", e->d_name);
        fmt(nfull, sizeof nfull, "%s/%s", base, nrel);
        struct stat st;
        if (lstat(nfull, &st) != 0) continue;
        if (S_ISDIR(st.st_mode)) collect_files(base, nrel, v);
        else if (S_ISREG(st.st_mode)) sv_push(v, nrel);
    }
    closedir(d);
}

int sha256_dir(const char *dir, char hex_out[65])
{
    if (!is_dir(dir)) { strcpy(hex_out, "missing"); return -1; }
    struct strvec v = {0};
    collect_files(dir, "", &v);
    qsort(v.items, v.len, sizeof(char *), cmp_strp);
    struct sha256_ctx c;
    sha256_init(&c);
    uint8_t buf[65536];
    for (size_t i = 0; i < v.len; ++i) {
        sha256_update(&c, v.items[i], strlen(v.items[i]) + 1);
        char full[PATH_MAX];
        fmt(full, sizeof full, "%s/%s", dir, v.items[i]);
        FILE *fp = fopen(full, "rb");
        if (fp) {
            size_t r;
            while ((r = fread(buf, 1, sizeof buf, fp)) > 0) sha256_update(&c, buf, r);
            fclose(fp);
        }
        free(v.items[i]);
    }
    free(v.items);
    sha256_final_hex(&c, hex_out);
    return 0;
}

uint64_t dir_size_bytes(const char *dir)
{
    struct stat st;
    if (lstat(dir, &st) != 0) return 0;
    if (!S_ISDIR(st.st_mode)) return (uint64_t)st.st_size;
    DIR *d = opendir(dir);
    if (!d) return 0;
    uint64_t total = 0;
    struct dirent *e;
    while ((e = readdir(d)) != NULL) {
        if (strcmp(e->d_name, ".") == 0 || strcmp(e->d_name, "..") == 0) continue;
        char child[PATH_MAX];
        fmt(child, sizeof child, "%s/%s", dir, e->d_name);
        total += dir_size_bytes(child);
    }
    closedir(d);
    return total;
}

int count_subdirs(const char *dir)
{
    DIR *d = opendir(dir);
    if (!d) return 0;
    int n = 0;
    struct dirent *e;
    while ((e = readdir(d)) != NULL) {
        if (e->d_name[0] == '.') continue;
        char child[PATH_MAX];
        fmt(child, sizeof child, "%s/%s", dir, e->d_name);
        if (is_dir(child)) n++;
    }
    closedir(d);
    return n;
}
