#!/bin/sh
# Parámetros: carpeta de modelos cuantizados, headers ORT 1.21.0, libonnxruntime.so.1.21.0,
# fuente SentencePiece 0.2.1 y ruta a libsentencepiece.a (CMake, SPM_ENABLE_SHARED=OFF).
set -eu
umask 077
base=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
test "$#" = 5 && test -s "$1/state.dat" || { echo 'Revisa las cinco rutas de compilación.'; exit 1; }
cp "$3" "$1/libonnxruntime.so.1"
g++ -O2 -std=c++17 -I"$2" -I"$4/src" "$base/astra.cpp" "$5" "$base/astra-compat.cpp" \
    -static-libstdc++ -static-libgcc -Wl,--wrap=__isoc23_strtol,--wrap=__isoc23_strtoul \
    -L"$1" -l:libonnxruntime.so.1 -Wl,-rpath,'$ORIGIN' -s -o "$1/astra"
chmod 700 "$1/astra"
(cd "$1" && printf '%s' 'Hola, soy Soledad.' | ./astra >/dev/null)
