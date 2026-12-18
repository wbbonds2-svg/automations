// Jarvis's British voice: Kokoro-82M on this PC. Model and voice files come from ~/.jarvis-voice via the page
// (the installed app downloads them once); the libraries load from jsDelivr.
import { TJS } from './stt-core.js';

const MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX';
let n = 0, tts = null, loading = null, current = 0;
const waits = new Map();
const post = (m, t) => self.postMessage(m, t || []);
const getFile = rel => new Promise((res, rej) => { const id = ++n; waits.set(id, { res, rej }); post({ type: 'need', id, rel }); });

function sentences(text) {
  const parts = String(text).replace(/\s+/g, ' ').trim().split(/(?<=[.!?…])\s+(?=[A-Z0-9"'(])/);
  const out = []; let cur = '';
  for (const s of parts) { if (!cur) { cur = s; continue; } if ((cur + ' ' + s).length <= (out.length ? 240 : 90)) cur += ' ' + s; else { out.push(cur); cur = s; } }
  if (cur) out.push(cur);
  const list = out.flatMap(s => s.length <= 300 ? [s] : s.split(/(?<=[,;:])\s+/));
  // a short first piece makes speech start sooner
  if (list.length && list[0].length > 50) { const f = list[0], c = f.slice(0, 50).search(/[,;:]\s[^,;:]*$/), at = c > 12 ? c + 1 : f.lastIndexOf(' ', 38); if (at > 10) list.splice(0, 1, f.slice(0, at).trim(), f.slice(at).trim()); }
  return list.filter(Boolean);
}
async function load() {
  if (tts) return tts;
  if (!loading) loading = (async () => {
    const T = await import(TJS), env = T.env;
    env.allowLocalModels = true; env.allowRemoteModels = false; env.useBrowserCache = false; env.useCustomCache = true;
    env.localModelPath = 'https://jarvis-voice.local/models/';
    env.customCache = { async match(key) { const s = String((key && key.url) || key), i = s.indexOf('/models/'); if (i < 0) return undefined;
      try { const b = await getFile('models/' + s.slice(i + 8).split('?')[0]); return new Response(b, { headers: { 'content-length': String(b.byteLength) } }); } catch (e) { return undefined; } }, async put() {} };
    env.backends.onnx.wasm.numThreads = 1; env.backends.onnx.wasm.proxy = false;
    env.backends.onnx.wasm.wasmBinary = new Uint8Array(await getFile('ort/ort-wasm-simd-threaded.jsep.wasm'));
    // kokoro.js reads voices through this stand-in for Node's fs
    globalThis.__kokoroFS = { readFile: async p => new Uint8Array(await getFile('models/' + MODEL + '/voices/' + String(p).split('/').pop())) };
    const { KokoroTTS } = await import('./kokoro.js');
    tts = await KokoroTTS.from_pretrained(MODEL, { dtype: 'q8', device: 'wasm' });
    return tts;
  })();
  return loading;
}
async function speak(m) {
  const id = m.id; current = id;
  const t = await load(), list = sentences(m.text);
  for (let i = 0; i < list.length && current === id; i++) {
    const t0 = performance.now(), a = await t.generate(list[i], { voice: m.voice || 'bm_george', speed: m.speed || 1 });
    if (current !== id) break;
    post({ type: 'audio', id, i, n: list.length, sr: a.sampling_rate, pcm: a.audio, ms: Math.round(performance.now() - t0) }, [a.audio.buffer]);
  }
  post({ type: 'done', id, cancelled: current !== id });
}
self.onmessage = e => {
  const m = e.data || {};
  if (m.type === 'file') { const w = waits.get(m.id); waits.delete(m.id); if (w) m.error ? w.rej(new Error(m.error)) : w.res(m.bytes); return; }
  if (m.type === 'init') load().then(() => post({ type: 'ready' })).catch(err => post({ type: 'error', where: 'init', message: String((err && err.message) || err) }));
  else if (m.type === 'speak') speak(m).catch(err => post({ type: 'error', where: 'speak', id: m.id, message: String((err && err.message) || err) }));
  else if (m.type === 'cancel') current = -1;
};
