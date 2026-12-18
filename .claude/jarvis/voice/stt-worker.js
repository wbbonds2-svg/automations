// Runs Jarvis's ears (stt-core.js) off the page's main thread. File bytes come from the page,
// which reads them from ~/.jarvis-voice with the desktop app's file access.
import { createSTT } from './stt-core.js';

let n = 0;
const waits = new Map();
const getFile = rel => new Promise((res, rej) => { const id = ++n; waits.set(id, { res, rej }); self.postMessage({ type: 'need', id, rel }); });
const core = createSTT({ getFile, emit: (m, t) => self.postMessage(m, t || []) });

self.onmessage = e => {
  const m = e.data || {};
  if (m.type === 'file') {
    const w = waits.get(m.id); waits.delete(m.id);
    if (w) m.error ? w.rej(new Error(m.error)) : w.res(m.bytes);
    return;
  }
  core.handle(m);
};
