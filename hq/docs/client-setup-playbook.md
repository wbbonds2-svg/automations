# Loopwright: Lead Follow-up System — build notes & client setup playbook

This is the record of the first sellable automation built in Make, and the steps to set it up for a
paying client. Start a new Claude session, point it at this file, and say "help me set this up for <client>".

## What is built (demo, in Lucas's Make account — us2.make.com, free plan)

**Google Form "Contact Us"** (looprightautomations@gmail.com), published to "Anyone with the link".
Questions: Name\*, Email\*, Phone, Company, How can we help?\* (paragraph). \* = required.

**Google Sheet "Contact Us (Responses)"**, tab **Form Responses 1** (the data is formatted as a table named "Leads"; both scenarios use the Form Responses 1 tab — don't rename it or the scenarios break).
Columns: Timestamp | Name | Email | Phone | Company | How can we help? | Status | Received At | Follow-up Sent | Follow-up Date

**Make scenario 1: "Instant Lead Response"** (built with Maia, runs every 15 minutes)
1. Google Sheets — Watch New Rows (Leads tab, "new rows only")
2. Google Sheets — Update a Row → Status = New, Received At = now, Follow-up Sent = No
3. Gmail — Send an email to the lead (personal thank-you + booking link
   `https://calendar.app.google/ui4pxzuHVjG7BnZf6`)
4. Gmail — Alert business owner (all lead details to looprightautomations@gmail.com)

**Make scenario 2: "Daily Lead Follow-up"** (built and tested). Runs daily at 12:00 PM Eastern (= 9:00 AM Pacific). Search Rows → filter "Older than 2 days" → Gmail Send Follow-up → Update row. Finds rows with
Status = New, Follow-up Sent = No, Received At older than 2 days → sends a follow-up → sets
Follow-up Sent = Yes and Follow-up Date = today.

Maia prompt used for both parts:
> Build me a lead follow-up system for a small business using Google Forms, Google Sheets and Gmail…
> (Part 1 instant response, Part 2 daily 9 AM follow-up after 2 days; skip leads whose Status isn't "New".)

**Make scenario 3: "Invoice Reminders"** (demo, built and tested, kept switched off).
Google Sheet "Invoices" (first tab): Client Name | Client Email | Invoice Number | Amount | Due Date (YYYY-MM-DD) | Status | Reminder 1 Sent | Reminder 2 Sent | Reminder 3 Sent.
Daily 12:00 PM Eastern: Search Rows (Status = Unpaid) → Router: Reminder 1 (due within 3 days), Reminder 2 (due today), Reminder 3 (7+ days overdue, firmer) → Gmail email → write today's date in the matching Reminder column, so no reminder is sent twice. Paid invoices are never emailed.
Test data uses looprightautomations+a/+b/+c/+d@gmail.com. Pitch to accountants and bookkeepers: "Get paid faster without chasing clients."
Free plan allows 2 active scenarios: switch on only what a client actually uses.

**Make scenario 4: "Monthly Results Report"** (id 7350614; built by Claude via the Make connector, switched off, not yet test-run).
Monthly on the 1st at 12:00 PM Eastern: reads all rows in Form Responses 1 → keeps rows with Received At in the last 30 days (Array aggregator)
→ emails a results table (leads received, instant replies, follow-ups sent, Contacted, Booked, still New) to looprightautomations@gmail.com.
For a client: change the recipient to the client owner. Note: if there were zero leads in the period, no email is sent.

## Survival rules (why automations keep running for years)
Every client automation must have all of these before it counts as "done":
1. **A named owner gets failure alerts**: Lucas AND one named person at the client (never a shared inbox).
   Every scenario gets an error-handler route that emails both, and appears in the daily health check.
2. **Edge cases collected before building**: use the audit questions below. If the client can't describe
   how the task goes wrong, it's too early to automate it.
3. **Start with a high-frequency task** (runs many times a day), so a break gets noticed within hours.
   Lead response is the default first build; monthly reports are never a first build.
4. **Human approval for the first month.** Track how often the client approves without changing anything;
   once that passes 95%, remove approval for that task type only.
5. **No building during a system change.** If the client is switching CRM, email or accounting software
   in the next 60 days, wait or build after the switch.
6. **Report visible results, not "hours saved"**: monthly results email (leads answered, average reply time,
   follow-ups sent, invoices collected in $).

## Audit call questions (edge cases & readiness)
- Walk me through the last 5 times this task happened. What was different each time?
- How does it go wrong today? What's the weirdest case you've had?
- Who does it now, and who should get an alert if the automation breaks? (name + email/phone)
- What should never be sent automatically?
- Are you changing any software (CRM, email, accounting, website) in the next 2 months?
- How many times a day/week does this happen? What does one lost lead or late invoice cost you?

## What we sell
"You'll never lose a lead again": every inquiry gets an instant reply from the business's own email,
the owner is alerted immediately, and anyone not answered gets an automatic follow-up after 2 days.

Pricing (owner-approved): $750 setup per automation (first one FREE for founding clients),
$300/month per automation or $750/month for up to 3, founding clients 30% off monthly for life.
No long-term contract.

## Demo call script (short)
1. Ask: How many inquiries do you get a month? How fast do you usually reply? What's a client worth per year?
2. Have the owner fill in the demo form on their phone during the call → they receive the reply email
   within ~15 minutes (free plan polling) → show the row in the sheet with Status = New.
3. Money math: "If faster replies win one extra client a month at $1,500, this pays for itself 5x."
4. Offer: first automation free (founding), then $300/month. Book the setup call.

## Client setup checklist (≈1 hour, on a call / in person)
Before the call
- [ ] Upgrade Make if needed (free plan limits: 2 active scenarios, 15-min minimum interval, 1,000 ops/month).
- [ ] Get from the client: business name, the email address replies should come from, booking link
      (or create a Google Calendar appointment schedule / Calendly), alert email, reply tone.
- [ ] Decide the lead source: (a) our Google Form embedded/linked on their site, or (b) their existing
      website form (Wix/Squarespace/WordPress → webhook or form-notification email), or (c) their inbox.

On the call
- [ ] In Make: clone "Instant Lead Response" (scenario menu → Clone) and rename "<Client> – Lead Response".
- [ ] Create a copy of the form + sheet for the client (or use their own), keep the exact column names.
- [ ] Client signs in to connect THEIR Google account (Sheets + Gmail). Never ask for passwords.
- [ ] Edit the lead email wording, sender name, booking link and owner alert address.
- [ ] Test: submit a form entry → Run once → check reply email, owner alert, Status = New.
- [ ] Switch the scenario ON. Clone + configure the daily follow-up scenario the same way.
- [ ] Record the client in the HQ (Business Intel → Pipeline → status "won"; record revenue when paid).

Known quirks
- Google Forms must be **published** before it accepts responses.
- Add the 4 extra column headers (Status, Received At, Follow-up Sent, Follow-up Date) right after the form columns before building.
- To test the follow-up without waiting, set a test row's Received At to 3 days ago in the same format, then Run once. A second run must send nothing.
- The owner changes Status from "New" to "Contacted"/"Booked" once they've spoken to a lead, so the follow-up skips them.
- Personal @gmail.com accounts may require a custom Google OAuth client in Make for Gmail. Lucas has a
  Google Cloud project ("Loopright HQ") that can host it.
- Make API tokens need a paid plan; until then, the HQ's Builder agent writes build plans and blueprints
  that are imported by hand.
