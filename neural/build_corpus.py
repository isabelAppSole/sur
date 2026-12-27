"""Construye corpus UTF-8 desde JSONL autorizado.
Cada registro: {"text":"...", "source":"...", "license":"..."}
Uso: python neural/build_corpus.py datos.jsonl corpus.txt
"""
import hashlib
import json
import sys
import unicodedata
from pathlib import Path

def build(source, target):
    seen = set()
    train, validation = [], []
    allowed = {"CC0", "CC-BY-4.0", "CC-BY-SA-4.0", "public-domain", "original", "Apache-2.0", "MIT"}
    manifest = []
    with open(source, encoding="utf-8") as stream:
        for line in stream:
            item = json.loads(line)
            if item.get("license") not in allowed or not item.get("source"):
                continue
            text = unicodedata.normalize("NFC", item["text"]).strip()
            if len(text) < 40:
                continue
            digest = hashlib.sha256(text.encode()).hexdigest()
            if digest in seen:
                continue
            seen.add(digest)
            split = "validation" if int(digest[:8],16)%10 == 0 else "train"
            (validation if split == "validation" else train).append(text)
            manifest.append({"sha256":digest,"source":item["source"],"license":item["license"],"split":split})
    if not train or not validation:
        raise ValueError("Se necesitan mas documentos independientes")
    Path(target).write_text("\n\n".join(train), encoding="utf-8")
    Path(target+".val").write_text("\n\n".join(validation), encoding="utf-8")
    Path(target+".manifest.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding="utf-8")
    print("Documentos:",len(train),len(validation))

if __name__ == "__main__":
    build(sys.argv[1],sys.argv[2])
