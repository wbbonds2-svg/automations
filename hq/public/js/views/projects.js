// Projects / initiatives.
import { icon } from '../icons.js';
import { api, esc, $, $$, modal, toast, taskStatus, agentChip, ago, emptyState, agentsIndex, formData, money } from '../ui.js';

let root;
const ST = { planning: 'violet', active: 'green', on_hold: 'amber', completed: 'blue', cancelled: '' };

export async function render(el) {
  root = el;
  const projects = await api('/projects');
  el.innerHTML = `
  <div class="row between" style="margin-bottom:14px"><div class="small mute">Initiatives the CEO and owner run across agents.</div><button class="btn primary" id="new">${icon('plus')}New project</button></div>
  ${projects.length ? `<div class="grid g2">${projects.map(card).join('')}</div>` : `<section class="panel">${emptyState('No projects yet', 'The CEO launches initiatives during strategic reviews. You can also create one.')}</section>`}`;
  $('#new', el).onclick = () => edit();
  $$('[data-edit]', el).forEach((b) => b.onclick = () => edit(projects.find((p) => p.id == b.dataset.edit)));
  $$('[data-ms]', el).forEach((c) => c.onchange = async () => {
    const p = projects.find((x) => x.id == c.dataset.ms);
    const ms = p.milestones.map((m, i) => (i == c.dataset.i ? { ...m, done: c.checked } : m));
    await api('/projects/' + p.id, { method: 'PATCH', body: { milestones: ms } }); render(el);
  });
}

function card(p) {
  return `<section class="panel"><div class="panel-b">
    <div class="row between"><h3 style="margin:0;font:600 17px var(--display)">${esc(p.name)}</h3><span class="badge ${ST[p.status]}">${esc(p.status.replace('_', ' '))}</span></div>
    <p class="ink2" style="margin:8px 0 12px">${esc(p.objective)}</p>
    <div class="row between small"><span class="mute">Progress</span><span class="mono">${p.progress}%</span></div>
    <div class="progress" style="margin:6px 0 14px"><i style="width:${p.progress}%"></i></div>
    <div class="row wrap" style="gap:8px;margin-bottom:12px">${p.agents.map(agentChip).join('') || '<span class="small mute">No agents assigned</span>'}${p.expected_value ? `<span class="badge est" style="margin-left:auto">${money(p.expected_value)} est.</span>` : ''}</div>
    ${p.milestones.length ? `<div class="small mute" style="margin-bottom:6px">MILESTONES</div>${p.milestones.map((m, i) => `<label class="row small" style="margin:4px 0"><input type="checkbox" data-ms="${p.id}" data-i="${i}" ${m.done ? 'checked' : ''}><span style="${m.done ? 'text-decoration:line-through;color:var(--mute)' : ''}">${esc(m.title)}</span>${m.due ? `<span class="tiny mute">${esc(m.due)}</span>` : ''}</label>`).join('')}` : ''}
    <div class="small mute" style="margin:12px 0 6px">TASKS (${p.tasks.length})</div>
    ${p.tasks.length ? p.tasks.slice(0, 8).map((t) => `<a href="#/tasks/${t.id}" class="row between" style="color:var(--ink);margin:4px 0"><span class="ellipsis small">#${t.id} ${esc(t.title)}</span>${taskStatus(t.status)}</a>`).join('') : '<div class="small mute">No tasks yet</div>'}
    ${p.deliverables.length ? `<div class="small mute" style="margin:12px 0 6px">DELIVERABLES</div>${p.deliverables.slice(0, 6).map((d) => `<a class="small" href="#/library?d=${d.id}" style="display:block">${esc(d.title)}</a>`).join('')}` : ''}
    <div class="row between" style="margin-top:14px"><span class="tiny mute">Created by ${esc(agentsIndex()[p.created_by]?.name || p.created_by)} · updated ${ago(p.updated_at)}</span><button class="btn sm" data-edit="${p.id}">Edit</button></div>
  </div></section>`;
}

function edit(p = {}) {
  const agents = Object.values(agentsIndex());
  modal({
    title: p.id ? 'Edit project' : 'New project',
    body: `<form id="pf" class="form-grid">
      <label class="f full">Name<input class="in" name="name" required value="${esc(p.name || '')}"></label>
      <label class="f full">Objective<textarea class="in" name="objective" required rows="3">${esc(p.objective || '')}</textarea></label>
      <label class="f">Status<select class="in" name="status">${Object.keys(ST).map((s) => `<option ${p.status === s ? 'selected' : ''} value="${s}">${s.replace('_', ' ')}</option>`).join('')}</select></label>
      <label class="f">Agents<select class="in" name="agents" multiple size="5">${agents.map((a) => `<option value="${a.id}" ${(p.agents || []).includes(a.id) ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>
      <label class="f full">Milestones<span class="hint">One per line. Prefix with [x] if done.</span><textarea class="in" name="milestones" rows="4">${esc((p.milestones || []).map((m) => (m.done ? '[x] ' : '') + m.title).join('\n'))}</textarea></label>
    </form>`,
    actions: '<button class="btn" data-close>Cancel</button><button class="btn primary" id="ps">Save</button>',
    onMount: (m, close) => $('#ps', m).onclick = async () => {
      const f = $('#pf', m); if (!f.reportValidity()) return;
      const d = formData(f);
      d.milestones = d.milestones.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => ({ title: l.replace(/^\[x\]\s*/i, ''), done: /^\[x\]/i.test(l) }));
      try { p.id ? await api('/projects/' + p.id, { method: 'PATCH', body: d }) : await api('/projects', { body: d }); close(); toast('Project saved'); render(root); }
      catch (e) { toast(e.message, true); }
    },
  });
}

export function live(p) { if (root?.isConnected && p.events.some((e) => /project|task_completed/.test(e.type))) render(root); }
