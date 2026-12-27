#!/bin/sh
set -eu
umask 077
BASE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
: "${1:?Uso: sh scripts/install-astra.sh paquete.zip directorio-privado ruta-sherpa}"
: "${2:?Falta directorio privado}"
: "${3:?Falta ejecutable Sherpa compatible}"
command -v python3 >/dev/null
command -v ffmpeg >/dev/null
test -x "$3"
export ASTRA_SHERPA_BIN=$(realpath "$3")
export ASTRA_MODEL_DIR=$(realpath -m "$2")
python3 -m venv "$ASTRA_MODEL_DIR-venv"
export ASTRA_PYTHON="$ASTRA_MODEL_DIR-venv/bin/python"
"$ASTRA_PYTHON" -m pip install sentencepiece
python3 "$BASE/prepare-astra.py" "$1" "$ASTRA_MODEL_DIR"
chmod +x "$BASE/astra-local.sh"
OUT=$(mktemp)
trap 'rm -f "$OUT"' EXIT
printf '%s' 'Hola, soy Soledad.' | "$BASE/astra-local.sh" > "$OUT"
python3 - "$OUT" <<'PY'
import sys,wave
with wave.open(sys.argv[1], 'rb') as w:
    assert w.getnchannels()==1 and w.getframerate()==24000 and w.getsampwidth()==2 and w.getnframes()>0
PY
printf 'Prueba WAV superada. Configura estas variables en el alojamiento:\n'
printf 'ASTRA_LOCAL_EXEC=%s\nASTRA_MODEL_DIR=%s\nASTRA_SHERPA_BIN=%s\nASTRA_PYTHON=%s\n' "$BASE/astra-local.sh" "$ASTRA_MODEL_DIR" "$ASTRA_SHERPA_BIN" "$ASTRA_PYTHON"
