CC ?= cc
CFLAGS := -O2 -std=c11 -Wall -Wextra -fPIC

all: ../submission/libpolicy.so

../submission/libpolicy.so: policy.c ../engine/include/mcbench_policy.h
	@mkdir -p ../submission/weights
	$(CC) $(CFLAGS) -shared -I../engine/include -o $@ policy.c
