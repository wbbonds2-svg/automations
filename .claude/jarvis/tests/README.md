# Jarvis browser tests

Headless Chromium runs the real page against a fake desktop app (files, curl, PowerShell),
a fake Claude and a fake Spotify. The voice models are real: they load from `../_test/disk`
(15 MB parts, git-ignored; `../voice/fetch-models.sh` downloads them again).

    python3 srv.py &          # page on :8765 with the app's CSP, fake jsDelivr on :8766
    node run13.js             # instant replies + streamed speech
    node run14.js             # merged requests, instant answers, a timer that rings
    node run11.js             # Spotify sign-in, device alias, 404 → transfer → retry
    node run9e.js             # wake word from real speech (audio/fakemic.wav), early transcripts
    node run15.js             # ElevenLabs streaming and the out-of-credits fallback
    node gpu2.js              # GPU voice (WebGPU through SwiftShader: checks it works, not speed)
    node intent_test.js       # instant-command parsing
    node spot_test.js         # Spotify matching
    node run26.js             # lead CRM: dedupe, do-not-contact, stages, dates, the Leads tab, lead search
    node run27.js             # smart hearing: misheard playlist names fixed, "did you mean…?" with yes/no, shuffle a playlist
    node run28.js             # outreach approval: drafts, do-not-contact, address required, approve/schedule/edit/reject, stats
    node run29.js             # business manager: money, MRR, goals and pace, focus list, Money tab goals
    node run30.js             # client management: lead to client, profile, opportunities, proposal, check-ins
    node run31.js             # monitoring: incidents, connector failures, explain and fix, resolve, focus
    node run32.js             # goals questionnaire: typed answers, voice interview (split answers, skip, stop), save to the brain
    node run33.js             # brain cleanup: merges duplicates, archives superseded, no empty version bumps
    node run34.js             # Money and Clients particles: revenue list, pending, client tabs
    node news_test.js         # which questions are news, and the Google News / Reddit / Hacker News feed backup
    node run35.js             # news when web search fails, Reddit, learn a skill from YouTube and guides
    node run36.js             # Growth agent: sales and marketing plans, this week's actions to directives
    node run37.js             # web search through Brave when Claude's search is refused: plans, search, skills, leads (only real results kept)
    node run38.js             # questions: ask_lucas, cards with a pick and a default, tap/type/voice answers, memories, daily questionnaire question
