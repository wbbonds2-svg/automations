# Loopright HQ: project notes

Upload this file to the **Loopright HQ** Claude project. (The Make.com automations are a separate
project; see make-automations-playbook.md.)

## What the HQ is
A dashboard plus a background worker, running on the Windows PC at Mom's house, where a **CEO
agent (Commander)** runs a team of Claude agents:

| Agent | Job |
|---|---|
| Commander (CEO) | Reviews the company each cycle, approves or rejects proposals, creates the highest-value tasks, writes reports |
| Sales | Sales outreach and follow-up |
| Scout | Lead research |
| Inbox | Reads and sorts Gmail |
| Forge (Builder) | Builds things, including Make.com scenarios (always created switched off) |
| Signal | Marketing |
| Ledger | Finance |
| Atlas | Operations |

**I'm the final decision-maker.** No agent can send, publish, pay, deploy or delete on its own.
Every outside action, such as an email or switching on a Make scenario, goes to the
**Approval Center**. Approving an email sends it through Gmail, or saves a draft.

Everything shown on the dashboard is real: with no API key, the agents sit idle.

## How to run it (on Mom's PC)
- **start.bat**: double-click to start the HQ (dashboard + agents). Keep the window open.
- **update.bat**: double-click to update to the newest version. It keeps the .env file, the data
  and the workspaces. Close the HQ first.
- The dashboard opens at http://localhost:4317
- Needs Node.js 22.13 or newer.
- Settings live in the `.env` file: the Anthropic API key, Gmail login, optional
  `MAKE_API_TOKEN` + `MAKE_ZONE` for Make, and `DASHBOARD_PASSWORD`.

## Safety limits (changeable in Settings)
- A daily dollar budget that hard-stops spending
- Caps on tasks per cycle, open tasks per agent, and proposals per day; duplicate tasks are blocked
- Forge only writes inside its own `workspaces/` folder and never runs code
- Make: agents can only edit scenarios the HQ created, never mine or live ones

## History and known issues
- Built in the Claude Code session "Automation HQ" (started Dec 1, 2026):
  https://claude.ai/code/session_019EogWxYMRyRu5znGjRCWqj
- Code: GitHub repo wbbonds2-svg/automations, branch claude/ai-company-dashboard-2ct98s, folder `hq/`
- Fixed Dec 5: approving an email failed with "Gmail API 400: Invalid To header" when a lead had
  no real email address. Agents now only queue emails with a real address, and a failed approval
  stays pending so the address can be fixed and re-approved.
- Model: claude-opus-5-5 at medium effort (changeable per company or per agent).
