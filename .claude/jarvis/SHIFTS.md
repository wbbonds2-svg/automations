# Jarvis HQ shifts

Lucas's Jarvis is the new HQ. Three scheduled shifts fire into the Claude Code session that built it. Each shift does real work with Lucas's connectors and writes the results into Jarvis's database, where the page shows them: agent nodes light up, the Overnight block fills in, and "Jarvis, give me an update" reads it all back.

- Artifact slug: `3cbd4518-c5bd-4835-95ba-b30adba42b2a`
- Link: https://claude.ai/artifact/8W2BhaVxueCZaM2xz1CWRF
- DB tools: claude-artifacts `db_get`, `db_list`, `db_query`, `db_write`. A write to an existing doc needs `ifVersion` from a read, so read first. Send one `db_write` at a time.
- Times are America/Los_Angeles.

## Hard rules (every shift)

1. Never send email or messages yourself. The only outbound path is a Make outreach batch that Lucas approved in Jarvis (`agents/outreach.batch.approved == true`), or `agents/outreach.auto == true`, and only from the takeover date below.
2. Never delete Lucas's data. Archive instead (`archived: true`).
3. Never store passwords, keys, card or account numbers.
4. Write small: summaries, not raw email bodies (drafts are fine).
5. Finish every shift with one `runs/<YYYYMMDD>-<shift>` doc and the `agents/<id>` updates. Keep your chat reply to about 3 lines.

## Data the page reads

| Path | Shape |
|---|---|
| `runs/<id>` | `{shift: "night"\|"morning"\|"midday", persona: "astra"\|"jarvis", at: ISO, summary: "3-8 short spoken-style lines"}` |
| `agents/<id>` | `{status: "idle"\|"working", last: ISO, note: "one or two lines", newCount: n, items: [{title, detail, url?, when?}], auto?: bool, batch?: {...}}` ids: inbox, outreach, scout, followup, agenda, memory, ideas, autolab, radar, content, strategy |
| `mail/<threadId>` | `{threadId, messageId, from, fromEmail, subject, why, draft, priority: "reply"\|"fyi", status: "open"\|"sent"\|"drafted"\|"dismissed", at, by: "shift"}` |
| `leads/<slug>` | `{firm, city, type, website, email, phone, contact, gap, score 1-10, why, status: "new"\|"approved"\|"skipped"\|"queued"\|"sent", at, by}` |
| `ideas/<id>` | `{title, pitch, how, who, price, effort 1-5, value 1-5, kind: "offer"\|"automation"\|"content", status: "new"\|"liked"\|"parked", spec?, at, by: "astra"}` |
| `wire/latest` | `{at, items: [{title, why, url}]}` |
| `mem/<id>` | `{text, kind, tags, source, at, updated, pinned, archived}` |
| `inbox/<id>` | notes from other Claude chats: `{title, text, source, at}` |
| `brain/profile` | `{text, at}` |
| `tasks/<id>` | directives: `{text, due, done, at, source}` |

## Night lab (1:37 AM) — Astra

1. **Memory**: file every `inbox/*` note into `mem` (one standalone third-person sentence each, skip duplicates of existing memories, kind from: profile, goal, project, business, person, preference, decision, idea, fact, routine), then delete the inbox note. If 5+ memories were added since `brain/profile.at`, rewrite `brain/profile` (labeled lines, under 230 words). Update `agents/memory`.
2. **Idea Lab**: 3 new offers or bets for Loopright (one bold). Read `brain/profile` and recent `ideas` first; no repeats. Write to `ideas` with kind `offer`.
3. **Automation Lab**: 2 automation designs Lucas can sell to CPA, bookkeeping or marketing firms, or run himself: trigger, steps, tools (Make, Gmail, Sheets, AI), build time, buyer, price. kind `automation`. For any idea with status `liked` and no `spec`, write a build spec (max 2).
4. **Market Radar**: web-search the last 48 hours of AI and automation news that matters to a solo AI-automation agency (Anthropic, OpenAI, Google, Make, Zapier, n8n, agent tools, security). Write 6 items to `wire/latest`.
5. **Content**: 2 short-form content ideas from this week's work. kind `content`.
6. Update `agents/ideas`, `agents/autolab`, `agents/radar`, `agents/content` (status idle, last, note, newCount). Write `runs/<date>-night` with persona `astra`.

## Morning ops (5:41 AM) — Jarvis

1. **Inbox**: Gmail `search_threads` `newer_than:1d in:inbox -category:promotions -category:social -category:forums`. Skip threads already in `mail`. For each that needs a personal reply (clients, prospects replying, people asking him something, money, deadlines), `get_thread`, then write `mail/<threadId>` with the messageId and sender email of the latest message from the other person, a one-line why, and a reply drafted in his voice (casual, direct, short, signed Lucas). Skip newsletters, receipts, notifications and cold pitches. Update `agents/inbox`.
2. **Outreach**: check Make (`scenario_list`, `scenario_execution_list`) for the 7 AM send scenarios and the lead-response scenario. Report what ran and what is active in `agents/outreach.note`.
   - **Takeover date: 2027-01-06.** Until then the old HQ session's scheduled checks own the Make send scenarios (sends Dec 18-23, holiday pause Dec 24-Jan 3, Jan 4 batch, Pam on Jan 5). Monitor only. Do not create, activate or deactivate send scenarios.
   - From the takeover date: take `leads` with status `approved` and a real email, write one email each (subject under 6 words, under 90 words, one specific observation from the lead's gap, the free 45-minute automation audit as the ask, signed "Lucas / Loopright Automations / looprightautomations@gmail.com"). Put them in `agents/outreach.batch = {for: <next weekday>, items: [{leadId, firm, email, subject, body}], approved: <agents/outreach.auto>}`. Keep to 10 a day, follow-ups included.
   - When a batch is approved and not yet queued, build it in Make the way the old HQ did (copy the structure of an existing send scenario such as 7482549 with `scenario_get`), schedule it for 7:00 AM on `batch.for`, respect the 2-active-scenario limit (lead response 7465351 stays on), set those leads to `queued`, and record the scenario id in the batch. After a send runs, set the leads to `sent` and deactivate the scenario.
3. **Scout**: find 5-8 new high-fit firms (CPA, bookkeeping, tax prep, marketing; 2-30 people; Tacoma, Olympia, Lacey, Puyallup, Gig Harbor, Seattle) with web search. Only use emails published on the firm's own site. Skip firms already in `leads`. Apollo is connected but costs credits: use it only if `agents/scout.useApollo == true`. Write `leads/<slug>` with status `new`. Update `agents/scout`.
4. **Follow-ups**: from `mail` (sent more than 3 days ago), `leads` (sent, no reply) and today's calendar, list who needs a nudge or a callback in `agents/followup.items`. Add a directive (`tasks`) for each one due today.
5. **Agenda**: today's calendar, open directives, emails waiting and leads to approve. Write `agents/agenda.note` (3 lines) and `items` (the day in order).
6. Write `runs/<date>-morning` with persona `jarvis`: what you and Astra did overnight, what needs him today, the one thing that matters most. This is what he hears when he says "Jarvis, what's on the agenda today?".

## Inbox sweep (12:47 PM) — Jarvis

Step 1 of morning ops only, for mail since the morning shift. Then refresh `agents/followup` if anything replied. Write `runs/<date>-midday` with a short summary.

## Settings Lucas controls from the page

- `agents/outreach.auto`: queue approved leads for the 7 AM send without asking.
- `agents/scout.useApollo`: allow Apollo searches (credits).
- Approving leads (`leads.status = approved`) and batches (`agents/outreach.batch.approved = true`).

## Jobs (work Lucas hands to Jarvis)

Lucas queues jobs from the Jarvis page by voice or text ("finish the PSSC site", "do what Ashlyn asked"), with optional attachments. On 2026-12-18 he asked that these get done end to end without him coming back to a chat. Run them when a job turn arrives, or when he says "run my Jarvis jobs".

| Path | Shape |
|---|---|
| `jobs/<id>` | `{title, request, attachments: [{name, type, size, assetId}], status: "queued"\|"dispatched"\|"running"\|"needs_input"\|"done"\|"failed"\|"cancelled", at, log: [{at, text}], messages: [{from: "lucas", text, at}], question?, result?, links?: [{title, url}], finishedAt?}` |

1. Read the job (`db_get jobs/<id>`); set `status: running` and add a log line.
2. Attachments: read each with the claude-artifacts `read_asset` tool (asset id).
3. Do the work as if Lucas typed it in this session:
   - Client websites: follow the client-site-ops runbook (find the repo with `list_repos`, `add_repo` with push access, edit the live HTML, push to main, verify the deploy with curl). Put the live URL in `links`.
   - Email requests: read the thread, do what it asks, and draft the reply as `mail/<threadId>` for Lucas to send from Jarvis. Send email or messages only if the job text explicitly says send.
   - Make automations: build them inactive unless the job says to switch them on.
4. Append short log lines as you go (keep 30 at most).
5. Finish with one of:
   - `done`: `result` in 3-6 spoken-style lines (what changed, where), `links`, `finishedAt`.
   - `needs_input`: one clear `question`. His answer arrives in `messages` and the job is queued again.
   - `failed`: `result` says why and what he can do.
6. Send Lucas a one-line push notification when it finishes or needs him.
