// App shell: navigation, routing, live updates (SSE) and the global status bar.
import { icon } from './icons.js';
import { api, esc, $, toast, setAgentsIndex, ago, usd } from './ui.js';
import * as hq from './views/hq.js';
import * as agents from './views/agents.js';
import * as activity from './views/activity.js';
import * as tasks from './views/tasks.js';
import * as projects from './views/projects.js';
import * as approvals from './views/approvals.js';
import * as inbox from './views/inbox.js';
import * as intel from './views/intel.js';
import * as reports from './views/reports.js';
import * as library from './views/library.js';
import * as settings from './views/settings.js';

const NAV = [
  ['', 'HQ Overview', 'hq', hq],
  ['agents', 'Agents', 'users', agents],
  ['activity', 'Activity', 'pulse', activity],
  ['tasks', 'Tasks', 'tasks', tasks],
  ['projects', 'Projects', 'folder', projects],
  ['approvals', 'Approvals', 'shield', approvals],
  ['inbox', 'Inbox Intel', 'inbox', inbox],
  ['intel', 'Business Intel', 'trend', intel],
  ['reports', 'CEO Reports', 'doc', reports],
  ['library', 'Library', 'book', library],
  ['settings', 'Settings', 'gear', settings],
];

export const store = { state: null, listeners: new Set(), system: null };
let current = null;

function shell() {
  $('#app').innerHTML = `
  <div class="shell">
    <aside class="side" id="side">
      <div class="brand"><div class="brand-mark">${icon('logo')}</div><div><b id="co-name">Company HQ</b><span>AI headquarters</span></div></div>
      <nav class="nav">${NAV.map(([p, label, ic]) => `<a href="#/${p}" data-route="${p}">${icon(ic)}<span>${label}</span>${p === 'approvals' ? '<span class="badge amber hidden" id="nav-appr"></span>' : ''}</a>`).join('')}</nav>
      <div class="side-foot" id="side-foot">Connecting…</div>
    </aside>
    <div class="main">
      <header class="top">
        <button class="btn ghost icon menu-btn" id="menu" aria-label="Menu">${icon('menu')}</button>
        <h1 id="page-title">HQ</h1>
        <div class="row wrap" id="status-pills"></div>
        <div class="spacer"></div>
        <button class="btn" id="btn-cycle" title="Ask the CEO to run a strategic review now">${icon('crown')}<span>Run CEO cycle</span></button>
        <button class="btn primary" id="btn-task">${icon('plus')}<span>New task</span></button>
      </header>
      <main class="page" id="page"></main>
    </div>
  </div>`;
  $('#menu').onclick = () => document.body.classList.toggle('nav-open');
  $('#btn-task').onclick = () => tasks.openTaskModal();
  $('#btn-cycle').onclick = async () => {
    try { await api('/commands', { body: { kind: 'run_ceo_cycle' } }); toast('CEO strategic review queued — watch the HQ floor.'); }
    catch (e) { toast(e.message, true); }
  };
}

export function renderStatus(sys) {
  if (!sys) return;
  store.system = sys;
  const pct = Math.min(100, (sys.budget.spent_today / Math.max(0.01, sys.budget.daily)) * 100);
  const g = sys.integrations.gmail;
  $('#status-pills').innerHTML = `
    <span class="pill ${sys.worker.online ? 'ok' : 'bad'}" title="Background worker ${sys.worker.online ? 'heartbeat ' + ago(sys.worker.heartbeat) : 'is not running — start it with npm start'}"><span class="led"></span>Worker <b>${sys.worker.online ? 'online' : 'offline'}</b></span>
    <a class="pill click ${sys.ai.configured ? 'ok' : 'bad'}" href="#/settings" title="${sys.ai.configured ? esc(sys.ai.model) : 'Set ANTHROPIC_API_KEY in hq/.env'}"><span class="led"></span>AI <b>${sys.ai.configured ? 'connected' : 'not configured'}</b></a>
    <a class="pill click hide-sm hide-md ${g.status === 'connected' ? 'ok' : g.status === 'error' ? 'bad' : 'warn'}" href="#/settings"><span class="led"></span>Gmail <b>${g.status === 'connected' ? 'connected' : g.status === 'error' ? 'error' : 'disconnected'}</b></a>
    <span class="pill hide-sm" title="AI spend today (UTC) vs daily budget">Budget <b class="mono">${usd(sys.budget.spent_today)}</b><span class="budget-bar ${pct > 80 ? 'hot' : ''}"><i style="width:${pct}%"></i></span><span class="mono">${usd(sys.budget.daily)}</span></span>
    <span class="pill hide-sm hide-md ${sys.autonomy ? '' : 'warn'}" title="Scheduled CEO cycles & reports">${icon('clock')} ${sys.autonomy ? `Next review <b>${sys.next_ceo_cycle ? ago(sys.next_ceo_cycle) : 'on worker start'}</b>` : '<b>Autonomy off</b>'}</span>`;
  $('#btn-cycle').disabled = !sys.ai.configured;
  $('#side-foot').innerHTML = `${sys.worker.online ? '● Operating 24/7' : '○ Worker offline'}<br><span class="tiny">Model: ${esc(sys.ai.model)} · effort ${esc(sys.ai.effort)}</span>`;
}

function setApprovalsBadge(n) {
  const b = $('#nav-appr'); if (!b) return;
  b.textContent = n; b.classList.toggle('hidden', !n);
}

async function loadState() {
  store.state = await api('/state');
  setAgentsIndex(store.state.agents);
  $('#co-name').textContent = store.state.company.name + ' HQ';
  document.title = store.state.company.name + ' HQ';
  renderStatus(store.state.system);
  setApprovalsBadge(store.state.metrics.approvals_pending);
}

let es;
function connectStream() {
  es?.close();
  es = new EventSource('/api/stream');
  es.onmessage = (m) => {
    const p = JSON.parse(m.data);
    setAgentsIndex(p.agents);
    if (store.state) store.state.agents = p.agents;
    renderStatus(p.system);
    if (p.events.length && store.state) {
      store.state.events = [...p.events.slice().reverse(), ...store.state.events].slice(0, 60);
      if (p.events.some((e) => /approval/.test(e.type))) api('/state').then((s) => { store.state = s; setApprovalsBadge(s.metrics.approvals_pending); }).catch(() => {});
    }
    current?.mod.live?.(p);
  };
  es.onerror = () => { $('#side-foot') && ($('#side-foot').textContent = 'Reconnecting to HQ…'); };
}

async function route() {
  const hash = location.hash.replace(/^#\/?/, '');
  const [path, query] = hash.split('?');
  const [seg, ...rest] = path.split('/');
  if (seg === 'login') return renderLogin();
  if (!$('.shell')) { shell(); await bootData(); }
  const entry = NAV.find(([p]) => p === seg) || NAV[0];
  document.body.classList.remove('nav-open');
  document.querySelectorAll('.nav a').forEach((a) => a.classList.toggle('active', a.dataset.route === entry[0]));
  $('#page-title').textContent = entry[1];
  const page = $('#page');
  current = { mod: entry[3] };
  page.innerHTML = '<div class="empty">Loading…</div>';
  try {
    await entry[3].render(page, { id: rest[0], rest, query: new URLSearchParams(query || '') });
  } catch (e) {
    page.innerHTML = `<div class="notice">${icon('alert')}<div>${esc(e.message)}</div></div>`;
  }
  window.scrollTo(0, 0);
}

async function bootData() {
  try { await loadState(); connectStream(); } catch (e) { if (!/Login/.test(e.message)) toast(e.message, true); }
}

function renderLogin() {
  es?.close();
  $('#app').innerHTML = `<div class="login"><form class="panel col" id="login">
    <div class="brand" style="padding:0 0 6px"><div class="brand-mark">${icon('logo')}</div><div><b>Company HQ</b><span>Owner access</span></div></div>
    <label class="f">Dashboard password<input class="in" type="password" name="password" autofocus required></label>
    <button class="btn primary">Enter HQ</button><div class="small mute" id="login-err"></div></form></div>`;
  $('#login').onsubmit = async (e) => {
    e.preventDefault();
    try { await api('/login', { body: { password: e.target.password.value } }); location.hash = '#/'; location.reload(); }
    catch (err) { $('#login-err').textContent = err.message; }
  };
}

window.addEventListener('hashchange', route);
(async () => {
  const auth = await api('/auth').catch(() => ({ required: false, authed: true }));
  if (auth.required && !auth.authed) { location.hash = '#/login'; return renderLogin(); }
  route();
})();
// Refresh relative timestamps and status bar periodically.
setInterval(() => { if (store.system) renderStatus(store.system); current?.mod.tick?.(); }, 15000);
