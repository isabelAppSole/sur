#!/usr/bin/env python3
"""Run on a machine with ample RAM, not on the 500 MB bot host."""
import argparse
from pathlib import Path
import shutil
import tempfile
from onnxruntime.quantization import quantize_dynamic, QuantType
import onnx

p = argparse.ArgumentParser()
p.add_argument("source", type=Path)
p.add_argument("destination", type=Path)
a = p.parse_args()
src, dst = a.source.resolve(), a.destination.resolve()
if dst.exists() or src in dst.parents:
    raise SystemExit("Use a new destination outside the source")
dst.parent.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory(dir=dst.parent) as temp:
    stage = Path(temp) / "astra"
    shutil.copytree(src, stage)
    for model in sorted((src / "models").glob("*.onnx")):
        target = stage / "models" / model.name
        candidate = target.with_suffix(".int8.onnx")
        quantize_dynamic(str(model), str(candidate), weight_type=QuantType.QInt8,
                         op_types_to_quantize=["MatMul", "Gemm"])
        onnx.checker.check_model(str(candidate))
        if candidate.stat().st_size < target.stat().st_size:
            candidate.replace(target)
        else:
            candidate.unlink()
        print(model.name, model.stat().st_size, target.stat().st_size, flush=True)
    stage.rename(dst)
print("Experimental package:", dst)
print("Validate audio quality, runtime compatibility and peak RSS before deployment.")
