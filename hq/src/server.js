// HQ web server: REST API + Server-Sent Events + static dashboard.
// It never calls the model directly; long-running AI work is queued for the worker through the
// `commands` table, so the dashboard stays responsive and the company runs without it.
import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import { config, ROOT, aiConfigured } from './config.js';
import { db, all, get, run, insert, update, parseJson } from './db.js';
import { seed } from './seed.js';
import { logEvent } from './events.js';
import { AGENTS, AGENT_MAP } from './agents/registry.js';
import { getSettings, setSetting, getCompany, setCompany, getState, DEFAULT_SETTINGS } from './settings.js';
import { createTask, getTask, clampPriority, TaskGuardError } from './engine/tasks.js';
import { spendToday, MODELS } from './engine/llm.js';
import { financeSummary } from './engine/snapshot.js';
import { REPORT_KINDS } from './engine/ceo.js';
import { decideApproval } from './approvals/executors.js';
import * as gmail from './integrations/gmail.js';
import * as make from './integrations/make.js';
import { listWorkspaces, wsRead } from './tools/workspace.js';

seed();
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  next();
});

// ---------------------------------------------------------------- auth (optional password)
const sessionToken = () => crypto.createHmac('sha256', config.dashboardPassword).update('hq-session-v1').digest('hex');
function authed(req) {
  if (!config.dashboardPassword) return true;
  const c = Object.fromEntries((req.headers.cookie || '').split(';').map((x) => x.trim().split('=')));
  const t = c.hq_session || '';
  const expected = sessionToken();
  return t.length === expected.length && crypto.timingSafeEqual(Buffer.from(t), Buffer.from(expected));
}
app.get('/api/auth', (req, res) => res.json({ required: !!config.dashboardPassword, authed: authed(req) }));
app.post('/api/login', (req, res) => {
  const pw = String(req.body?.password || '');
  if (!config.dashboardPassword) return res.json({ ok: true });
  const a = crypto.createHash('sha256').update(pw).digest();
  const b = crypto.createHash('sha256').update(config.dashboardPassword).digest();
  if (!crypto.timingSafeEqual(a, b)) return res.status(401).json({ error: 'Wrong password' });
  res.setHeader('Set-Cookie', `hq_session=${sessionToken()}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${60 * 60 * 24 * 30}`);
  res.json({ ok: true });
});
app.use('/api', (req, res, next) => (authed(req) ? next() : res.status(401).json({ error: 'Login required' })));

const wrap = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((e) => {
  const code = e instanceof TaskGuardError || /not found|required|invalid|already/i.test(e.message) ? 400 : 500;
  if (code === 500) console.error(e);
  res.status(code).json({ error: e.message });
});

// ---------------------------------------------------------------- helpers
function agentView(a) {
  const row = get('SELECT * FROM agents WHERE id = ?', a.id) || {};
  const queue = get(`SELECT COUNT(*) n FROM tasks WHERE assigned_agent = ? AND status IN ('queued','blocked')`, a.id).n;
  const waiting = get(`SELECT COUNT(*) n FROM approvals ap JOIN tasks t ON t.id = ap.task_id WHERE ap.status = 'pending' AND (t.assigned_agent = ? OR ap.requested_by = ?)`, a.id, a.id).n;
  let status = row.paused ? 'paused' : row.status || 'idle';
  if (status === 'idle' && waiting) status = 'waiting_approval';
  const current = row.current_task_id ? get('SELECT id, title, priority FROM tasks WHERE id = ?', row.current_task_id) : null;
  return {
    id: a.id, name: a.name, role: a.role, department: a.department, color: a.color, glyph: a.glyph, mission: a.mission,
    status, status_detail: row.status_detail, paused: !!row.paused, current_task: current, queue, pending_approvals: waiting,
    last_active_at: row.last_active_at, updated_at: row.updated_at, config: parseJson(row.config, {}),
  };
}

function systemStatus() {
  const s = getSettings();
  const hb = getState('worker_heartbeat');
  const online = hb && !hb.stopped && Date.now() - new Date(hb.at).getTime() < Math.max(60, s.worker_tick_seconds * 4) * 1000;
  const lastCycle = getState('last_ceo_cycle');
  return {
    ai: { configured: aiConfigured(), model: s.model, effort: s.effort },
    worker: { online: !!online, heartbeat: hb?.at || null, running: hb?.running || {}, ceo_queue: hb?.ceo_queue || 0 },
    autonomy: s.autonomy_enabled,
    budget: { daily: s.daily_budget_usd, spent_today: Number(spendToday().toFixed(4)) },
    next_ceo_cycle: lastCycle ? new Date(new Date(lastCycle).getTime() + s.ceo_cycle_minutes * 60000).toISOString() : null,
    integrations: { gmail: gmail.gmailStatus(), make: make.makeStatus() },
  };
}

function metrics() {
  const n = (sql, ...p) => get(sql, ...p)?.n || 0;
  const fin = get(`SELECT SUM(CASE WHEN kind='revenue' THEN amount END) rev, SUM(CASE WHEN kind='expense' THEN amount END) exp FROM finance_entries`);
  return {
    leads_total: n('SELECT COUNT(*) n FROM leads'),
    leads_qualified: n(`SELECT COUNT(*) n FROM leads WHERE status IN ('qualified','outreach_drafted','contacted','negotiating','won')`),
    outreach_drafts: n(`SELECT COUNT(*) n FROM deliverables WHERE kind = 'outreach_draft'`),
    pipeline_estimated: get(`SELECT COALESCE(SUM(estimated_value),0) n FROM leads WHERE status IN ('qualified','outreach_drafted','contacted','negotiating')`).n,
    won_estimated: get(`SELECT COALESCE(SUM(estimated_value),0) n FROM leads WHERE status = 'won'`).n,
    revenue_actual: fin?.rev || 0,
    expenses_actual: fin?.exp || 0,
    tasks_completed: n(`SELECT COUNT(*) n FROM tasks WHERE status = 'completed'`),
    tasks_completed_7d: n(`SELECT COUNT(*) n FROM tasks WHERE status = 'completed' AND completed_at > datetime('now','-7 days')`),
    tasks_open: n(`SELECT COUNT(*) n FROM tasks WHERE status IN ('queued','in_progress','blocked')`),
    tasks_failed: n(`SELECT COUNT(*) n FROM tasks WHERE status = 'failed'`),
    projects_active: n(`SELECT COUNT(*) n FROM projects WHERE status IN ('planning','active')`),
    projects_completed: n(`SELECT COUNT(*) n FROM projects WHERE status = 'completed'`),
    automations_built: n(`SELECT COUNT(*) n FROM deliverables WHERE kind IN ('prototype','build_plan')`),
    emails_analyzed: n(`SELECT COUNT(*) n FROM emails WHERE analyzed_at IS NOT NULL`),
    approvals_pending: n(`SELECT COUNT(*) n FROM approvals WHERE status = 'pending'`),
    ai_cost_total: get(`SELECT COALESCE(SUM(cost_usd),0) n FROM usage`).n,
  };
}

const eventRow = (e) => ({ ...e, data: parseJson(e.data, null) });

// ---------------------------------------------------------------- overview & stream
app.get('/api/state', wrap((req, res) => {
  res.json({
    company: { name: getCompany().name, owner: getCompany().owner },
    system: systemStatus(),
    agents: AGENTS.map(agentView),
    metrics: metrics(),
    events: all('SELECT * FROM events ORDER BY id DESC LIMIT 40').map(eventRow),
    approvals: all(`SELECT id, action_type, title, requested_by, created_at FROM approvals WHERE status = 'pending' ORDER BY id DESC LIMIT 8`),
    projects: all(`SELECT * FROM projects WHERE status IN ('planning','active','on_hold') ORDER BY updated_at DESC LIMIT 6`).map(projectView),
    accomplishments: all(`SELECT id, title, assigned_agent, result_summary, completed_at FROM tasks WHERE status IN ('completed','awaiting_approval') ORDER BY completed_at DESC LIMIT 6`),
    goals: all(`SELECT * FROM goals WHERE status = 'active'`),
  });
}));

app.get('/api/stream', (req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  let lastId = Number(req.query.after) || get('SELECT COALESCE(MAX(id),0) m FROM events').m;
  let lastSig = '';
  const send = () => {
    try {
      const evs = all('SELECT * FROM events WHERE id > ? ORDER BY id LIMIT 100', lastId).map(eventRow);
      if (evs.length) lastId = evs[evs.length - 1].id;
      const sig = get(`SELECT group_concat(id || status || COALESCE(status_detail,'') || paused, '|') s FROM agents`).s
        + get(`SELECT COUNT(*) n FROM approvals WHERE status='pending'`).n;
      if (evs.length || sig !== lastSig) {
        lastSig = sig;
        res.write(`data: ${JSON.stringify({ events: evs, agents: AGENTS.map(agentView), system: systemStatus() })}\n\n`);
      } else res.write(': ping\n\n');
    } catch (e) { console.error('[sse]', e.message); }
  };
  send();
  const t = setInterval(send, 1500);
  req.on('close', () => clearInterval(t));
});

app.get('/api/events', wrap((req, res) => {
  const where = []; const p = [];
  if (req.query.agent) { where.push('(agent_id = ? OR target_agent_id = ?)'); p.push(req.query.agent, req.query.agent); }
  if (req.query.type) { where.push('type LIKE ?'); p.push(req.query.type + '%'); }
  if (req.query.before) { where.push('id < ?'); p.push(Number(req.query.before)); }
  res.json(all(`SELECT * FROM events ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT ?`, ...p, Math.min(Number(req.query.limit) || 100, 500)).map(eventRow));
}));

// ---------------------------------------------------------------- agents
app.get('/api/agents/:id', wrap((req, res) => {
  const a = AGENT_MAP[req.params.id];
  if (!a) return res.status(404).json({ error: 'Agent not found' });
  const usage = get(`SELECT COALESCE(SUM(cost_usd),0) cost, COALESCE(SUM(input_tokens+output_tokens),0) tokens, COUNT(*) calls FROM usage WHERE agent_id = ?`, a.id);
  const stats = get(`SELECT SUM(status='completed') completed, SUM(status='failed') failed, SUM(status IN ('queued','blocked','in_progress')) open,
    AVG(CASE WHEN status='completed' AND started_at IS NOT NULL THEN (julianday(completed_at)-julianday(started_at))*1440 END) avg_minutes,
    SUM(CASE WHEN status='completed' THEN expected_value END) value_completed FROM tasks WHERE assigned_agent = ?`, a.id);
  res.json({
    ...agentView(a), responsibilities: a.responsibilities, tools: a.tools,
    queue: all(`SELECT id, title, priority, status, expected_value, created_at, depends_on, next_attempt_at, last_error FROM tasks WHERE assigned_agent = ? AND status IN ('queued','blocked','in_progress','proposed') ORDER BY priority, id`, a.id),
    completed: all(`SELECT id, title, status, result_summary, completed_at, cost_usd FROM tasks WHERE assigned_agent = ? AND status IN ('completed','awaiting_approval','failed') ORDER BY completed_at DESC LIMIT 25`, a.id),
    events: all(`SELECT * FROM events WHERE agent_id = ? OR target_agent_id = ? ORDER BY id DESC LIMIT 60`, a.id, a.id).map(eventRow),
    memories: all(`SELECT * FROM memories WHERE agent_id = ? ORDER BY importance DESC, id DESC LIMIT 50`, a.id),
    messages: all(`SELECT * FROM agent_messages WHERE to_agent = ? OR from_agent = ? ORDER BY id DESC LIMIT 30`, a.id, a.id),
    metrics: { ...stats, ...usage },
  });
}));

app.post('/api/agents/:id/pause', wrap((req, res) => {
  const a = AGENT_MAP[req.params.id]; if (!a) throw new Error('Agent not found');
  run(`UPDATE agents SET paused = 1, status = CASE WHEN status IN ('idle','completed','error') THEN 'paused' ELSE status END, updated_at = datetime('now') WHERE id = ?`, a.id);
  logEvent('agent_paused', `Owner paused ${a.name}`, { target: a.id });
  res.json(agentView(a));
}));
app.post('/api/agents/:id/resume', wrap((req, res) => {
  const a = AGENT_MAP[req.params.id]; if (!a) throw new Error('Agent not found');
  run(`UPDATE agents SET paused = 0, status = CASE WHEN status = 'paused' THEN 'idle' ELSE status END, updated_at = datetime('now') WHERE id = ?`, a.id);
  logEvent('agent_resumed', `Owner resumed ${a.name}`, { target: a.id });
  res.json(agentView(a));
}));
app.put('/api/agents/:id/config', wrap((req, res) => {
  const a = AGENT_MAP[req.params.id]; if (!a) throw new Error('Agent not found');
  const b = req.body || {};
  const cfg = {
    model: MODELS.includes(b.model) ? b.model : undefined,
    effort: ['low', 'medium', 'high', 'xhigh', 'max'].includes(b.effort) ? b.effort : undefined,
    instructions: b.instructions ? String(b.instructions).slice(0, 4000) : undefined,
  };
  run(`UPDATE agents SET config = ? WHERE id = ?`, JSON.stringify(cfg), a.id);
  logEvent('agent_configured', `Owner updated ${a.name}'s configuration`, { target: a.id });
  res.json(agentView(a));
}));
app.post('/api/agents/:id/memories', wrap((req, res) => {
  const a = AGENT_MAP[req.params.id] || (req.params.id === 'company' ? { id: 'company' } : null); if (!a) throw new Error('Agent not found');
  if (!req.body?.content) throw new Error('content required');
  res.json({ id: insert('memories', { agent_id: a.id, kind: req.body.kind || 'preference', content: String(req.body.content).slice(0, 2000), importance: 4 }) });
}));
app.delete('/api/memories/:id', wrap((req, res) => { run('DELETE FROM memories WHERE id = ?', Number(req.params.id)); res.json({ ok: true }); }));
app.post('/api/directives', wrap((req, res) => {
  const text = String(req.body?.text || '').trim().slice(0, 2000);
  if (!text) throw new Error('text required');
  const id = insert('memories', { agent_id: 'company', kind: 'directive', importance: 5, content: `OWNER DIRECTIVE (${new Date().toISOString().slice(0, 10)}): ${text}` });
  logEvent('directive', `Owner → Commander: ${text.slice(0, 160)}`, { target: 'ceo' });
  if (aiConfigured() && req.body?.run_cycle !== false) insert('commands', { kind: 'run_ceo_cycle', payload: {} });
  res.json({ id, cycle_queued: aiConfigured() });
}));
app.get('/api/memories', wrap((req, res) => res.json(all(`SELECT * FROM memories WHERE agent_id = 'company' ORDER BY importance DESC, id DESC`))));

// ---------------------------------------------------------------- tasks
const taskView = (t) => t && ({ ...t, depends_on: parseJson(t.depends_on, []) });
app.get('/api/tasks', wrap((req, res) => {
  const where = []; const p = [];
  if (req.query.status) { const st = String(req.query.status).split(','); where.push(`status IN (${st.map(() => '?').join(',')})`); p.push(...st); }
  if (req.query.agent) { where.push('assigned_agent = ?'); p.push(req.query.agent); }
  if (req.query.project) { where.push('project_id = ?'); p.push(Number(req.query.project)); }
  if (req.query.q) { where.push('(title LIKE ? OR description LIKE ?)'); p.push(`%${req.query.q}%`, `%${req.query.q}%`); }
  res.json(all(`SELECT id, title, description, objective, assigned_agent, priority, status, created_by, created_at, deadline, project_id, depends_on, expected_value, result_summary, completed_at, review_status, attempts, last_error, cost_usd
    FROM tasks ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY CASE status WHEN 'in_progress' THEN 0 WHEN 'proposed' THEN 1 WHEN 'queued' THEN 2 WHEN 'blocked' THEN 3 WHEN 'awaiting_approval' THEN 4 ELSE 5 END, priority, id DESC LIMIT 500`, ...p).map(taskView));
}));
app.get('/api/tasks/:id', wrap((req, res) => {
  const t = getTask(req.params.id); if (!t) return res.status(404).json({ error: 'Task not found' });
  res.json({
    ...t,
    project: t.project_id ? get('SELECT id, name FROM projects WHERE id = ?', t.project_id) : null,
    dependencies: t.depends_on.length ? all(`SELECT id, title, status FROM tasks WHERE id IN (${t.depends_on.map(() => '?').join(',')})`, ...t.depends_on) : [],
    children: all('SELECT id, title, status, assigned_agent FROM tasks WHERE parent_task_id = ?', t.id),
    approvals: all('SELECT id, title, status, action_type FROM approvals WHERE task_id = ?', t.id),
    deliverables: all('SELECT id, kind, title FROM deliverables WHERE task_id = ?', t.id),
    events: all('SELECT * FROM events WHERE task_id = ? ORDER BY id', t.id).map(eventRow),
  });
}));
app.post('/api/tasks', wrap((req, res) => {
  const id = createTask(req.body || {}, { createdBy: 'owner' });
  res.json(getTask(id));
}));
app.patch('/api/tasks/:id', wrap((req, res) => {
  const t = getTask(req.params.id); if (!t) throw new Error('Task not found');
  const b = req.body || {};
  const ch = {};
  if (b.priority !== undefined) ch.priority = clampPriority(b.priority);
  if (b.assigned_agent !== undefined) { if (!AGENT_MAP[b.assigned_agent]) throw new Error('Invalid agent'); ch.assigned_agent = b.assigned_agent; }
  for (const f of ['title', 'description', 'objective', 'deadline']) if (b[f] !== undefined) ch[f] = b[f];
  if (b.expected_value !== undefined) ch.expected_value = Number(b.expected_value) || 0;
  if (b.action === 'approve') { if (t.status !== 'proposed') throw new Error('Only proposed tasks can be approved'); ch.status = 'queued'; }
  if (b.action === 'cancel') { if (['completed', 'cancelled', 'in_progress'].includes(t.status)) throw new Error(`Cannot cancel a task that is ${t.status}`); ch.status = 'cancelled'; }
  if (b.action === 'retry') { if (!['failed', 'blocked', 'cancelled'].includes(t.status)) throw new Error('Only failed, blocked or cancelled tasks can be retried'); Object.assign(ch, { status: 'queued', attempts: 0, last_error: null, next_attempt_at: null }); }
  if (b.action === 'accept') ch.review_status = 'accepted';
  update('tasks', t.id, ch);
  const desc = b.action ? { approve: 'approved', cancel: 'cancelled', retry: 'requeued', accept: 'accepted' }[b.action] : 'updated';
  logEvent('task_' + (b.action || 'updated'), `Owner ${desc} "${t.title}"${ch.assigned_agent && ch.assigned_agent !== t.assigned_agent ? ` → reassigned to ${AGENT_MAP[ch.assigned_agent].name}` : ''}`, { target: ch.assigned_agent || t.assigned_agent, task: t.id });
  res.json(getTask(t.id));
}));

// ---------------------------------------------------------------- projects
function projectView(p) {
  const tasks = all('SELECT id, title, status, assigned_agent FROM tasks WHERE project_id = ? ORDER BY id', p.id);
  const ms = parseJson(p.milestones, []);
  const relevant = tasks.filter((t) => t.status !== 'cancelled' && t.status !== 'proposed');
  const doneT = relevant.filter((t) => t.status === 'completed').length;
  const doneM = ms.filter((m) => m.done).length;
  const parts = []; if (relevant.length) parts.push(doneT / relevant.length); if (ms.length) parts.push(doneM / ms.length);
  return {
    ...p, agents: parseJson(p.agents, []), milestones: ms, tasks,
    progress: p.status === 'completed' ? 100 : parts.length ? Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 100) : 0,
    deliverables: all('SELECT id, kind, title, agent_id FROM deliverables WHERE project_id = ? ORDER BY id DESC', p.id),
  };
}
app.get('/api/projects', wrap((req, res) => res.json(all('SELECT * FROM projects ORDER BY CASE status WHEN \'active\' THEN 0 WHEN \'planning\' THEN 1 WHEN \'on_hold\' THEN 2 ELSE 3 END, updated_at DESC').map(projectView))));
app.post('/api/projects', wrap((req, res) => {
  const b = req.body || {}; if (!b.name || !b.objective) throw new Error('name and objective required');
  const id = insert('projects', { name: b.name, objective: b.objective, status: b.status || 'active', agents: (b.agents || []).filter((a) => AGENT_MAP[a]), milestones: (b.milestones || []).map((m) => ({ title: m.title || m, done: false, due: m.due || null })), created_by: 'owner' });
  logEvent('project_created', `Owner created project "${b.name}"`, { project: id });
  res.json(projectView(get('SELECT * FROM projects WHERE id = ?', id)));
}));
app.patch('/api/projects/:id', wrap((req, res) => {
  const p = get('SELECT * FROM projects WHERE id = ?', Number(req.params.id)); if (!p) throw new Error('Project not found');
  const b = req.body || {};
  update('projects', p.id, { name: b.name, objective: b.objective, status: b.status, agents: b.agents, milestones: b.milestones });
  if (b.status && b.status !== p.status) logEvent('project_updated', `Owner set project "${p.name}" → ${b.status}`, { project: p.id });
  res.json(projectView(get('SELECT * FROM projects WHERE id = ?', p.id)));
}));

// ---------------------------------------------------------------- approvals
app.get('/api/approvals', wrap((req, res) => {
  const st = req.query.status || 'pending';
  res.json(all(`SELECT a.*, t.title task_title FROM approvals a LEFT JOIN tasks t ON t.id = a.task_id ${st === 'all' ? '' : 'WHERE a.status = ?'} ORDER BY a.id DESC LIMIT 200`, ...(st === 'all' ? [] : [st]))
    .map((a) => ({ ...a, payload: parseJson(a.payload, {}), execution_result: parseJson(a.execution_result, null) })));
}));
app.post('/api/approvals/:id/:decision', wrap(async (req, res) => {
  const d = req.params.decision;
  if (!['approve', 'reject'].includes(d)) throw new Error('invalid decision');
  const r = await decideApproval(req.params.id, { decision: d, note: req.body?.note, payload: req.body?.payload, mode: req.body?.mode });
  res.json({ ...r, payload: parseJson(r.payload, {}), execution_result: parseJson(r.execution_result, null) });
}));

// ---------------------------------------------------------------- inbox intelligence
app.get('/api/inbox', wrap((req, res) => {
  const cols = 'id, thread_id, from_addr, subject, snippet, received_at, category, priority, needs_reply, summary, suggested_reply, action_items, lead_id, analyzed_at';
  const map = (r) => ({ ...r, action_items: parseJson(r.action_items, []) });
  res.json({
    integration: gmail.gmailStatus(),
    stats: get(`SELECT COUNT(*) total, COALESCE(SUM(analyzed_at IS NOT NULL),0) analyzed, COALESCE(SUM(needs_reply=1),0) needs_reply, COALESCE(SUM(category IN ('lead','partnership')),0) leads, COALESCE(SUM(priority='urgent'),0) urgent FROM emails`),
    important: all(`SELECT ${cols} FROM emails WHERE priority IN ('urgent','high') ORDER BY received_at DESC LIMIT 20`).map(map),
    leads: all(`SELECT ${cols} FROM emails WHERE category IN ('lead','partnership','client') ORDER BY received_at DESC LIMIT 20`).map(map),
    followups: all(`SELECT ${cols} FROM emails WHERE needs_reply = 1 ORDER BY received_at DESC LIMIT 20`).map(map),
    finance: all(`SELECT ${cols} FROM emails WHERE category IN ('invoice','expense') ORDER BY received_at DESC LIMIT 20`).map(map),
    tasks: all(`SELECT id, subject, from_addr, action_items FROM emails WHERE action_items IS NOT NULL AND action_items != '[]' ORDER BY received_at DESC LIMIT 30`).map(map),
    recent: all(`SELECT ${cols} FROM emails ORDER BY received_at DESC LIMIT 40`).map(map),
  });
}));
app.post('/api/inbox/:id/queue-reply', wrap((req, res) => {
  const e = get('SELECT * FROM emails WHERE id = ?', req.params.id); if (!e) throw new Error('Email not found');
  const body = req.body?.body || e.suggested_reply; if (!body) throw new Error('No reply text');
  const to = (e.from_addr.match(/<([^>]+)>/) || [])[1] || e.from_addr;
  const id = insert('approvals', { action_type: 'send_email', title: `Reply to ${to}: ${e.subject}`.slice(0, 200), summary: e.summary || '', payload: { to, subject: /^re:/i.test(e.subject) ? e.subject : `Re: ${e.subject}`, body, thread_id: e.thread_id }, requested_by: 'email' });
  logEvent('approval_requested', `Owner queued a reply for approval: ${e.subject}`, { target: 'email', data: { approval_id: id } });
  res.json({ approval_id: id });
}));

// ---------------------------------------------------------------- pipeline / library / workspaces
app.get('/api/leads', wrap((req, res) => res.json(all(`SELECT * FROM leads ORDER BY CASE status WHEN 'negotiating' THEN 0 WHEN 'contacted' THEN 1 WHEN 'outreach_drafted' THEN 2 WHEN 'qualified' THEN 3 WHEN 'researching' THEN 4 WHEN 'new' THEN 5 ELSE 6 END, COALESCE(score,0) DESC LIMIT 500`))));
app.post('/api/leads', wrap((req, res) => {
  const b = req.body || {}; if (!b.company) throw new Error('company required');
  const id = insert('leads', { company: b.company, website: b.website, industry: b.industry, contact_name: b.contact_name, contact_email: b.contact_email, notes: b.notes, estimated_value: b.estimated_value ? Number(b.estimated_value) : null, source: 'owner', status: 'new', created_by: 'owner' });
  logEvent('lead_created', `Owner added lead: ${b.company}`, { data: { lead_id: id } });
  res.json(get('SELECT * FROM leads WHERE id = ?', id));
}));
app.patch('/api/leads/:id', wrap((req, res) => {
  const l = get('SELECT * FROM leads WHERE id = ?', Number(req.params.id)); if (!l) throw new Error('Lead not found');
  const b = req.body || {};
  update('leads', l.id, { status: b.status, notes: b.notes, estimated_value: b.estimated_value, next_action: b.next_action });
  if (b.status && b.status !== l.status) logEvent('lead_updated', `Owner moved ${l.company} → ${b.status}`, { data: { lead_id: l.id } });
  res.json(get('SELECT * FROM leads WHERE id = ?', l.id));
}));
app.get('/api/deliverables', wrap((req, res) => res.json(all(`SELECT id, kind, title, agent_id, task_id, project_id, lead_id, status, created_at, substr(body,1,240) preview FROM deliverables ${req.query.kind ? 'WHERE kind = ?' : ''} ORDER BY id DESC LIMIT 300`, ...(req.query.kind ? [req.query.kind] : [])))));
app.get('/api/deliverables/:id', wrap((req, res) => res.json(get('SELECT * FROM deliverables WHERE id = ?', Number(req.params.id)) || {})));
app.patch('/api/deliverables/:id', wrap((req, res) => { if (req.body?.status) run('UPDATE deliverables SET status = ? WHERE id = ?', req.body.status, Number(req.params.id)); res.json(get('SELECT * FROM deliverables WHERE id = ?', Number(req.params.id))); }));
app.get('/api/workspaces', wrap((req, res) => res.json(listWorkspaces())));
app.get('/api/workspaces/:ws/file', wrap((req, res) => res.json(wsRead(req.params.ws, req.query.path))));

// ---------------------------------------------------------------- reports
app.get('/api/reports', wrap((req, res) => res.json({
  kinds: Object.fromEntries(Object.entries(REPORT_KINDS).map(([k, v]) => [k, v.title])),
  reports: all('SELECT id, kind, title, created_at, substr(body,1,300) preview FROM reports ORDER BY id DESC LIMIT 100'),
  cycles: all('SELECT * FROM cycles ORDER BY id DESC LIMIT 40'),
  pending: all(`SELECT payload FROM commands WHERE kind = 'report' AND status = 'pending'`).map((c) => parseJson(c.payload, {}).kind),
})));
app.get('/api/reports/:id', wrap((req, res) => res.json(get('SELECT * FROM reports WHERE id = ?', Number(req.params.id)) || {})));
app.post('/api/reports', wrap((req, res) => {
  const kind = req.body?.kind; if (!REPORT_KINDS[kind]) throw new Error('invalid report kind');
  if (!aiConfigured()) throw new Error('AI engine not configured — set ANTHROPIC_API_KEY.');
  insert('commands', { kind: 'report', payload: { kind } });
  res.json({ queued: true });
}));

// ---------------------------------------------------------------- commands
app.post('/api/commands', wrap((req, res) => {
  const kind = req.body?.kind;
  if (!['run_ceo_cycle', 'email_sync'].includes(kind)) throw new Error('invalid command');
  if (kind === 'run_ceo_cycle' && !aiConfigured()) throw new Error('AI engine not configured — set ANTHROPIC_API_KEY.');
  insert('commands', { kind, payload: {} });
  res.json({ queued: true });
}));

// ---------------------------------------------------------------- goals & finance & BI
app.get('/api/goals', wrap((req, res) => res.json(all('SELECT * FROM goals ORDER BY status, id'))));
app.post('/api/goals', wrap((req, res) => {
  const b = req.body || {}; if (!b.title || !b.target) throw new Error('title and target required');
  res.json({ id: insert('goals', { title: b.title, metric: b.metric || 'custom', target: Number(b.target), current: Number(b.current) || 0, unit: b.unit, due: b.due }) });
}));
app.patch('/api/goals/:id', wrap((req, res) => { const b = req.body || {}; update('goals', Number(req.params.id), { title: b.title, target: b.target, current: b.current, unit: b.unit, due: b.due, status: b.status }, { touch: false }); res.json({ ok: true }); }));
app.delete('/api/goals/:id', wrap((req, res) => { run('DELETE FROM goals WHERE id = ?', Number(req.params.id)); res.json({ ok: true }); }));

app.get('/api/finance', wrap((req, res) => res.json({ entries: all('SELECT * FROM finance_entries ORDER BY occurred_on DESC, id DESC LIMIT 300'), summary: financeSummary() })));
app.post('/api/finance', wrap((req, res) => {
  const b = req.body || {};
  if (!['revenue', 'expense'].includes(b.kind) || !Number(b.amount)) throw new Error('kind (revenue|expense) and amount required');
  const id = insert('finance_entries', { kind: b.kind, amount: Number(b.amount), category: b.category, description: b.description, recurring: b.recurring || null, occurred_on: b.occurred_on || new Date().toISOString().slice(0, 10), source: 'owner' });
  logEvent('finance', `Owner recorded ${b.kind}: $${Number(b.amount).toLocaleString()}${b.description ? ` (${b.description})` : ''}`, { data: { entry_id: id } });
  res.json({ id });
}));
app.delete('/api/finance/:id', wrap((req, res) => { run('DELETE FROM finance_entries WHERE id = ?', Number(req.params.id)); res.json({ ok: true }); }));

app.get('/api/bi', wrap((req, res) => res.json({
  metrics: metrics(),
  goals: all(`SELECT * FROM goals WHERE status = 'active'`),
  pipeline: all(`SELECT status, COUNT(*) n, COALESCE(SUM(estimated_value),0) value FROM leads GROUP BY status`),
  productivity: AGENTS.map((a) => ({
    id: a.id, name: a.name, color: a.color,
    ...get(`SELECT COALESCE(SUM(status='completed'),0) completed, COALESCE(SUM(status='failed'),0) failed, COALESCE(SUM(CASE WHEN status='completed' THEN expected_value END),0) value FROM tasks WHERE assigned_agent = ?`, a.id),
    cost: get(`SELECT COALESCE(SUM(cost_usd),0) c FROM usage WHERE agent_id = ?`, a.id).c,
  })),
  daily: all(`SELECT date(completed_at) day, COUNT(*) n FROM tasks WHERE status IN ('completed','awaiting_approval') AND completed_at > datetime('now','-14 days') GROUP BY day ORDER BY day`),
  spend: all(`SELECT date(ts) day, ROUND(SUM(cost_usd),4) cost FROM usage WHERE ts > datetime('now','-14 days') GROUP BY day ORDER BY day`),
  finance: financeSummary(),
})));

// ---------------------------------------------------------------- settings & integrations
app.get('/api/settings', wrap((req, res) => res.json({ settings: getSettings(), defaults: DEFAULT_SETTINGS, company: getCompany(), models: MODELS, system: systemStatus() })));
app.put('/api/settings', wrap((req, res) => {
  const b = req.body || {};
  for (const [k, v] of Object.entries(b)) {
    if (!(k in DEFAULT_SETTINGS)) continue;
    const d = DEFAULT_SETTINGS[k];
    let val = typeof d === 'number' ? Number(v) : typeof d === 'boolean' ? Boolean(v) : String(v);
    if (typeof d === 'number' && (!Number.isFinite(val) || val < 0)) throw new Error(`Invalid value for ${k}`);
    if (k === 'model' && !MODELS.includes(val)) throw new Error('Unknown model');
    setSetting(k, val);
  }
  logEvent('settings', 'Owner updated operating settings');
  res.json(getSettings());
}));
app.put('/api/company', wrap((req, res) => {
  const c = { ...getCompany() };
  for (const k of Object.keys(c)) if (typeof req.body?.[k] === 'string') c[k] = req.body[k].slice(0, 4000);
  setCompany(c);
  logEvent('settings', 'Owner updated the company profile');
  res.json(c);
}));
app.get('/api/integrations/gmail/connect', wrap((req, res) => res.redirect(gmail.authUrl())));
app.get('/api/integrations/gmail/callback', async (req, res) => {
  try {
    if (req.query.error) throw new Error(String(req.query.error));
    await gmail.handleCallback(String(req.query.code || ''), String(req.query.state || ''));
    insert('commands', { kind: 'email_sync', payload: {} });
    res.redirect('/#/settings?gmail=connected');
  } catch (e) {
    res.redirect('/#/settings?gmail_error=' + encodeURIComponent(e.message));
  }
});
app.post('/api/integrations/make/test', wrap(async (req, res) => res.json(await make.testConnection())));
app.get('/api/integrations/make/scenarios', wrap(async (req, res) => res.json(await make.listScenarios())));
app.post('/api/integrations/gmail/disconnect', wrap((req, res) => { gmail.disconnect(); res.json({ ok: true }); }));

app.get('/api/usage', wrap((req, res) => res.json({
  today: get(`SELECT COALESCE(SUM(cost_usd),0) cost, COALESCE(SUM(input_tokens),0) input, COALESCE(SUM(output_tokens),0) output, COUNT(*) calls FROM usage WHERE ts >= date('now')`),
  by_agent: all(`SELECT agent_id, ROUND(SUM(cost_usd),4) cost, COUNT(*) calls FROM usage WHERE ts > datetime('now','-7 days') GROUP BY agent_id`),
})));

// ---------------------------------------------------------------- static
app.use('/vendor/marked.js', express.static(path.join(ROOT, 'node_modules/marked/lib/marked.esm.js')));
app.use(express.static(path.join(ROOT, 'public'), { extensions: ['html'] }));
app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(ROOT, 'public/index.html')));

app.listen(config.port, config.host, () => {
  console.log(`[server] HQ dashboard on http://${config.host}:${config.port}  (ai=${aiConfigured()}, password=${config.dashboardPassword ? 'on' : 'off'})`);
});

export { app, db };
