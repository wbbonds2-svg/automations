// Shared UI helpers: escaping, formatting, API, modal, toast, small components.
import { icon } from './icons.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export async function api(path, opts = {}) {
  const res = await fetch('/api' + path, {
    method: opts.method || (opts.body ? 'POST' : 'GET'),
    headers: opts.body ? { 'Content-Type': 'application/json' } : {},
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !path.startsWith('/login')) { location.hash = '#/login'; throw new Error('Login required'); }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

// SQLite datetime('now') strings are UTC without a zone marker.
export function toDate(s) {
  if (!s) return null;
  if (s instanceof Date) return s;
  return new Date(/[zZ]|[+-]\d\d:\d\d$/.test(s) ? s : s.replace(' ', 'T') + 'Z');
}
export function ago(s) {
  const d = toDate(s); if (!d) return '—';
  const sec = Math.round((Date.now() - d.getTime()) / 1000);
  if (sec < -60) return 'in ' + dur(-sec);
  if (sec < 10) return 'just now';
  return dur(sec) + ' ago';
}
export function dur(sec) {
  if (sec < 60) return `${sec}s`;
  if (sec < 3600) return `${Math.round(sec / 60)}m`;
  if (sec < 86400) return `${Math.round(sec / 3600)}h`;
  return `${Math.round(sec / 86400)}d`;
}
export const fmtDate = (s) => { const d = toDate(s); return d ? d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'; };
export const money = (n, digits = 0) => '$' + Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: digits, minimumFractionDigits: digits });
export const usd = (n) => '$' + Number(n || 0).toFixed(Number(n) < 1 ? 3 : 2);
export const num = (n) => Number(n || 0).toLocaleString();

export const STATUS_LABEL = {
  idle: 'Idle', thinking: 'Thinking', researching: 'Researching', working: 'Working', communicating: 'Communicating',
  building: 'Building', reviewing: 'Reviewing', waiting_approval: 'Awaiting approval', completed: 'Completed', paused: 'Paused', error: 'Error',
};
export const TASK_STATUS_COLOR = { proposed: 'violet', queued: 'blue', in_progress: 'green', blocked: 'amber', awaiting_approval: 'amber', completed: 'green', failed: 'red', cancelled: '' };
export const taskStatus = (s) => `<span class="badge dot status-chip ${TASK_STATUS_COLOR[s] || ''}">${esc(String(s).replace(/_/g, ' '))}</span>`;
export const prio = (p) => `<span class="prio p${p}" title="Priority ${p} (1 = critical)">P${p}</span>`;

let AGENTS = {};
export const setAgentsIndex = (list) => { AGENTS = Object.fromEntries(list.map((a) => [a.id, a])); };
export const agentsIndex = () => AGENTS;
export function agentChip(id) {
  if (!id) return '<span class="mute">—</span>';
  if (id === 'owner') return `<span class="agent-chip" style="--ac:#fff"><i></i>Owner</span>`;
  if (id === 'system') return `<span class="agent-chip" style="--ac:#6c7d7a"><i></i>Scheduler</span>`;
  const a = AGENTS[id];
  return `<a class="agent-chip" href="#/agents/${esc(id)}" style="--ac:${a?.color || '#888'}"><i></i>${esc(a?.name || id)}</a>`;
}
export function avatar(a, extra = '') {
  return `<div class="avatar ${extra}" style="--ac:${a.color}"><div class="fx"></div><div class="ring"></div><div class="core">${icon(a.glyph)}</div></div>`;
}

export function toast(msg, err = false) {
  const el = document.createElement('div');
  el.className = 'toast' + (err ? ' err' : '');
  el.textContent = msg;
  document.getElementById('toasts').appendChild(el);
  setTimeout(() => el.remove(), err ? 6000 : 3500);
}

/** Open a modal. `body` is HTML. Returns {el, close}. onSubmit(form) may return false to keep open. */
export function modal({ title, body, actions = '', wide = false, onMount }) {
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="modal-h"><h2 class="grow">${title}</h2><button class="btn ghost icon" data-close aria-label="Close">${icon('x')}</button></div>
    <div class="modal-b">${body}</div>${actions ? `<div class="modal-f">${actions}</div>` : ''}</div>`;
  const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  ov.addEventListener('click', (e) => { if (e.target === ov || e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(ov);
  onMount?.(ov, close);
  return { el: ov, close };
}

export function confirmBox(title, text, okLabel = 'Confirm', danger = false) {
  return new Promise((resolve) => {
    let done = false;
    const m = modal({
      title: esc(title), body: `<p class="ink2" style="margin:0">${esc(text)}</p>`,
      actions: `<button class="btn" data-close>Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${esc(okLabel)}</button>`,
      onMount: (el, close) => el.querySelector('[data-ok]').onclick = () => { done = true; close(); resolve(true); },
    });
    const obs = new MutationObserver(() => { if (!document.body.contains(m.el)) { obs.disconnect(); if (!done) resolve(false); } });
    obs.observe(document.body, { childList: true });
  });
}

export const emptyState = (title, text = '') => `<div class="empty"><b>${esc(title)}</b>${esc(text)}</div>`;

let markedMod;
export async function md(text) {
  markedMod ||= await import('/vendor/marked.js');
  const html = markedMod.marked.parse(String(text || ''), { gfm: true, breaks: false });
  return sanitize(html);
}
// Minimal sanitizer for model-written Markdown: strip scripts, event handlers and js: URLs.
function sanitize(html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  t.content.querySelectorAll('script,style,iframe,object,embed,form,input,button,link,meta').forEach((n) => n.remove());
  t.content.querySelectorAll('*').forEach((n) => {
    for (const a of [...n.attributes]) {
      if (/^on/i.test(a.name) || (/^(href|src|xlink:href)$/i.test(a.name) && /^\s*(javascript|data|vbscript):/i.test(a.value))) n.removeAttribute(a.name);
    }
    if (n.tagName === 'A') { n.setAttribute('target', '_blank'); n.setAttribute('rel', 'noopener noreferrer'); }
  });
  return t.innerHTML;
}

export function formData(form) {
  const o = {};
  for (const el of form.querySelectorAll('[name]')) {
    if (el.type === 'checkbox') o[el.name] = el.checked;
    else if (el.multiple) o[el.name] = [...el.selectedOptions].map((x) => x.value);
    else o[el.name] = el.value;
  }
  return o;
}

export function eventIcon(type) {
  if (/^task_completed|accepted|approved/.test(type)) return 'check';
  if (/lead/.test(type)) return 'target';
  if (/email|inbox/.test(type)) return 'mail';
  if (/approval/.test(type)) return 'shield';
  if (/project/.test(type)) return 'folder';
  if (/report/.test(type)) return 'doc';
  if (/build/.test(type)) return 'code';
  if (/message|proposal|proposed|created/.test(type)) return 'send';
  if (/research/.test(type)) return 'radar';
  if (/fail|error|blocked|budget/.test(type)) return 'alert';
  if (/cycle/.test(type)) return 'crown';
  return 'pulse';
}
export function feedItem(e) {
  const a = AGENTS[e.agent_id];
  const color = a?.color || (e.agent_id ? '#888' : '#cfd8d6');
  const type = e.type.replace(/_/g, ' ');
  return `<li data-id="${e.id}">
    <div class="av" style="color:${color};border-color:${color}33">${icon(eventIcon(e.type))}</div>
    <div><div class="msg">${esc(e.message)}</div>
    <div class="meta"><span title="${esc(fmtDate(e.ts))}">${ago(e.ts)}</span><span>${esc(type)}</span>${e.task_id ? `<a href="#/tasks/${e.task_id}">task #${e.task_id}</a>` : ''}</div></div></li>`;
}
