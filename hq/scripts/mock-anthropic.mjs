// A scripted stand-in for the Claude Messages API, used only by scripts/check.mjs to test the
// orchestration engine end-to-end without spending tokens. It is NOT used in normal operation.
import http from 'node:http';

let n = 0;
const id = () => `toolu_mock_${++n}`;
const tu = (name, input) => ({ type: 'tool_use', id: id(), name, input });
const lastToolResults = (messages) => {
  const last = messages[messages.length - 1];
  return Array.isArray(last?.content) ? last.content.filter((b) => b.type === 'tool_result').map((b) => String(b.content)) : [];
};

function script(body) {
  const system = body.system?.[0]?.text || '';
  const agent = (system.match(/^You are (\w+)/) || [])[1];
  const first = typeof body.messages[0].content === 'string' ? body.messages[0].content : '';
  const turn = body.messages.filter((m) => m.role === 'assistant').length;
  const prev = lastToolResults(body.messages);

  if (agent === 'Commander' && first.includes('Strategic review cycle')) {
    if (turn === 0) return [tu('company_snapshot', {}), tu('create_project', { name: 'Founding client sprint', objective: 'Land the first paying founding clients.', agents: ['research', 'sales'], milestones: [{ title: 'Qualified shortlist' }, { title: 'Outreach approved' }] })];
    if (turn === 1) return [tu('create_task', { title: 'Research 3 agencies with heavy inbox load', description: 'Find small agencies.', objective: '3 scored leads in the pipeline', assigned_agent: 'research', expected_value: 900, value_rationale: 'Pipeline for founding cohort', priority: 2, project_id: 1 })];
    if (turn === 2) {
      let taskId; try { taskId = JSON.parse(prev[0]).task_id; } catch { return [tu('complete_task', { outcome: 'completed', summary: 'Nothing new to add.', result: 'No new work.' })]; }
      return [tu('create_task', { title: 'Draft outreach for top researched lead', description: 'Use research results.', objective: 'Outreach draft queued for approval', assigned_agent: 'sales', expected_value: 1500, value_rationale: 'Direct path to revenue', priority: 2, project_id: 1, depends_on: [taskId] }),
        tu('create_task', { title: 'Loop-guard probe: no rationale', description: 'x', objective: 'x', assigned_agent: 'research', expected_value: 1 }),
        tu('create_task', { title: 'Research 3 agencies with heavy inbox load', description: 'dup', objective: 'dup', assigned_agent: 'research', expected_value: 1, value_rationale: 'dup' })];
    }
    if (turn === 3) return [tu('request_approval', { action_type: 'owner_decision', title: 'Approve founding pricing', summary: 'Needed before outreach.', payload: { question: 'Use $750 setup + $300/mo?', recommendation: 'Yes' } })];
    return [tu('complete_task', { outcome: 'completed', summary: 'Launched the founding client sprint with research → outreach.', result: '## Decisions\n- Research first, then outreach.' })];
  }
  if (agent === 'Commander' && first.startsWith('# Write the')) {
    return [tu('complete_task', { outcome: 'completed', summary: 'Quiet but productive day.', result: '# Daily report\n\n**Actual:** 2 tasks completed.\n\n**Estimated:** pipeline $12,000.' })];
  }
  if (agent === 'Scout') {
    if (turn === 0) return [tu('upsert_lead', { company: 'Brightpath Creative', website: 'brightpath.example', industry: 'Marketing agency', score: 82, status: 'qualified', pain_points: 'Manual lead intake', automation_ideas: 'Inbox & lead handling loop', estimated_value: 12000 }),
      tu('message_agent', { to: 'sales', message: 'Brightpath Creative looks like a strong fit (82).' }), tu('save_memory', { content: 'Agencies respond well to inbox automation pitches.', kind: 'insight', scope: 'company' })];
    return [tu('complete_task', { outcome: 'completed', summary: 'Qualified 1 strong agency lead (Brightpath, fit 82).', result: '## Leads\n| Company | Fit |\n|---|---|\n| Brightpath Creative | 82 |' })];
  }
  if (agent === 'Sales') {
    if (turn === 0) return [tu('create_deliverable', { kind: 'outreach_draft', title: 'Outreach: Brightpath Creative', body: 'Hi Sarah, ...', lead_id: 1 }),
      tu('request_approval', { action_type: 'send_email', title: 'Send intro email to Brightpath', summary: 'Warm, specific intro offering a free audit.', payload: { to: 'sarah@brightpath.example', subject: 'Getting your lead intake back', body: 'Hi Sarah,\n\n...' } }),
      tu('upsert_lead', { lead_id: 1, status: 'outreach_drafted' })];
    return [tu('complete_task', { outcome: 'completed', summary: 'Outreach drafted and queued for approval.', result: 'Draft saved; approval requested.' })];
  }
  if (agent === 'Forge' && first.includes('Make automation')) {
    if (turn === 0) return [tu('make_create_scenario', { name: 'Brightpath – inquiry intake', blueprint: { flow: [{ module: 'google-email:TriggerWatchEmails', parameters: {} }, { module: 'google-sheets:addRow', mapper: { values: { 0: '{{1.subject}}' } } }] }, checklist: '1. Connect Gmail\n2. Connect Sheets' }),
      tu('make_update_scenario', { scenario_id: 999, blueprint: { flow: [] } })];
    if (turn === 1) { const sid = JSON.parse(prev[0]).scenario_id; return [tu('request_approval', { action_type: 'activate_automation', title: 'Turn on Brightpath intake', summary: 'Tested.', payload: { scenario_id: sid } })]; }
    return [tu('complete_task', { outcome: 'completed', summary: 'Built intake automation in Make (off).', result: 'ok' })];
  }
  if (agent === 'Forge') {
    if (turn === 0) return [tu('workspace_write', { workspace: 'lead-intake-template', path: 'README.md', content: '# Lead intake template\n' }), tu('workspace_write', { workspace: 'x', path: '../escape.txt', content: 'nope' })];
    return [tu('complete_task', { outcome: 'completed', summary: 'Wrote template README.', result: 'ok' })];
  }
  return [{ type: 'text', text: 'Done: nothing else to do.' }];
}

export function startMock(port = 0) {
  const calls = [];
  const srv = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      const body = JSON.parse(raw || '{}');
      calls.push({ url: req.url, beta: req.headers['anthropic-beta'], body });
      const content = script(body);
      const stop = content.some((b) => b.type === 'tool_use') ? 'tool_use' : 'end_turn';
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ id: 'msg_mock_' + calls.length, type: 'message', role: 'assistant', model: body.model, content, stop_reason: stop, stop_details: null,
        usage: { input_tokens: 1200, output_tokens: 300, cache_read_input_tokens: 800, cache_creation_input_tokens: 0, server_tool_use: { web_search_requests: 0 } } }));
    });
  });
  return new Promise((r) => srv.listen(port, '127.0.0.1', () => r({ srv, port: srv.address().port, calls })));
}
