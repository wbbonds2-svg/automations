// Task lifecycle helpers shared by the dashboard API, agent tools and the scheduler.
// The guards here are what keep the company from generating endless or looping work.
import { get, all, insert, update, parseJson } from '../db.js';
import { getSettings } from '../settings.js';
import { logEvent } from '../events.js';
import { AGENT_MAP } from '../agents/registry.js';

export const OPEN_STATUSES = ['proposed', 'queued', 'in_progress', 'blocked'];

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();

export class TaskGuardError extends Error {}

/**
 * Create a task.
 * opts.createdBy: 'owner' | agent id | 'system'
 * opts.status: 'queued' (default) or 'proposed' (needs CEO decision)
 * Owner-created tasks bypass value/limit guards (the owner is the final decision-maker).
 */
export function createTask(input, { createdBy = 'owner', status = 'queued' } = {}) {
  const s = getSettings();
  const t = {
    title: String(input.title || '').trim().slice(0, 200),
    description: String(input.description || '').trim(),
    objective: String(input.objective || '').trim(),
    expected_value: Number(input.expected_value) || 0,
    value_rationale: input.value_rationale || null,
    priority: clampPriority(input.priority),
    assigned_agent: input.assigned_agent || null,
    project_id: input.project_id ? Number(input.project_id) : null,
    parent_task_id: input.parent_task_id ? Number(input.parent_task_id) : null,
    depends_on: (input.depends_on || []).map(Number).filter(Boolean),
    deadline: input.deadline || null,
  };
  if (!t.title) throw new TaskGuardError('Task needs a title.');
  if (t.assigned_agent && !AGENT_MAP[t.assigned_agent]) throw new TaskGuardError(`Unknown agent "${t.assigned_agent}".`);
  if (t.project_id && !get('SELECT id FROM projects WHERE id = ?', t.project_id)) throw new TaskGuardError(`Project ${t.project_id} does not exist.`);
  for (const d of t.depends_on) if (!get('SELECT id FROM tasks WHERE id = ?', d)) throw new TaskGuardError(`Dependency task ${d} does not exist.`);

  let depth = 0;
  if (t.parent_task_id) {
    const parent = get('SELECT depth FROM tasks WHERE id = ?', t.parent_task_id);
    if (!parent) throw new TaskGuardError(`Parent task ${t.parent_task_id} does not exist.`);
    depth = parent.depth + 1;
  }

  if (createdBy !== 'owner' && createdBy !== 'system') {
    if (!t.objective) throw new TaskGuardError('Every task needs a clear objective (what "done" looks like).');
    if (!t.value_rationale) throw new TaskGuardError('Every task needs a value_rationale explaining the expected business value.');
    if (!t.assigned_agent) throw new TaskGuardError('assigned_agent is required.');
    if (depth > s.max_delegation_depth)
      throw new TaskGuardError(`Delegation chain too deep (max ${s.max_delegation_depth}). Report back to the CEO instead of creating more follow-ups.`);
    const open = get(`SELECT COUNT(*) n FROM tasks WHERE assigned_agent = ? AND status IN ('queued','in_progress','blocked')`, t.assigned_agent).n;
    if (status === 'queued' && open >= s.max_open_tasks_per_agent)
      throw new TaskGuardError(`${AGENT_MAP[t.assigned_agent].name} already has ${open} open tasks (limit ${s.max_open_tasks_per_agent}). Wait for them to finish or cancel low-value work first.`);
    const dup = all(`SELECT id, title FROM tasks WHERE status IN ('proposed','queued','in_progress','blocked') OR (status = 'completed' AND completed_at > datetime('now','-2 days'))`)
      .find((x) => norm(x.title) === norm(t.title));
    if (dup) throw new TaskGuardError(`A very similar task already exists (#${dup.id} "${dup.title}"). Reuse it instead of duplicating.`);
  }

  const id = insert('tasks', {
    ...t, depends_on: t.depends_on, depth, status,
    created_by: createdBy, max_attempts: s.max_task_attempts,
  });
  const who = createdBy === 'owner' ? 'Owner' : createdBy === 'system' ? 'Scheduler' : (AGENT_MAP[createdBy]?.name || createdBy);
  const to = t.assigned_agent ? AGENT_MAP[t.assigned_agent].name : 'unassigned';
  logEvent(status === 'proposed' ? 'task_proposed' : 'task_created',
    status === 'proposed' ? `${who} proposed a task for ${to}: ${t.title}` : `${who} assigned "${t.title}" to ${to}`,
    { agent: AGENT_MAP[createdBy] ? createdBy : null, target: t.assigned_agent, task: id, project: t.project_id,
      data: { expected_value: t.expected_value, priority: t.priority } });
  return id;
}

export function clampPriority(p) {
  const n = Number(p);
  if (!n) return 3;
  return Math.min(5, Math.max(1, Math.round(n)));
}

export function getTask(id) {
  const t = get('SELECT * FROM tasks WHERE id = ?', Number(id));
  if (!t) return null;
  t.depends_on = parseJson(t.depends_on, []);
  return t;
}

/** Tasks that are ready to run for an agent: queued, deps complete, retry time reached. */
export function nextRunnableTask(agentId) {
  const rows = all(`SELECT * FROM tasks WHERE assigned_agent = ? AND status IN ('queued','blocked')
    AND (next_attempt_at IS NULL OR next_attempt_at <= datetime('now'))
    ORDER BY priority ASC, created_at ASC`, agentId);
  for (const t of rows) {
    const deps = parseJson(t.depends_on, []);
    if (deps.length) {
      const states = all(`SELECT id, status FROM tasks WHERE id IN (${deps.map(() => '?').join(',')})`, ...deps);
      if (states.some((d) => d.status === 'failed' || d.status === 'cancelled')) {
        if (t.status !== 'blocked' || t.last_error == null) {
          update('tasks', t.id, { status: 'blocked', last_error: 'A dependency failed or was cancelled. Needs CEO/owner decision.' });
          logEvent('task_blocked', `Task "${t.title}" is blocked: a dependency failed or was cancelled`, { agent: agentId, task: t.id });
        }
        continue;
      }
      if (!states.every((d) => d.status === 'completed')) {
        if (t.status !== 'blocked') update('tasks', t.id, { status: 'blocked', last_error: null });
        continue;
      }
    }
    if (t.status === 'blocked') update('tasks', t.id, { status: 'queued', last_error: null });
    t.depends_on = deps;
    return t;
  }
  return null;
}
