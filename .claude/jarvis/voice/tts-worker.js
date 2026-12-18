// Jarvis voice: Kokoro-82M text-to-speech running on this computer.
// Speaks sentence by sentence so the first words play while the rest renders.
import { setup } from './loader.js';
import { KokoroTTS } from './kokoro.js';

const MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX';
let tts = null, loading = null, current = 0;
const post = (m, t) => self.postMessage(m, t || []);

function sentences(text) {
  const out = [];
  const parts = String(text).replace(/\s+/g, ' ').trim().split(/(?<=[.!?…])\s+(?=[A-Z0-9"'(])/);
  let cur = '';
  for (const s of parts) {
    if (!cur) { cur = s; continue; }
    // keep the first chunk short so speech starts fast; later chunks can be longer
    const lim = out.length === 0 ? 90 : 240;
    if ((cur + ' ' + s).length <= lim) cur += ' ' + s; else { out.push(cur); cur = s; }
  }
  if (cur) out.push(cur);
  // break any very long sentence at commas
  const list = out.flatMap(s => s.length <= 300 ? [s] : s.split(/(?<=[,;:])\s+/));
  // the first piece decides how soon speech starts: keep it to a few words
  if (list.length && list[0].length > 60) {
    const f = list[0], cut = f.slice(0, 60).search(/[,;:—-]\s[^,;:]*$/);
    const at = cut > 15 ? cut + 1 : f.lastIndexOf(' ', 45);
    if (at > 10) list.splice(0, 1, f.slice(0, at).trim(), f.slice(at).trim());
  }
  return list.filter(Boolean);
}

async function load() {
  if (tts) return tts;
  if (!loading) loading = (async () => {
    await setup(p => post({ type: 'progress', ...p }));
    tts = await KokoroTTS.from_pretrained(MODEL, {
      dtype: 'q8', device: 'wasm',
      progress_callback: p => { if (p.status === 'progress') post({ type: 'progress', file: p.file, loaded: p.loaded, total: p.total }); },
    });
    return tts;
  })();
  return loading;
}

async function speak(m) {
  const id = m.id; current = id;
  const t = await load();
  const list = sentences(m.text);
  for (let i = 0; i < list.length; i++) {
    if (current !== id) break;
    const t0 = performance.now();
    const audio = await t.generate(list[i], { voice: m.voice || 'bm_george', speed: m.speed || 1 });
    if (current !== id) break;
    const pcm = audio.audio;
    post({ type: 'audio', id, i, n: list.length, sr: audio.sampling_rate, pcm, ms: Math.round(performance.now() - t0) }, [pcm.buffer]);
  }
  post({ type: 'done', id, cancelled: current !== id });
}

self.onmessage = (e) => {
  const m = e.data || {};
  if (m.type === 'init') {
    load().then(() => post({ type: 'ready' })).catch(err => post({ type: 'error', where: 'init', message: String(err && err.message || err) }));
  } else if (m.type === 'speak') {
    speak(m).catch(err => post({ type: 'error', where: 'speak', id: m.id, message: String(err && err.message || err) }));
  } else if (m.type === 'cancel') {
    current = -1;
  }
};
