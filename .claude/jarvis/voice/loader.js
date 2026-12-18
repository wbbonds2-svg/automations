// Shared model loading for Jarvis's voice workers.
// Models ship as this artifact's own files under ../models/. Files over the
// 32 MB artifact limit are split into .partN pieces listed in models/split.json;
// the custom cache below joins them back together and keeps every model in the
// browser's Cache Storage so it downloads once.
import { env } from './transformers.min.js';

const ROOT = new URL('../', import.meta.url).href;          // artifact root
const MODELS = ROOT + 'models/';
const CACHE_NAME = 'jarvis-models-v1';
const KEY_HOST = 'https://jarvis-models.local/';            // stable cache keys across republishes

let split = {};
let progress = () => {};
let store = null;

function rel(key) {
  const s = String(key && key.url ? key.url : key);
  const i = s.indexOf('/models/');
  return i < 0 ? null : s.slice(i + 8).split('?')[0];
}

async function openStore() {
  if (store !== null) return store;
  try { store = await caches.open(CACHE_NAME); } catch (e) { store = false; }
  return store;
}

async function fetchParts(path, n) {
  const chunks = [];
  let got = 0, total = 0;
  const sizes = [];
  for (let i = 0; i < n; i++) {
    const r = await fetch(MODELS + path + '.part' + i);
    if (!r.ok) throw new Error('Missing model piece ' + path + '.part' + i + ' (' + r.status + ')');
    sizes[i] = Number(r.headers.get('content-length')) || 0;
    total = sizes.reduce((a, b) => a + b, 0);
    const reader = r.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value); got += value.length;
      progress({ file: path, loaded: got, total: Math.max(total, got), part: i + 1, parts: n });
    }
  }
  const out = new Uint8Array(got);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

const customCache = {
  async match(key) {
    const p = rel(key);
    if (!p) return undefined;
    const c = await openStore();
    if (c) {
      try { const hit = await c.match(KEY_HOST + p); if (hit) return hit; } catch (e) {}
    }
    if (split[p]) {
      const bytes = await fetchParts(p, split[p]);
      const res = new Response(bytes, { headers: { 'content-length': String(bytes.length), 'content-type': 'application/octet-stream' } });
      if (c) { try { await c.put(KEY_HOST + p, res.clone()); } catch (e) {} }
      return res;
    }
    return undefined;
  },
  async put(key, response) {
    const p = rel(key);
    const c = await openStore();
    if (!p || !c) return;
    try { await c.put(KEY_HOST + p, response); } catch (e) {}
  },
};

export async function setup(onProgress) {
  if (onProgress) progress = onProgress;
  env.allowLocalModels = true;
  env.allowRemoteModels = false;
  env.localModelPath = MODELS;
  env.useBrowserCache = false;
  env.useCustomCache = true;
  env.customCache = customCache;
  env.backends.onnx.wasm.wasmPaths = new URL('./', import.meta.url).href;
  env.backends.onnx.wasm.numThreads = (self.crossOriginIsolated && navigator.hardwareConcurrency > 2) ? Math.min(4, navigator.hardwareConcurrency - 1) : 1;
  env.backends.onnx.wasm.proxy = false;
  try {
    const r = await fetch(MODELS + 'split.json');
    if (r.ok) split = await r.json();
  } catch (e) {}
  return { root: ROOT };
}

// Is a model already in Cache Storage? Lets the page say "ready" without downloading.
export async function cached(paths) {
  const c = await openStore();
  if (!c) return false;
  for (const p of paths) {
    try { if (!(await c.match(KEY_HOST + p))) return false; } catch (e) { return false; }
  }
  return true;
}
