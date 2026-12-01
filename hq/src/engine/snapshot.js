// Compact, factual views of company state for the CEO and for reports. Everything comes from
// the database — no invented numbers.
import { all, get, parseJson } from '../db.js';
import { getSettings } from '../settings.js';
import { AGENTS } from '../agents/registry.js';
import { spendToday } from './llm.js';

export function financeSummary() {
  const actual = all(`SELECT kind, SUM(amount) total, COUNT(*) n FROM finance_entries GROUP BY kind`);
  const byMonth = all(`SELECT substr(occurred_on,1,7) month, kind, SUM(amount) total FROM finance_entries GROUP BY month, kind ORDER BY month DESC LIMIT 24`);
  const recurring = all(`SELECT kind, description, amount, recurring, category FROM finance_entries WHERE recurring IS NOT NULL`);
  const ai = get(`SELECT ROUND(SUM(cost_usd),4) total, ROUND(SUM(CASE WHEN ts > datetime('now','-30 days') THEN cost_usd END),4) last30 FROM usage`);
  const pipeline = get(`SELECT COUNT(*) n, SUM(estimated_value) est FROM leads WHERE status IN ('qualified','outreach_drafted','contacted','negotiating')`);
  const won = get(`SELECT COUNT(*) n, SUM(estimated_value) est FROM leads WHERE status = 'won'`);
  return {
    note: 'finance_entries are ACTUAL recorded figures. Pipeline and lead values are ESTIMATES.',
    actual_totals: actual, by_month: byMonth, recurring,
    ai_usage_cost_usd: ai, estimated_open_pipeline: pipeline, won_deals: won,
  };
}

export function companySnapshot() {
  const s = getSettings();
  const taskStats = all(`SELECT status, COUNT(*) n FROM tasks GROUP BY status`);
  const agents = AGENTS.map((a) => {
    const row = get('SELECT status, paused, current_task_id FROM agents WHERE id = ?', a.id) || {};
    const q = get(`SELECT COUNT(*) n FROM tasks WHERE assigned_agent = ? AND status IN ('queued','in_progress','blocked')`, a.id).n;
    const done7 = get(`SELECT COUNT(*) n FROM tasks WHERE assigned_agent = ? AND status = 'completed' AND completed_at > datetime('now','-7 days')`, a.id).n;
    return { id: a.id, name: a.name, role: a.role, status: row.paused ? 'paused' : row.status, open_tasks: q, completed_7d: done7 };
  });
  const cols = 'id, title, assigned_agent, priority, status, expected_value, project_id, created_by, depends_on, created_at';
  return {
    now: new Date().toISOString(),
    goals: all(`SELECT id, title, metric, current, target, unit, due FROM goals WHERE status = 'active'`),
    agents,
    task_stats: taskStats,
    proposed_tasks: all(`SELECT ${cols}, description, objective, value_rationale FROM tasks WHERE status = 'proposed' ORDER BY id LIMIT 15`),
    open_tasks: all(`SELECT ${cols} FROM tasks WHERE status IN ('queued','in_progress','blocked') ORDER BY priority, id LIMIT 30`),
    awaiting_review: all(`SELECT id, title, assigned_agent, result_summary, completed_at, status FROM tasks WHERE status IN ('completed','failed','awaiting_approval') AND review_status = 'pending' ORDER BY completed_at LIMIT 12`),
    failed_recent: all(`SELECT id, title, assigned_agent, last_error FROM tasks WHERE status = 'failed' AND updated_at > datetime('now','-3 days') LIMIT 8`),
    projects: all(`SELECT id, name, objective, status, milestones FROM projects WHERE status IN ('planning','active','on_hold')`).map((p) => ({ ...p, milestones: parseJson(p.milestones, []) })),
    pipeline: {
      by_status: all(`SELECT status, COUNT(*) n, SUM(estimated_value) est_value FROM leads GROUP BY status`),
      top: all(`SELECT id, company, industry, score, status, estimated_value, next_action FROM leads WHERE status NOT IN ('lost','disqualified','won') ORDER BY COALESCE(score,0) DESC LIMIT 10`),
    },
    inbox: get(`SELECT COUNT(*) total, SUM(analyzed_at IS NULL) unanalyzed, SUM(needs_reply = 1) needs_reply, SUM(category IN ('lead','partnership')) leads FROM emails`),
    pending_approvals: all(`SELECT id, action_type, title, requested_by, created_at FROM approvals WHERE status = 'pending'`),
    recent_deliverables: all(`SELECT id, kind, title, agent_id, created_at FROM deliverables ORDER BY id DESC LIMIT 10`),
    integrations: all(`SELECT id, status, account FROM integrations`),
    budget: { daily_budget_usd: s.daily_budget_usd, spent_today_usd: Number(spendToday().toFixed(4)) },
    company_memories: all(`SELECT content FROM memories WHERE agent_id = 'company' ORDER BY importance DESC, id DESC LIMIT 15`).map((m) => m.content),
  };
}
