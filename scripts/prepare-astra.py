#!/usr/bin/env python3
import argparse
import json
import os
from pathlib import Path
import shutil
import wave
import zipfile

p = argparse.ArgumentParser()
p.add_argument("archive", type=Path)
p.add_argument("destination", type=Path)
a = p.parse_args()
required = ["manifest.json", "MODEL_LICENSE.txt", "VOICE_ATTRIBUTION.md",
    "models/flow_lm_flow.onnx", "models/flow_lm_main.onnx",
    "models/mimi_decoder.onnx", "models/mimi_encoder.onnx",
    "models/text_conditioner.onnx", "models/tokenizer.model", "voz/mi-voz.wav"]
os.umask(0o077)
dest = a.destination.resolve()
with zipfile.ZipFile(a.archive) as z:
    manifest = json.loads(z.read("manifest.json"))
    if manifest.get("id") != "spanish-fp32":
        raise SystemExit("Paquete incompatible")
    for name in required:
        info = z.getinfo(name)
        if info.file_size <= 0 or info.file_size > 350_000_000:
            raise SystemExit("Archivo incompatible: " + name)
    dest.mkdir(mode=0o700, parents=True, exist_ok=False)
    try:
        for name in required:
            target = dest / name
            target.parent.mkdir(parents=True, exist_ok=True)
            with z.open(name) as src, target.open("xb") as out:
                shutil.copyfileobj(src, out)
        with wave.open(str(dest / "voz/mi-voz.wav"), "rb") as w:
            print("Referencia:", w.getframerate(), "Hz,", w.getnchannels(), "canales")
        print("Modelos preparados en", dest)
    except BaseException:
        shutil.rmtree(dest)
        raise
