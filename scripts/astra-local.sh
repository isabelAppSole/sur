#!/bin/sh
set -eu
cd "$(dirname "$0")/../astra-local"
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 MALLOC_ARENA_MAX=1
exec ./astra
