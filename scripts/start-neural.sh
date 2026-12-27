#!/bin/sh
set -eu
: "${IA_MODEL_PATH:?Define IA_MODEL_PATH con la ruta del modelo GGUF}"
: "${IA_LLAMA_BIN:=llama-server}"
: "${IA_NEURAL_PORT:=8080}"
test -r "$IA_MODEL_PATH" || { echo "Modelo no encontrado" >&2; exit 1; }
# Limite de contexto y concurrencia; no garantiza un limite de RSS.
exec "$IA_LLAMA_BIN" -m "$IA_MODEL_PATH" --host 127.0.0.1 --port "$IA_NEURAL_PORT" -c 512 -np 1 -t 1 -b 32 -ub 32 -ngl 0
