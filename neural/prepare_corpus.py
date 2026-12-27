"""Offline preparation; never called from the Discord request loop."""
import argparse
import json
import shutil
from pathlib import Path
from generate_reasoning import generate
from build_corpus import build

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--count", type=int, default=200000)
    p.add_argument("--output", type=Path, default=Path("neural-data"))
    args = p.parse_args()
    if not 1 <= args.count <= 1000000:
        p.error("count must be between 1 and 1000000")
    args.output.mkdir(parents=True, exist_ok=True)
    source = args.output / "combined.jsonl"
    with source.open("w", encoding="utf-8") as f:
        seed = Path(__file__).with_name("seed.jsonl")
        f.write(seed.read_text(encoding="utf-8").rstrip() + "\n")
        for row in generate(args.count, 42):
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
    build(str(source), str(args.output / "corpus.txt"))

if __name__ == "__main__":
    main()
