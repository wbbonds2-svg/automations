---
name: loopright-os
description: Loopright OS, the sprint command center artifact. Use to sync calls logged in the OS into the Tax Season Sprint sheet, post a brief to the OS, read what was logged, or change the OS page. Triggers on "sync the OS", "what did I log", "update Loopright OS".
---

# Loopright OS

A private artifact that sits on top of the sales sprint: it reads the **Loopright Tax Season Sprint** Google Sheet and Google Calendar live, says what to do right now, queues calls, logs calls, and runs an assistant (typed or spoken) through the page's own Claude access.

- Artifact: `125d27a5-5dad-497c-b446-5e7c9b1ebf8c` (https://claude.ai/artifact/3GXNuzKHDFojtkb62CWBqm)
- Page source: `.claude/skills/loopright-os/os.html` in this repo. Edit it here, then republish with `publish_files` (`as: index.html`, slug above, base_version from `get_artifact`).
- The page never writes to the sheet and never sends email. The sheet stays the source of truth; the OS only adds a call log.

## Data the OS keeps (artifact db)

All three paths are owner/Editor only (`read`/`write: admin`).

| Path | Shape | Written by |
|---|---|---|
| `settings/main` | `{sheetId, name}` | Setup, or `db_write` |
| `calls/{id}` | `{date: "YYYY-MM-DD" local, at: ISO time, firm, channel: Call\|DM\|Walk-in\|Email reply, outcome, next, synced: bool}` | Log button, or the assistant's `log_call` tool |
| `brief/latest` | `{text, at, by}` | "Brief me" in the page, or Claude via `db_write` |

## Sync the call log into the sheet

1. `db_list` slug above, collection `calls`. Keep docs with `synced: false`.
2. For each, add a row to the **Calls & DMs** tab: Date (M/D/YYYY), Firm / person, Channel, What happened (`outcome`), Next step (`next`). Row 2 of that tab is an example; append below the last real row.
3. Only after the rows are in the sheet, `db_write` an `update` with `{synced: true}` per doc (pass each doc's `ifVersion`).
4. If the sheet can't be written from this session, give Lucas the rows as tab-separated text to paste, and leave `synced` false.

## Post a brief to the OS

After a chief-of-staff brief, `db_write` `set` on `brief/latest` with `{text, at: <ISO now>, by: "chief-of-staff"}` (read it first for its version). The OS shows the latest brief in its Ask panel.

## How the page reads the sheet

- Drive `download_file_content` with the .xlsx export, parsed in the page (SheetJS). Falls back to the CSV export (scoreboard only) plus `read_file_content` (first rows only) and says the copy is partial.
- Scoreboard values are matched by the label in column A of the Scoreboard tab, and Prospects columns by header name. Renaming a label or header breaks that field, so update `parseScore`/`parseProspects` if the sheet changes.
- Emails are counted from **Date sent** (column O). A row marked Sent with no date counts as zero, and the OS's Data check flags it.

## Rules

- Never send email or messages from the OS or on its behalf. Drafts only, with Lucas's OK.
- Don't add prospects to the OS db. They live in the sheet.
