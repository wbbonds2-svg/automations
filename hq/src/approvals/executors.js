// Approval executors: what happens after the owner approves an action. This is the ONLY code
// path that performs external side effects. Action types without a connected integration are
// marked approved with a clear "do this manually" note instead of pretending they ran.
import { get, run, insert, parseJson } from '../db.js';
import { logEvent } from '../events.js';
import { AGENT_MAP } from '../agents/registry.js';
import { sendEmail, createDraft, gmailStatus } from '../integrations/gmail.js';
import { activateScenario, makeConfigured } from '../integrations/make.js';

const EXECUTORS = {
  async owner_decision(payload, { note }) {
    insert('memories', { agent_id: 'company', kind: 'directive', importance: 5,
      content: `OWNER DIRECTIVE (${new Date().toISOString().slice(0, 10)}): APPROVED — ${payload.question}${payload.recommendation ? ` Recommendation approved: ${payload.recommendation}` : ''}${note ? ` Owner note: ${note}` : ''}` });
    return { status: 'executed', note: 'Decision recorded — all agents will follow it.' };
  },
  async activate_automation(payload) {
    if (!makeConfigured()) return { status: 'approved', note: 'Approved. Make is not connected, so turn the scenario on manually in Make.' };
    const r = await activateScenario(payload.scenario_id);
    return { status: 'executed', note: `Automation is now live in Make: ${r.url}`, ...r };
  },
  async send_email(payload, { mode }) {
    const m = String(payload.to || '').match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    if (!m) throw new Error(`"${String(payload.to || '').slice(0, 80)}" is not an email address. Edit the To field to a real address (name@company.com), or reject this one and use the company's contact form by hand.`);
    payload.to = m[0];
    if (gmailStatus().status !== 'connected') return { status: 'approved', note: 'Approved. Gmail is not connected, so nothing was sent — send it manually or connect Gmail and re-run.' };
    if (mode === 'draft') return { status: 'executed', note: 'Saved as a Gmail draft.', ...(await createDraft(payload)) };
    return { status: 'executed', note: 'Email sent via Gmail.', ...(await sendEmail(payload)) };
  },
};

const MANUAL_NOTE = {
  publish_content: 'Approved. No publishing integration is connected — publish it manually.',
  spend_money: 'Approved in principle. HQ never moves money; make the payment yourself if you still want to.',
  purchase_subscription: 'Approved in principle. HQ never purchases anything; subscribe manually.',
  deploy_code: 'Approved. HQ has no deployment integration — deploy manually from the workspace.',
  client_commitment: 'Approved. Communicate the commitment to the client yourself (or via an approved email).',
  modify_external_system: 'Approved. No integration can perform this change automatically — apply it manually.',
  delete_data: 'Approved. Perform the deletion manually; HQ does not delete external data.',
};

export async function decideApproval(id, { decision, note, payload, mode }) {
  const a = get('SELECT * FROM approvals WHERE id = ?', Number(id));
  if (!a) throw new Error('Approval not found.');
  if (a.status !== 'pending') throw new Error(`Already ${a.status}.`);
  const finalPayload = payload ? { ...parseJson(a.payload, {}), ...payload } : parseJson(a.payload, {});

  if (decision === 'reject') {
    run(`UPDATE approvals SET status='rejected', decision_note=?, decided_at=datetime('now') WHERE id=?`, note || null, a.id);
    const q = parseJson(a.payload, {}).question;
    if (a.action_type === 'owner_decision') insert('memories', { agent_id: 'company', kind: 'directive', importance: 5, content: `OWNER DIRECTIVE (${new Date().toISOString().slice(0, 10)}): REJECTED — ${q || a.title}${note ? ` Owner says instead: ${note}` : ''}` });
    else if (note) insert('memories', { agent_id: a.requested_by, kind: 'lesson', importance: 4, content: `Owner rejected "${a.title}": ${note}` });
    logEvent('approval_rejected', `Owner rejected: ${a.title}`, { target: a.requested_by, task: a.task_id, data: { approval_id: a.id, note } });
  } else {
    let outcome;
    try {
      outcome = EXECUTORS[a.action_type] ? await EXECUTORS[a.action_type](finalPayload, { mode, note }) : { status: 'approved', note: MANUAL_NOTE[a.action_type] || 'Approved — action manually.' };
    } catch (e) {
      // Leave it pending so the owner can correct it (e.g. the To address) and approve again.
      run(`UPDATE approvals SET payload=?, execution_result=? WHERE id=?`, JSON.stringify(finalPayload), JSON.stringify({ status: 'failed', note: e.message }), a.id);
      throw new Error(`Not sent: ${e.message}`);
    }
    run(`UPDATE approvals SET status=?, payload=?, decision_note=?, execution_result=?, decided_at=datetime('now') WHERE id=?`,
      outcome.status, JSON.stringify(finalPayload), note || null, JSON.stringify(outcome), a.id);
    logEvent(outcome.status === 'failed' ? 'approval_failed' : 'approval_approved', `Owner approved: ${a.title} — ${outcome.note}`, { target: a.requested_by, task: a.task_id, data: { approval_id: a.id } });
    if (a.action_type === 'send_email' && outcome.status === 'executed' && finalPayload.to) {
      const lead = get('SELECT id, status FROM leads WHERE contact_email = ?', finalPayload.to);
      if (lead && ['new', 'researching', 'qualified', 'outreach_drafted'].includes(lead.status)) run(`UPDATE leads SET status='contacted', updated_at=datetime('now') WHERE id=?`, lead.id);
    }
  }

  // A task waiting only on approvals becomes completed once none are pending.
  if (a.task_id) {
    const pending = get(`SELECT COUNT(*) n FROM approvals WHERE task_id = ? AND status = 'pending'`, a.task_id).n;
    const t = get('SELECT id, status, assigned_agent FROM tasks WHERE id = ?', a.task_id);
    if (t && t.status === 'awaiting_approval' && !pending) {
      run(`UPDATE tasks SET status='completed', updated_at=datetime('now') WHERE id=?`, t.id);
      const ag = get('SELECT status FROM agents WHERE id = ?', t.assigned_agent);
      if (ag?.status === 'waiting_approval') run(`UPDATE agents SET status='idle', status_detail=NULL WHERE id=?`, t.assigned_agent);
    }
  }
  return get('SELECT * FROM approvals WHERE id = ?', a.id);
}

export const agentLabel = (id) => AGENT_MAP[id]?.name || id;
