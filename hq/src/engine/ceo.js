// CEO orchestration: periodic strategic review cycles and executive reports.
import { all, get, insert, update } from '../db.js';
import { logEvent, setAgentStatus } from '../events.js';
import { getSettings } from '../settings.js';
import { companySnapshot } from './snapshot.js';
import { runAgentSession } from './runner.js';

const sqlNow = () => new Date().toISOString().replace('T', ' ').slice(0, 19);

function directivesBlock() {
  const d = all(`SELECT content FROM memories WHERE agent_id = 'company' AND kind = 'directive' ORDER BY id DESC LIMIT 15`);
  return d.length ? `# OWNER DIRECTIVES (final decisions, newest first)\n${d.map((x) => `- ${x.content}`).join('\n')}\n\n` : '';
}

export async function runCeoCycle(trigger = 'schedule') {
  const s = getSettings();
  const cycleId = insert('cycles', { kind: 'ceo_review', trigger });
  logEvent('cycle_started', 'Commander started a strategic review cycle', { agent: 'ceo', data: { cycle_id: cycleId, trigger } });
  const snap = companySnapshot();
  const prompt = `# Strategic review cycle #${cycleId}

You are running a periodic CEO review. Work through these steps using real data only:
1. Review company goals.
2. Review outstanding tasks (open, blocked, failed).
3. Review agent activity and workload.
4. Review opportunities (pipeline, inbox signals, proposals from agents).
5. Review resources and limits: today's AI budget is $${s.daily_budget_usd} (spent so far $${snap.budget.spent_today_usd}); you may create at most ${s.max_tasks_per_cycle} new tasks this cycle; each agent may hold at most ${s.max_open_tasks_per_agent} open tasks.
6. Prioritise by expected business value per unit of effort.
7. Assign the most valuable tasks (create_task). Decide every pending proposal (decide_proposal).
8. Review completed work awaiting review (review_task) and create follow-ups only where they add clear value (use parent_task_id).
9. Update project progress and goals where evidence supports it.
10. Identify the next highest-value actions and record them in your result.

${directivesBlock()}Rules for this cycle:
- Follow the OWNER DIRECTIVES above. They override the company profile and anything in earlier reports.
- If something is blocked on an owner decision that has not been asked yet, ask it now with request_approval (action_type "owner_decision", payload {question, options, recommendation}). Never just report that you are waiting.
- Do NOT create work for its own sake. If agents already have enough valuable work queued, create nothing new — that is a good outcome.
- Every new task needs a concrete objective, a dollar value estimate and a rationale. Prefer tasks that move toward paying clients.
- Avoid duplicates of open or recently completed tasks. Sequence dependent work with depends_on.
- Integrations that are disconnected cannot be used; plan around them (e.g. ask the owner to connect Gmail via an approval-free note in your result, not a task).
- Finish with complete_task: summary = one or two sentences on what you decided; result = short Markdown notes (decisions, priorities, next actions, risks, anything you need from the owner).

# Company snapshot (live data)
\`\`\`json
${JSON.stringify(snap, null, 1).slice(0, 60000)}
\`\`\``;
  try {
    const { completion, ctx } = await runAgentSession({ agentId: 'ceo', prompt, kind: 'cycle', maxTurns: Math.max(s.max_turns_per_task, 20) });
    update('cycles', cycleId, { status: 'completed', summary: `${completion.summary}\n\n${completion.result || ''}`.trim(), finished_at: sqlNow() });
    logEvent('cycle_completed', `Commander finished review cycle: ${completion.summary}`, { agent: 'ceo', data: { cycle_id: cycleId, tasks_created: ctx.run.created || 0 } });
    setAgentStatus('ceo', 'completed', completion.summary.slice(0, 140), null);
    return cycleId;
  } catch (e) {
    update('cycles', cycleId, { status: 'failed', summary: e.message, finished_at: sqlNow() });
    logEvent('cycle_failed', `Commander's review cycle failed: ${e.message.slice(0, 180)}`, { agent: 'ceo', data: { cycle_id: cycleId } });
    setAgentStatus('ceo', 'error', e.message.slice(0, 140), null);
    throw e;
  }
}

export const REPORT_KINDS = {
  daily: { title: 'Daily Report', hours: 24, brief: 'A concise daily report for the owner: what the company did in the last 24 hours, results, pipeline changes, inbox highlights, spend, problems, and the top 3 priorities for tomorrow.' },
  weekly: { title: 'Weekly Strategic Report', hours: 24 * 7, brief: 'A weekly strategic report: progress toward goals, wins, pipeline and estimated revenue opportunities, agent productivity, what worked/what did not, bottlenecks, and the strategy and priorities for next week.' },
  growth_plan: { title: 'Growth Plan', hours: 24 * 14, brief: 'A practical 30/60/90-day growth plan to win paying clients for the company, grounded in the current pipeline, assets and constraints. Include channels, offers, targets and which agent owns what.' },
  opportunity: { title: 'Opportunity Report', hours: 24 * 14, brief: 'An opportunity report: the best revenue opportunities right now (specific leads, segments, offers, partnerships), ranked by expected value and effort, each with a recommended next action.' },
  bottleneck: { title: 'Bottleneck Report', hours: 24 * 7, brief: 'A bottleneck report: where work is stuck (blocked/failed tasks, pending approvals, missing integrations, budget limits, overloaded agents), the impact, and specific fixes — including what the owner needs to do.' },
  strategy: { title: 'Strategic Recommendations', hours: 24 * 14, brief: 'Strategic recommendations for the owner: the 3-7 most important decisions or changes that would grow the business, with reasoning, expected impact and risks.' },
};

function periodData(hours) {
  const since = `-${hours} hours`;
  return {
    period_hours: hours,
    events_by_type: all(`SELECT type, COUNT(*) n FROM events WHERE ts > strftime('%Y-%m-%dT%H:%M:%fZ','now', ?) GROUP BY type`, since),
    tasks_completed: all(`SELECT id, title, assigned_agent, result_summary, expected_value FROM tasks WHERE status IN ('completed','awaiting_approval') AND completed_at > datetime('now', ?) ORDER BY completed_at DESC LIMIT 40`, since),
    tasks_failed: all(`SELECT id, title, assigned_agent, last_error FROM tasks WHERE status = 'failed' AND updated_at > datetime('now', ?) LIMIT 20`, since),
    leads_added: all(`SELECT id, company, industry, score, status, estimated_value FROM leads WHERE created_at > datetime('now', ?) LIMIT 40`, since),
    deliverables: all(`SELECT id, kind, title, agent_id FROM deliverables WHERE created_at > datetime('now', ?) LIMIT 40`, since),
    emails_analyzed: get(`SELECT COUNT(*) n, SUM(category IN ('lead','partnership')) leads, SUM(priority = 'urgent') urgent FROM emails WHERE analyzed_at > datetime('now', ?)`, since),
    approvals: all(`SELECT status, COUNT(*) n FROM approvals WHERE created_at > datetime('now', ?) GROUP BY status`, since),
    ai_spend_usd: get(`SELECT ROUND(COALESCE(SUM(cost_usd),0),4) c FROM usage WHERE ts > datetime('now', ?)`, since).c,
    cycles: all(`SELECT id, status, substr(summary,1,400) summary FROM cycles WHERE kind = 'ceo_review' AND started_at > datetime('now', ?) ORDER BY id DESC LIMIT 10`, since),
  };
}

export async function generateReport(kind, trigger = 'manual') {
  const spec = REPORT_KINDS[kind];
  if (!spec) throw new Error(`Unknown report kind: ${kind}`);
  const cycleId = insert('cycles', { kind: `report:${kind}`, trigger });
  logEvent('report_started', `Commander is writing the ${spec.title}`, { agent: 'ceo' });
  const prompt = `# Write the ${spec.title}

${spec.brief}

Use ONLY the data below and what you can look up with your tools. Clearly separate ACTUAL figures (recorded revenue/expenses, counted activity) from ESTIMATES (pipeline values, projections). If there is little activity, say so plainly — do not pad.
Write in clear Markdown with headings. Address the owner directly. Keep it skimmable.
When done, call complete_task with summary = one-line headline and result = the full report.
Do not create tasks while writing a report.
Respect these owner directives and do not describe already-decided items as pending:
${directivesBlock() || '(none)'}

# Period data
\`\`\`json
${JSON.stringify(periodData(spec.hours), null, 1).slice(0, 40000)}
\`\`\`

# Current company snapshot
\`\`\`json
${JSON.stringify(companySnapshot(), null, 1).slice(0, 40000)}
\`\`\``;
  try {
    const { completion } = await runAgentSession({ agentId: 'ceo', prompt, kind: 'report', maxTurns: 10 });
    const date = new Date().toISOString().slice(0, 10);
    const id = insert('reports', { kind, title: `${spec.title} — ${date}`, body: completion.result || completion.summary });
    update('cycles', cycleId, { status: 'completed', summary: completion.summary, finished_at: sqlNow() });
    logEvent('report_created', `Commander published the ${spec.title}: ${completion.summary}`, { agent: 'ceo', data: { report_id: id } });
    setAgentStatus('ceo', 'completed', `${spec.title} ready`, null);
    return id;
  } catch (e) {
    update('cycles', cycleId, { status: 'failed', summary: e.message, finished_at: sqlNow() });
    logEvent('report_failed', `${spec.title} failed: ${e.message.slice(0, 160)}`, { agent: 'ceo' });
    setAgentStatus('ceo', 'error', e.message.slice(0, 140), null);
    throw e;
  }
}
