// The background operating system. Runs in the worker process, independent of the dashboard:
// scheduled CEO cycles, reports, inbox sync, task dispatch with concurrency limits, retries,
// stale-run recovery, and commands sent from the dashboard.
import { all, get, run, update, parseJson } from '../db.js';
import { logEvent, setAgentStatus } from '../events.js';
import { getSettings, getState, setState } from '../settings.js';
import { AGENTS, AGENT_MAP } from '../agents/registry.js';
import { aiConfigured } from '../config.js';
import { nextRunnableTask, createTask } from './tasks.js';
import { executeTask } from './runner.js';
import { runCeoCycle, generateReport, REPORT_KINDS } from './ceo.js';
import { spendToday } from './llm.js';
import { gmailStatus, syncInbox } from '../integrations/gmail.js';

const running = new Map();   // agentId -> label
const ceoJobs = [];          // pending CEO sessions: {kind:'cycle'|'report', reportKind, trigger}
let ticking = false;

const minutesSince = (iso) => (iso ? (Date.now() - new Date(iso).getTime()) / 60000 : Infinity);

export function recoverOnStart() {
  const stale = all(`SELECT id, title, assigned_agent FROM tasks WHERE status = 'in_progress'`);
  for (const t of stale) {
    run(`UPDATE tasks SET status='queued', updated_at=datetime('now') WHERE id=?`, t.id);
    logEvent('task_recovered', `Requeued "${t.title}" after a worker restart`, { agent: t.assigned_agent, task: t.id });
  }
  run(`UPDATE agents SET status = CASE WHEN paused = 1 THEN 'paused' ELSE 'idle' END, status_detail = NULL, current_task_id = NULL`);
  run(`UPDATE cycles SET status='failed', summary='Interrupted by worker restart', finished_at=datetime('now') WHERE status='running'`);
}

function processCommands() {
  const cmds = all(`SELECT * FROM commands WHERE status = 'pending' ORDER BY id`);
  for (const c of cmds) {
    const p = parseJson(c.payload, {});
    run(`UPDATE commands SET status='processed', processed_at=datetime('now') WHERE id=?`, c.id);
    if (c.kind === 'run_ceo_cycle') queueCeo({ kind: 'cycle', trigger: 'manual' });
    else if (c.kind === 'report' && REPORT_KINDS[p.kind]) queueCeo({ kind: 'report', reportKind: p.kind, trigger: 'manual' });
    else if (c.kind === 'email_sync') emailSync(true).catch(() => {});
  }
}

function queueCeo(job) {
  if (ceoJobs.some((j) => j.kind === job.kind && j.reportKind === job.reportKind)) return;
  ceoJobs.push(job);
  if (job.trigger === 'manual') logEvent('command', `Owner requested: ${job.kind === 'cycle' ? 'CEO strategic review' : REPORT_KINDS[job.reportKind].title}`, { target: 'ceo' });
}

function scheduleWork(s) {
  const now = new Date();
  // CEO strategic review
  const lastCycle = getState('last_ceo_cycle');
  if (minutesSince(lastCycle) >= s.ceo_cycle_minutes) {
    setState('last_ceo_cycle', now.toISOString());
    const changed = get(`SELECT COUNT(*) n FROM events WHERE ts > ? AND type NOT LIKE 'cycle_%'`, lastCycle || '1970').n;
    const openWork = get(`SELECT COUNT(*) n FROM tasks WHERE status IN ('queued','in_progress')`).n;
    const proposals = get(`SELECT COUNT(*) n FROM tasks WHERE status = 'proposed'`).n;
    if (lastCycle && !changed && openWork && !proposals) {
      run(`INSERT INTO cycles (kind, status, trigger, summary, finished_at) VALUES ('ceo_review','skipped','schedule','No changes since the last review and work is already queued.', datetime('now'))`);
    } else queueCeo({ kind: 'cycle', trigger: 'schedule' });
  }
  // Daily / weekly reports
  const today = now.toISOString().slice(0, 10);
  if (now.getHours() >= s.daily_report_hour && getState('last_daily_report') !== today) {
    setState('last_daily_report', today);
    const activity = get(`SELECT COUNT(*) n FROM events WHERE ts > strftime('%Y-%m-%dT%H:%M:%fZ','now','-24 hours') AND type IN ('task_completed','lead_created','deliverable','email_flagged','email_sync','approval_approved')`).n;
    if (activity) queueCeo({ kind: 'report', reportKind: 'daily', trigger: 'schedule' });
    else run(`INSERT INTO cycles (kind, status, trigger, summary, finished_at) VALUES ('report:daily','skipped','schedule','No activity in the last 24 hours — nothing to report.', datetime('now'))`);
  }
  if (now.getDay() === s.weekly_report_day && now.getHours() >= s.daily_report_hour && getState('last_weekly_report') !== today) {
    setState('last_weekly_report', today);
    queueCeo({ kind: 'report', reportKind: 'weekly', trigger: 'schedule' });
  }
}

async function emailSync(manual = false) {
  const s = getSettings();
  if (gmailStatus().status !== 'connected') return;
  if (!manual && minutesSince(getState('last_email_sync')) < s.email_sync_minutes) return;
  setState('last_email_sync', new Date().toISOString());
  try {
    await syncInbox();
  } catch (e) {
    logEvent('integration_error', `Inbox sync failed: ${e.message.slice(0, 160)}`, { agent: 'email' });
    return;
  }
  const pending = get(`SELECT COUNT(*) n FROM emails WHERE analyzed_at IS NULL`).n;
  const open = get(`SELECT id FROM tasks WHERE assigned_agent = 'email' AND title LIKE 'Analyze new inbox emails%' AND status IN ('queued','in_progress','blocked')`);
  if (pending && !open) {
    const n = Math.min(pending, s.emails_per_analysis_batch);
    createTask({
      title: `Analyze new inbox emails (${n})`,
      description: `There are ${pending} unanalysed emails. Use list_emails (filter "unanalyzed") and read_email, then save_email_analysis for up to ${n} of them, newest first. ` +
        'Create/update leads for genuine prospects (source "email"). For anything that needs the CEO\'s attention (hot lead, partnership, urgent client issue), message the CEO. ' +
        'Draft suggested replies in the analysis; do not request approval to send unless a reply is clearly needed and time-sensitive.',
      objective: `Up to ${n} emails categorised with summaries, priorities, suggested replies and extracted tasks; leads captured.`,
      expected_value: 50, value_rationale: 'Fast triage prevents missed leads and urgent client issues.',
      priority: 2, assigned_agent: 'email',
    }, { createdBy: 'system' });
  }
}

function resetSettledStatuses() {
  // "completed"/"error" badges are shown for a while after a run, then the agent returns to idle.
  run(`UPDATE agents SET status = 'idle', status_detail = NULL WHERE status IN ('completed','error') AND updated_at < datetime('now','-10 minutes') AND paused = 0`);
}

function dispatch(s) {
  const slots = () => s.max_concurrent_agents - running.size;
  // CEO jobs first (strategic cycles and reports).
  const ceo = get('SELECT paused FROM agents WHERE id = ?', 'ceo');
  if (ceoJobs.length && !running.has('ceo') && !ceo?.paused && slots() > 0) {
    const job = ceoJobs.shift();
    running.set('ceo', job.kind);
    const p = job.kind === 'cycle' ? runCeoCycle(job.trigger) : generateReport(job.reportKind, job.trigger);
    p.catch((e) => console.error('[ceo]', e.message)).finally(() => running.delete('ceo'));
  }
  for (const a of AGENTS) {
    if (slots() <= 0) break;
    if (running.has(a.id)) continue;
    const row = get('SELECT paused FROM agents WHERE id = ?', a.id);
    if (row?.paused) continue;
    const task = nextRunnableTask(a.id);
    if (!task) continue;
    running.set(a.id, task.id);
    executeTask(task).catch((e) => console.error('[task]', e)).finally(() => running.delete(a.id));
  }
}

export async function tick() {
  if (ticking) return;
  ticking = true;
  try {
    const s = getSettings();
    setState('worker_heartbeat', { at: new Date().toISOString(), pid: process.pid, running: Object.fromEntries(running), ceo_queue: ceoJobs.length });
    processCommands();
    resetSettledStatuses();
    await emailSync();
    const ai = aiConfigured();
    if (ai && s.autonomy_enabled) scheduleWork(s);
    if (ai && spendToday() < s.daily_budget_usd) dispatch(s);
    else if (ai && getState('budget_notice') !== new Date().toISOString().slice(0, 10)) {
      setState('budget_notice', new Date().toISOString().slice(0, 10));
      logEvent('budget', `Daily AI budget of $${s.daily_budget_usd} reached — agents pause until tomorrow (UTC) or until the budget is raised.`);
    }
  } catch (e) {
    console.error('[tick]', e);
  } finally {
    ticking = false;
  }
}

export function runningInfo() { return Object.fromEntries(running); }
