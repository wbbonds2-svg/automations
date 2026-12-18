// Jarvis's British voice: Kokoro-82M on this PC. Model and voice files come from ~/.jarvis-voice via the page
// (the installed app downloads them once); the libraries load from jsDelivr.
// Streams: the page can open a reading and keep adding sentences while Claude is still writing the answer,
// so the first words play as soon as the first sentence exists. Runs on the GPU (WebGPU, fp32) when the
// page asks for it, otherwise on the CPU (WebAssembly, q8).
import { TJS } from './stt-core.js';

const MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX';
let n = 0, tts = null, loading = null, device = 'wasm';
let cur = null, gate = Promise.resolve();
const gen = (t, text, o) => { const p = gate.then(() => t.generate(text, o)); gate = p.catch(() => {}); return p; };
// low priority (instant-reply clips): waits while anything is being read aloud, and if a reading starts while it
// waits its turn, it steps aside without generating, so speech never queues behind clips
const SKIP = {};
const idle = async () => { while (cur) await new Promise(r => setTimeout(r, 120)); };
async function genLow(t, text, o) {
  for (;;) {
    await idle();
    const p = gate.then(() => (cur ? SKIP : t.generate(text, o))); gate = p.catch(() => {});
    const r = await p; if (r !== SKIP) return r;
  }
}                       // the reading being spoken: {id, list, closed, wake}
const waits = new Map();
const post = (m, t) => self.postMessage(m, t || []);
const getFile = rel => new Promise((res, rej) => { const id = ++n; waits.set(id, { res, rej }); post({ type: 'need', id, rel }); });

// Kokoro pads every clip with silence; cut it so replies start at once and sentences flow like speech
function trim(pcm, sr, lead, tail) {
  let pk = 0; for (let k = 0; k < pcm.length; k += 4) pk = Math.max(pk, Math.abs(pcm[k]));
  const thr = Math.max(0.006, pk * 0.025); let i = 0, j = pcm.length - 1;
  while (i < pcm.length && Math.abs(pcm[i]) < thr) i++;
  while (j > i && Math.abs(pcm[j]) < thr) j--;
  if (i >= j) return pcm;
  return pcm.slice(Math.max(0, i - Math.round(lead * sr)), Math.min(pcm.length, j + 1 + Math.round(tail * sr)));
}
function sentences(text, first) {
  const parts = String(text).replace(/\s+/g, ' ').trim().split(/(?<=[.!?…])\s+(?=[A-Z0-9"'(])/);
  const out = []; let c = '';
  for (const s of parts) { if (!c) { c = s; continue; } if ((c + ' ' + s).length <= (out.length || !first ? 240 : 90)) c += ' ' + s; else { out.push(c); c = s; } }
  if (c) out.push(c);
  const list = out.flatMap(s => s.length <= 300 ? [s] : s.split(/(?<=[,;:])\s+/));
  // a short first piece makes speech start sooner
  if (first && list.length && list[0].length > 50) { const f = list[0], k = f.slice(0, 50).search(/[,;:]\s[^,;:]*$/), at = k > 12 ? k + 1 : f.lastIndexOf(' ', 38); if (at > 10) list.splice(0, 1, f.slice(0, at).trim(), f.slice(at).trim()); }
  return list.filter(Boolean);
}
async function load(dev) {
  if (tts) return tts;
  if (!loading) loading = (async () => {
    device = dev === 'webgpu' ? 'webgpu' : 'wasm';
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
    tts = await KokoroTTS.from_pretrained(MODEL, device === 'webgpu' ? { dtype: 'fp32', device: 'webgpu' } : { dtype: 'q8', device: 'wasm' });
    return tts;
  })();
  return loading;
}
async function run(r) {
  const t = await load();
  while (cur === r) {
    if (!r.list.length) { if (r.closed) break; await new Promise(w => (r.wake = w)); continue; }
    const text = r.list.shift(), t0 = performance.now();
    const a = await gen(t, text, { voice: r.voice || 'bm_george', speed: r.speed || 1 });
    if (cur !== r) break;
    const pcm = trim(a.audio, a.sampling_rate, 0.02, /[,;:\u2014\u2013]$/.test(text) ? 0.06 : 0.17);
    post({ type: 'audio', id: r.id, sr: a.sampling_rate, pcm, ms: Math.round(performance.now() - t0), chars: text.length }, [pcm.buffer]);
  }
  post({ type: 'done', id: r.id, cancelled: cur !== r });
  if (cur === r) cur = null;
}
const nudge = r => { if (r && r.wake) { const w = r.wake; r.wake = null; w(); } };
self.onmessage = e => {
  const m = e.data || {};
  if (m.type === 'file') { const w = waits.get(m.id); waits.delete(m.id); if (w) m.error ? w.rej(new Error(m.error)) : w.res(m.bytes); return; }
  if (m.type === 'init') {
    const t0 = performance.now();
    load(m.device).then(async t => { // warm up and time a short line so the page can pick the faster engine
      await t.generate('Ready.', { voice: 'bm_george' });                 // first run compiles GPU shaders
      const w0 = performance.now(); await t.generate('All set.', { voice: 'bm_george' });
      post({ type: 'ready', device, loadMs: Math.round(w0 - t0), warmMs: Math.round(performance.now() - w0) });
    }).catch(err => post({ type: 'error', where: 'init', device, message: String((err && err.message) || err) }));
  } else if (m.type === 'speak') {
    const prev = cur; cur = { id: m.id, list: sentences(m.text, true), closed: !m.open, voice: m.voice, speed: m.speed, wake: null }; nudge(prev);
    run(cur).catch(err => post({ type: 'error', where: 'speak', id: m.id, message: String((err && err.message) || err) }));
  } else if (m.type === 'more') {
    if (cur && cur.id === m.id) { cur.list.push(...sentences(m.text, false)); nudge(cur); }
  } else if (m.type === 'end') {
    if (cur && cur.id === m.id) { cur.closed = true; nudge(cur); }
  } else if (m.type === 'render') { // short phrases rendered ahead of time, so the page can play them instantly
    load().then(t => genLow(t, m.text, { voice: m.voice || 'bm_george', speed: m.speed || 1 }))
      .then(a => { const pcm = trim(a.audio, a.sampling_rate, 0.01, 0.06); post({ type: 'rendered', key: m.key, sr: a.sampling_rate, pcm }, [pcm.buffer]); })
      .catch(() => post({ type: 'rendered', key: m.key, error: true }));
  } else if (m.type === 'cancel') {
    const prev = cur; cur = null; nudge(prev);
  }
};
