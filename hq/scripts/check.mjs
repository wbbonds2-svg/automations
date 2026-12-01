// End-to-end check of the orchestration engine against a scripted mock of the Messages API.
// Usage: npm run check   (uses a throwaway database; spends no tokens)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startMock } from './mock-anthropic.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hq-check-'));
const mock = await startMock();
const PORT = 4400 + Math.floor(Math.random() * 500);
const env = { ...process.env, ANTHROPIC_API_KEY: 'test-key', ANTHROPIC_BASE_URL: `http://127.0.0.1:${mock.port}`, DB_PATH: path.join(tmp, 'hq.db'), WORKSPACES_DIR: path.join(tmp, 'ws'), PORT: String(PORT), DASHBOARD_PASSWORD: '' };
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
  const appr = await api('/approvals');
  ok(appr.length === 1 && appr[0].action_type === 'send_email', 'send_email approval requested (nothing sent)');
  ok((await api('/deliverables')).some((d) => d.kind === 'outreach_draft'), 'outreach draft saved to library');
  ok((await api('/agents/sales')).messages.some((m) => m.from_agent === 'research'), 'research → sales message delivered');
  ok((await api('/memories')).length === 1, 'company memory saved');

  const dec = await api(`/approvals/${appr[0].id}/approve`, { note: 'looks good' });
  ok(dec.status === 'approved' && /not connected/i.test(dec.execution_result.note), 'approval recorded honestly (Gmail not connected → manual)');
  ok((await api('/tasks/' + sales.id)).status === 'completed', 'task completes once approvals are decided');

  // Builder workspace isolation
  const b = await api('/tasks', { title: 'Write template README', assigned_agent: 'builder' });
  await until(async () => (await api('/tasks/' + b.id)).status === 'completed', 'builder task');
  const ws = await api('/workspaces');
  ok(ws.length === 1 && ws[0].files.length === 1 && !fs.existsSync(path.join(tmp, 'ws', 'escape.txt')), 'builder wrote inside its workspace; path traversal blocked');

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
  mock.srv.close();
  await sleep(300);
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
  process.exit(failures ? 1 : 0);
}
