// CEO reports and the strategic cycle log.
import { icon } from '../icons.js';
import { api, esc, $, $$, toast, ago, fmtDate, md, emptyState } from '../ui.js';

let root;
const DESC = {
  daily: 'Last 24h: results, pipeline, inbox, spend, tomorrow\'s priorities',
  weekly: 'Progress to goals, wins, productivity, next week\'s strategy',
  growth_plan: '30/60/90-day plan to win paying clients',
  opportunity: 'Best revenue opportunities ranked by value',
  bottleneck: 'Where work is stuck and how to unblock it',
  strategy: 'Key decisions and changes for the owner',
};

export async function render(el, { id }) {
  root = el;
  if (id) return reader(el, id);
  const d = await api('/reports');
  el.innerHTML = `
  <section class="panel" style="margin-bottom:16px"><div class="panel-h"><h3>Ask the CEO for a report</h3><span class="act small mute">Runs in the background worker · uses AI budget</span></div>
    <div class="panel-b"><div class="grid g3">${Object.entries(d.kinds).map(([k, t]) => `<button class="btn" style="justify-content:flex-start;text-align:left;padding:12px 14px;white-space:normal" data-kind="${k}">${icon('doc')}<span><b>${esc(t)}</b><br><span class="tiny mute">${esc(DESC[k] || '')}</span></span></button>`).join('')}</div></div></section>
  <div class="grid" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr)" id="rep-grid">
    <section class="panel"><div class="panel-h"><h3>Reports</h3><span class="count">${d.reports.length}</span></div><div class="panel-b flush">
      ${d.reports.length ? `<ul class="feed">${d.reports.map((r) => `<li style="cursor:pointer" data-r="${r.id}"><div class="av" style="color:var(--green)">${icon('doc')}</div><div><div class="msg" style="font-weight:600">${esc(r.title)}</div><div class="small ink2">${esc(r.preview.replace(/[#*_>`]/g, '').slice(0, 160))}</div><div class="meta"><span>${esc(r.kind.replace('_', ' '))}</span><span>${ago(r.created_at)}</span></div></div></li>`).join('')}</ul>` : emptyState('No reports yet', 'Daily and weekly reports are generated on schedule when there is activity; you can request any report above.')}
    </div></section>
    <section class="panel"><div class="panel-h"><h3>CEO cycle log</h3><span class="count">${d.cycles.length}</span></div><div class="panel-b flush">
      ${d.cycles.length ? `<ul class="feed">${d.cycles.map((c) => `<li><div class="av" style="color:${c.status === 'completed' ? 'var(--green)' : c.status === 'failed' ? 'var(--red)' : c.status === 'running' ? 'var(--blue)' : 'var(--mute)'}">${icon(c.kind === 'ceo_review' ? 'crown' : 'doc')}</div><div><div class="row wrap" style="gap:6px"><b class="small">${esc(c.kind.replace('report:', 'report · ').replace('ceo_review', 'Strategic review'))}</b><span class="badge ${c.status === 'completed' ? 'green' : c.status === 'failed' ? 'red' : c.status === 'running' ? 'blue' : ''}">${c.status}</span><span class="tiny mute">${c.trigger} · ${fmtDate(c.started_at)}</span></div>${c.summary ? `<details style="margin-top:4px"><summary class="small ink2" style="cursor:pointer">${esc(c.summary.split('\n')[0].slice(0, 200))}</summary><div class="md small" data-md="${c.id}"></div></details>` : ''}</div></li>`).join('')}</ul>` : emptyState('No cycles yet', 'The worker runs a strategic review on schedule once the AI engine is configured.')}
    </div></section>
  </div>`;
  if (innerWidth < 1100) $('#rep-grid', el).style.gridTemplateColumns = '1fr';
  $$('[data-kind]', el).forEach((b) => b.onclick = async () => {
    try { await api('/reports', { body: { kind: b.dataset.kind } }); toast('Report requested — Commander is on it.'); }
    catch (e) { toast(e.message, true); }
  });
  $$('[data-r]', el).forEach((r) => r.onclick = () => { location.hash = '#/reports/' + r.dataset.r; });
  for (const det of $$('details', el)) det.addEventListener('toggle', async () => {
    const box = det.querySelector('[data-md]'); if (!box || box.dataset.done) return;
    const c = d.cycles.find((x) => x.id == box.dataset.md); box.innerHTML = await md(c.summary); box.dataset.done = 1;
  }, { once: true });
}

async function reader(el, id) {
  const r = await api('/reports/' + id);
  el.innerHTML = `<div class="row" style="margin-bottom:12px"><a class="btn ghost sm" href="#/reports">← All reports</a><span class="grow"></span><button class="btn sm" id="print">${icon('doc')}Print / PDF</button></div>
  <article class="panel" style="max-width:900px"><div class="panel-b" style="padding:28px 32px">
    <div class="small mute">${esc(r.kind?.replace('_', ' ') || '')} · ${fmtDate(r.created_at)} · written by Commander (CEO agent)</div>
    <h1 style="font:600 26px var(--display);margin:6px 0 18px">${esc(r.title || 'Report')}</h1>
    <div class="md">${await md(r.body || '')}</div></div></article>`;
  $('#print', el).onclick = () => window.print();
}

export function live(p) { if (root?.isConnected && !location.hash.match(/reports\/\d/) && p.events.some((e) => /report|cycle/.test(e.type))) render(root, {}); }
