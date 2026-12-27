"""Generate original, mechanically verified Spanish reasoning examples."""
import argparse
import json
import random
from pathlib import Path

def generate(count, seed):
    rng = random.Random(seed)
    seen = set()
    while len(seen) < count:
        a, b = rng.randint(1, 9999), rng.randint(1, 9999)
        kind = rng.randrange(6)
        if kind == 0:
            q, ans = f"¿Cuánto es {a} más {b}?", f"{a} + {b} = {a+b}."
        elif kind == 1:
            q, ans = f"Calcula {a} menos {b}.", f"{a} - {b} = {a-b}."
        elif kind == 2:
            q, ans = f"Multiplica {a} por {b}.", f"{a} × {b} = {a*b}."
        elif kind == 3:
            q, ans = f"Divide {a*b} entre {b}.", f"{a*b} ÷ {b} = {a}."
        elif kind == 4:
            q, ans = f"Resuelve {b}x + {a} = {b*b+a}.", f"Restamos {a} y dividimos entre {b}: x = {b}."
        else:
            q = f"Un servidor hipotético tiene {a+b} miembros, incluidos {b} bots. ¿Cuántos no son bots?"
            ans = f"Restamos los bots del total: {a+b} - {b} = {a} miembros."
        if q in seen:
            continue
        seen.add(q)
        yield {"source":"soledad-original-generated-reasoning","license":"original","text":f"Usuario: {q}\nSoledad: {ans}"}

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--count", type=int, default=100000)
    p.add_argument("--seed", type=int, default=42)
    p.add_argument("--output", type=Path, default=Path("neural/generated-reasoning.jsonl"))
    args = p.parse_args()
    if not 1 <= args.count <= 1000000:
        p.error("count must be between 1 and 1000000")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with args.output.open("w", encoding="utf-8") as f:
        for row in generate(args.count, args.seed):
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
    print(f"Generated {args.count} unique questions in {args.output}")

if __name__ == "__main__":
    main()
