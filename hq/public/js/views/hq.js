// HQ Overview: the living floor plan + company pulse.
// Every animation here is driven by real agent status and real events from the worker.
import { icon } from '../icons.js';
import { api, esc, $, $$, avatar, STATUS_LABEL, feedItem, money, num, agentChip, ago, emptyState, agentsIndex, toast } from '../ui.js';
import { store } from '../app.js';

// Station layout in % of the floor.
const POS = {
  ceo: [50, 50],
  sales: [16, 16], research: [50, 14], email: [84, 16],
  marketing: [12, 50], builder: [88, 50],
  finance: [28, 85], operations: [72, 85],
};
const ZONES = [['Revenue', 30, 3], ['Inbox', 64, 3], ['Growth', 2.5, 33], ['Product', 91, 33], ['Finance', 2.5, 96], ['Operations', 90, 96]];

let root;

export async function render(el) {
  root = el;
  const s = await api('/state');
  store.state = s;
  const agents = s.agents;
  const sys = s.system;
  const notices = [];
  if (!sys.ai.configured) notices.push(`<div class="notice">${icon('alert')}<div><b>AI engine not configured.</b> Agents cannot think or work until you add <code>ANTHROPIC_API_KEY</code> to <code>hq/.env</code> and restart. Everything below is real data — agents show idle because they are idle.</div></div>`);
  if (!sys.worker.online) notices.push(`<div class="notice">${icon('alert')}<div><b>Background worker offline.</b> Scheduled cycles and task execution run in the worker process. Start everything with <code>npm start</code> (or <code>npm run worker</code>).</div></div>`);

  el.innerHTML = `
  ${notices.length ? `<div class="col" style="margin-bottom:16px">${notices.join('')}</div>` : ''}
  <div class="hq-layout">
    <div class="col" style="gap:16px;min-width:0">
      <section class="panel floor-wrap">
        <div class="panel-h"><h2>Headquarters</h2><span class="count" id="floor-sum"></span>
          <span class="act small mute">Live · click a workstation</span></div>
        <div class="floor" id="floor">
          <svg class="links" viewBox="0 0 100 100" preserveAspectRatio="none">
            ${agents.filter((a) => a.id !== 'ceo').map((a) => `<line class="link" id="link-${a.id}" x1="50" y1="50" x2="${POS[a.id]?.[0] ?? 50}" y2="${POS[a.id]?.[1] ?? 50}" vector-effect="non-scaling-stroke" style="--lc:${a.color}"/>`).join('')}
          </svg>
          ${ZONES.map(([t, x, y]) => `<div class="zone-label" style="left:${x}%;top:${y}%">${t}</div>`).join('')}
          ${agents.map(stationHtml).join('')}
        </div>
        <div class="floor-legend">
          ${['idle', 'thinking', 'researching', 'working', 'communicating', 'building', 'reviewing', 'waiting_approval', 'completed', 'error'].map((k) => `<span class="s-${k}"><i></i>${STATUS_LABEL[k]}</span>`).join('')}
          <span style="margin-left:auto">Animations mirror live worker state · packets = real hand-offs</span>
        </div>
      </section>
      <section class="kpis" id="kpis">${kpis(s.metrics)}</section>
      <div class="grid g2">
        <section class="panel"><div class="panel-h"><h3>Pending approvals</h3><span class="count">${s.approvals.length}</span><a class="act small" href="#/approvals">Open center →</a></div>
          <div class="panel-b flush">${s.approvals.length ? `<ul class="feed">${s.approvals.map((a) => `<li><div class="av" style="color:var(--amber)">${icon('shield')}</div><div><div class="msg"><a href="#/approvals" style="color:inherit">${esc(a.title)}</a></div><div class="meta"><span>${esc(a.action_type.replace(/_/g, ' '))}</span><span>by ${esc(agentsIndex()[a.requested_by]?.name || a.requested_by)}</span><span>${ago(a.created_at)}</span></div></div></li>`).join('')}</ul>` : emptyState('Nothing waiting on you', 'External actions agents propose will appear here.')}</div></section>
        <section class="panel"><div class="panel-h"><h3>Active projects</h3><span class="count">${s.projects.length}</span><a class="act small" href="#/projects">All projects →</a></div>
          <div class="panel-b">${s.projects.length ? s.projects.map((p) => `<div style="margin-bottom:14px"><div class="row between"><a href="#/projects" class="ellipsis" style="color:var(--ink);font-weight:600">${esc(p.name)}</a><span class="mono small mute">${p.progress}%</span></div><div class="progress" style="margin-top:6px"><i style="width:${p.progress}%"></i></div><div class="tiny mute" style="margin-top:4px">${p.tasks.length} tasks · ${p.milestones.filter((m) => m.done).length}/${p.milestones.length} milestones</div></div>`).join('') : emptyState('No active projects', 'The CEO creates initiatives during strategic reviews, or add one yourself.')}</div></section>
        <section class="panel"><div class="panel-h"><h3>Recent accomplishments</h3><a class="act small" href="#/tasks?status=completed">All →</a></div>
          <div class="panel-b flush">${s.accomplishments.length ? `<ul class="feed">${s.accomplishments.map((t) => `<li><div class="av" style="color:var(--green)">${icon('check')}</div><div><div class="msg"><a href="#/tasks/${t.id}" style="color:inherit">${esc(t.title)}</a></div><div class="meta">${agentChip(t.assigned_agent)}<span>${ago(t.completed_at)}</span></div>${t.result_summary ? `<div class="small ink2" style="margin-top:3px">${esc(t.result_summary.slice(0, 180))}</div>` : ''}</div></li>`).join('')}</ul>` : emptyState('No completed work yet', 'Finished tasks will show up here.')}</div></section>
        <section class="panel"><div class="panel-h"><h3>Company goals</h3><a class="act small" href="#/intel">Business intel →</a></div>
          <div class="panel-b">${s.goals.length ? s.goals.map((g) => { const pct = Math.min(100, Math.round((g.current / g.target) * 100)); return `<div style="margin-bottom:14px"><div class="row between"><span style="font-weight:600">${esc(g.title)}</span><span class="mono small">${num(g.current)} / ${num(g.target)} <span class="mute">${esc(g.unit || '')}</span></span></div><div class="progress" style="margin-top:6px"><i style="width:${pct}%"></i></div></div>`; }).join('') : emptyState('No goals set', 'Add goals in Business Intel.')}</div></section>
      </div>
    </div>
    <div class="col" style="gap:16px;align-self:start;position:sticky;top:76px">
    <section class="panel"><div class="panel-h"><h3>Tell Commander</h3><span class="act tiny mute">final decisions · all agents follow</span></div>
      <div class="panel-b col"><textarea class="in" id="directive" rows="3" placeholder="e.g. Pricing is approved as in the company profile. Start outreach: queue the 10 best emails for my approval."></textarea>
      <div class="row between"><span class="tiny mute">Saved as an owner directive · triggers a CEO review</span><button class="btn primary sm" id="directive-send">${icon('send')}Send</button></div></div></section>
    <aside class="panel" style="max-height:calc(100vh - 300px);display:flex;flex-direction:column">
      <div class="panel-h"><h3>Live activity</h3><span class="badge green dot" style="margin-left:auto">LIVE</span></div>
      <div style="overflow-y:auto;flex:1"><ul class="feed" id="hq-feed">${s.events.length ? s.events.map(feedItem).join('') : ''}</ul>${s.events.length ? '' : emptyState('No activity yet', 'Events appear here the moment agents act.')}</div>
      <div class="panel-h" style="border-top:1px solid var(--line);border-bottom:0"><a class="small" href="#/activity">Full activity log →</a></div>
    </aside>
    </div>
  </div>`;
  $('#directive-send', el).onclick = async () => {
    const t = $('#directive', el).value.trim(); if (!t) return;
    try { const r = await api('/directives', { body: { text: t } }); $('#directive', el).value = ''; toast(r.cycle_queued ? 'Sent — Commander is reviewing it now.' : 'Saved — agents will follow it.'); }
    catch (e) { toast(e.message, true); }
  };
  $$('.station, .ceo-office', el).forEach((n) => n.addEventListener('click', () => { location.hash = `#/agents/${n.dataset.agent}`; }));
  updateSummary(agents);
}

function stationHtml(a) {
  const [x, y] = POS[a.id] || [50, 50];
  const task = a.current_task?.title || (a.status === 'idle' ? (a.queue ? `${a.queue} task${a.queue > 1 ? 's' : ''} queued` : 'No active work') : a.status_detail || '');
  if (a.id === 'ceo') {
    return `<div class="ceo-office s-${a.status}" data-agent="ceo" style="--ac:${a.color}" tabindex="0" role="button" aria-label="Commander, CEO">
      <div class="inner station-inner">
        <div class="office-tag">CEO OFFICE</div>
        ${avatar(a)}
        <div class="st-name">${esc(a.name)}</div><div class="st-role">${esc(a.role)}</div>
        <div class="st-status" data-k="status">${STATUS_LABEL[a.status] || a.status}</div>
        <div class="st-task" data-k="task">${esc(a.status_detail && a.status !== 'idle' ? a.status_detail : task)}</div>
      </div></div>`;
  }
  return `<div class="station s-${a.status}" data-agent="${a.id}" style="left:${x}%;top:${y}%;--ac:${a.color}" tabindex="0" role="button" aria-label="${esc(a.name)}, ${esc(a.role)}">
    <div class="st-badges" data-k="badges">${badges(a)}</div>
    ${avatar(a)}
    <div class="st-name">${esc(a.name)}</div><div class="st-role">${esc(a.role)}</div>
    <div class="st-status" data-k="status">${STATUS_LABEL[a.status] || a.status}</div>
    <div class="st-task" data-k="task" title="${esc(a.status_detail || '')}">${esc(a.status_detail && !['idle', 'paused'].includes(a.status) ? a.status_detail : task)}</div>
    <div class="desk"></div>
  </div>`;
}

const badges = (a) => `${a.queue ? `<span class="st-q" title="Queued tasks">${a.queue}</span>` : ''}${a.pending_approvals ? `<span class="st-q appr" title="Awaiting your approval">${a.pending_approvals}</span>` : ''}`;

function kpis(m) {
  const k = (label, value, sub, color, tag = '') => `<div class="kpi" style="--kc:${color}"><div class="k">${label}${tag}</div><div class="v">${value}</div><div class="s">${sub}</div></div>`;
  return [
    k('Leads', num(m.leads_total), `${num(m.leads_qualified)} qualified`, 'rgba(77,163,255,.15)'),
    k('Pipeline', money(m.pipeline_estimated), 'open opportunities', 'rgba(255,181,71,.14)', ' <span class="badge est">EST</span>'),
    k('Revenue', money(m.revenue_actual), 'recorded', 'rgba(61,255,168,.15)', ' <span class="badge act">ACTUAL</span>'),
    k('Tasks done', num(m.tasks_completed), `${num(m.tasks_completed_7d)} this week · ${num(m.tasks_open)} open`, 'rgba(61,255,168,.12)'),
    k('Approvals', num(m.approvals_pending), 'waiting on you', 'rgba(255,181,71,.14)'),
    k('AI spend', '$' + Number(m.ai_cost_total).toFixed(2), 'all time', 'rgba(155,140,255,.14)'),
  ].join('');
}

function updateSummary(agents) {
  const active = agents.filter((a) => !['idle', 'paused', 'completed', 'error', 'waiting_approval'].includes(a.status)).length;
  const el = $('#floor-sum'); if (el) el.textContent = `${active} of ${agents.length} agents active`;
}

function updateStation(a) {
  const n = root?.querySelector(`[data-agent="${a.id}"]`); if (!n) return;
  n.className = n.className.replace(/\bs-[a-z_]+/g, '').trim() + ` s-${a.status}`;
  const st = n.querySelector('[data-k=status]'); if (st) st.textContent = STATUS_LABEL[a.status] || a.status;
  const task = a.status_detail && !['idle', 'paused'].includes(a.status) ? a.status_detail : a.current_task?.title || (a.queue ? `${a.queue} task${a.queue > 1 ? 's' : ''} queued` : 'No active work');
  const tk = n.querySelector('[data-k=task]'); if (tk) tk.textContent = task;
  const b = n.querySelector('[data-k=badges]'); if (b) b.innerHTML = badges(a);
}

function bubble(agentId, text) {
  const n = root?.querySelector(`[data-agent="${agentId}"]`); if (!n) return;
  n.querySelector('.bubble')?.remove();
  const b = document.createElement('div');
  b.className = 'bubble';
  b.textContent = text.length > 110 ? text.slice(0, 107) + '…' : text;
  (n.classList.contains('ceo-office') ? n : n).appendChild(b);
  setTimeout(() => b.remove(), 6200);
}

function packet(from, to, label) {
  const floor = $('#floor'); if (!floor || !POS[from] || !POS[to] || from === to) return;
  const color = agentsIndex()[from]?.color || '#3dffa8';
  const p = document.createElement('div');
  p.className = 'packet'; p.dataset.label = label; p.style.setProperty('--pc', color);
  floor.appendChild(p);
  const [x1, y1] = POS[from]; const [x2, y2] = POS[to];
  // Route agent-to-agent hand-offs through the CEO office when both are specialists.
  const via = from !== 'ceo' && to !== 'ceo' ? [[x1, y1], [50, 50], [x2, y2]] : [[x1, y1], [x2, y2]];
  p.animate(via.map(([x, y]) => ({ left: x + '%', top: y + '%' })), { duration: 1600 + 600 * (via.length - 2), easing: 'ease-in-out' }).onfinish = () => p.remove();
  for (const id of [from, to]) {
    const l = document.getElementById('link-' + id);
    if (l) { l.classList.add('live'); clearTimeout(l._t); l._t = setTimeout(() => l.classList.remove('live'), 2600); }
  }
}

const PACKET_LABEL = { message: 'msg', task_created: 'task', task_proposed: 'proposal', proposal_approved: 'approved', task_reviewed: 'review', approval_requested: 'approval' };

export function live(p) {
  if (!root?.isConnected) return;
  for (const a of p.agents) updateStation(a);
  updateSummary(p.agents);
  const feed = $('#hq-feed');
  for (const e of p.events) {
    if (feed && !feed.querySelector(`[data-id="${e.id}"]`)) {
      feed.insertAdjacentHTML('afterbegin', feedItem(e));
      while (feed.children.length > 60) feed.lastElementChild.remove();
    }
    if (e.agent_id) bubble(e.agent_id, e.message);
    if (e.agent_id && e.target_agent_id && PACKET_LABEL[e.type]) packet(e.agent_id, e.target_agent_id, PACKET_LABEL[e.type]);
  }
  if (p.events.some((e) => /task_|lead_|approval|finance/.test(e.type))) {
    api('/state').then((s) => { const k = $('#kpis'); if (k) k.innerHTML = kpis(s.metrics); }).catch(() => {});
  }
}

export function tick() {
  $$('#hq-feed li').length && api('/state').then((s) => { const f = $('#hq-feed'); if (f) f.innerHTML = s.events.map(feedItem).join(''); }).catch(() => {});
}
