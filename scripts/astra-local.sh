#!/bin/sh
set -eu
BASE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
export OMP_NUM_THREADS=2
export OPENBLAS_NUM_THREADS=1
export MKL_NUM_THREADS=1
export MALLOC_ARENA_MAX=2
: "${ASTRA_MODEL_DIR:?Configura el directorio privado de modelos}"
: "${ASTRA_SHERPA_BIN:?Configura la ruta al ejecutable Sherpa ONNX}"
exec "${ASTRA_PYTHON:-python3}" "$BASE/astra-local.py"
