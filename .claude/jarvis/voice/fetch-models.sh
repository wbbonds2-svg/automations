#!/usr/bin/env bash
# Rebuilds Jarvis's on-device voice files (not kept in git: about 180 MB).
#   voice/  transformers.js 3.8.1, onnxruntime-web wasm, phonemizer (from npm)
#   models/ Kokoro-82M (q8), Moonshine base (q8), Silero VAD and 9 Kokoro voices (from Hugging Face / npm)
# Files over 30 MB are split into .partN pieces (the artifact limit is 32 MB a file);
# models/split.json lists them and voice/loader.js joins them in the browser.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT=$PWD
HF=https://huggingface.co
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

# 1. libraries from npm
( cd "$TMP" && npm pack --silent @huggingface/transformers@3.8.1 kokoro-js@1.2.1 phonemizer@1.2.1 >/dev/null
  for f in *.tgz; do d=${f%.tgz}; mkdir -p "$d"; tar xzf "$f" -C "$d"; done )
T=$TMP/huggingface-transformers-3.8.1/package/dist
cp "$T/transformers.min.js" "$T/ort-wasm-simd-threaded.jsep.mjs" "$T/ort-wasm-simd-threaded.jsep.wasm" voice/
cp "$TMP/phonemizer-1.2.1/package/dist/phonemizer.js" voice/
mkdir -p models/onnx-community/Kokoro-82M-v1.0-ONNX/voices
for v in bm_george bm_fable bm_lewis bm_daniel bf_emma bf_isabella af_heart af_bella af_nicole; do
  cp "$TMP/kokoro-js-1.2.1/package/voices/$v.bin" models/onnx-community/Kokoro-82M-v1.0-ONNX/voices/
done

# 2. models from Hugging Face
get() { # repo path
  mkdir -p "models/$1/$(dirname "$2")"
  curl -fsSL --retry 4 -o "models/$1/$2" "$HF/$1/resolve/main/$2"
}
K=onnx-community/Kokoro-82M-v1.0-ONNX
for f in config.json tokenizer.json tokenizer_config.json onnx/model_quantized.onnx; do get $K $f; done
M=onnx-community/moonshine-base-ONNX
for f in config.json generation_config.json preprocessor_config.json special_tokens_map.json tokenizer.json tokenizer_config.json onnx/encoder_model_quantized.onnx onnx/decoder_model_merged_quantized.onnx; do get $M $f; done
get onnx-community/silero-vad onnx/model.onnx

# 3. split anything over 30 MB
python3 - "$ROOT/models" <<'PY'
import json, os, sys
root = sys.argv[1]; LIM = 30 * 1024 * 1024; split = {}
for d, _, files in os.walk(root):
    for f in files:
        p = os.path.join(d, f)
        if '.part' in f or f == 'split.json' or os.path.getsize(p) <= LIM: continue
        rel = os.path.relpath(p, root); n = 0
        with open(p, 'rb') as fh:
            while True:
                b = fh.read(LIM)
                if not b: break
                open(f'{p}.part{n}', 'wb').write(b); n += 1
        os.remove(p); split[rel] = n
old = {}
sp = os.path.join(root, 'split.json')
if os.path.exists(sp): old = json.load(open(sp))
old.update(split)
json.dump(old, open(sp, 'w'), indent=1)
print('split:', old)
PY
du -sh voice models
