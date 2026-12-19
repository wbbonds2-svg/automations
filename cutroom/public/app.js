const $ = (s) => document.querySelector(s);
const api = async (url, opts = {}) => {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opts });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
};
// Build DOM without innerHTML so file names / AI text can't inject markup.
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k instanceof Node ? k : String(k));
  return el;
}
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const STATUS = { planning: 'Planning the cut…', rendering: 'Rendering…', done: 'Ready', failed: 'Failed', dry_run: 'Dry run (not rendered)' };

const state = { config: null, projectId: localStorage.getItem('cutroom.project'), project: null, style: 'vlog', length: 30, aspect: '9:16', tab: 'create' };

// ── boot ──────────────────────────────────────────────────
state.config = await api('/api/config');
$('#warnings').replaceChildren(...state.config.warnings.map((w) => h('div', { class: 'warn' }, w)));
let projects = await api('/api/projects');
if (!projects.length) projects = [await api('/api/projects', { method: 'POST', body: JSON.stringify({ name: 'My first project' }) })];
if (!projects.find((p) => p.id === state.projectId)) state.projectId = projects[0].id;
renderProjectPicker(projects);
renderStyles(); renderSeg();
await loadProject();
setInterval(() => { if (state.project?.edits.some((e) => ['planning', 'rendering'].includes(e.status))) loadProject(); }, 4000);

// ── projects ──────────────────────────────────────────────
function renderProjectPicker(list) {
  $('#project').replaceChildren(...list.map((p) => h('option', { value: p.id, selected: p.id === state.projectId }, p.name)));
}
$('#project').addEventListener('change', async (e) => { state.projectId = e.target.value; await loadProject(); });
$('#new-project').addEventListener('click', async () => {
  const name = prompt('Project name (e.g. "LA weekend")');
  if (!name) return;
  const p = await api('/api/projects', { method: 'POST', body: JSON.stringify({ name }) });
  state.projectId = p.id;
  renderProjectPicker(await api('/api/projects'));
  await loadProject();
});
async function loadProject() {
  localStorage.setItem('cutroom.project', state.projectId);
  state.project = await api(`/api/projects/${state.projectId}`);
  renderClips(); renderEdits();
}

// ── tabs ──────────────────────────────────────────────────
document.querySelectorAll('.nav').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
function showTab(tab) {
  state.tab = tab;
  document.querySelectorAll('.nav').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  $('#tab-create').hidden = tab !== 'create';
  $('#tab-edits').hidden = tab !== 'edits';
}

// ── upload ────────────────────────────────────────────────
const drop = $('#drop');
['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', (e) => uploadFiles([...e.dataTransfer.files]));
$('#file').addEventListener('change', (e) => { uploadFiles([...e.target.files]); e.target.value = ''; });

function uploadFiles(files) {
  files = files.filter((f) => f.type.startsWith('video/') || /\.(mp4|mov|m4v|hevc|webm)$/i.test(f.name));
  if (!files.length) return;
  const form = new FormData();
  files.forEach((f) => form.append('clips', f));
  const status = $('#upload-status');
  const xhr = new XMLHttpRequest();
  xhr.open('POST', `/api/projects/${state.projectId}/clips`);
  xhr.upload.onprogress = (e) => { if (e.lengthComputable) status.textContent = `Uploading ${files.length} clip(s)… ${Math.round((e.loaded / e.total) * 100)}%`; };
  xhr.upload.onload = () => { status.textContent = 'Processing (reading clips, grabbing frames)…'; };
  xhr.onload = async () => {
    const res = JSON.parse(xhr.responseText || '{}');
    status.textContent = xhr.status >= 400 ? (res.error || 'Upload failed')
      : `Added ${res.added.length} clip(s)${res.errors.length ? `. Skipped: ${res.errors.map((e) => `${e.file} (${e.error})`).join(', ')}` : ''}`;
    await loadProject();
  };
  xhr.onerror = () => { status.textContent = 'Upload failed: network error'; };
  xhr.send(form);
}

function renderClips() {
  const clips = state.project.clips;
  $('#clips').replaceChildren(...(clips.length ? clips.map((c) => h('div', { class: 'clip' },
    h('img', { src: c.thumb, alt: '' }),
    h('div', { class: 'meta' }, h('span', { title: c.originalName }, c.originalName), h('span', {}, fmt(c.duration))),
    h('button', { class: 'x', 'aria-label': `Remove ${c.originalName}`, onclick: async () => {
      await api(`/api/projects/${state.projectId}/clips/${c.id}`, { method: 'DELETE' }); loadProject();
    } }, '×'),
  )) : [h('div', { class: 'muted' }, 'No clips yet.')]));
}

// ── options ───────────────────────────────────────────────
function renderStyles() {
  $('#styles').replaceChildren(...state.config.styles.map((s) => h('button', {
    class: 'style', 'aria-pressed': String(s.id === state.style),
    onclick: () => { state.style = s.id; renderStyles(); },
  }, h('b', {}, s.name), h('span', {}, s.description))));
}
function renderSeg() {
  $('#lengths').replaceChildren(...[15, 30, 60, 90].map((l) => h('button', { 'aria-pressed': String(l === state.length), onclick: () => { state.length = l; renderSeg(); } }, `${l}s`)));
  $('#aspects').replaceChildren(...state.config.aspects.map((a) => h('button', { 'aria-pressed': String(a === state.aspect), onclick: () => { state.aspect = a; renderSeg(); } }, a)));
}

$('#generate').addEventListener('click', async () => {
  const btn = $('#generate');
  btn.disabled = true; $('#gen-msg').textContent = '';
  try {
    await api(`/api/projects/${state.projectId}/edits`, { method: 'POST', body: JSON.stringify({
      style: state.style, brief: $('#brief-text').value, length: state.length, aspect: state.aspect,
    }) });
    await loadProject();
    showTab('edits');
  } catch (e) { $('#gen-msg').textContent = e.message; }
  btn.disabled = false;
});

// ── edits ─────────────────────────────────────────────────
function renderEdits() {
  const edits = state.project.edits;
  $('#edit-count').textContent = edits.length ? `(${edits.length})` : '';
  if (!edits.length) return $('#edit-list').replaceChildren(h('p', { class: 'muted' }, 'No edits yet. Upload clips and hit Generate.'));
  const styleName = (id) => state.config.styles.find((s) => s.id === id)?.name || id;
  $('#edit-list').replaceChildren(...edits.map((e) => {
    const p = e.plan;
    const busy = e.status === 'planning' || e.status === 'rendering';
    const player = e.url
      ? h('video', { src: e.url, controls: true, playsinline: true, preload: 'metadata' })
      : h('div', { class: 'ph' }, busy ? h('div', { class: 'spin', 'aria-hidden': 'true' }) : null,
          e.status === 'rendering' && e.renderStatus ? `Creatomate: ${e.renderStatus}` : STATUS[e.status]);
    const caption = p ? `${p.post_caption}${p.hashtags?.length ? `\n\n${p.hashtags.map((t) => `#${t}`).join(' ')}` : ''}` : '';
    let reviseInput;
    return h('article', { class: 'card edit' },
      h('div', { class: 'player' }, player),
      h('div', { class: 'info' },
        h('div', {}, h('span', { class: `badge ${e.status}` }, STATUS[e.status] || e.status),
          h('span', { class: 'muted' }, `${styleName(e.style)} · ${e.aspect} · target ${e.length}s${p ? ` · cut ${p.total_seconds}s` : ''}${e.reviseOf ? ' · revision' : ''}`)),
        h('h3', { style: 'margin:0;font:600 20px Space Grotesk,sans-serif' }, p?.title || (e.brief ? e.brief.slice(0, 60) : 'Untitled edit')),
        e.feedback ? h('div', { class: 'muted' }, `Changes asked: “${e.feedback}”`) : null,
        e.error ? h('div', { class: 'err' }, e.error) : null,
        p ? h('div', { class: 'timeline', 'aria-label': `${p.segments.length} shots` }, p.segments.map((s) => h('div', { style: `flex:${s.trim_duration}`, title: `${s.reason} (${s.trim_duration}s)` }))) : null,
        p?.edit_notes?.length ? h('ul', {}, p.edit_notes.map((n) => h('li', {}, n))) : null,
        p ? h('div', {}, h('span', { class: 'h' }, 'Post caption'), h('div', { class: 'cap' }, caption)) : null,
        h('div', { class: 'actions' },
          e.url ? h('a', { class: 'btn primary', href: e.url, download: true, target: '_blank', rel: 'noopener' }, 'Download MP4') : null,
          caption ? h('button', { class: 'btn', onclick: (ev) => { navigator.clipboard.writeText(caption); ev.target.textContent = 'Copied'; } }, 'Copy caption') : null,
          p ? h('a', { class: 'btn', href: `/api/projects/${state.projectId}/edits/${e.id}/renderscript`, target: '_blank' }, 'Render script') : null,
        ),
        p && !busy ? h('form', { class: 'revise', onsubmit: async (ev) => {
          ev.preventDefault();
          if (!reviseInput.value.trim()) return;
          await api(`/api/projects/${state.projectId}/edits`, { method: 'POST', body: JSON.stringify({
            style: e.style, brief: e.brief, length: e.length, aspect: e.aspect, clipIds: e.clipIds, reviseOf: e.id, feedback: reviseInput.value,
          }) });
          loadProject();
        } },
          h('label', { for: `rev-${e.id}`, class: 'muted', style: 'position:absolute;left:-9999px' }, 'Ask for changes'),
          reviseInput = h('input', { id: `rev-${e.id}`, type: 'text', placeholder: 'Ask for changes: faster intro, drop the car clip, new hook…' }),
          h('button', { class: 'btn', type: 'submit' }, 'Revise'),
        ) : null,
      ),
    );
  }));
}
