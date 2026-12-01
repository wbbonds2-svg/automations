// Activity log. Every row here is a real system event; the dashboard feed reads only from this table.
import { insert, run } from './db.js';

export function logEvent(type, message, { agent = null, target = null, task = null, project = null, data = null } = {}) {
  return insert('events', {
    type, message,
    agent_id: agent, target_agent_id: target,
    task_id: task, project_id: project,
    data: data ? JSON.stringify(data) : null,
  });
}

/** Set an agent's live status. Status changes are what drive the HQ visuals. */
export function setAgentStatus(agentId, status, detail = null, taskId) {
  const sets = ['status = ?', 'status_detail = ?', "updated_at = datetime('now')"];
  const vals = [status, detail];
  if (taskId !== undefined) { sets.push('current_task_id = ?'); vals.push(taskId); }
  if (status !== 'idle' && status !== 'paused') sets.push("last_active_at = datetime('now')");
  run(`UPDATE agents SET ${sets.join(', ')} WHERE id = ?`, ...vals, agentId);
}
