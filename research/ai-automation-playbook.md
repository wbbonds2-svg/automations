# Loopwright Growth Playbook
*How AI automation services win clients, price, market, and stand out, and what Loopwright should do about it. Research date: 1 Dec 2026.*

---

## 1. Method

**Tooling (from a GitHub search):**

| Repo | Stars | What it's for | Verdict |
|---|---|---|---|
| [yt-dlp/yt-dlp](https://github.com/yt-dlp/yt-dlp) | 212k | Search YouTube, get metadata/view counts, download captions | **Best overall.** Used here to rank videos and pull captions |
| [jdepoix/youtube-transcript-api](https://github.com/jdepoix/youtube-transcript-api) | 8.7k | Transcripts in 3 lines of Python, no API key | Best for simple scripts. YouTube blocks it fast from cloud IPs |
| [jimmc414/onefilellm](https://github.com/jimmc414/onefilellm) | 2.0k | Turns YouTube/GitHub/docs into one text file for an LLM | Good for feeding Claude |
| [Dicklesworthstone/bulk_transcribe_youtube_videos_from_playlist](https://github.com/Dicklesworthstone/bulk_transcribe_youtube_videos_from_playlist) | 0.7k | Whisper transcription of whole playlists | Use when captions are missing |
| [zarazhangrui/youtube-digest](https://github.com/zarazhangrui/youtube-digest) | 1.8k | Transcript → AI notes/overviews | Nice UI, needs your own keys |

`research/fetch_transcripts.py` is the script used here. Run it on your own computer to pull every video below.

**Video selection:** I ran 10 YouTube searches through yt-dlp (250 results), removed duplicates and off-topic explainers, and ranked the rest by view count.

**Coverage, stated plainly:**
- I read **6 videos in full** (about 50k words in total): #1, #2, #5, #6, #7 and #10 below.
- YouTube then flagged the research server as a bot, so for the other 14 I had only titles and metadata, which back up the patterns but aren't sources for them.
- Creators sell courses. Statistics they quote (for example "47-hour average lead response") are **their claims, not verified data**.

### The 20 videos

| # | Views | Video | Read in full |
|---|---|---|---|
| 1 | 1.37M | Liam Ottley: How to Build & Sell AI Automations: Ultimate Beginner's Guide (`5TxSqvPbnWw`) | ✅ |
| 2 | 996k | Dan Martell: How to Build a $10M Solo AI Business (`w-XPlC3a2oI`) | ✅ |
| 3 | 598k | Nick Saraev: What I'd Learn Instead of AI Automation in 2027 (`638GQZ9UZ4w`) | – |
| 4 | 526k | Nate Herk: How I Sold These 4 AI Agents for $23,000 (`HNKlFTd1maM`) | – |
| 5 | 426k | Nate Herk: How to Sell AI Workflows (Without Starting an Agency) (`QIsJe-nZ5XE`) | ✅ |
| 6 | 420k | Dan Martell: How to Get SO Many Customers with AI (`5hZCTc_mwOg`) | ✅ |
| 7 | 359k | Connor Cahill: The best Cold Call you've ever seen ($178k/mo AI agency) (`l7eJfXmaCjc`) | ✅ |
| 8 | 490k | Zubair Trabzada: The TRUTH About Selling AI Automations (`XUYvDbAv1IA`) | – |
| 9 | 315k | Jason Wardrop: Sell AI Automation to Local Businesses (`iUNzRKOC25w`) | – |
| 10 | 282k | Nate Herk: I've Built 500 AI Workflows, This is What Businesses Want in 2026 (`Y3PcRp5RFzk`) | ✅ |
| 11 | 285k | Nick Saraev: 5 "BORING" AI Automations To Sell For $1.5K+ Each (`jBF48jNWPJE`) | – |
| 12 | 281k | Liam Ottley: How to Service Your First AI Automation Client ($3000 each) (`XJYbZLPDUhE`) | – |
| 13 | 270k | Liam Ottley: 5 Best AI Automation Agency Services to Sell (`wrmp5onIeV8`) | – |
| 14 | 218k | Dan Martell: These 4 AI Automations Will Make You $1M (`sDZmLFZ8BkM`) | – |
| 15 | 163k | Nate Herk: How to Sign Your First AI Automation Client (`9dA1VB8V8oo`) | – |
| 16 | 123k | Liam Ottley: The BEST Niches for AI Automation Agencies (`iBDCEdbqbdk`) | – |
| 17 | 81k | Nate Herk: How I Sold a $6000 AI Workflow (Live Sales Call) (`NSwl_E0WWKk`) | – |
| 18 | 78k | Adam Erhart: How to Actually Start a PROFITABLE AI Agency in 2026 (`s2KTYJOU7Yw`) | – |
| 19 | 76k | Connor Cahill: I Sold 87 AI Receptionists in 30 Days ($497/mo) (`11kmQUpuUJI`) | – |
| 20 | 68k | Tom Crawshaw: Don't Sell AI Automations Before You Watch THIS (`HMo8ixMd4ts`) | – |
| + | 39k | Nate Herk: How to Price AI Workflows (Without Losing Clients) (`wIcw0T9NhZM`) | – (pricing bonus) |

---

## 2. What actually gets clients

**1. Lead with a dollar leak calculated from *their* numbers, not with "AI".** This is the most consistent technique across every video I read.
- Nate: a dentist spends $5k/mo on ads for 100 leads and closes 12% because the front desk replies hours late. Instant replies take that to 25%, which is 13 more patients with no extra ad spend. *"When you can walk a business owner through that exact math using their data, price objections disappear."*
- Connor's cold-call opener: *"Want the good news or the bad news?"* The bad news: *"I called your roofing company three times yesterday and nobody answered."* Then the math: 3 missed calls/day × 30 days × 30% close × $1,000 ≈ $30k/mo lost.
- Dan: *"When you can describe your customer's pain better than they can, you instantly become the expert."*

**2. Show a working demo built on their business before asking for money.**
- Connor scraped the prospect's website into a voice agent within 2 hours and demoed it live the next morning.
- Nate sends a 2-minute Loom showing before and after. *"Show the destination, not the car. AI is the car."*

**3. Use the right channel for your stage.**
- **Warm network first.** Liam: list everyone you know and message them systematically.
- **Ask for advice, not a sale.** Dan: *"Call to sell, you get advice. Call for advice, you get a sale."* Interview 10 people, then call them back with the offer.
- **Cold calling works if you do the volume.** Connor makes about 100 dials a day and books 3–5 meetings per 2 hours, from memorised first 30 seconds, not a script.
- **Content flywheel for the long term.** Liam: post what you build every week, because content gives you credibility.

**4. Run discovery with diagnostic questions.**
- Nate: *"If 500 new clients showed up tomorrow, what would break first?"* Fix the clog before pouring in more water (ads).
- Nate's screening question: *"What do you think about AI and where it's going?"* Skeptics fight the process. Avoid desperate clients hoping AI saves a sinking ship.

**5. Never just email a proposal.** Dan: always book a call to review it, because that's where you hear objections and get a commitment. Write each proposal from the call transcript using an LLM.

**6. Sell boring, high-ROI workflows.** From Nate's "500 workflows", these are the 5 that pay most:

| Workflow | Fixes | Best buyers |
|---|---|---|
| Speed-to-lead | Slow response to new inquiries | Home services, dental, legal, real estate |
| Document processing (often no AI needed) | Manual data entry | Accounting, insurance, logistics, construction |
| Follow-up/nurture sequences | Warm leads dropped after 1–2 touches | Coaches, consultants, B2B |
| Database reactivation | Dead CRM contacts | Gyms, dental, SaaS, e-com (500+ contacts) |
| Internal reporting/alerts | Hours compiling numbers | Every business with >1 tool |

---

## 3. Pricing: what the creators charge and why

| Model | Evidence | When to use |
|---|---|---|
| **Value-anchored one-off build** | Nate: 5 hrs/wk × $100/hr = $24k/yr, so $2,000 is a no-brainer. Freelancers charge $1–5k per project | First clients |
| **Systems / consulting packages** | Nate: $10k+ once you sell systems instead of tasks. Sometimes the strategy doc is worth more than the build | After 3–5 case studies |
| **Monthly retainer** | Connor's AI receptionist: $497/mo (title of #19) and ~$2k/mo clients. Dan's example: $2,500/mo | Recurring "run it for you" |
| **Performance / risk-free trial** | Connor: free for 30 days, then a small % of the extra revenue, then a retainer | Revenue-side loops where uplift is measurable |
| **One-page offer formula** | Dan: **Problem → Promise → Timeline → Price → Guarantee.** *"We'll clean your database and give you next-step insights in 30 days for $2,500/mo or your money back."* | Every offer |

**Pricing traps the creators warn about:**
- Nate quoted $1,500 fixed before he could scope and lost money on the job. Scope before you price.
- Pricing per task or per token confuses buyers. Bundle outcomes into one flat price.

---

## 4. Marketing and positioning

- **Sell outcomes in money and time.** *"Save 10 hrs/week, cut admin errors, speed up your leads"*, not *"I'll build an n8n workflow."*
- **Niche down to one process or one vertical.** Nate and Dan both use the steakhouse vs. all-you-can-eat buffet comparison: specialists charge more and promise better results.
- **Turn every client into a case study.**
  - Record baseline metrics before go-live (time per task, error rate, volume), measure again after, and publish the before/after.
  - Dan puts a clause in the contract that clients *must tell him when they get a win* (they initial it), then asks permission to share it.
- **Get a quick win after signing.** Dan's rule: celebrate the purchase ("How do you feel?") to kill buyer's remorse, then get them a win as fast as possible.

---

## 5. What makes a service more valuable than competitors'

1. **It keeps running after launch.** Most freelancers build and leave. Nate calls reporting loops "the stickiest automation you can sell," because once a business has one it can't go back.
2. **Meet them where they already work.** Nate's best example: phone orders reformatted into the text format the construction crew already used saved 45 min/day and $12k/mo in scheduling errors, and the crew *"didn't have to change a single habit."*
3. **Reliability over flash.** Use rule-based logic where possible because it's *"rock-solid, basically maintenance-free"*. Use AI only for the judgment steps.
4. **Human in the loop.** Dan: *"Humans in the loop is the competitive advantage… buyers don't want to buy from a bot."* Connor gets past "I don't want a robot answering" by positioning AI as a safety net for missed calls, not a replacement.
5. **Risk reversal.** A guarantee or a free first period makes saying no feel foolish.
6. **Diagnosis before prescription.** Find the real bottleneck instead of selling whatever demo you happen to have.

---

## 6. Applying this to Loopwright

Loopwright's current site already has several winning elements: done-for-you, live in 2 weeks, monitored 24/7, human approval, works in existing tools, first loop free, free audit. **The gaps are the ones the research says matter most:**

| Gap on site today | Fix |
|---|---|
| "Small teams" is generic. No niche | Pick a **beachhead vertical** (recommended: home services or dental/med-spa clinics, where lead value is high and math is easy) |
| Value framed as hours ("~8 hrs/week back") | Frame in **dollars**: "recover $X/mo in missed leads". Add an ROI calculator (leads × close rate × ticket) |
| No price ("we'll share numbers later") | Publish founding tiers (below). Price transparency builds trust |
| No guarantee | Add a 30-day outcome guarantee |
| No proof | First 3–5 clients = discounted case studies with baseline → after metrics |
| CTA is "join waitlist" | Primary CTA becomes **"Book a free Loop Audit"**. Keep the waitlist as secondary |

### Recommended offer (my synthesis; test and adjust)

**Hero line:** *"Every lead answered in 60 seconds, and every old lead re-worked. Done for you, live in 14 days, or month one is free."*

**Entry loops (revenue-side, easy ROI math):** speed-to-lead + missed-call text-back, follow-up sequences, database reactivation.
**Expansion loops (back office):** invoice/document processing, weekly reporting, review responses.

**Pricing (flat monthly, matching the site's "no per-task surprises" promise):**

| Plan | Loops | Setup | Monthly | Founding (−30%) |
|---|---|---|---|---|
| Starter | 1 | $1,500 (waived: first loop free) | $750 | $525 |
| Growth | 3 | $3,000 | $1,800 | $1,260 |
| Scale | 6+ | custom | $3,500+ | $2,450+ |

- **Anchor every quote with value:** for example, *"You're losing ~$18k/mo in slow responses. This costs $750."* Aim for at least a 5–10× ROI on paper.
- **Guarantee:** *"If your loop doesn't save the hours or recover the revenue we agreed on in the audit within 30 days, you don't pay month one."*
- **Later, a performance option** for reactivation: a small fee plus a % of recovered revenue, as in Connor's model.
- **Margin check:** run cost (API, tools, monitoring time) should be ≤25% of the monthly fee.

### Sales process

1. **Prospect.**
   - Warm list of 100 names.
   - **Mystery-shop outreach:** submit each target business's website form or call after hours, time their response, then send a 60-sec Loom: *"I enquired at 6:12pm Tuesday, and nobody replied for 31 hours. Here's what that costs you and what it looks like fixed."* This is Connor's "bad news" opener plus Nate's demo, done at scale.
2. **Loop Audit call (45 min).**
   - Ask "If 500 new customers showed up tomorrow, what breaks first?" and "What do you think about AI?"
   - Collect their numbers: lead volume, close rate, average ticket, hours spent per task.
3. **Demo within 48h** built on their website or data.
4. **Proposal reviewed live**, never just emailed. Generate it from the call transcript with Claude using Dan's 5-part offer format.
5. **Onboard.**
   - Record the baseline and celebrate the signing.
   - Put the "tell us your wins" clause in the contract.
   - Ship the first loop within 14 days.
6. **Run and expand.**
   - Monthly report in **dollars and hours**.
   - Each month, propose the next "clog" to fix.

### Marketing engine

- Weekly content: one real loop breakdown with numbers, on LinkedIn plus a short YouTube video. Liam's content flywheel.
- A vertical landing page, e.g. `/home-services`, with an ROI calculator and that vertical's case studies.
- Make the free audit itself a deliverable: a written plan with the $ value per loop. Nate notes the strategy document often carries the most value.

### 30-day action plan

| Week | Do |
|---|---|
| 1 | Choose the vertical. Rewrite the hero/value copy in dollars. Add pricing + guarantee + "Book audit" CTA. Build one demo loop (speed-to-lead) |
| 2 | Message 100 warm contacts. Mystery-shop 50 local businesses and send Looms |
| 3 | Run 8–10 audits. Close 3 founding clients at a discount in exchange for case studies |
| 4 | Ship loops. Record baselines. Publish the first content piece and a case-study draft |

---

*Sources: the YouTube videos listed in section 1 (watch?v=ID). Quotes are from transcripts of the six ✅ videos. Figures quoted by creators are unverified.*
