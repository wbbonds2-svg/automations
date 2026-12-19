# Cutroom

Drop raw footage, pick a style, describe the edit. You get back a finished
short-form video (Reels/TikTok/Shorts) plus a post caption.

**How it works**

1. **Upload:** clips are probed with ffprobe, 3 small frames per clip are grabbed with ffmpeg, and the file is stored somewhere public (Creatomate has to download it).
2. **Plan:** Claude looks at the frames, durations, the style recipe and your brief. It returns an edit decision list: which clips, which seconds, what order, the on-screen hook, and the caption. The plan is then clamped in code so a bad plan can't break a render.
3. **Render:** the plan and the style become a Creatomate RenderScript: one composition per shot, auto word-by-word captions (Creatomate transcribes the audio), a hook overlay, an optional end card and a music bed. Creatomate renders the MP4.
4. **Revise:** type "faster intro, drop the car clip" on an edit. Claude re-plans from the previous cut plus your notes.

Styles live in `lib/styles.js`. Each one is a recipe for pacing, captions, transitions, music and overlays. Add one there and it shows up in the UI.

## Setup

Needs Node 20+ and ffmpeg (`brew install ffmpeg` / `apt install ffmpeg`).

```bash
cd cutroom
npm install
cp .env.example .env   # then fill it in
npm run check          # tests every key + the bucket before you spend money
npm start              # http://localhost:3000
```

### Keys and accounts

| What | Where | Env var |
|---|---|---|
| Claude (plans the edit) | console.anthropic.com → API keys | `ANTHROPIC_API_KEY` |
| Creatomate (renders) | creatomate.com → Project settings → API key | `CREATOMATE_API_KEY` |
| Storage for clips | Cloudflare R2 bucket (private), or AWS S3 | `STORAGE=s3` + `S3_*` |
| Music (optional) | MP3s you have the rights to, one URL per mood | `MUSIC_UPBEAT`, `MUSIC_CHILL`, ... |

**Storage.** Creatomate downloads each clip from a URL. With `STORAGE=s3` the
bucket stays private: each render gets signed download links that expire after
7 days. With `STORAGE=local` the app serves the files itself, which only works
if it's reachable from the internet (deployed, or behind `ngrok http 3000` with
`PUBLIC_BASE_URL` set to the tunnel URL).

### Cloudflare R2 in 5 steps

1. Cloudflare dashboard → **R2 Object Storage** → **Create bucket** (e.g. `cutroom-media`). Leave public access off.
2. Bucket → **Settings** → **Object lifecycle rules** → delete objects after 30 days, so raw footage doesn't pile up.
3. R2 overview → **API tokens** → **Create API token** → permission **Object Read & Write**, scoped to that bucket.
4. Copy the **Access Key ID**, **Secret Access Key** and the **S3 endpoint** (`https://<ACCOUNT_ID>.r2.cloudflarestorage.com`). The secret is shown once.
5. In `.env`: `STORAGE=s3`, `S3_BUCKET`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_REGION=auto`. Leave `S3_PUBLIC_BASE_URL` empty.

### Test without spending money

- `MOCK_AI=1` skips Claude and uses a simple rule-based plan.
- `DRY_RUN=1` builds the Creatomate script but doesn't send it. Open "Render script" on an edit to inspect it.
- `npm test` runs the plan-cleaning and render-script tests.

## Not built yet

- Posting to Instagram/TikTok. Needs a Meta app with Instagram Graph API (content publishing) approval and a TikTok app with Content Posting API approval. For now: Download MP4 + Copy caption.
- Calendar / scheduling, brand kit UI, logins, billing.
- Clip understanding beyond still frames (shake/blur detection, speech-aware trims).
