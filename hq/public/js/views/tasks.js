// Task management: list, filters, detail, create / assign / prioritise / approve / cancel / retry.
import { icon } from '../icons.js';
import { api, esc, $, $$, modal, toast, taskStatus, prio, agentChip, ago, fmtDate, money, usd, md, emptyState, formData, agentsIndex, feedItem, confirmBox } from '../ui.js';

let root; let filter = { status: 'open' };
const GROUPS = {
  open: ['proposed', 'queued', 'in_progress', 'blocked', 'awaiting_approval'],
  proposed: ['proposed'], in_progress: ['in_progress'], queued: ['queued'], blocked: ['blocked'], awaiting_approval: ['awaiting_approval'],
  completed: ['completed'], failed: ['failed'], cancelled: ['cancelled'], all: null,
};

export async function render(el, { id, query }) {
  root = el;
  if (id) return detail(el, id);
  if (query.get('status')) filter.status = query.get('status');
  return list(el);
}

async function list(el) {
  const qs = new URLSearchParams();
  const g = GROUPS[filter.status];
  if (g) qs.set('status', g.join(','));
  if (filter.agent) qs.set('agent', filter.agent);
  if (filter.q) qs.set('q', filter.q);
  const [rows, all] = await Promise.all([api('/tasks?' + qs), api('/tasks')]);
  const count = (k) => (GROUPS[k] ? all.filter((t) => GROUPS[k].includes(t.status)).length : all.length);
  const agents = Object.values(agentsIndex());
  el.innerHTML = `
  <div class="row wrap between" style="margin-bottom:14px">
    <div class="tabs" id="tabs">${['open', 'proposed', 'in_progress', 'queued', 'blocked', 'awaiting_approval', 'completed', 'failed', 'cancelled', 'all'].map((k) => `<button data-k="${k}" class="${filter.status === k ? 'on' : ''}">${k.replace(/_/g, ' ')}<span class="n">${count(k)}</span></button>`).join('')}</div>
    <div class="row">
      <select class="in" id="f-agent" style="width:auto"><option value="">All agents</option>${agents.map((a) => `<option value="${a.id}" ${filter.agent === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>
      <input class="in" id="f-q" placeholder="Search…" value="${esc(filter.q || '')}" style="width:180px">
      <button class="btn primary" id="new">${icon('plus')}New task</button>
    </div>
  </div>
  <section class="panel"><div class="tbl-wrap">${rows.length ? `<table class="t">
    <thead><tr><th></th><th>Task</th><th>Agent</th><th>Status</th><th>Value <span class="badge est">EST</span></th><th>Created</th><th>By</th><th></th></tr></thead>
    <tbody>${rows.map((t) => `<tr class="click" data-id="${t.id}">
      <td>${prio(t.priority)}</td>
      <td style="min-width:260px"><div style="font-weight:500">${esc(t.title)}</div><div class="tiny mute">#${t.id}${t.project_id ? ` · project ${t.project_id}` : ''}${t.depends_on.length ? ` · depends on ${t.depends_on.map((d) => '#' + d).join(', ')}` : ''}${t.deadline ? ` · due ${esc(t.deadline)}` : ''}</div>
        ${t.result_summary ? `<div class="small ink2" style="margin-top:3px">${esc(t.result_summary.slice(0, 160))}</div>` : t.last_error ? `<div class="small" style="color:var(--amber);margin-top:3px">${esc(t.last_error.slice(0, 160))}</div>` : ''}</td>
      <td>${agentChip(t.assigned_agent)}</td>
      <td>${taskStatus(t.status)}</td>
      <td class="mono">${t.expected_value ? money(t.expected_value) : '—'}</td>
      <td class="nowrap small mute">${ago(t.created_at)}</td>
      <td>${agentChip(t.created_by)}</td>
      <td class="nowrap right">${actions(t)}</td></tr>`).join('')}</tbody></table>` : emptyState('No tasks here', filter.status === 'open' ? 'The company has no open work. Run a CEO cycle or create a task.' : '')}</div></section>`;

  $$('#tabs button', el).forEach((b) => b.onclick = () => { filter.status = b.dataset.k; list(el); });
  $('#f-agent', el).onchange = (e) => { filter.agent = e.target.value; list(el); };
  let t; $('#f-q', el).oninput = (e) => { clearTimeout(t); t = setTimeout(() => { filter.q = e.target.value; list(el).then(() => { const q = $('#f-q', el); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }); }, 300); };
  $('#new', el).onclick = () => openTaskModal();
  bindRowActions(el, () => list(el));
}

function actions(t) {
  const b = [];
  if (t.status === 'proposed') b.push(`<button class="btn sm primary" data-act="approve" data-t="${t.id}">Approve</button>`);
  if (['failed', 'blocked', 'cancelled'].includes(t.status)) b.push(`<button class="btn sm" data-act="retry" data-t="${t.id}">Retry</button>`);
  if (['proposed', 'queued', 'blocked'].includes(t.status)) b.push(`<button class="btn sm ghost" data-act="cancel" data-t="${t.id}" title="Cancel">${icon('x')}</button>`);
  return b.join(' ');
}

function bindRowActions(el, refresh) {
  $$('tr.click', el).forEach((r) => r.onclick = (e) => { if (!e.target.closest('button')) location.hash = '#/tasks/' + r.dataset.id; });
  $$('[data-act]', el).forEach((b) => b.onclick = async (e) => {
    e.stopPropagation();
    if (b.dataset.act === 'cancel' && !(await confirmBox('Cancel task?', 'The task will not be worked on.', 'Cancel task', true))) return;
    try { await api('/tasks/' + b.dataset.t, { method: 'PATCH', body: { action: b.dataset.act } }); toast(`Task ${b.dataset.act === 'approve' ? 'approved' : b.dataset.act === 'retry' ? 'requeued' : 'cancelled'}`); refresh(); }
    catch (err) { toast(err.message, true); }
  });
}

async function detail(el, id) {
  const t = await api('/tasks/' + id);
  el.innerHTML = `
  <div class="row" style="margin-bottom:12px"><a class="btn ghost sm" href="#/tasks">← All tasks</a></div>
  <div class="grid" style="grid-template-columns:minmax(0,1fr) 340px;align-items:start" id="task-grid">
    <div class="col" style="gap:16px;min-width:0">
      <section class="panel"><div class="panel-b">
        <div class="row wrap" style="gap:8px;margin-bottom:8px">${prio(t.priority)}${taskStatus(t.status)}<span class="mono small mute">#${t.id}</span>${t.review_status ? `<span class="badge">${esc(t.review_status.replace('_', ' '))}</span>` : ''}</div>
        <h2 style="margin:0 0 10px;font:600 22px var(--display);letter-spacing:-.01em">${esc(t.title)}</h2>
        ${t.objective ? `<div class="small mute">OBJECTIVE</div><p style="margin:4px 0 12px">${esc(t.objective)}</p>` : ''}
        ${t.description ? `<div class="small mute">DESCRIPTION</div><div class="md" style="margin:4px 0 12px">${await md(t.description)}</div>` : ''}
        ${t.value_rationale ? `<div class="small mute">WHY IT MATTERS</div><p style="margin:4px 0 0" class="ink2">${esc(t.value_rationale)}</p>` : ''}
        ${t.review_note ? `<div class="notice info" style="margin-top:14px">${icon('crown')}<div><b>CEO review:</b> ${esc(t.review_note)}</div></div>` : ''}
        ${t.last_error && !['completed'].includes(t.status) ? `<div class="notice" style="margin-top:14px">${icon('alert')}<div>${esc(t.last_error)}</div></div>` : ''}
      </div></section>
      <section class="panel"><div class="panel-h"><h3>Result</h3>${t.result_summary ? `<span class="small ink2" style="text-transform:none;margin-left:6px">${esc(t.result_summary)}</span>` : ''}</div>
        <div class="panel-b">${t.result ? `<div class="md">${await md(t.result)}</div>` : emptyState(t.status === 'in_progress' ? 'Work in progress…' : 'No result yet')}</div></section>
      <section class="panel"><div class="panel-h"><h3>Timeline</h3></div><div class="panel-b flush"><ul class="feed">${t.events.slice().reverse().map(feedItem).join('')}</ul>${t.events.length ? '' : emptyState('No events')}</div></section>
    </div>
    <div class="col" style="gap:16px">
      <section class="panel"><div class="panel-b">
        <dl class="kv">
          <dt>Assigned</dt><dd>${agentChip(t.assigned_agent)}</dd>
          <dt>Created by</dt><dd>${agentChip(t.created_by)}</dd>
          <dt>Created</dt><dd>${fmtDate(t.created_at)}</dd>
          ${t.started_at ? `<dt>Started</dt><dd>${fmtDate(t.started_at)}</dd>` : ''}
          ${t.completed_at ? `<dt>Finished</dt><dd>${fmtDate(t.completed_at)}</dd>` : ''}
          <dt>Deadline</dt><dd>${esc(t.deadline || '—')}</dd>
          <dt>Est. value</dt><dd><span class="mono">${money(t.expected_value)}</span> <span class="badge est">EST</span></dd>
          <dt>Project</dt><dd>${t.project ? `<a href="#/projects">${esc(t.project.name)}</a>` : '—'}</dd>
          <dt>Parent</dt><dd>${t.parent_task_id ? `<a href="#/tasks/${t.parent_task_id}">#${t.parent_task_id}</a>` : '—'}</dd>
          <dt>Attempts</dt><dd>${t.attempts} / ${t.max_attempts}</dd>
          <dt>AI cost</dt><dd class="mono">${usd(t.cost_usd)}</dd>
        </dl>
        <div class="row wrap" style="margin-top:16px">
          <button class="btn sm" id="edit">${icon('gear')}Edit / reassign</button>
          ${actions(t)}
          ${t.status === 'completed' && t.review_status !== 'accepted' ? `<button class="btn sm" data-act="accept" data-t="${t.id}">${icon('check')}Accept</button>` : ''}
        </div>
      </div></section>
      ${t.dependencies.length ? `<section class="panel"><div class="panel-h"><h3>Depends on</h3></div><div class="panel-b col">${t.dependencies.map((d) => `<a href="#/tasks/${d.id}" class="row between" style="color:var(--ink)"><span class="ellipsis">#${d.id} ${esc(d.title)}</span>${taskStatus(d.status)}</a>`).join('')}</div></section>` : ''}
      ${t.children.length ? `<section class="panel"><div class="panel-h"><h3>Follow-ups</h3></div><div class="panel-b col">${t.children.map((d) => `<a href="#/tasks/${d.id}" class="row between" style="color:var(--ink)"><span class="ellipsis">#${d.id} ${esc(d.title)}</span>${taskStatus(d.status)}</a>`).join('')}</div></section>` : ''}
      ${t.approvals.length ? `<section class="panel"><div class="panel-h"><h3>Approvals</h3></div><div class="panel-b col">${t.approvals.map((d) => `<a href="#/approvals" class="row between" style="color:var(--ink)"><span class="ellipsis">${esc(d.title)}</span><span class="badge ${d.status === 'pending' ? 'amber' : d.status === 'rejected' ? 'red' : 'green'}">${d.status}</span></a>`).join('')}</div></section>` : ''}
      ${t.deliverables.length ? `<section class="panel"><div class="panel-h"><h3>Deliverables</h3></div><div class="panel-b col">${t.deliverables.map((d) => `<a href="#/library?d=${d.id}" style="color:var(--ink)">${icon('doc')} ${esc(d.title)} <span class="tiny mute">${esc(d.kind.replace(/_/g, ' '))}</span></a>`).join('')}</div></section>` : ''}
    </div>
  </div>`;
  if (innerWidth < 1100) $('#task-grid', el).style.gridTemplateColumns = '1fr';
  bindRowActions(el, () => detail(el, id));
  $('#edit', el).onclick = () => openTaskModal(t, () => detail(el, id));
}

/** Create (no id) or edit (with id) a task. */
export async function openTaskModal(preset = {}, onDone) {
  const editing = !!preset.id;
  const agents = Object.values(agentsIndex());
  const projects = await api('/projects').catch(() => []);
  modal({
    title: editing ? `Edit task #${preset.id}` : 'New task',
    body: `<form id="task-form" class="form-grid">
      <label class="f full">Title<input class="in" name="title" required value="${esc(preset.title || '')}" placeholder="e.g. Research 10 dental clinics in Denver with slow intake processes"></label>
      <label class="f full">Objective<span class="hint">What does "done" look like?</span><input class="in" name="objective" value="${esc(preset.objective || '')}"></label>
      <label class="f full">Instructions / context<textarea class="in" name="description" rows="4">${esc(preset.description || '')}</textarea></label>
      <label class="f">Assign to<select class="in" name="assigned_agent">${agents.map((a) => `<option value="${a.id}" ${preset.assigned_agent === a.id ? 'selected' : ''}>${esc(a.name)} — ${esc(a.role)}</option>`).join('')}</select></label>
      <label class="f">Priority<select class="in" name="priority">${[1, 2, 3, 4, 5].map((p) => `<option value="${p}" ${(preset.priority || 3) === p ? 'selected' : ''}>P${p}${p === 1 ? ' — critical' : p === 5 ? ' — low' : ''}</option>`).join('')}</select></label>
      <label class="f">Estimated value (USD)<input class="in" name="expected_value" type="number" min="0" step="10" value="${preset.expected_value ?? ''}"></label>
      <label class="f">Deadline<input class="in" name="deadline" type="date" value="${esc(preset.deadline || '')}"></label>
      ${editing ? '' : `<label class="f full">Project<select class="in" name="project_id"><option value="">None</option>${projects.filter((p) => ['active', 'planning'].includes(p.status)).map((p) => `<option value="${p.id}" ${preset.project_id === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>`}
    </form>`,
    actions: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="task-save">${editing ? 'Save changes' : 'Create & assign'}</button>`,
    onMount: (m, close) => {
      $('#task-save', m).onclick = async () => {
        const f = $('#task-form', m);
        if (!f.reportValidity()) return;
        const d = formData(f);
        if (!d.project_id) delete d.project_id;
        try {
          const r = editing ? await api('/tasks/' + preset.id, { method: 'PATCH', body: d }) : await api('/tasks', { body: d });
          close(); toast(editing ? 'Task updated' : `Task #${r.id} assigned to ${agentsIndex()[r.assigned_agent]?.name}`);
          onDone ? onDone(r) : (location.hash.startsWith('#/tasks') && !location.hash.match(/tasks\/\d/) ? render(root, { query: new URLSearchParams() }) : null);
        } catch (e) { toast(e.message, true); }
      };
    },
  });
}

export function live(p) {
  if (!root?.isConnected) return;
  if (p.events.some((e) => e.task_id || /task|proposal/.test(e.type))) {
    clearTimeout(live._t);
    live._t = setTimeout(() => { const id = location.hash.match(/tasks\/(\d+)/)?.[1]; id ? detail(root, id) : list(root); }, 800);
  }
}
