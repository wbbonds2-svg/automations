// Jarvis ears: Silero voice-activity detection + on-device speech recognition.
// The page streams 512-sample frames of 16 kHz mono audio; this worker finds where
// speech starts and stops and transcribes each finished phrase.
import { setup } from './loader.js';
import { AutoModel, Tensor, pipeline } from './transformers.min.js';

const SR = 16000, FRAME = 512;
const ASR = {
  moonshine: { id: 'onnx-community/moonshine-base-ONNX', dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' } },
  whisper: { id: 'onnx-community/whisper-base.en', dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' } },
};
const VAD_ID = 'onnx-community/silero-vad';

let vad = null, asr = null, asrKind = 'moonshine', ready = false;
let srT = null, state = null;
let mode = 'off';                 // off | wake | ptt
let chain = Promise.resolve();
// segmenter state
let prev = [], seg = [], inSpeech = false, silent = 0, voiced = 0, segFrames = 0;
const TUNE = {
  start: 0.5, keep: 0.3,          // speech probability to start / to stay in speech
  padFrames: 6,                   // ~190 ms kept before speech starts
  minVoiced: 8,                   // ~250 ms of speech before a phrase counts
  maxFrames: Math.round(18 * SR / FRAME),
};
const silenceFrames = () => Math.round((mode === 'ptt' ? 1100 : 800) / (FRAME / SR * 1000));

const post = (m, t) => self.postMessage(m, t || []);

function resetSeg() { prev = []; seg = []; inSpeech = false; silent = 0; voiced = 0; segFrames = 0; }
function resetVad() { if (state) state = new Tensor('float32', new Float32Array(2 * 128), [2, 1, 128]); }

async function init(m) {
  if (ready) { post({ type: 'ready', asr: asrKind }); return; }
  asrKind = ASR[m.asr] ? m.asr : 'moonshine';
  await setup(p => post({ type: 'progress', ...p }));
  const cb = p => { if (p.status === 'progress') post({ type: 'progress', file: p.file, loaded: p.loaded, total: p.total }); };
  vad = await AutoModel.from_pretrained(VAD_ID, { config: { model_type: 'custom' }, dtype: 'fp32', device: 'wasm', progress_callback: cb });
  srT = new Tensor('int64', [SR], []);
  state = new Tensor('float32', new Float32Array(2 * 128), [2, 1, 128]);
  const cfg = ASR[asrKind];
  asr = await pipeline('automatic-speech-recognition', cfg.id, { dtype: cfg.dtype, device: 'wasm', progress_callback: cb });
  // warm up so the first real phrase is quick
  await asr(new Float32Array(SR / 2));
  ready = true;
  post({ type: 'ready', asr: asrKind });
}

async function speechProb(frame) {
  const out = await vad({ input: new Tensor('float32', frame, [1, FRAME]), sr: srT, state });
  state = out.stateN;
  return out.output.data[0];
}

function clean(t) {
  t = String(t || '').replace(/\s+/g, ' ').trim();
  // common hallucinations on noise
  if (/^(\[.*\]|\(.*\)|thank you\.?|thanks for watching!?|you|\.+)$/i.test(t)) return '';
  return t;
}

async function transcribe(audio, tag) {
  const t0 = performance.now();
  const r = await asr(audio);
  const text = clean(r && r.text);
  post({ type: 'text', text, ms: Math.round(performance.now() - t0), sec: +(audio.length / SR).toFixed(2), mode: tag });
}

function joined(frames) {
  const out = new Float32Array(frames.length * FRAME);
  frames.forEach((f, i) => out.set(f, i * FRAME));
  return out;
}

async function endSegment(force) {
  const frames = seg; const ok = voiced >= TUNE.minVoiced || (force && voiced > 2);
  const tag = mode;
  resetSeg(); resetVad();
  post({ type: 'vad', speaking: false });
  if (!ok || !frames.length) { if (force) post({ type: 'text', text: '', ms: 0, sec: 0, mode: tag }); return; }
  await transcribe(joined(frames), tag);
}

async function onFrame(frame) {
  if (!ready || mode === 'off' || frame.length !== FRAME) return;
  const p = await speechProb(frame);
  if (!inSpeech) {
    prev.push(frame); if (prev.length > TUNE.padFrames) prev.shift();
    if (p >= TUNE.start) {
      inSpeech = true; seg = prev.slice(); prev = []; voiced = 1; silent = 0; segFrames = seg.length;
      post({ type: 'vad', speaking: true });
    }
    return;
  }
  seg.push(frame); segFrames++;
  if (p >= TUNE.keep) { voiced++; silent = 0; } else silent++;
  if (silent >= silenceFrames() || segFrames >= TUNE.maxFrames) await endSegment(false);
}

self.onmessage = (e) => {
  const m = e.data || {};
  if (m.type === 'init') { init(m).catch(err => post({ type: 'error', where: 'init', message: String(err && err.message || err) })); return; }
  if (m.type === 'mode') { chain = chain.then(() => { mode = m.mode; resetSeg(); resetVad(); }); return; }
  if (m.type === 'audio') { const f = m.data; chain = chain.then(() => onFrame(f)).catch(err => post({ type: 'error', where: 'frame', message: String(err && err.message || err) })); return; }
  if (m.type === 'flush') { chain = chain.then(() => endSegment(true)).catch(err => post({ type: 'error', where: 'flush', message: String(err && err.message || err) })); return; }
  if (m.type === 'transcribe') { chain = chain.then(() => transcribe(m.audio, 'file')).catch(err => post({ type: 'error', where: 'transcribe', message: String(err && err.message || err) })); return; }
};
