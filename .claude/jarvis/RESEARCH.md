# Jarvis: research and build backlog

Lucas wants Jarvis to answer by voice within about a second and to feel like a real assistant, not a chatbot.
This file is the backlog the all-day build sprint works from (Dec 18, 2026). Tick items as they ship.

## What the best Jarvis builds do (sources)

- **A fast "System-1" router.** Simple requests are run directly in milliseconds; only the rest go to the LLM.
  [Nilanjan112233/jarvis-offline-voice-assistant](https://github.com/Nilanjan112233/jarvis-offline-voice-assistant) (6–55 ms router, 53 tools).
- **PC control as a tool table**: apps, volume, media, timers, Windows settings; a tray icon whose colour shows
  the state, with pause listening and start with Windows; routines announced out loud.
  [Theycallmeinsane/jarvis](https://github.com/Theycallmeinsane/jarvis), [ndunl075/Jarvis](https://github.com/ndunl075/Jarvis),
  [noahrohlinger40-commits/Jarvis](https://github.com/noahrohlinger40-commits/Jarvis) (reminders, 67 desktop tools).
- **Screen vision and a "Good morning" briefing** (weather, unread mail, to-dos, news in one short summary).
  [razwanabdullah/jarvis](https://github.com/razwanabdullah/jarvis), [theadhidevsuneesh-prog/Jarvis](https://github.com/theadhidevsuneesh-prog/Jarvis).
- **Wake by voice or double clap.** [SACHITH-KAVISHKA/jarvis](https://github.com/SACHITH-KAVISHKA/jarvis).
- **YouTube builds (2026)** converge on voice in/out, memory, and PC or app control, often with ElevenLabs or Fish Audio:
  [JARVIS 4.0](https://www.youtube.com/watch?v=SEyqYWQbGxc), [Jarvis with Claude Code](https://www.youtube.com/watch?v=Co3qXUDOylM),
  [Claude Code + LiveKit](https://www.youtube.com/watch?v=8FEo2RqOSCI), [Claude Code + Fish Audio](https://www.youtube.com/watch?v=kpBMntwPOL8).
- **Turn-taking matters more than accuracy.** Fixed silence thresholds feel slow or rude; semantic end-of-turn helps;
  gate the mic while the assistant talks or it hears itself; cancel speech and the LLM at once on an interruption.
  Hacker News: [sub-500 ms voice agent](https://news.ycombinator.com/item?id=47224295), [voice agent from scratch](https://news.ycombinator.com/item?id=46946705),
  [ex-Alexa engineer](https://news.ycombinator.com/item?id=47226535), [noise and turn-taking](https://news.ycombinator.com/item?id=43467988).
  Vendors: [Mistral "eager end"](https://docs.mistral.ai/studio/audio/concepts/turns), [AssemblyAI turn detection](https://assemblyai.com/docs/streaming/turn-detection),
  [LiveKit](https://docs.livekit.io/agents/build/turn-detection/configuration/), [Hugging Face latency playbook](https://huggingface.co/blog/dvalle08/voice-agent-latency-playbook).
- **Fillers make waits feel shorter, and contextual ones beat generic ones.** [Study](https://arxiv.org/abs/2507.22352v1),
  [Agora "talking while waiting"](https://docs.agora.io/en/ai/build/shape-the-conversation/filler-words),
  [5 tricks to hide latency](https://dev.to/kenimo49/your-voice-agent-is-slow-here-are-5-tricks-to-hide-it-3pcb).
- **LG webOS TVs** wake over the network (Wake-on-LAN) and launch apps over a local WebSocket after a one-time pairing
  prompt on the TV. [Home Assistant](https://www.home-assistant.io/integrations/webostv), [openHAB](https://www.openhab.org/addons/bindings/lgwebos/).
- Reddit could not be searched: it blocks the search tool. Most Reddit Jarvis threads link to the GitHub repos above.

## Shipped (morning, Dec 18)

- [x] Speech streams sentence by sentence (on-device voice and ElevenLabs); first clause goes out early
- [x] Instant replies: "Yes, boss?", "On it.", a filler only when an answer is slow
- [x] Early transcription at a 0.4 s pause; turn ends at 0.8 s when the sentence is finished; split requests merged
- [x] System-1 router: time, date, timers, open apps and sites, Spotify play/pause/skip without Claude
- [x] Screen vision, open apps and sites, timers as tools; orb follows the real voice
- [x] GPU voice path tested end to end

## Backlog (in order)

- [x] Spotify by voice, instantly: volume ("turn it up", "volume 40"), "what's playing", "add X to the queue", shuffle and repeat
- [x] Reminders at a time: "remind me at 3 to call Pam", "remind me in 20 minutes to…" (rings and speaks, survives reloads)
- [x] Contextual fillers: "Checking your inbox.", "Pulling up your calendar.", "Looking that up." instead of a generic one
- [x] PC control: system volume and mute, media keys, lock the PC, "how's my computer doing" (CPU, memory, battery, disk)
- [x] "Stop listening" / "start listening" by voice, and the hotkey brings him back
- [x] Morning greeting on the first open of the day (weather, first meeting, what needs Lucas), with an on/off switch
- [x] LG TV power-on: Wake-on-LAN plus launching Spotify on the TV, with a one-time setup (pairing prompt on the TV)
- [x] Tray icon whose colour shows the state, with Pause listening and Show Jarvis
- [x] Double-clap to wake (off by default)

## Backlog, round 2

- [x] Spoken heads-ups while the app is open: "Sir, Pam just replied", a job finished or needs an answer (daytime only, with a switch)
- [x] "Say that again", "slower", "faster" by voice (speed remembered per persona)
- [x] Wake word: catch common mishearings of "Jarvis" and "Astra" without false wakes
- [ ] Leaner prompt for voice turns so the first words come sooner (measure before and after). Not done: Claude's time to first word can only be measured inside the app on Lucas's PC, and trimming blind could make answers worse for a few hundred ms. Most of the delay was speech, which is fixed.
- [x] Routines: "good night", "I'm heading out", "I'm home"; instant agenda from the calendar
- [x] "Copy that" (last answer to the clipboard), "show the desktop", "take a screenshot" (Pictures\Jarvis), "search YouTube for…", "google…"
- [x] Conversation mode: "let's talk" → no name needed between turns until "that's all" (5 minutes idle closes it)
- [x] Sharper ears on the graphics card (shipped Dec 18 afternoon after Lucas reported mishearings and OK'd the download: Whisper small.en, 590 MB, auto-test then switch; was ~410 MB estimate): on public benchmarks about 10-15% fewer word errors than Moonshine base. Offer as an opt-in once Lucas says how recognition is going with the new build.
- [x] "What can you do?": a short spoken answer and the full command list on screen
- [x] PC helper warmed up at launch so the first "turn it up" is instant too

## Next ideas (not started)

- [x] "Jarvis, type: …" puts the words into the app in front (paste, clipboard restored), and "start dictation" … "stop dictation" types everything said in between
- [x] Window control: "close this window", "maximize/minimize it", "snap it left/right", "move this to the other screen" (Jarvis steps aside first so it never closes him)
- [x] Routines Lucas defines himself: "when I say movie time, turn on the TV, open Netflix, volume 20" (Claude saves them; instant steps run instantly, the rest go to Claude as one request)
- [x] Morning greeting also when Jarvis stayed open overnight: on the first click, key or focus after 5 AM (never to an empty room), and it waits if he's mid-command

## Round 3

- [x] Speed meter: every spoken reply records turn end → words heard → Claude's first words → first audio; Voices shows the averages and the last 30 are saved to sys/latency. This is what the "leaner prompt" and "sharper ears" decisions wait on: real numbers from Lucas's PC.
- [x] Instant-reply clips can never delay an answer: a clip that reaches the voice engine while anything needs saying steps aside without generating.
- Measured here (slow container CPU, no GPU): Kokoro needs ~4 s per second of audio, so a 2 s sentence takes ~9 s. Nothing in the pipeline adds delay on top. A normal PC is several times faster, the GPU path faster still.
- [ ] After Lucas has used the new build: read `sys/latency` (db_get on the Jarvis artifact). If Claude's part averages over 1.5 s, trim the voice prompt for voice turns and compare the next 10 replies. If the voice part is over 1 s and Jarvis runs on the processor, look at the GPU voice result in Voices (meta.nvGpu) or suggest ElevenLabs.
- [x] If he says Jarvis still mishears, offer the Whisper "sharper ears" option (graphics card, ~410 MB, his OK first).
- [x] Afternoon review fixes: "pause/next" go to Spotify only when it's playing (otherwise the PC's media keys, so YouTube pauses); reminders over ~25 days out no longer fire early; "Jarvis, stop" ends dictation instead of being typed; the TV only wakes when the TV was asked for.

## Round 4 (from Lucas's report, Dec 18 afternoon)

- [x] Sonnet by default for every answer (Haiku invented facts); Opus selectable in Voices
- [x] Siri-style wake chime; spoken "Yes, boss?" muted the mic and cut off questions
- [x] Voice prompt: answer what was meant despite mishearings; never claim an action without a tool result
- [x] Spotify 403 was always reported as "Premium only": now retries on the device and gives Spotify's reason
- [x] Fish Audio as a voice option (Lucas said yes): key and voice IDs on his PC, streams, cached instant replies, falls back on 402
- [ ] Check `sys/latency` and `brain/meta.earsGpu`/`earsGpuWhy` after he uses this build
