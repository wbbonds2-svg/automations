// Approval Center: the owner's control point for every external action.
import { icon } from '../icons.js';
import { api, esc, $, $$, modal, toast, agentChip, ago, fmtDate, emptyState, md } from '../ui.js';

let root; let tab = 'pending';
const LABEL = { owner_decision: 'Decision needed', send_email: 'Send email', activate_automation: 'Turn on automation', publish_content: 'Publish content', spend_money: 'Spend money', purchase_subscription: 'Purchase subscription', deploy_code: 'Deploy code', client_commitment: 'Client commitment', modify_external_system: 'Modify external system', delete_data: 'Delete data' };
const ICON = { owner_decision: 'crown', send_email: 'mail', activate_automation: 'bolt', publish_content: 'megaphone', spend_money: 'chart', purchase_subscription: 'chart', deploy_code: 'code', client_commitment: 'user', modify_external_system: 'gear', delete_data: 'alert' };

export async function render(el) {
  root = el;
  const rows = await api('/approvals?status=' + (tab === 'pending' ? 'pending' : 'all'));
  const list = tab === 'pending' ? rows : rows.filter((r) => r.status !== 'pending');
  el.innerHTML = `
  <div class="notice info" style="margin-bottom:14px">${icon('shield')}<div>Agents can <b>never</b> send emails, publish, spend money, deploy or commit on your behalf. They can only propose actions here. Approving an email sends it through Gmail (or saves a draft); other actions without an integration are marked approved for you to carry out manually.</div></div>
  <div class="tabs" id="tabs" style="margin-bottom:14px"><button data-k="pending" class="${tab === 'pending' ? 'on' : ''}">Pending</button><button data-k="history" class="${tab === 'history' ? 'on' : ''}">History</button></div>
  ${list.length ? `<div class="col" style="gap:12px">${list.map(card).join('')}</div>` : `<section class="panel">${emptyState(tab === 'pending' ? 'Nothing needs your approval' : 'No decisions yet', tab === 'pending' ? 'When an agent wants to take an external action, it will appear here.' : '')}</section>`}`;
  $$('#tabs button', el).forEach((b) => b.onclick = () => { tab = b.dataset.k; render(el); });
  $$('[data-review]', el).forEach((b) => b.onclick = () => review(list.find((a) => a.id == b.dataset.review)));
}

function card(a) {
  const color = { pending: 'amber', approved: 'green', executed: 'green', rejected: 'red', failed: 'red' }[a.status];
  return `<section class="panel"><div class="panel-b row" style="align-items:flex-start;gap:14px">
    <div class="feed"><div class="av" style="width:38px;height:38px;color:var(--amber)">${icon(ICON[a.action_type] || 'shield')}</div></div>
    <div class="grow">
      <div class="row wrap" style="gap:8px"><span class="badge">${esc(LABEL[a.action_type] || a.action_type)}</span><span class="badge ${color}">${a.status}</span><span class="small mute">requested by</span>${agentChip(a.requested_by)}<span class="small mute">${ago(a.created_at)}</span></div>
      <div style="font-weight:600;margin-top:6px">${esc(a.title)}</div>
      <div class="small ink2" style="margin-top:4px">${esc(a.summary.slice(0, 300))}</div>
      ${a.action_type === 'send_email' ? `<div class="small mono mute" style="margin-top:6px">to: ${esc(a.payload.to || '')} · ${esc(a.payload.subject || '')}</div>` : ''}
      ${a.execution_result ? `<div class="small" style="margin-top:6px;color:var(--green)">${esc(a.execution_result.note || '')}</div>` : ''}
      ${a.decision_note ? `<div class="small mute" style="margin-top:4px">Note: ${esc(a.decision_note)}</div>` : ''}
      ${a.task_id ? `<a class="small" href="#/tasks/${a.task_id}">From task #${a.task_id}${a.task_title ? ': ' + esc(a.task_title) : ''}</a>` : ''}
    </div>
    <button class="btn ${a.status === 'pending' ? 'primary' : ''}" data-review="${a.id}">${a.status === 'pending' ? 'Review' : 'View'}</button>
  </div></section>`;
}

async function review(a) {
  const pending = a.status === 'pending';
  const email = a.action_type === 'send_email';
  const decision = a.action_type === 'owner_decision';
  const body = decision ? `<div class="md"><h3>Question</h3>${await md(a.payload.question || '')}${a.payload.options ? `<h3>Options</h3>${await md(Array.isArray(a.payload.options) ? a.payload.options.map((o) => '- ' + (typeof o === 'string' ? o : JSON.stringify(o))).join('\n') : String(a.payload.options))}` : ''}${a.payload.recommendation ? `<h3>Agent recommendation</h3>${await md(String(a.payload.recommendation))}` : ''}</div><div class="small mute" style="margin-top:10px">Approve = go with the recommendation. Reject = say what you want instead in the note below.</div>` : email ? `
    <div class="form-grid">
      <label class="f">To<input class="in" id="e-to" value="${esc(a.payload.to || '')}" ${pending ? '' : 'disabled'}></label>
      <label class="f">Subject<input class="in" id="e-subj" value="${esc(a.payload.subject || '')}" ${pending ? '' : 'disabled'}></label>
      <label class="f full">Body<span class="hint">You can edit before approving.</span><textarea class="in" id="e-body" rows="12" ${pending ? '' : 'disabled'}>${esc(a.payload.body || '')}</textarea></label>
    </div>` : `<pre class="md" style="white-space:pre-wrap;background:rgba(0,0,0,.35);padding:12px;border-radius:10px;border:1px solid var(--line)">${esc(JSON.stringify(a.payload, null, 2))}</pre>`;
  modal({
    title: esc(a.title), wide: true,
    body: `<div class="row wrap" style="gap:8px;margin-bottom:12px"><span class="badge amber">${esc(LABEL[a.action_type])}</span>${agentChip(a.requested_by)}<span class="small mute">${fmtDate(a.created_at)}</span></div>
      <div class="md" style="margin-bottom:14px">${await md(a.summary)}</div>${body}
      ${pending ? '<label class="f" style="margin-top:14px">Note to the team (optional; if you reject a decision, write what you want instead)<input class="in" id="d-note" placeholder="Feedback for the agent"></label>' : ''}`,
    actions: pending ? `<button class="btn danger" id="rej">${icon('x')}Reject</button>${email ? `<button class="btn blue" id="draft">${icon('doc')}Approve as Gmail draft</button>` : ''}<button class="btn primary" id="ok">${icon('check')}${email ? 'Approve & send' : 'Approve'}</button>` : '<button class="btn" data-close>Close</button>',
    onMount: (m, close) => {
      if (!pending) return;
      const decide = async (decision, mode) => {
        const payload = email ? { to: $('#e-to', m).value, subject: $('#e-subj', m).value, body: $('#e-body', m).value } : undefined;
        try {
          const r = await api(`/approvals/${a.id}/${decision}`, { body: { note: $('#d-note', m).value, payload, mode } });
          close(); toast(decision === 'reject' ? 'Rejected' : r.execution_result?.note || 'Approved', r.status === 'failed'); render(root);
        } catch (e) { toast(e.message, true); }
      };
      $('#rej', m).onclick = () => decide('reject');
      $('#ok', m).onclick = () => decide('approve', 'send');
      $('#draft', m)?.addEventListener('click', () => decide('approve', 'draft'));
    },
  });
}

export function live(p) { if (root?.isConnected && p.events.some((e) => /approval/.test(e.type))) render(root); }
