import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import fs from 'node:fs/promises';
import path from 'node:path';
import { probe, extractFrames } from './lib/media.js';
import { put, urlFor, LOCAL_MEDIA_DIR, storageWarning } from './lib/storage.js';
import { planEdit } from './lib/planner.js';
import { buildRenderScript } from './lib/renderscript.js';
import { startRender, waitForRender } from './lib/creatomate.js';
import { publicStyles, STYLES, ASPECTS } from './lib/styles.js';
import { createProject, getProject, listProjects, newId, save } from './lib/store.js';

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(express.static('public'));
app.use('/media', express.static(LOCAL_MEDIA_DIR));

const TMP = path.resolve('uploads/tmp');
await fs.mkdir(TMP, { recursive: true });
const upload = multer({
  dest: TMP,
  limits: { fileSize: 10 * 1024 ** 3 },
  fileFilter: (_req, file, cb) => cb(null, file.mimetype.startsWith('video/')),
});

const brand = () => ({
  font: process.env.BRAND_FONT || 'Montserrat',
  accent: process.env.BRAND_ACCENT || '#C6F24E',
  music: {
    upbeat: process.env.MUSIC_UPBEAT,
    chill: process.env.MUSIC_CHILL,
    cinematic: process.env.MUSIC_CINEMATIC,
    emotional: process.env.MUSIC_EMOTIONAL,
  },
});

// What the browser sees: no local file paths.
const publicClip = ({ frames, localFile, storageKey, url, ...c }) => ({ ...c, thumb: `/api/clips/${c.projectId}/${c.id}/thumb` });
const publicProject = (p) => ({ ...p, clips: p.clips.map(publicClip), edits: p.edits.map(({ renderScript, ...e }) => e) });

app.get('/api/config', (_req, res) => res.json({
  styles: publicStyles(),
  aspects: Object.keys(ASPECTS),
  warnings: [
    storageWarning(),
    !process.env.ANTHROPIC_API_KEY && process.env.MOCK_AI !== '1' ? 'ANTHROPIC_API_KEY is not set (or set MOCK_AI=1 to test without Claude).' : null,
    !process.env.CREATOMATE_API_KEY && process.env.DRY_RUN !== '1' ? 'CREATOMATE_API_KEY is not set (or set DRY_RUN=1 to test without rendering).' : null,
  ].filter(Boolean),
  mode: { mockAi: process.env.MOCK_AI === '1', dryRun: process.env.DRY_RUN === '1' },
}));

app.get('/api/projects', (_req, res) => res.json(listProjects().map(publicProject)));
app.post('/api/projects', (req, res) => res.json(publicProject(createProject(req.body?.name))));
app.get('/api/projects/:id', (req, res) => {
  const p = getProject(req.params.id);
  p ? res.json(publicProject(p)) : res.status(404).json({ error: 'Project not found' });
});

// Upload one or more clips: probe, grab frames, push to public storage.
app.post('/api/projects/:id/clips', upload.array('clips', 60), async (req, res) => {
  const p = getProject(req.params.id);
  if (!p) return res.status(404).json({ error: 'Project not found' });
  if (!req.files?.length) return res.status(400).json({ error: 'No video files received' });
  const added = [];
  const errors = [];
  for (const f of req.files) {
    try {
      const meta = await probe(f.path);
      const id = newId('clip');
      const ext = (path.extname(f.originalname) || '.mp4').toLowerCase();
      const frames = await extractFrames(f.path, meta.duration, path.resolve('data/frames', id));
      const { key: storageKey, url } = await put(f.path, `${p.id}/${id}${ext}`);
      const clip = { id, projectId: p.id, originalName: f.originalname, ...meta, storageKey, url, frames, addedAt: new Date().toISOString() };
      p.clips.push(clip);
      added.push(publicClip(clip));
    } catch (e) {
      errors.push({ file: f.originalname, error: e.message });
    } finally {
      await fs.rm(f.path, { force: true });
    }
  }
  await save();
  res.json({ added, errors });
});

app.delete('/api/projects/:id/clips/:clipId', async (req, res) => {
  const p = getProject(req.params.id);
  if (!p) return res.status(404).json({ error: 'Project not found' });
  p.clips = p.clips.filter((c) => c.id !== req.params.clipId);
  await save();
  res.json({ ok: true });
});

app.get('/api/clips/:projectId/:clipId/thumb', (req, res) => {
  const clip = getProject(req.params.projectId)?.clips.find((c) => c.id === req.params.clipId);
  clip?.frames?.[0] ? res.sendFile(clip.frames[0].file) : res.status(404).end();
});

// Start an edit (or a revision of one). Runs in the background; poll the project.
app.post('/api/projects/:id/edits', async (req, res) => {
  const p = getProject(req.params.id);
  if (!p) return res.status(404).json({ error: 'Project not found' });
  const { style = 'vlog', brief = '', length = 30, aspect = '9:16', clipIds, reviseOf, feedback } = req.body || {};
  if (!STYLES[style]) return res.status(400).json({ error: `Unknown style "${style}"` });
  const clips = clipIds?.length ? p.clips.filter((c) => clipIds.includes(c.id)) : p.clips;
  if (!clips.length) return res.status(400).json({ error: 'Upload at least one clip first' });
  const parent = reviseOf ? p.edits.find((e) => e.id === reviseOf) : null;
  if (reviseOf && !parent) return res.status(404).json({ error: 'Edit to revise not found' });

  const edit = {
    id: newId('edit'), style, brief, length: Number(length) || 30, aspect,
    clipIds: clips.map((c) => c.id), reviseOf: parent?.id || null, feedback: feedback || null,
    status: 'planning', createdAt: new Date().toISOString(),
  };
  p.edits.unshift(edit);
  await save();
  res.json(edit);
  runEdit(edit, clips, parent).catch(() => {});
});

async function runEdit(edit, clips, parent) {
  const set = async (patch) => { Object.assign(edit, patch); await save(); };
  try {
    const plan = await planEdit({
      clips, styleId: edit.style, brief: edit.brief, targetSeconds: edit.length,
      previous: parent?.plan ? { segments: parent.plan.segments, hook_text: parent.plan.hook_text, post_caption: parent.plan.post_caption } : null,
      feedback: edit.feedback,
    });
    // Fresh download links per render (signed links for a private bucket).
    const sourced = await Promise.all(clips.map(async (c) => ({ ...c, url: await urlFor(c) })));
    const renderScript = buildRenderScript({ plan, styleId: edit.style, clips: sourced, aspect: edit.aspect, brand: brand() });
    await set({ plan, renderScript, status: 'rendering' });
    if (process.env.DRY_RUN === '1') return set({ status: 'dry_run' });
    const render = await startRender(renderScript);
    await set({ renderId: render.id, renderStatus: render.status });
    const done = await waitForRender(render.id, { onStatus: (s) => set({ renderStatus: s }) });
    await set({ status: 'done', url: done.url, snapshotUrl: done.snapshot_url || null, finishedAt: new Date().toISOString() });
  } catch (e) {
    console.error(`[edit ${edit.id}]`, e);
    await set({ status: 'failed', error: e.message });
  }
}

// Debug: see exactly what was (or would be) sent to Creatomate.
app.get('/api/projects/:id/edits/:editId/renderscript', (req, res) => {
  const e = getProject(req.params.id)?.edits.find((x) => x.id === req.params.editId);
  e?.renderScript ? res.json(e.renderScript) : res.status(404).json({ error: 'Not found' });
});

// Edits interrupted by a restart: resume polling if Creatomate already has the
// render, otherwise mark them failed so the UI doesn't spin forever.
for (const p of listProjects()) {
  for (const e of p.edits) {
    if (e.status === 'rendering' && e.renderId) {
      waitForRender(e.renderId, { onStatus: (s) => { e.renderStatus = s; save(); } })
        .then((r) => { Object.assign(e, { status: 'done', url: r.url }); save(); })
        .catch((err) => { Object.assign(e, { status: 'failed', error: err.message }); save(); });
    } else if (e.status === 'planning' || e.status === 'rendering') {
      Object.assign(e, { status: 'failed', error: 'Interrupted by a server restart. Try again.' });
    }
  }
}
save();

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => {
  console.log(`Cutroom running at http://localhost:${port}`);
  const w = storageWarning();
  if (w) console.warn(`⚠ ${w}`);
});
