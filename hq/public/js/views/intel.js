// Business intelligence: pipeline, productivity, goals and finance. Estimates vs actuals are labelled.
import { icon } from '../icons.js';
import { api, esc, $, $$, modal, toast, money, num, usd, agentChip, ago, emptyState, formData, confirmBox } from '../ui.js';

let root; let tab = 'overview';
const LEAD_ST = ['new', 'researching', 'qualified', 'outreach_drafted', 'contacted', 'negotiating', 'won', 'lost', 'disqualified'];

export async function render(el) {
  root = el;
  const [bi, leads, fin] = await Promise.all([api('/bi'), api('/leads'), api('/finance')]);
  const m = bi.metrics;
  el.innerHTML = `
  <div class="tabs" id="tabs" style="margin-bottom:16px">${[['overview', 'Overview'], ['pipeline', `Pipeline (${leads.length})`], ['finance', 'Finance'], ['goals', 'Goals']].map(([k, l]) => `<button data-k="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
  <div id="tab-body"></div>`;
  $$('#tabs button', el).forEach((b) => b.onclick = () => { tab = b.dataset.k; render(el); });
  const body = $('#tab-body', el);
  if (tab === 'overview') overview(body, bi);
  if (tab === 'pipeline') pipeline(body, leads);
  if (tab === 'finance') finance(body, fin);
  if (tab === 'goals') goals(body, bi.goals);
}

function overview(el, bi) {
  const m = bi.metrics;
  const k = (l, v, s, tag = '') => `<div class="kpi"><div class="k">${l}${tag}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
  const EST = ' <span class="badge est">EST</span>'; const ACT = ' <span class="badge act">ACTUAL</span>';
  const maxDaily = Math.max(1, ...bi.daily.map((d) => d.n));
  const maxProd = Math.max(1, ...bi.productivity.map((p) => p.completed));
  el.innerHTML = `
  <section class="kpis">
    ${k('Leads identified', num(m.leads_total), 'all sources')}
    ${k('Qualified opportunities', num(m.leads_qualified), 'qualified → negotiating')}
    ${k('Outreach drafts', num(m.outreach_drafts), 'awaiting your send')}
    ${k('Potential revenue', money(m.pipeline_estimated), 'open pipeline, annual', EST)}
    ${k('Won (est. value)', money(m.won_estimated), 'deals marked won', EST)}
    ${k('Revenue', money(m.revenue_actual), 'recorded entries', ACT)}
    ${k('Expenses', money(m.expenses_actual), 'recorded entries', ACT)}
    ${k('Projects completed', num(m.projects_completed), `${num(m.projects_active)} active`)}
    ${k('Automations built', num(m.automations_built), 'plans & prototypes')}
    ${k('Tasks completed', num(m.tasks_completed), `${num(m.tasks_failed)} failed`)}
    ${k('Emails analysed', num(m.emails_analyzed), 'by Email Agent')}
    ${k('AI spend', usd(m.ai_cost_total), 'all time', ACT)}
  </section>
  <div class="grid g2" style="margin-top:16px">
    <section class="panel"><div class="panel-h"><h3>Agent productivity</h3><span class="count">completed tasks</span></div><div class="panel-b">
      ${bi.productivity.map((p) => `<div class="hbar" style="--ac:${p.color}"><span>${esc(p.name)}</span><div class="bar"><i style="width:${(p.completed / maxProd) * 100}%"></i></div><span class="mono small right">${p.completed} · ${usd(p.cost)}</span></div>`).join('')}
    </div></section>
    <section class="panel"><div class="panel-h"><h3>Tasks completed · 14 days</h3></div><div class="panel-b">
      ${bi.daily.length ? `<div class="mini-chart">${bi.daily.map((d) => `<div style="height:${(d.n / maxDaily) * 100}%" data-t="${d.day}: ${d.n}"></div>`).join('')}</div><div class="row between tiny mute" style="margin-top:6px"><span>${bi.daily[0].day}</span><span>${bi.daily.at(-1).day}</span></div>` : emptyState('No completed tasks yet')}
    </div></section>
    <section class="panel"><div class="panel-h"><h3>Pipeline by stage</h3><span class="badge est">EST values</span></div><div class="panel-b">
      ${bi.pipeline.length ? LEAD_ST.map((s) => bi.pipeline.find((p) => p.status === s)).filter(Boolean).map((p) => `<div class="hbar"><span>${esc(p.status.replace('_', ' '))}</span><div class="bar"><i style="width:${(p.n / Math.max(...bi.pipeline.map((x) => x.n))) * 100}%"></i></div><span class="mono small right">${p.n} · ${money(p.value)}</span></div>`).join('') : emptyState('Pipeline empty', 'Scout and Sales add leads as they research.')}
    </div></section>
    <section class="panel"><div class="panel-h"><h3>Company goals</h3></div><div class="panel-b">
      ${bi.goals.map((g) => { const pct = Math.min(100, Math.round((g.current / g.target) * 100)); return `<div style="margin-bottom:12px"><div class="row between"><span>${esc(g.title)}</span><span class="mono small">${num(g.current)} / ${num(g.target)} ${esc(g.unit || '')}</span></div><div class="progress" style="margin-top:6px"><i style="width:${pct}%"></i></div></div>`; }).join('') || emptyState('No goals')}
    </div></section>
  </div>`;
}

function pipeline(el, leads) {
  el.innerHTML = `
  <div class="row between" style="margin-bottom:12px"><span class="small mute">Lead values are <b>estimates</b> of annual contract value made by agents.</span><button class="btn primary" id="add">${icon('plus')}Add lead</button></div>
  <section class="panel"><div class="tbl-wrap">${leads.length ? `<table class="t"><thead><tr><th>Company</th><th>Fit</th><th>Status</th><th>Est. value</th><th>Pain points / ideas</th><th>Next action</th><th>Source</th></tr></thead><tbody>
    ${leads.map((l) => `<tr class="click" data-lead="${l.id}"><td style="min-width:180px"><div style="font-weight:600">${esc(l.company)}</div><div class="tiny mute">${esc([l.industry, l.location, l.size].filter(Boolean).join(' · '))}</div>${l.website ? `<a class="tiny" href="${esc(/^https?:/.test(l.website) ? l.website : 'https://' + l.website)}" target="_blank" rel="noopener">${esc(l.website.replace(/^https?:\/\//, ''))}</a>` : ''}${l.contact_name ? `<div class="tiny ink2">${esc(l.contact_name)}${l.contact_role ? ', ' + esc(l.contact_role) : ''}</div>` : ''}</td>
      <td class="mono">${l.score ?? '—'}</td><td><span class="badge ${l.status === 'won' ? 'green' : ['lost', 'disqualified'].includes(l.status) ? 'red' : ['qualified', 'outreach_drafted', 'contacted', 'negotiating'].includes(l.status) ? 'blue' : ''}">${esc(l.status.replace('_', ' '))}</span></td>
      <td class="mono">${l.estimated_value ? money(l.estimated_value) : '—'}</td>
      <td class="small ink2" style="max-width:320px">${esc((l.pain_points || '').slice(0, 140))}${l.automation_ideas ? `<div class="tiny" style="color:var(--green);margin-top:3px">${esc(l.automation_ideas.slice(0, 120))}</div>` : ''}</td>
      <td class="small">${esc(l.next_action || '')}</td><td>${agentChip(l.created_by)}<div class="tiny mute">${esc(l.source || '')} · ${ago(l.created_at)}</div></td></tr>`).join('')}
  </tbody></table>` : emptyState('No leads yet', 'Ask the CEO to start prospecting, or add a lead yourself.')}</div></section>`;
  $('#add', el).onclick = () => leadModal();
  $$('[data-lead]', el).forEach((r) => r.onclick = () => leadModal(leads.find((l) => l.id == r.dataset.lead)));
}

function leadModal(l) {
  modal({
    title: l ? esc(l.company) : 'Add lead',
    body: `<form id="lf" class="form-grid">${l ? `
      <div class="full small ink2">${esc(l.notes || '')}</div>
      <label class="f">Status<select class="in" name="status">${LEAD_ST.map((s) => `<option ${l.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
      <label class="f">Est. annual value (USD)<input class="in" type="number" name="estimated_value" value="${l.estimated_value ?? ''}"></label>
      <label class="f full">Next action<input class="in" name="next_action" value="${esc(l.next_action || '')}"></label>
      <label class="f full">Notes<textarea class="in" name="notes" rows="5">${esc(l.notes || '')}</textarea></label>` : `
      <label class="f">Company<input class="in" name="company" required></label>
      <label class="f">Website<input class="in" name="website"></label>
      <label class="f">Industry<input class="in" name="industry"></label>
      <label class="f">Est. annual value (USD)<input class="in" type="number" name="estimated_value"></label>
      <label class="f">Contact name<input class="in" name="contact_name"></label>
      <label class="f">Contact email<input class="in" type="email" name="contact_email"></label>
      <label class="f full">Notes<textarea class="in" name="notes"></textarea></label>`}</form>`,
    actions: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="ls">Save</button>`,
    onMount: (m, close) => $('#ls', m).onclick = async () => {
      const f = $('#lf', m); if (!f.reportValidity()) return;
      try { l ? await api('/leads/' + l.id, { method: 'PATCH', body: formData(f) }) : await api('/leads', { body: formData(f) }); close(); toast('Lead saved'); render(root); }
      catch (e) { toast(e.message, true); }
    },
  });
}

function finance(el, fin) {
  const s = fin.summary;
  const tot = (k) => s.actual_totals.find((x) => x.kind === k)?.total || 0;
  el.innerHTML = `
  <div class="notice info" style="margin-bottom:14px">${icon('info')}<div>No accounting integration is connected, so <b>actual</b> figures come only from entries you record here. The Finance Agent reads them for analysis and projections; it can never move money.</div></div>
  <section class="kpis" style="margin-bottom:16px">
    <div class="kpi"><div class="k">Revenue <span class="badge act">ACTUAL</span></div><div class="v">${money(tot('revenue'))}</div><div class="s">recorded</div></div>
    <div class="kpi"><div class="k">Expenses <span class="badge act">ACTUAL</span></div><div class="v">${money(tot('expense'))}</div><div class="s">recorded</div></div>
    <div class="kpi"><div class="k">Net <span class="badge act">ACTUAL</span></div><div class="v">${money(tot('revenue') - tot('expense'))}</div><div class="s">recorded</div></div>
    <div class="kpi"><div class="k">AI cost · 30d <span class="badge act">ACTUAL</span></div><div class="v">${usd(s.ai_usage_cost_usd?.last30)}</div><div class="s">metered API usage</div></div>
    <div class="kpi"><div class="k">Open pipeline <span class="badge est">EST</span></div><div class="v">${money(s.estimated_open_pipeline?.est)}</div><div class="s">${s.estimated_open_pipeline?.n || 0} opportunities</div></div>
  </section>
  <div class="grid" style="grid-template-columns:minmax(0,1fr) 340px;align-items:start" id="fin-grid">
    <section class="panel"><div class="panel-h"><h3>Recorded entries</h3></div><div class="tbl-wrap">${fin.entries.length ? `<table class="t"><thead><tr><th>Date</th><th>Type</th><th>Description</th><th>Category</th><th class="right">Amount</th><th></th></tr></thead><tbody>${fin.entries.map((e) => `<tr><td class="nowrap">${esc(e.occurred_on)}</td><td><span class="badge ${e.kind === 'revenue' ? 'green' : 'red'}">${e.kind}</span>${e.recurring ? ` <span class="badge">${e.recurring}</span>` : ''}</td><td>${esc(e.description || '')}</td><td class="small mute">${esc(e.category || '')}</td><td class="mono right">${money(e.amount, 2)}</td><td><button class="btn ghost sm" data-del="${e.id}">${icon('x')}</button></td></tr>`).join('')}</tbody></table>` : emptyState('No entries yet', 'Record revenue and expenses to track actuals.')}</div></section>
    <section class="panel"><div class="panel-h"><h3>Record entry</h3></div><form class="panel-b col" id="ff">
      <label class="f">Type<select class="in" name="kind"><option value="revenue">Revenue</option><option value="expense">Expense</option></select></label>
      <label class="f">Amount (USD)<input class="in" type="number" step="0.01" min="0" name="amount" required></label>
      <label class="f">Description<input class="in" name="description"></label>
      <label class="f">Category<input class="in" name="category" placeholder="client, software, ads…"></label>
      <label class="f">Recurring<select class="in" name="recurring"><option value="">One-off</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select></label>
      <label class="f">Date<input class="in" type="date" name="occurred_on" value="${new Date().toISOString().slice(0, 10)}"></label>
      <button class="btn primary">Record</button></form></section>
  </div>`;
  if (innerWidth < 1000) $('#fin-grid', el).style.gridTemplateColumns = '1fr';
  $('#ff', el).onsubmit = async (e) => { e.preventDefault(); try { await api('/finance', { body: formData(e.target) }); toast('Recorded'); render(root); } catch (err) { toast(err.message, true); } };
  $$('[data-del]', el).forEach((b) => b.onclick = async () => { if (await confirmBox('Delete entry?', 'This removes the recorded figure.', 'Delete', true)) { await api('/finance/' + b.dataset.del, { method: 'DELETE' }); render(root); } });
}

function goals(el, list) {
  el.innerHTML = `
  <div class="row between" style="margin-bottom:12px"><span class="small mute">Goals steer the CEO's prioritisation in every strategic review.</span><button class="btn primary" id="ng">${icon('plus')}New goal</button></div>
  <div class="grid g2">${list.map((g) => { const pct = Math.min(100, Math.round((g.current / g.target) * 100)); return `<section class="panel"><div class="panel-b">
    <div class="row between"><b>${esc(g.title)}</b><span class="badge">${esc(g.metric)}</span></div>
    <div class="row between" style="margin:10px 0 6px"><span class="mono" style="font-size:20px">${num(g.current)} <span class="mute small">/ ${num(g.target)} ${esc(g.unit || '')}</span></span><span class="mono">${pct}%</span></div>
    <div class="progress"><i style="width:${pct}%"></i></div>
    <div class="row between" style="margin-top:12px"><span class="tiny mute">${g.due ? 'Due ' + esc(g.due) : 'No due date'}</span><span class="row"><button class="btn sm" data-edit="${g.id}">Update</button><button class="btn sm ghost" data-del="${g.id}">${icon('x')}</button></span></div>
  </div></section>`; }).join('') || `<section class="panel">${emptyState('No goals')}</section>`}</div>`;
  const edit = (g = {}) => modal({
    title: g.id ? 'Update goal' : 'New goal',
    body: `<form id="gf" class="form-grid"><label class="f full">Title<input class="in" name="title" required value="${esc(g.title || '')}"></label>
      <label class="f">Current<input class="in" type="number" name="current" value="${g.current ?? 0}"></label><label class="f">Target<input class="in" type="number" name="target" required value="${g.target ?? ''}"></label>
      <label class="f">Unit<input class="in" name="unit" value="${esc(g.unit || '')}"></label><label class="f">Due<input class="in" type="date" name="due" value="${esc(g.due || '')}"></label>
      ${g.id ? '' : `<label class="f full">Metric<select class="in" name="metric">${['clients_won', 'leads_qualified', 'revenue', 'automations_built', 'content_published', 'custom'].map((x) => `<option>${x}</option>`).join('')}</select></label>`}</form>`,
    actions: '<button class="btn" data-close>Cancel</button><button class="btn primary" id="gs">Save</button>',
    onMount: (m, close) => $('#gs', m).onclick = async () => { const f = $('#gf', m); if (!f.reportValidity()) return; const d = formData(f); d.current = Number(d.current); d.target = Number(d.target); g.id ? await api('/goals/' + g.id, { method: 'PATCH', body: d }) : await api('/goals', { body: d }); close(); render(root); },
  });
  $('#ng', el).onclick = () => edit();
  $$('[data-edit]', el).forEach((b) => b.onclick = () => edit(list.find((g) => g.id == b.dataset.edit)));
  $$('[data-del]', el).forEach((b) => b.onclick = async () => { if (await confirmBox('Delete goal?', 'The CEO will stop tracking it.', 'Delete', true)) { await api('/goals/' + b.dataset.del, { method: 'DELETE' }); render(root); } });
}

export function live(p) { if (root?.isConnected && tab !== 'finance' && p.events.some((e) => /lead|goal|task_completed/.test(e.type))) render(root); }
