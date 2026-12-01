// Agent directory and individual agent profiles.
import { icon } from '../icons.js';
import { api, esc, $, $$, avatar, STATUS_LABEL, feedItem, taskStatus, prio, ago, fmtDate, usd, money, emptyState, toast, confirmBox, agentChip } from '../ui.js';

let root; let currentId = null;

export async function render(el, { id }) {
  root = el; currentId = id || null;
  return id ? profile(el, id) : directory(el);
}

async function directory(el) {
  const s = await api('/state');
  el.innerHTML = `<div class="agent-cards">${s.agents.map((a) => `
    <article class="panel agent-card s-${a.status}" data-agent="${a.id}" style="--ac:${a.color}" tabindex="0">
      <div class="row">${avatar(a)}<div class="grow"><div class="st-name">${esc(a.name)}</div><div class="st-role">${esc(a.role)} · ${esc(a.department)}</div>
      <div class="st-status" data-k="status">${STATUS_LABEL[a.status]}</div></div></div>
      <p>${esc(a.mission)}</p>
      <div class="row small mute" style="margin-top:12px;gap:14px"><span>${a.queue} queued</span>${a.pending_approvals ? `<span style="color:var(--amber)">${a.pending_approvals} awaiting approval</span>` : ''}<span class="grow right">${a.last_active_at ? 'active ' + ago(a.last_active_at) : 'not yet active'}</span></div>
      ${a.current_task ? `<div class="small" style="margin-top:8px;color:var(--ink-2)">▸ ${esc(a.current_task.title)}</div>` : ''}
    </article>`).join('')}</div>`;
  $$('.agent-card', el).forEach((c) => c.onclick = () => { location.hash = '#/agents/' + c.dataset.agent; });
}

async function profile(el, id) {
  const a = await api('/agents/' + id);
  const m = a.metrics || {};
  el.innerHTML = `
  <div class="row" style="margin-bottom:12px"><a class="btn ghost sm" href="#/agents">← All agents</a></div>
  <section class="panel" style="--ac:${a.color}">
    <div class="profile-head s-${a.status}" id="p-head">
      ${avatar(a)}
      <div class="grow" style="min-width:220px">
        <h2>${esc(a.name)}</h2>
        <div class="st-role" style="font-size:12px">${esc(a.role)} · ${esc(a.department)}</div>
        <div class="row" style="margin-top:8px;gap:12px"><span class="st-status" data-k="status">${STATUS_LABEL[a.status]}</span><span class="small ink2" data-k="detail">${esc(a.status_detail || '')}</span></div>
      </div>
      <div class="row wrap">
        ${a.paused ? `<button class="btn primary" id="resume">${icon('play')}Resume</button>` : `<button class="btn" id="pause">${icon('pause')}Pause</button>`}
        <button class="btn" id="assign">${icon('plus')}Assign task</button>
        <button class="btn" id="configure">${icon('gear')}Configure</button>
      </div>
    </div>
    <div class="panel-b" style="border-top:1px solid var(--line)">
      <div class="grid g2">
        <div><div class="small mute" style="margin-bottom:4px">MISSION</div><div>${esc(a.mission)}</div>
          <div class="small mute" style="margin:14px 0 4px">RESPONSIBILITIES</div><ul style="margin:0;padding-left:18px" class="ink2">${a.responsibilities.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></div>
        <div>
          <div class="kpis" style="grid-template-columns:repeat(3,minmax(0,1fr))">
            <div class="kpi"><div class="k">Completed</div><div class="v">${m.completed || 0}</div><div class="s">${m.failed || 0} failed</div></div>
            <div class="kpi"><div class="k">Open</div><div class="v">${m.open || 0}</div><div class="s">in queue</div></div>
            <div class="kpi"><div class="k">Avg time</div><div class="v">${m.avg_minutes ? Math.round(m.avg_minutes) + 'm' : '—'}</div><div class="s">per task</div></div>
            <div class="kpi"><div class="k">Value <span class="badge est">EST</span></div><div class="v">${money(m.value_completed)}</div><div class="s">completed work</div></div>
            <div class="kpi"><div class="k">AI cost</div><div class="v">${usd(m.cost)}</div><div class="s">${m.calls} model calls</div></div>
            <div class="kpi"><div class="k">Tokens</div><div class="v">${Number(m.tokens || 0).toLocaleString()}</div><div class="s">in + out</div></div>
          </div>
          <div class="small mute" style="margin:14px 0 4px">TOOLS</div>
          <div class="row wrap" style="gap:6px">${a.tools.map((t) => `<span class="badge mono">${esc(t)}</span>`).join('')}</div>
          ${a.config?.instructions ? `<div class="small mute" style="margin:14px 0 4px">OWNER INSTRUCTIONS</div><div class="small ink2">${esc(a.config.instructions)}</div>` : ''}
        </div>
      </div>
    </div>
  </section>
  <div class="grid g2" style="margin-top:16px">
    <section class="panel"><div class="panel-h"><h3>Current & queued tasks</h3><span class="count">${a.queue.length}</span></div>
      <div class="panel-b flush">${a.queue.length ? `<table class="t"><tbody>${a.queue.map((t) => `<tr class="click" data-task="${t.id}"><td>${prio(t.priority)}</td><td class="grow"><div>${esc(t.title)}</div>${t.last_error ? `<div class="tiny" style="color:var(--amber)">${esc(t.last_error.slice(0, 120))}</div>` : ''}</td><td class="right">${taskStatus(t.status)}</td></tr>`).join('')}</tbody></table>` : emptyState('Queue empty', 'This agent is idle until the CEO or you assign work.')}</div></section>
    <section class="panel"><div class="panel-h"><h3>Completed work</h3><span class="count">${a.completed.length}</span></div>
      <div class="panel-b flush">${a.completed.length ? `<table class="t"><tbody>${a.completed.map((t) => `<tr class="click" data-task="${t.id}"><td><div>${esc(t.title)}</div><div class="tiny mute">${esc((t.result_summary || '').slice(0, 140))}</div></td><td class="right nowrap">${taskStatus(t.status)}<div class="tiny mute">${ago(t.completed_at)}</div></td></tr>`).join('')}</tbody></table>` : emptyState('Nothing completed yet')}</div></section>
    <section class="panel"><div class="panel-h"><h3>Activity history</h3></div>
      <div class="panel-b flush" style="max-height:480px;overflow-y:auto"><ul class="feed" id="agent-feed">${a.events.map(feedItem).join('')}</ul>${a.events.length ? '' : emptyState('No activity yet')}</div></section>
    <section class="panel"><div class="panel-h"><h3>Memory</h3><span class="count">${a.memories.length}</span><button class="btn sm act" id="add-mem">${icon('plus')}Add</button></div>
      <div class="panel-b flush" style="max-height:480px;overflow-y:auto">${a.memories.length ? `<ul class="feed">${a.memories.map((mm) => `<li><div class="av">${icon('book')}</div><div class="row" style="align-items:flex-start"><div class="grow"><div class="msg">${esc(mm.content)}</div><div class="meta"><span>${esc(mm.kind)}</span><span>importance ${mm.importance}</span><span>${ago(mm.created_at)}</span></div></div><button class="btn ghost sm" data-del="${mm.id}" title="Forget">${icon('x')}</button></div></li>`).join('')}</ul>` : emptyState('No memories yet', 'Agents save facts, lessons and your preferences here as they work.')}</div></section>
    ${a.messages.length ? `<section class="panel" style="grid-column:1/-1"><div class="panel-h"><h3>Agent communications</h3></div><div class="panel-b flush"><ul class="feed">${a.messages.map((mm) => `<li><div class="av">${icon('send')}</div><div><div class="msg">${esc(mm.content)}</div><div class="meta">${agentChip(mm.from_agent)} → ${agentChip(mm.to_agent)}<span>${ago(mm.created_at)}</span>${mm.read_at ? '<span>read</span>' : '<span>unread</span>'}</div></div></li>`).join('')}</ul></div></section>` : ''}
  </div>`;

  $$('[data-task]', el).forEach((r) => r.onclick = () => { location.hash = '#/tasks/' + r.dataset.task; });
  $('#pause', el)?.addEventListener('click', async () => { await api(`/agents/${id}/pause`, { method: 'POST' }); toast(`${a.name} paused`); profile(el, id); });
  $('#resume', el)?.addEventListener('click', async () => { await api(`/agents/${id}/resume`, { method: 'POST' }); toast(`${a.name} resumed`); profile(el, id); });
  $('#assign', el).onclick = async () => (await import('./tasks.js')).openTaskModal({ assigned_agent: id });
  $('#configure', el).onclick = () => configure(a);
  $('#add-mem', el).onclick = async () => {
    const { modal } = await import('../ui.js');
    modal({
      title: `Teach ${esc(a.name)} something`, body: `<label class="f">Memory<span class="hint">Facts, preferences or rules this agent should remember in future work.</span><textarea class="in" id="mem-text" placeholder="e.g. Prefer prospects in Austin, TX; avoid healthcare for now."></textarea></label>`,
      actions: '<button class="btn" data-close>Cancel</button><button class="btn primary" id="mem-save">Save memory</button>',
      onMount: (m, close) => { $('#mem-save', m).onclick = async () => { const v = $('#mem-text', m).value.trim(); if (!v) return; await api(`/agents/${id}/memories`, { body: { content: v } }); close(); toast('Memory saved'); profile(el, id); }; },
    });
  };
  $$('[data-del]', el).forEach((b) => b.onclick = async () => { if (await confirmBox('Forget memory?', 'The agent will no longer see this memory.', 'Forget', true)) { await api('/memories/' + b.dataset.del, { method: 'DELETE' }); profile(el, id); } });
}

async function configure(a) {
  const { modal } = await import('../ui.js');
  const st = await api('/settings');
  const c = a.config || {};
  modal({
    title: `Configure ${esc(a.name)}`,
    body: `<div class="form-grid">
      <label class="f">Model override<select class="in" id="c-model"><option value="">Company default (${esc(st.settings.model)})</option>${st.models.map((m) => `<option ${c.model === m ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
      <label class="f">Effort override<select class="in" id="c-effort"><option value="">Company default (${esc(st.settings.effort)})</option>${['low', 'medium', 'high', 'xhigh', 'max'].map((e) => `<option ${c.effort === e ? 'selected' : ''}>${e}</option>`).join('')}</select></label>
      <label class="f full">Standing instructions<span class="hint">Added to this agent's system prompt for every task.</span><textarea class="in" id="c-instr" rows="5">${esc(c.instructions || '')}</textarea></label>
    </div>`,
    actions: '<button class="btn" data-close>Cancel</button><button class="btn primary" id="c-save">Save</button>',
    onMount: (m, close) => {
      $('#c-save', m).onclick = async () => {
        try { await api(`/agents/${a.id}/config`, { method: 'PUT', body: { model: $('#c-model', m).value, effort: $('#c-effort', m).value, instructions: $('#c-instr', m).value } }); close(); toast('Configuration saved'); profile(root, a.id); }
        catch (e) { toast(e.message, true); }
      };
    },
  });
}

export function live(p) {
  if (!root?.isConnected) return;
  if (!currentId) {
    for (const a of p.agents) {
      const c = root.querySelector(`[data-agent="${a.id}"]`); if (!c) continue;
      c.className = c.className.replace(/\bs-[a-z_]+/g, '').trim() + ` s-${a.status}`;
      const s = c.querySelector('[data-k=status]'); if (s) s.textContent = STATUS_LABEL[a.status];
    }
    return;
  }
  const a = p.agents.find((x) => x.id === currentId); if (!a) return;
  const h = $('#p-head'); if (h) h.className = h.className.replace(/\bs-[a-z_]+/g, '').trim() + ` s-${a.status}`;
  const s = $('#p-head [data-k=status]'); if (s) s.textContent = STATUS_LABEL[a.status];
  const d = $('#p-head [data-k=detail]'); if (d) d.textContent = a.status_detail || '';
  const feed = $('#agent-feed');
  for (const e of p.events) if (feed && (e.agent_id === currentId || e.target_agent_id === currentId)) feed.insertAdjacentHTML('afterbegin', feedItem(e));
}
