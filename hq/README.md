# Company HQ — an AI-operated company you can watch

A dashboard plus background operating system where a **CEO agent (Commander)** runs a team of
specialist Claude agents around the clock: Sales, Lead Research (Scout), Email Intelligence (Inbox),
Builder (Forge), Marketing (Signal), Finance (Ledger) and Operations (Atlas). You are the owner and
final decision-maker: every external action goes through your **Approval Center**.

Nothing is faked. The HQ floor, statuses, activity feed and metrics come only from real worker
state and database events. With no API key, agents show **idle** because they are idle.

## Quick start

```bash
cd hq
npm install
cp .env.example .env        # add ANTHROPIC_API_KEY (and Gmail OAuth credentials, optional)
npm start                   # web server + background worker
```

Open http://localhost:4317. On its first tick the worker runs a CEO strategic review, which creates
the first projects and tasks.

Requires Node.js 22.13+ (uses the built-in `node:sqlite`; no native build step).

| Command | What it does |
|---|---|
| `npm start` | Runs the server and the worker together |
| `npm run server` | Dashboard + API only |
| `npm run worker` | Background operating system only (run it under systemd/pm2/Docker to keep it alive 24/7) |
| `npm run check` | End-to-end test of the orchestration engine against a scripted mock of the Claude API (no tokens spent) |

## Run it 24/7 in the cloud

See [docs/cloud-setup.md](docs/cloud-setup.md): `cloud/hq.sh` on a small Ubuntu server, `move-to-cloud.bat` on the PC.

## Architecture

```
public/                 Dashboard (vanilla ES modules, no build step), live via Server-Sent Events
src/server.js           REST API + SSE + static files. Never calls the model; queues work for the worker
src/worker.js           Background worker entry (single instance, heartbeat lock)
src/engine/scheduler.js Ticks: commands, CEO cycles, reports, inbox sync, task dispatch, retries
src/engine/runner.js    Agent execution: Claude tool-use loop, live status, retry/failure bookkeeping
src/engine/ceo.js       Strategic review cycle (10 steps) + executive reports
src/engine/tasks.js     Task creation + loop guards (dedupe, depth, per-agent caps, value required)
src/engine/llm.js       Claude client, cost metering, daily budget guard
src/agents/registry.js  Agent definitions (role, mission, tools). Add an agent here
src/tools/              Agent tools (leads, deliverables, approvals, memory, web, workspace, email)
src/integrations/gmail.js  Gmail OAuth, encrypted tokens, sync, send/draft (after approval only)
src/integrations/make.js   Make.com: Forge builds scenarios (always switched off); owner approval turns them on
src/approvals/executors.js The only code path that performs external side effects
src/db.js               SQLite schema (WAL; shared by server and worker)
```

**How work flows:** the CEO reviews a live company snapshot each cycle, approves or rejects agent
proposals, reviews finished work and creates a limited number of high-value tasks (each needs an
objective, a dollar estimate and a rationale). Agents run tasks with their own tools, message each
other, propose follow-ups to the CEO and request approval for anything external. Tasks with
`depends_on` wait for their inputs; failures retry with backoff, then surface to the CEO.

**Guardrails:**
- No tool can send, publish, pay, deploy or delete. Agents can only call `request_approval`.
  Approving an email sends it through Gmail (or saves a draft). Other action types have no
  integration and are marked "approved, do this manually".
- Loop control: a per-cycle task cap, open tasks per agent, delegation depth, a daily proposal
  limit, duplicate detection, and CEO review of proposals.
- Cost control: a daily USD budget (hard stop), concurrency limit, steps per task, web search cap,
  and skipped cycles/reports when nothing has changed. All configurable in Settings.
- Make: agents create scenarios switched off, may only edit scenarios HQ created (never yours or live ones),
  and an `activate_automation` approval is the only way one goes live. Set `MAKE_API_TOKEN` + `MAKE_ZONE`.
- The Builder writes only inside `workspaces/<name>/` (path-confined, secret-pattern check, no execution).
- Web and email content is passed to the model as untrusted data. `fetch_url` blocks private addresses.
- API keys live only in server env vars. OAuth tokens are AES-256-GCM encrypted at rest.
  `DASHBOARD_PASSWORD` gates the UI.

## Extending

- **New agent or department:** add an entry to `src/agents/registry.js` (and a station position
  in `public/js/views/hq.js` `POS`).
- **New tool:** add a `def(...)` in `src/tools/index.js` and list it on the agents that need it.
- **New integration:** add a module under `src/integrations/`. For external actions, add an
  executor in `src/approvals/executors.js`.
- **New report type:** add it to `REPORT_KINDS` in `src/engine/ceo.js`.

## Model

Defaults to `claude-opus-5-5` at `medium` effort, with prompt caching and server-side refusal
fallbacks. You can change the model and effort per company or per agent in the dashboard.
