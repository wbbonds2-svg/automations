// Inbox intelligence: what the Email Agent learned from the owner's inbox.
import { icon } from '../icons.js';
import { api, esc, $, $$, modal, toast, ago, fmtDate, emptyState } from '../ui.js';

let root; let tab = 'important';
const PRIO = { urgent: 'red', high: 'amber', normal: 'blue', low: '' };

export async function render(el) {
  root = el;
  const d = await api('/inbox');
  const g = d.integration;
  const s = d.stats;
  const connectNotice = g.status !== 'connected' ? `<div class="notice ${g.configured ? 'info' : ''}" style="margin-bottom:16px">${icon(g.configured ? 'info' : 'alert')}<div>
    <b>Gmail is ${g.status === 'error' ? 'in an error state' : 'not connected'}.</b> ${g.configured ? 'Connect it to let the Email Agent read and analyse your inbox (read-only analysis; nothing is sent without your approval).' : 'Add <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> to <code>hq/.env</code>, then connect. Setup steps are in Settings.'}
    ${g.last_error ? `<div class="small" style="margin-top:4px">${esc(g.last_error)}</div>` : ''}
    <div style="margin-top:10px"><a class="btn sm primary" href="${g.configured ? '/api/integrations/gmail/connect' : '#/settings'}">${g.configured ? 'Connect Gmail' : 'Open settings'}</a></div></div></div>` : '';
  const tabs = [['important', 'Important', d.important], ['leads', 'Leads & opportunities', d.leads], ['followups', 'Follow-ups needed', d.followups], ['finance', 'Invoices & expenses', d.finance], ['tasks', 'Extracted tasks', d.tasks], ['recent', 'Recently analysed', d.recent]];
  const cur = tabs.find((t) => t[0] === tab);
  el.innerHTML = `${connectNotice}
  <section class="kpis" style="margin-bottom:16px">
    ${[['Synced', s.total, 'emails'], ['Analysed', s.analyzed, 'by Email Agent'], ['Urgent', s.urgent, 'flagged'], ['Need reply', s.needs_reply, 'follow-ups'], ['Leads', s.leads, 'opportunities']].map(([k, v, sub]) => `<div class="kpi"><div class="k">${k}</div><div class="v">${v || 0}</div><div class="s">${sub}</div></div>`).join('')}
  </section>
  <div class="row wrap between" style="margin-bottom:14px">
    <div class="tabs" id="tabs">${tabs.map(([k, l, rows]) => `<button data-k="${k}" class="${tab === k ? 'on' : ''}">${l}<span class="n">${rows.length}</span></button>`).join('')}</div>
    <div class="row">${g.status === 'connected' ? `<span class="small mute">${esc(g.account)} · synced ${ago(g.last_sync_at)}</span><button class="btn sm" id="sync">${icon('refresh')}Sync now</button>` : ''}</div>
  </div>
  <section class="panel"><div class="panel-b flush">${tab === 'tasks' ? tasksList(d.tasks) : cur[2].length ? `<ul class="feed">${cur[2].map(row).join('')}</ul>` : emptyState('Nothing here yet', g.status === 'connected' ? 'The Email Agent analyses new mail after each sync.' : 'Connect Gmail to start.')}</div></section>`;
  $$('#tabs button', el).forEach((b) => b.onclick = () => { tab = b.dataset.k; render(el); });
  $('#sync', el)?.addEventListener('click', async () => { await api('/commands', { body: { kind: 'email_sync' } }); toast('Inbox sync queued'); });
  const all = [...d.important, ...d.leads, ...d.followups, ...d.finance, ...d.recent];
  $$('[data-email]', el).forEach((r) => r.onclick = () => open(all.find((e) => e.id === r.dataset.email)));
}

function row(e) {
  return `<li data-email="${esc(e.id)}" style="cursor:pointer"><div class="av">${icon('mail')}</div><div>
    <div class="row wrap" style="gap:6px">${e.priority ? `<span class="badge ${PRIO[e.priority]}">${e.priority}</span>` : '<span class="badge">not analysed</span>'}${e.category ? `<span class="badge">${esc(e.category)}</span>` : ''}${e.needs_reply ? '<span class="badge amber">needs reply</span>' : ''}<span class="msg" style="font-weight:600">${esc(e.subject)}</span></div>
    <div class="small ink2" style="margin-top:3px">${esc(e.summary || e.snippet || '')}</div>
    <div class="meta"><span>${esc(e.from_addr)}</span><span>${ago(e.received_at)}</span>${e.suggested_reply ? '<span style="color:var(--green)">reply drafted</span>' : ''}${e.lead_id ? `<a href="#/intel">lead #${e.lead_id}</a>` : ''}</div></div></li>`;
}

function tasksList(rows) {
  const items = rows.flatMap((e) => e.action_items.map((a) => ({ ...a, e })));
  if (!items.length) return emptyState('No tasks extracted yet');
  return `<table class="t"><thead><tr><th>Task</th><th>Deadline</th><th>From email</th></tr></thead><tbody>${items.map((i) => `<tr><td>${esc(i.task)}</td><td class="nowrap">${esc(i.deadline || '—')}</td><td class="small ink2">${esc(i.e.subject)}<div class="tiny mute">${esc(i.e.from_addr)}</div></td></tr>`).join('')}</tbody></table>`;
}

function open(e) {
  if (!e) return;
  modal({
    title: esc(e.subject), wide: true,
    body: `<div class="small mute" style="margin-bottom:10px">${esc(e.from_addr)} · ${fmtDate(e.received_at)}</div>
      ${e.summary ? `<div class="small mute">SUMMARY</div><p style="margin:4px 0 14px">${esc(e.summary)}</p>` : `<p class="ink2">${esc(e.snippet)}</p>`}
      ${e.action_items?.length ? `<div class="small mute">ACTION ITEMS</div><ul>${e.action_items.map((a) => `<li>${esc(a.task)}${a.deadline ? ` <span class="mute">(${esc(a.deadline)})</span>` : ''}</li>`).join('')}</ul>` : ''}
      <label class="f" style="margin-top:10px">Suggested reply<span class="hint">Edit, then queue it for approval. Nothing is sent until you approve it in the Approval Center.</span><textarea class="in" id="reply" rows="9">${esc(e.suggested_reply || '')}</textarea></label>`,
    actions: `<button class="btn" data-close>Close</button><button class="btn primary" id="queue">${icon('shield')}Queue reply for approval</button>`,
    onMount: (m, close) => $('#queue', m).onclick = async () => {
      const body = $('#reply', m).value.trim(); if (!body) return toast('Write a reply first', true);
      try { await api(`/inbox/${encodeURIComponent(e.id)}/queue-reply`, { body: { body } }); close(); toast('Reply queued in the Approval Center'); }
      catch (err) { toast(err.message, true); }
    },
  });
}

export function live(p) { if (root?.isConnected && p.events.some((e) => /email/.test(e.type))) render(root); }
