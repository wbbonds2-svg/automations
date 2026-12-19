// Minimal Creatomate REST client: start a render, poll until it's done.
const API = 'https://api.creatomate.com/v1';

function headers() {
  if (!process.env.CREATOMATE_API_KEY) throw new Error('CREATOMATE_API_KEY is not set');
  return { Authorization: `Bearer ${process.env.CREATOMATE_API_KEY}`, 'Content-Type': 'application/json' };
}

async function call(method, path, body) {
  const res = await fetch(`${API}${path}`, { method, headers: headers(), body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  if (!res.ok) throw new Error(`Creatomate ${method} ${path} failed (${res.status}): ${text.slice(0, 500)}`);
  return JSON.parse(text);
}

export async function startRender(source) {
  const renders = await call('POST', '/renders', { source });
  const render = Array.isArray(renders) ? renders[0] : renders;
  if (!render?.id) throw new Error('Creatomate returned no render id');
  return render;
}

export function getRender(id) {
  return call('GET', `/renders/${id}`);
}

// Statuses: planned → waiting → transcribing → rendering → succeeded | failed
export async function waitForRender(id, { onStatus, intervalMs = 4000, timeoutMs = 20 * 60 * 1000 } = {}) {
  const deadline = Date.now() + timeoutMs;
  let last;
  while (Date.now() < deadline) {
    const r = await getRender(id);
    if (r.status !== last) { last = r.status; onStatus?.(r.status); }
    if (r.status === 'succeeded') return r;
    if (r.status === 'failed') throw new Error(`Render failed: ${r.error_message || 'unknown error'}`);
    await new Promise((ok) => setTimeout(ok, intervalMs));
  }
  throw new Error('Render timed out after 20 minutes');
}
