#!/usr/bin/env python3
import os, sys, json, tempfile, subprocess
from pathlib import Path
import sentencepiece as spm

def main():
    root = Path(os.environ["ASTRA_MODEL_DIR"]).resolve()
    models = root / "models"
    text = sys.stdin.read(4000).strip()
    if not text:
        raise ValueError("Texto vacio")
    with tempfile.TemporaryDirectory(prefix="astra-") as tmp:
        tmp = Path(tmp)
        sp = spm.SentencePieceProcessor(model_file=str(models / "tokenizer.model"))
        vocab = {sp.id_to_piece(i): i for i in range(sp.get_piece_size())}
        scores = {sp.id_to_piece(i): sp.get_score(i) for i in range(sp.get_piece_size())}
        (tmp / "vocab.json").write_text(json.dumps(vocab, ensure_ascii=False))
        (tmp / "token_scores.json").write_text(json.dumps(scores, ensure_ascii=False))
        out = tmp / "audio.wav"
        args = [os.environ.get("ASTRA_SHERPA_BIN", "sherpa-onnx-offline-tts")]
        for key, name in [("lm-flow","flow_lm_flow"),("lm-main","flow_lm_main"),("encoder","mimi_encoder"),("decoder","mimi_decoder"),("text-conditioner","text_conditioner")]:
            args.append("--pocket-"+key+"="+str(models / (name+".onnx")))
        args += ["--pocket-vocab-json="+str(tmp/"vocab.json"),
                 "--pocket-token-scores-json="+str(tmp/"token_scores.json"),
                 "--reference-audio="+str(root/"voz/mi-voz.wav"),
                 "--num-threads=1","--num-steps=1","--output-filename="+str(out), "--", text]
        subprocess.run(args, stdout=sys.stderr, check=True, timeout=100)
        subprocess.run([os.environ.get("ASTRA_FFMPEG","ffmpeg"),"-nostdin","-v","error","-i",str(out),"-ac","1","-ar","24000","-c:a","pcm_s16le",str(tmp/"normalized.wav")],check=True,timeout=10)
        import wave
        import io
        with wave.open(str(tmp/"normalized.wav"),"rb") as src:
            buf=io.BytesIO()
            with wave.open(buf,"wb") as dst:
                dst.setparams(src.getparams())
                dst.writeframes(src.readframes(src.getnframes()))
        sys.stdout.buffer.write(buf.getvalue())

if __name__ == "__main__":
    main()
