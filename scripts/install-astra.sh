#!/bin/sh
set -eu
umask 077
cd "$(dirname "$0")/.."
if [ "$#" -gt 0 ]; then
    if [ -e astra-local ]; then echo "Ya existe astra-local. Conserva una copia antes de reemplazarla."; exit 1; fi
    unzip -q "$1" 'astra-local/*'
fi
test -f astra-local/astra || { echo "Extrae astra-local al lado de index.js"; exit 1; }
chmod 700 astra-local astra-local/astra
chmod 600 astra-local/state.dat
(cd astra-local && sha256sum -c SHA256SUMS)
node -e "const a=require('./utils/nexus/astra'); a.render('Hola, soy Soledad.').then(b=>console.log(a.status(),b.length,'bytes WAV')).catch(e=>{console.error(e.message); process.exitCode=1})"
