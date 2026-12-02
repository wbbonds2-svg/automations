// End-to-end check of the orchestration engine against a scripted mock of the Messages API.
// Usage: npm run check   (uses a throwaway database; spends no tokens)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startMock } from './mock-anthropic.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hq-check-'));
// Fake Make API
import http from 'node:http';
const makeState = { scenarios: [{ id: 999, name: 'Owner template', isActive: true }], calls: [] };
const makeSrv = http.createServer((req, res) => { let raw = ''; req.on('data', (c) => (raw += c)); req.on('end', () => {
  const u = new URL(req.url, 'http://x'); makeState.calls.push(`${req.method} ${u.pathname}`); const send = (o, c = 200) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (req.headers.authorization !== 'Token make-test') return send({ message: 'bad token' }, 401);
  if (u.pathname === '/users/me') return send({ authUser: { email: 'owner@example.com' } });
  if (u.pathname === '/organizations') return send({ organizations: [{ id: 5, name: 'Org' }] });
  if (u.pathname === '/teams') return send({ teams: [{ id: 77, name: 'My Team' }] });
  if (u.pathname === '/scenarios' && req.method === 'GET') return send({ scenarios: makeState.scenarios });
  if (u.pathname === '/scenarios' && req.method === 'POST') { const b = JSON.parse(raw); const s = { id: 1000 + makeState.scenarios.length, name: JSON.parse(b.blueprint).name, isActive: false, teamId: b.teamId, blueprint: JSON.parse(b.blueprint) }; makeState.scenarios.push(s); return send({ scenario: s }); }
  const m = u.pathname.match(/^\/scenarios\/(\d+)(\/\w+)?$/); const s = m && makeState.scenarios.find((x) => x.id == m[1]);
  if (s && m[2] === '/start') { s.isActive = true; return send({ scenario: s }); }
  if (s && m[2] === '/blueprint') return send({ response: { blueprint: s.blueprint || {} } });
  if (s && !m[2]) return send({ scenario: s });
  send({ message: 'not found' }, 404); }); });
await new Promise((r) => makeSrv.listen(0, '127.0.0.1', r));
const mock = await startMock();
const PORT = 4400 + Math.floor(Math.random() * 500);
const env = { ...process.env, ANTHROPIC_API_KEY: 'test-key', ANTHROPIC_BASE_URL: `http://127.0.0.1:${mock.port}`, DB_PATH: path.join(tmp, 'hq.db'), WORKSPACES_DIR: path.join(tmp, 'ws'), PORT: String(PORT), DASHBOARD_PASSWORD: '', MAKE_API_TOKEN: 'make-test', MAKE_BASE_URL: `http://127.0.0.1:${makeSrv.address().port}` };
const node = [process.execPath, '--disable-warning=ExperimentalWarning'];
const procs = [];
const startProc = (f) => { const p = spawn(node[0], [node[1], `src/${f}`], { env, stdio: ['ignore', 'pipe', 'pipe'] }); p.stderr.on('data', (d) => process.stderr.write(`[${f}] ${d}`)); procs.push(p); return p; };

const base = `http://127.0.0.1:${PORT}/api`;
const api = async (p, body, method) => { const r = await fetch(base + p, { method: method || (body ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); const j = await r.json(); if (!r.ok) throw new Error(`${p}: ${j.error}`); return j; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, label, ms = 60000) { const t = Date.now(); while (Date.now() - t < ms) { const v = await fn().catch(() => null); if (v) return v; await sleep(500); } throw new Error('Timed out waiting for: ' + label); }
let failures = 0;
const ok = (cond, msg) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) failures++; };

try {
  startProc('server.js');
  await until(() => api('/state'), 'server');
  // Speed up the worker for the test.
  await api('/settings', { worker_tick_seconds: 5, autonomy_enabled: false }, 'PUT');
  startProc('worker.js');
  await until(async () => (await api('/state')).system.worker.online, 'worker heartbeat');
  ok(true, 'server and worker running');

  await api('/commands', { kind: 'run_ceo_cycle' });
  await until(async () => (await api('/reports')).cycles.find((c) => c.kind === 'ceo_review' && c.status === 'completed'), 'CEO cycle');
  const tasks = await api('/tasks');
  ok(tasks.length === 2, `CEO created 2 tasks (got ${tasks.length}); loop guards rejected the invalid + duplicate ones`);
  const research = tasks.find((t) => t.assigned_agent === 'research'); const sales = tasks.find((t) => t.assigned_agent === 'sales');
  ok(sales?.depends_on?.includes(research?.id), 'sales task depends on research task');
  ok((await api('/projects')).length === 1, 'CEO created a project');

  await until(async () => (await api('/tasks/' + sales.id)).status === 'awaiting_approval', 'sales task to finish awaiting approval');
  const r = await api('/tasks/' + research.id);
  ok(r.status === 'completed' && r.result.includes('Brightpath'), 'research task completed with result');
  const leads = await api('/leads');
  ok(leads.length === 1 && leads[0].status === 'outreach_drafted', 'lead created and advanced to outreach_drafted');
  const allAppr = await api('/approvals');
  const appr = allAppr.filter((a) => a.action_type === 'send_email');
  ok(appr.length === 1, 'send_email approval requested (nothing sent)');
  const dq = allAppr.find((a) => a.action_type === 'owner_decision');
  ok(!!dq, 'CEO asked the owner a decision via Approvals');
  await api(`/approvals/${dq.id}/approve`, { note: 'go' });
  ok((await api('/memories')).some((m) => m.kind === 'directive' && m.content.includes('APPROVED')), 'approved decision recorded as an owner directive');
  const dir = await api('/directives', { text: 'Target CPA firms first.', run_cycle: false });
  ok(dir.id && (await api('/memories')).some((m) => m.content.includes('Target CPA firms first.')), 'Tell Commander saves a directive');
  ok((await api('/deliverables')).some((d) => d.kind === 'outreach_draft'), 'outreach draft saved to library');
  ok((await api('/agents/sales')).messages.some((m) => m.from_agent === 'research'), 'research → sales message delivered');
  ok((await api('/memories')).some((m) => m.kind === 'insight'), 'company memory saved');

  const dec = await api(`/approvals/${appr[0].id}/approve`, { note: 'looks good' });
  ok(dec.status === 'approved' && /not connected/i.test(dec.execution_result.note), 'approval recorded honestly (Gmail not connected → manual)');
  ok((await api('/tasks/' + sales.id)).status === 'completed', 'task completes once approvals are decided');

  // Builder workspace isolation
  const b = await api('/tasks', { title: 'Write template README', assigned_agent: 'builder' });
  await until(async () => (await api('/tasks/' + b.id)).status === 'completed', 'builder task');
  const ws = await api('/workspaces');
  ok(ws.length === 1 && ws[0].files.length === 1 && !fs.existsSync(path.join(tmp, 'ws', 'escape.txt')), 'builder wrote inside its workspace; path traversal blocked');

  // Make integration
  const mt = await api('/integrations/make/test', {});
  ok(mt.status === 'connected' && mt.team_id === 77, 'Make test connection finds the team');
  const mk = await api('/tasks', { title: 'Build Make automation for Brightpath intake', assigned_agent: 'builder' });
  await until(async () => ['awaiting_approval', 'completed', 'failed'].includes((await api('/tasks/' + mk.id)).status), 'make build task');
  const built = makeState.scenarios.find((s) => s.id >= 1000);
  ok(built && built.isActive === false && built.blueprint.flow.length === 2, 'Forge created the Make scenario switched off');
  ok(makeState.scenarios.find((s) => s.id === 999).name === 'Owner template' && !makeState.calls.includes('PATCH /scenarios/999'), "agent blocked from editing the owner's own scenario");
  ok((await api('/deliverables')).some((d) => d.title.startsWith('Make automation')), 'automation + owner checklist saved to library');
  const act = (await api('/approvals')).find((a) => a.action_type === 'activate_automation');
  ok(!!act, 'turning it on requires owner approval');
  const actRes = await api(`/approvals/${act.id}/approve`, {});
  ok(actRes.status === 'executed' && built.isActive === true, 'approval turned the automation on in Make');

  // Report
  await api('/reports', { kind: 'daily' });
  await until(async () => (await api('/reports')).reports.length, 'daily report');
  ok(true, 'CEO daily report generated');

  // Owner controls: pause stops dispatch
  await api('/agents/research/pause', {});
  const p = await api('/tasks', { title: 'Paused agent probe', assigned_agent: 'research' });
  await sleep(7000);
  ok((await api('/tasks/' + p.id)).status === 'queued', 'paused agent does not pick up work');

  const usage = await api('/usage');
  ok(usage.today.calls > 0 && usage.today.cost > 0, `usage metered (${usage.today.calls} calls, $${usage.today.cost.toFixed(4)})`);
  ok(mock.calls.every((c) => c.body.output_config?.effort && c.body.system?.[0]?.cache_control), 'requests carry effort + prompt caching');
  ok(mock.calls.some((c) => (c.beta || '').includes('server-side-fallback')), 'refusal fallbacks enabled on supported model');
  const events = await api('/events?limit=500');
  ok(events.some((e) => e.type === 'task_completed') && events.some((e) => e.type === 'message'), `activity feed recorded ${events.length} real events`);
} catch (e) {
  failures++; console.error('✗', e.message);
} finally {
  for (const p of procs) p.kill('SIGTERM');
  mock.srv.close(); makeSrv.close();
  await sleep(300);
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
  process.exit(failures ? 1 : 0);
}
