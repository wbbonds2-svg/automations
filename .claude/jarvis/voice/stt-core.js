// Jarvis ears: Silero voice-activity detection + Moonshine speech recognition, on this computer.
// Shared by voice/stt-worker.js and the page itself (when a worker can't load the library).
// The model and runtime files are not part of the page: the installed app downloads them once
// from Hugging Face and jsDelivr into ~/.jarvis-voice, and getFile(rel) hands their bytes over.
export const TJS = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js';
const SR = 16000, FRAME = 512;
const VAD_ID = 'onnx-community/silero-vad', ASR_ID = 'onnx-community/moonshine-base-ONNX';

export function createSTT({ getFile, emit }) {
  let T = null, vad = null, asr = null, ready = false, srT = null, state = null, mode = 'off';
  let chain = Promise.resolve(), prev = [], seg = [], inSpeech = false, silent = 0, voiced = 0;
  const PAD = 10, MIN_VOICED = 8, MAX = Math.round(18 * SR / FRAME);
  const silence = () => Math.round((mode === 'ptt' ? 1400 : 1100) / (FRAME / SR * 1000));
  const reset = () => { prev = []; seg = []; inSpeech = false; silent = 0; voiced = 0; };
  const resetVad = () => { if (T) state = new T.Tensor('float32', new Float32Array(256), [2, 1, 128]); };
  const err = (where, e) => emit({ type: 'error', where, message: String((e && e.message) || e) });

  async function init() {
    if (ready) { emit({ type: 'ready', asr: 'moonshine' }); return; }
    T = await import(TJS);
    const env = T.env;
    env.backends.onnx.wasm.numThreads = 1;
    env.backends.onnx.wasm.proxy = false;
    if (!getFile) { // no file access: let the library fetch from Hugging Face itself (works only where the app allows it)
      env.allowLocalModels = false; env.allowRemoteModels = true; env.useBrowserCache = true;
    } else {
    env.allowLocalModels = true; env.allowRemoteModels = false;
    env.localModelPath = 'https://jarvis-voice.local/models/';
    env.useBrowserCache = false; env.useCustomCache = true;
    env.customCache = {
      async match(key) {
        const s = String((key && key.url) || key), i = s.indexOf('/models/');
        if (i < 0) return undefined;
        try { const b = await getFile('models/' + s.slice(i + 8).split('?')[0]); return new Response(b, { headers: { 'content-length': String(b.byteLength) } }); }
        catch (e) { return undefined; }
      },
      async put() {},
    };
    env.backends.onnx.wasm.wasmBinary = new Uint8Array(await getFile('ort/ort-wasm-simd-threaded.jsep.wasm'));
    }
    vad = await T.AutoModel.from_pretrained(VAD_ID, { config: { model_type: 'custom' }, dtype: 'fp32', device: 'wasm' });
    srT = new T.Tensor('int64', [SR], []);
    resetVad();
    asr = await T.pipeline('automatic-speech-recognition', ASR_ID, { dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' }, device: 'wasm' });
    await asr(new Float32Array(SR / 2));
    ready = true;
    emit({ type: 'ready', asr: 'moonshine' });
  }
  const clean = t => { t = String(t || '').replace(/\s+/g, ' ').trim(); return /^(\[.*\]|\(.*\)|thank you\.?|thanks for watching!?|you|\.+)$/i.test(t) ? '' : t; };
  async function transcribe(audio, tag) {
    const t0 = performance.now(), r = await asr(audio);
    emit({ type: 'text', text: clean(r && r.text), ms: Math.round(performance.now() - t0), sec: +(audio.length / SR).toFixed(2), mode: tag });
  }
  async function endSeg(force) {
    const frames = seg, ok = voiced >= MIN_VOICED || (force && voiced > 2), tag = mode;
    reset(); resetVad(); emit({ type: 'vad', speaking: false });
    if (!ok || !frames.length) { if (force) emit({ type: 'text', text: '', ms: 0, sec: 0, mode: tag }); return; }
    const a = new Float32Array(frames.length * FRAME); frames.forEach((f, i) => a.set(f, i * FRAME));
    await transcribe(a, tag);
  }
  async function frame(f) {
    if (!ready || mode === 'off' || f.length !== FRAME) return;
    const out = await vad({ input: new T.Tensor('float32', f, [1, FRAME]), sr: srT, state });
    state = out.stateN; const p = out.output.data[0];
    if (!inSpeech) {
      prev.push(f); if (prev.length > PAD) prev.shift();
      if (p >= 0.5) { inSpeech = true; seg = prev.slice(); prev = []; voiced = 1; silent = 0; emit({ type: 'vad', speaking: true }); }
      return;
    }
    seg.push(f);
    if (p >= 0.3) { voiced++; silent = 0; } else silent++;
    if (silent >= silence() || seg.length >= MAX) await endSeg(false);
  }
  return {
    handle(m) {
      if (m.type === 'init') init().catch(e => err('init', e));
      else if (m.type === 'mode') chain = chain.then(() => { mode = m.mode; reset(); resetVad(); });
      else if (m.type === 'audio') { const f = m.data; chain = chain.then(() => frame(f)).catch(e => err('frame', e)); }
      else if (m.type === 'flush') chain = chain.then(() => endSeg(true)).catch(e => err('flush', e));
      else if (m.type === 'transcribe') chain = chain.then(() => transcribe(m.audio, 'file')).catch(e => err('transcribe', e));
    },
  };
}
