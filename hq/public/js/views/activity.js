// Company activity feed: every row is a real system event.
import { api, esc, $, $$, feedItem, agentsIndex, emptyState } from '../ui.js';

let root; let f = {};
const TYPES = [['', 'All'], ['task', 'Tasks'], ['lead', 'Leads'], ['email', 'Email'], ['message', 'Messages'], ['approval', 'Approvals'], ['project', 'Projects'], ['cycle', 'CEO cycles'], ['report', 'Reports'], ['build', 'Builds'], ['deliverable', 'Deliverables'], ['research', 'Research']];

export async function render(el) {
  root = el;
  const qs = new URLSearchParams({ limit: 200 });
  if (f.agent) qs.set('agent', f.agent);
  if (f.type) qs.set('type', f.type);
  const events = await api('/events?' + qs);
  el.innerHTML = `
  <div class="row wrap between" style="margin-bottom:14px">
    <div class="tabs" id="types">${TYPES.map(([k, l]) => `<button data-k="${k}" class="${(f.type || '') === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <select class="in" id="ag" style="width:auto"><option value="">All agents</option>${Object.values(agentsIndex()).map((a) => `<option value="${a.id}" ${f.agent === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>
  </div>
  <section class="panel"><div class="panel-h"><h3>Chronological log</h3><span class="count">${events.length} events</span><span class="act badge green dot">LIVE</span></div>
  <div class="panel-b flush"><ul class="feed" id="act-feed">${events.map(feedItem).join('')}</ul>${events.length ? '' : emptyState('No events match', 'Activity appears here as agents and the owner act.')}</div></section>`;
  $$('#types button', el).forEach((b) => b.onclick = () => { f.type = b.dataset.k; render(el); });
  $('#ag', el).onchange = (e) => { f.agent = e.target.value; render(el); };
}

export function live(p) {
  const feed = root?.isConnected && $('#act-feed'); if (!feed) return;
  for (const e of p.events) {
    if (f.agent && e.agent_id !== f.agent && e.target_agent_id !== f.agent) continue;
    if (f.type && !e.type.startsWith(f.type)) continue;
    feed.insertAdjacentHTML('afterbegin', feedItem(e));
  }
}
