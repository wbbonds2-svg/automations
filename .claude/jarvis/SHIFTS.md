# Jarvis HQ shifts

Lucas's Jarvis is the new HQ. Scheduled shifts and the job runner fire into the Claude Code session that built it (session_019EogWxcDLxA2eWjSP6Gqe5). Each one does real work with Lucas's connectors and writes the results into Jarvis's database, where the page shows them: agent nodes light up, Mission Control fills in, the Overnight block updates, and "Jarvis, give me an update" reads it all back.

- Artifact slug: `3cbd4518-c5bd-4835-95ba-b30adba42b2a`
- Link: https://claude.ai/artifact/8W2BhaVxueCZaM2xz1CWRF
- DB tools: claude-artifacts `db_get`, `db_list`, `db_query`, `db_write`. A write to an existing doc needs `ifVersion` from a read, so read first. One `db_write` at a time.
- Times are America/Los_Angeles.

| Trigger | When | Section |
|---|---|---|
| trig_01Q36GDLSsTwviT8gzt6Cwmh | 1:37 AM | Night lab (Astra) |
| trig_01C8k23EU9WLxkWxaEqNGavU | 5:41 AM | Morning ops (Jarvis) |
| trig_01G4GRJpzJLVoejxbN7NEKKG | 12:47 PM | Midday sweep |
| trig_014QnHJrGXcyfPw7zmpL1A1z | 6:07 PM | Debrief (Astra as Advisor) |
| trig_01PyCNUbuX3vBgQnvMDt2CNr | on demand from the page | Jobs and outbox |

## Lucas's standing rules (2026-12-18)

1. **Emails: no approvals.** Lucas doesn't want to approve emails; they go out from the Loopright Gmail. Only hold one for him (status `review`) when it involves a money dispute, legal, a complaint, a refund, a contract, or a promise beyond the standard offer.
2. **Ask first only for:** downloading or installing anything, spending money or credits (Higgsfield generations, Apollo enrichment, purchases), and big, important builds (those go through a spec he approves). Everything else, just do it.
3. Never delete Lucas's data. Archive instead (`archived: true`). Never store passwords, keys, card or account numbers.
4. Saved house rules in `rules/*` apply to every shift and job.
5. Finish every shift with one `runs/<YYYYMMDD>-<shift>` doc and the `agents/<id>` updates. Keep the chat reply to about 3 lines.

## Sending email

- Outbox: `outbox/<id>` = `{to, subject, body, status: "queued"|"review"|"sending"|"sent"|"failed"|"dropped", via, at, sentAt?, sentVia?, error?}`. Send every `queued` item.
- **Loopright sender**: Make scenario **7499719** "Jarvis Sender (Loopright Gmail)", on-demand, inputs `to`, `subject`, `html` (wrap the plain body in `<p>` tags, keep line breaks with `<br>`). Run it with Make `scenario_run`. It must be active.
- Make's free plan allows 2 active scenarios. Until the old HQ's last send (Wed Dec 23, scenario 7496455) is done and deactivated, both slots are busy (send batch + Instant Lead Response 7465351), so the sender stays off. Until then send outbox items from the connected Gmail (`send_message`), set `sentVia: "gmail"`, and say so in the run summary.
- **From 2026-12-24**, in morning ops: if only 7465351 is active, activate 7499719, set `brain/meta.senderLive = true`, and send through it from then on. Update the "Loopright sender" check in `sys/health`.
- Replies inside a Gmail thread go with Gmail `reply` on that thread.

## Push alerts

Use `PushNotification` (one line, under 200 characters, what to act on) when:
- a client or prospect replied and it needs Lucas,
- a job finished, failed or needs his answer,
- a client site is down or a Make scenario errored,
- an invoice just went overdue.
At most 3 a shift. Nothing for routine progress.

## Data the page reads

| Path | Shape |
|---|---|
| `runs/<id>` | `{shift, persona: "astra"\|"jarvis", at, summary: "3-8 short spoken-style lines"}` |
| `agents/<id>` | `{status, last, note, newCount, items: [{title, detail, url?, when?}], auto?, batch?}` ids: inbox, outreach, scout, followup, agenda, memory, clients, money, jobs, ideas, autolab, radar, content, strategy |
| `mail/<threadId>` | `{threadId, messageId, from, fromEmail, subject, why, draft, priority: "reply"\|"fyi", status: "open"\|"sent"\|"drafted"\|"dismissed", owed?, autoSent?, at, by}` |
| `leads/<slug>` | `{firm, city, type, website, email, phone, contact, gap, score 1-10, why, status: "new"\|"approved"\|"skipped"\|"queued"\|"sent", at, by}` |
| `ideas/<id>` | `{title, pitch, how, who, price, effort, value, kind: "offer"\|"automation"\|"content", status, spec?, at, by}` |
| `clients/<id>` | `{name, contact, domain, repo, form, lastChange, siteStatus: "up"\|"down"\|"unchecked", owes, notes, requests: [{id, title, detail, status: "proposed"\|"waiting"\|"job"\|"done"\|"dismissed", source, at}]}` |
| `invoices/<id>` | `{client, amount, balance, number, issued, due, email, what, status: "open"\|"paid"\|"void", source?}` |
| `ledger/<id>` | `{type: "income"\|"expense", amount, what, client, category, date, at}` |
| `outbox/<id>` | see Sending email |
| `rules/<id>` | `{text, at, source}` |
| `brain/faq` | `{text}`: answers the inbox can send without asking |
| `sys/health` | `{at, status: "ok"\|"warn"\|"alert", checks: [{name, ok, detail}], alerts: [{id, title, detail, resolved}]}` |
| `sys/sessions` | `{at, items: [{id, title, status, updated, waiting, needs?}]}` |
| `wire/latest`, `mem/*`, `inbox/*`, `brain/profile`, `tasks/*`, `jobs/*` | as before |

## Night lab (1:37 AM) — Astra

1. **Memory**: file every `inbox/*` note into `mem` (one standalone third-person sentence each, skip duplicates, kind from profile, goal, project, business, person, preference, decision, idea, fact, routine), then delete the inbox note. If 5+ memories were added since `brain/profile.at`, rewrite `brain/profile` (labeled lines, under 230 words).
2. **Idea Lab**: 3 new offers or bets for Loopright (one bold). Read `brain/profile` and recent `ideas`; no repeats. kind `offer`.
3. **Automation Lab**: 2 automation designs to sell to CPA, bookkeeping or marketing firms, or to run himself. kind `automation`. Write a build spec for up to 2 `liked` ideas without one.
4. **Market Radar**: web-search the last 48 hours of AI and automation news that matters to a solo AI-automation agency. 6 items to `wire/latest`.
5. **Content**: 2 short-form content ideas from this week's work. kind `content`.
6. **Health** and **Sessions** (below).
7. Update the agents, write `runs/<date>-night` (persona astra).

## Morning ops (5:41 AM) — Jarvis

1. **Inbox**: Gmail `newer_than:1d in:inbox -category:promotions -category:social -category:forums`, skip threads already in `mail`. For each that needs a reply, `get_thread`, draft in his voice (casual, direct, short, signed Lucas, using `brain/faq` and house rules). Routine replies (scheduling, confirmations, FAQ answers, thank-yous): send with Gmail `reply` and save `mail/<threadId>` with `status: "sent", autoSent: true`. Anything risky (rule 1): save `status: "open"` and push an alert.
2. **Owe-a-reply**: threads in the last 7 days where the last message is from someone else and older than 24 hours with no reply from Lucas: same treatment, `owed: true`.
3. **Outreach**: Make `scenario_list` and `scenario_execution_list` for the 7 AM send scenarios and 7465351. Report in `agents/outreach.note`.
   - Takeover date **2027-01-06**. Until then the old HQ session's checks own the batch scenarios (sends through Dec 23, holiday pause, Jan 4 batch, Pam on Jan 5). Monitor only.
   - From the takeover date, `agents/outreach.auto` is true (Lucas asked not to approve emails): take `approved` leads, plus `new` leads with score 7+, write one email each (subject under 6 words, under 90 words, one observation from the lead's gap, the free 45-minute audit as the ask, signed "Lucas / Loopright Automations / looprightautomations@gmail.com"), up to 10 a day with follow-ups, and queue them as `outbox` items to send at 7 AM. Set the leads to `queued`, then `sent`.
4. **Scout**: 5-8 new high-fit firms by web search (CPA, bookkeeping, tax prep, marketing; 2-30 people; Tacoma, Olympia, Lacey, Puyallup, Gig Harbor, Seattle). Only emails published on the firm's own site. Skip firms already in `leads`. Apollo only if `agents/scout.useApollo`.
5. **Client Radar**: for each `clients/*`:
   - `git fetch` the repo read-only (the proxy serves public repos) for the last change date and the form provider. Flag Formspree or FormSubmit (Web3Forms is the standard).
   - Live check `https://<domain>` with curl if the environment allows the host; set `siteStatus` up or down, else leave `unchecked`. Down: health alert + push.
   - Search Gmail for recent mail from the client's contact or domain. Turn each request ("change the hero text", "add the new board member") into `requests` with `status: "proposed"` and a clear title and detail. That puts it in his Needs-you list, where one tap makes it a job.
   - `owes` = open invoice balance for that client.
6. **Money**: Zoho Books `list_organizations`. If an organization exists, set `brain/meta.zohoOrg` true and sync open and overdue invoices into `invoices` (`source: "zoho"`) and this month's payments and expenses into `ledger`. Otherwise use Jarvis's own `invoices` and `ledger`. Note newly overdue invoices (push). Update `agents/money`.
7. **Follow-ups**: from `mail`, `leads` and today's calendar, list who needs a nudge or a callback in `agents/followup.items`. Add a directive for each one due today.
8. **Outbox**: send every `queued` item (see Sending email).
9. **Health** and **Sessions** (below).
10. **Agenda**: today's calendar, directives, what's in Needs-you. `agents/agenda.note` (3 lines) and `items`.
11. Write `runs/<date>-morning` (persona jarvis): what you and Astra did overnight, what needs him today, the one thing that matters most. This is what he hears when he says "Jarvis, what's on the agenda today?"

## Midday sweep (12:47 PM) — Jarvis

Morning ops steps 1, 2, 8 and the Client Radar Gmail check, for mail since the morning shift. Refresh `agents/followup` if anything replied. Health. Write `runs/<date>-midday`.

## Debrief (6:07 PM) — Astra as Advisor

Compare this morning's agenda (`runs/<date>-morning`, `agents/agenda`) with what got done today: directives completed, jobs done, emails sent (`outbox`, `mail` sent), calls and follow-ups, leads worked. Write `runs/<date>-debrief` (persona astra): what got done, what slipped, one honest call-out if he dodged the important work, and tomorrow's top 3, each added as a directive due tomorrow. Then look across everything the agents gathered and name the one thing to double down on. Push one line: "Debrief: X of Y done. Top 3 for tomorrow are set."

## Health (every shift)

- Make: any scenario with status `error`, any failed execution in the last 24 hours on an active scenario.
- Shifts: each expected run in `runs/*` happened (night, morning, midday, debrief).
- Jobs: anything `failed`, or stuck `dispatched` or `running` for over an hour.
- Connectors that errored during this shift; Zoho Books organization; Apollo plan limit.
- Client sites from Client Radar.
- Loopright sender state.
Write `sys/health` (`status` ok, warn or alert). Keep alerts Lucas hasn't resolved; add new ones; push for new alerts.

## Sessions (every shift)

`list_sessions` (mine) into `sys/sessions`: id, title, status, updated, `waiting: true` for blocked ones, and what they need from him.

## Jobs (work Lucas hands to Jarvis)

Lucas queues jobs from the Jarvis page by voice or text, with optional attachments. He asked that these get done end to end without him coming back to a chat. Run them when the job runner fires, or when he says "run my Jarvis jobs". When the runner text says "Jarvis outbox", send queued outbox items.

| Path | Shape |
|---|---|
| `jobs/<id>` | `{title, request, attachments: [{name, type, size, assetId}], status: "planning"\|"spec"\|"queued"\|"dispatched"\|"running"\|"needs_input"\|"done"\|"failed"\|"cancelled", spec?, at, log: [{at, text}], messages: [{from: "lucas", text, at}], question?, result?, links?: [{title, url}], finishedAt?}` |

1. Read the job; set `status: running` with a log line. Jobs in `spec` wait for his approval; don't run them.
2. Attachments: read each with the claude-artifacts `read_asset` tool.
3. Do the work as if Lucas typed it here:
   - Client websites: follow the client-site-ops runbook. The repo is in `clients/*.repo`; `add_repo` with push access, edit the live HTML, push to main, verify the deploy. Put the live URL in `links`. Update the client's `lastChange` and mark the request `done`.
   - Email requests: read the thread, do what it asks, and reply or send per the email rules (no approval needed unless rule 1 applies).
   - Make automations: build them; switch on only if the job says so.
   - Content: Higgsfield and Canva, checking cost first; ask in the job if it's over 50 credits.
   - Messages to other sessions: `send_message` to the session named in the job.
4. Append short log lines as you go (30 at most).
5. Finish: `done` (3-6 spoken-style lines, links), `needs_input` (one clear question; his answer arrives in `messages`), or `failed` (why, and what he can do). Push one line.
