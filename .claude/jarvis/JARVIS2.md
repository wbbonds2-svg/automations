# Jarvis 2.0: autonomous business operating system

Lucas's brief (Dec 18, 2026): make Jarvis the command center for the automation business: find clients, run outreach,
invent offers, manage clients and money, watch the automations, think ahead. **The design does not change**: same layout,
colors, type, animations, components and personality. New features live inside the existing screens (Mission Control
tabs, cards, buttons, the Voices drawer) and behind voice commands.

## What Jarvis already is (inspected Dec 18)

**Front end:** one installed desktop app (`index.html`, ~380 KB) running inside the Claude desktop app with full access.
- Brain: Claude through `sample` (Sonnet by default, Opus selectable), with web search, images and about 60 tools.
- Connectors through `mcp`: Gmail, Google Calendar, Drive, Docs, Zoho CRM/Books/Desk/Projects, Make, Apollo, Canva, Higgsfield, Zoom, Framer, Zapier, Spotify (search), CoinGecko.
- On the PC, through PowerShell helpers: Spotify Web API (play on any device), LG TV (power, apps), volume, media keys, windows, screenshots + vision, dictation, timers and reminders.
- Voice: on-device recognition (Moonshine), Kokoro British voice on the GPU, ElevenLabs or Fish Audio optional, wake words, tray icon.

**Database** (the artifact's db; this is the persistent store):
`mem` (memories), `brain/profile`, `rules`, `tasks` (directives), `ideas`, `leads`, `outbox`, `mail`, `clients` (+ requests),
`invoices`, `ledger`, `projects`, `jobs`, `meetings`, `runs`, `agents/*`, `sys/health`, `sys/latency`, `turns`, `wire/latest`.

**Back end:** scheduled Claude Code shifts that do the heavy work with real connectors and write to the db (`SHIFTS.md`):
- night lab (1:37 AM)
- morning ops (5:41 AM: inbox, outreach, lead scout, client radar, money, follow-ups)
- midday sweep (12:47 PM)
- business watch (weekdays 8:23, 10:23, 2:23, 4:23)
- debrief (6:07 PM)
- Deep Lab (Sun/Wed)
- job runner (on demand)

Sending goes through the Loopright Gmail (Make; free plan, 2 active scenarios).

**Secrets:** API keys and tokens live only on the PC in `~/.jarvis-voice` (Spotify, ElevenLabs, Fish, LG TV) or in the connectors' own OAuth. Never in the page or the db.

## What each part needs

| Part | Already there | To add |
|---|---|---|
| 1 Lead gen + outreach | **Lead CRM done in Phase 5.** Scout 5–8 leads/day, `leads`, outbox, Make sender, reply watch | 20–30 researched leads/day with industry, contact, opportunity, value, status, last/next contact; dedupe; drafts with approve / edit / reject / schedule; follow-up sequences; unsubscribe + do-not-contact list; bounce tracking; analytics |
| 2 Idea Engine | Night-lab ideas, Ideas tab | **Done in Phase 4:** 3 researched ideas/day with all 11 fields, 6 statuses, dedupe, launch package on approval |
| 3 Business manager | `clients`, `invoices`, `ledger`, `projects`, `tasks` | MRR vs one-time, goals, pipeline value; "how is the business doing" and "what should I focus on" tools that read everything |
| 4 Daily briefings | Morning ops + debrief runs, "give me an update" | The full morning briefing and end-of-day scorecard contents (leads, drafts, follow-ups, ideas, goal progress) |
| 5 Client management | `clients` (sites, requests) | Onboarding profile, processes, opportunities, proposal, project plan, test/monitor, check-in schedule, a client dashboard tab |
| 6 Automation monitoring | `sys/health` (Make errors, sites) | Incident history, Make execution scans, disconnected connections, unusual patterns, cause + suggested fix; never auto-fix production |
| 7 Connectors + voice | Spotify, YouTube/TV apps, Gmail, Calendar, Drive | YouTube video on the TV, Sheets (needs a connector), Notion (connector not connected), smart home (needs a platform, e.g. SmartThings or Home Assistant) |
| 8 Memory | `mem` + profile + nightly consolidation | Structured business memory: decisions, pricing, offers approved/rejected, lessons; fed into every recommendation |
| 9 Proactive | Deep Lab, heads-ups | Pipeline slowdown, bottlenecks, upsells for clients, offer improvements, each with why + action |

## Rules that apply to everything

- **Approval before** sending any message, spending money, deleting data or changing production systems (his rule, Dec 18 evening).
  Drafts and proposals are free to make.
- **Never delete:** archive or set `rejected`. Never fabricate a contact or claim research that wasn't done.
- **Email law (CAN-SPAM):** every cold email carries a real postal address and a working opt-out. Unsubscribes are honored at once and permanently. No contact after a "no".
- **Data:** only public business contact info from the business's own site or permitted APIs (Apollo free tier, web search). Respect site terms and robots.

## Order (each phase tested and shipped before the next)

1. **Phase 4: Idea Engine.** Done Dec 18.
2. **Phase 5: lead CRM and lead generation.** Done Dec 18: Mission Control → Leads (stages, pipeline value, follow-ups due, next-contact dates, notes, do-not-contact list), dedupe by domain/name/email, "Find 10 now", voice tools (get_leads, update_lead, add_lead, find_leads), follow-ups due in Needs you, and the morning shift researches 20–30 a day. Auto-send of email replies is now off by default (opt-in in Needs you).
3. **Phase 6: outreach approval.** Done Dec 18: Mission Control → Outreach. Drafts for approved leads and due follow-ups (3-email sequence, stops on reply or no), approve / approve all / edit / schedule / reject (kept), do-not-contact and "said no" checks, the mailing address and unsubscribe line added on approval (approval blocked until the address is set), daily send cap, stats (sent, reply rate, meetings, bounces, unsubscribes), voice tools (get_outreach, approve_email, reject_email, edit_email, draft_outreach). Sending, bounces and lead updates happen in the shifts (SHIFTS.md → Sending email).
   Also Dec 18: smart hearing (misheard names fixed from what Jarvis knows; "did you mean…?" when unsure) and playlist shuffle.
4. **Phase 7: business manager and briefings.** Done Dec 18: business_status (money one-time vs recurring, profit, owed, MRR from clients' retainers, goals with pace, pipeline, outreach, clients, ideas, today's scorecard), a ranked "what to focus on" list from real data (top of Needs you), goals form and MRR/pipeline/profit in Money, set_goals and set_client_mrr tools, morning briefing ("give me my update") and end-of-day scorecard ("how did today go"), and the debrief shift opens with the scorecard and goal pace.
5. **Phase 5b: client management.** Done Dec 18: the Clients tab adds a client (or "Make client" on a won lead), stage, profile (processes, tools, goals, pains), opportunities with status (Find opportunities), proposal and project-plan drafts, automations, retainer, check-in schedule with "Checked in"; check-ins due join the focus list; tools client_profile, update_client, add_client, client_growth.
6. **Phase 8: integrations.** YouTube video on the TV done Dec 18 ("play MrBeast on YouTube on the TV", tool youtube_on_tv: Claude's web search finds the video, voice/lgtv.ps1 opens it in the TV's YouTube app with contentId; tested against the fake TV, not yet on his real TV). Sheets, Notion and smart home wait on connectors: Google Sheets and Notion aren't connected to Claude for this app, and smart home needs a hub (SmartThings, Home Assistant) he hasn't named.
7. **Phase 9: monitoring and proactive intelligence.** Done Dec 18: incidents/<id> with source, severity, detail, cause and fix, opened by the shifts' health checks and by the page when a connector fails 3 times in an hour; "Explain and suggest a fix" (Claude), Resolved (kept as history), open incidents in Needs you, high ones top the focus list; get_incidents and resolve_incident tools; never fixes production on its own. Proactive items in the focus list: outreach with no replies after 20+ sends, a stalled pipeline, an unpitched client upsell; morning ops writes the same kind of notes to agents/strategy.

## Part 8: business memory (done Dec 18)

Memory kinds now include pricing and lesson. Jarvis saves a memory when he approves, rejects or launches an idea, wins or loses a lead, sets goals, adds a client, sets a retainer, or a client buys or passes on an opportunity; the night lab files the same from the day's work. The business manager, outreach drafts, client proposals and the Idea Engine read these back, so advice follows his real decisions and prices.

## Needed from Lucas

- **A postal address for the email footer** (CAN-SPAM). A PO box or virtual mailbox works.
- **Monthly goals:** revenue, new clients, MRR.
- **Optional connectors in claude.ai** for Parts 7 and 1: Notion, Google Sheets, HubSpot or another CRM, a smart-home hub.

## Questions (2026-12-25) — done
Lucas sent a video: "you're not getting good outcomes from AI because it doesn't ask you enough questions; computers have to learn us." Built:
- `questions/*` with options, a recommended pick, a default if he doesn't answer, and a due date. Cards at the top of Mission Control → Needs you (tap, type, or "Not relevant"); "Answered lately" list.
- Voice: "ask me my questions" / "any questions for me?" / "ask me more" reads them one at a time with the options ("One: …, my pick"); answers by number, by option name, "your pick", or free text; "skip" and "stop". The morning greeting says how many are waiting.
- Chat: the system prompt tells Jarvis and Astra to ask 1-3 multiple-choice questions before guessing, end substantial answers with one learning question, and save decisions that can wait with `ask_lucas`; `answer_question`, `get_questions` tools; open questions and recent answers are in every prompt.
- Every answer is saved as a memory; questionnaire questions also fill `brain/questionnaire`; a mailing-address answer fills the email footer. One unanswered questionnaire question is asked a day.
- Shifts: SHIFTS.md rule 7 and "Questions" section: apply answers at the start of a shift, apply defaults when due, ask up to 3 per shift instead of guessing.
- Test: tests/run38.js.
