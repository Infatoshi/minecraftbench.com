# MinecraftBench top-level Makefile (C11 CLI + host evaluator)
CC       ?= cc
MCB_ROOT ?= $(CURDIR)
STRIPPED ?= $(or $(STRIPPED_DIR),$(CURDIR)/var/engine)

CFLAGS_MCB  := -O2 -g -std=c11 -Wall -Wextra -Wno-unused-parameter -DMCB_ROOT=\"$(MCB_ROOT)\"
CFLAGS_EVAL := -O2 -g -std=c11 -Wall -Wextra -Wno-unused-parameter -pthread

MCB_SRCS := src/main.c src/util.c src/config.c src/build.c src/seeds.c \
            src/run.c src/eval.c src/audit.c src/cloud.c src/flywheel.c src/gate.c

EVAL_INC := -I$(STRIPPED)/csrc/runtime -Ieval
EVAL_LIB := -L$(STRIPPED)/out/runtime \
            -Wl,-rpath,'$$ORIGIN/../var/engine/out/runtime' \
            -Wl,-rpath,/opt/minecraftbench/engine/out/runtime \
            -Wl,-rpath,$(STRIPPED)/out/runtime \
            -lneth -ldl -lm

PREFIX ?= $(HOME)/.local/bin

.PHONY: all mcb eval install clean

all: out/mcb out/mcbench_eval out/libbaseline_random.so

mcb: out/mcb

eval: out/mcbench_eval out/libbaseline_random.so

out/mcb: $(MCB_SRCS) src/mcb.h
	@mkdir -p out
	$(CC) $(CFLAGS_MCB) -o $@ $(MCB_SRCS)

out/mcbench_eval: eval/mcbench_eval.c eval/mcbench_policy.h eval/rlraw_api.h
	@mkdir -p out
	$(CC) $(CFLAGS_EVAL) $(EVAL_INC) -o $@ eval/mcbench_eval.c $(EVAL_LIB)

out/libbaseline_random.so: agent/starter/policy.c eval/mcbench_policy.h
	@mkdir -p out
	$(CC) $(CFLAGS_EVAL) -fPIC -shared -Ieval -o $@ agent/starter/policy.c

install: out/mcb
	@mkdir -p $(PREFIX)
	install -m 0755 out/mcb $(PREFIX)/mcb
	@echo "installed $(PREFIX)/mcb (root=$(MCB_ROOT))"

clean:
	rm -rf out/mcb out/mcbench_eval out/libbaseline_random.so
