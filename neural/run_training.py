"""Run offline on a dedicated training machine, not the Discord host."""
import argparse
import subprocess
import sys
from pathlib import Path

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--count", type=int, default=200000)
    p.add_argument("--steps", type=int, default=10000)
    p.add_argument("--output", type=Path, default=Path("neural-data"))
    p.add_argument("--allow-cpu", action="store_true")
    args = p.parse_args()
    if not 1 <= args.count <= 1000000 or args.steps < 1:
        p.error("Invalid count or steps")
    import torch
    if not torch.cuda.is_available() and not args.allow_cpu:
        p.error("CUDA GPU required by default; CPU training is very slow")
    root = Path(__file__).resolve().parent
    out = args.output.resolve()
    out.mkdir(parents=True, exist_ok=True)
    checkpoint = out / "soledad.pt"
    if checkpoint.exists():
        p.error("Checkpoint already exists; choose a new output directory")
    subprocess.run([sys.executable, str(root / "prepare_corpus.py"),
                    "--count", str(args.count), "--output", str(out)], check=True)
    subprocess.run([sys.executable, str(root / "train.py"),
                    str(out / "corpus.txt"), str(checkpoint), str(args.steps)], check=True)
    print("Experimental checkpoint:", checkpoint)

if __name__ == "__main__":
    main()
