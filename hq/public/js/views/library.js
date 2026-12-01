// Company library: deliverables (drafts, SOPs, plans, research) and builder workspaces.
import { icon } from '../icons.js';
import { api, esc, $, $$, modal, toast, agentChip, ago, md, emptyState } from '../ui.js';

let root; let kind = ''; let tab = 'docs';

export async function render(el, { query }) {
  root = el;
  if (query?.get('d')) { tab = 'docs'; openDoc(query.get('d')); }
  el.innerHTML = `<div class="tabs" id="tabs" style="margin-bottom:14px"><button data-k="docs" class="${tab === 'docs' ? 'on' : ''}">Deliverables</button><button data-k="ws" class="${tab === 'ws' ? 'on' : ''}">Builder workspaces</button></div><div id="lib"></div>`;
  $$('#tabs button', el).forEach((b) => b.onclick = () => { tab = b.dataset.k; render(el, {}); });
  return tab === 'docs' ? docs($('#lib', el)) : workspaces($('#lib', el));
}

async function docs(el) {
  const all = await api('/deliverables');
  const kinds = [...new Set(all.map((d) => d.kind))];
  const rows = kind ? all.filter((d) => d.kind === kind) : all;
  el.innerHTML = `
  <div class="row wrap" style="margin-bottom:12px;gap:6px"><button class="btn sm ${kind ? 'ghost' : ''}" data-kind="">All (${all.length})</button>${kinds.map((k) => `<button class="btn sm ${kind === k ? '' : 'ghost'}" data-kind="${k}">${esc(k.replace(/_/g, ' '))} (${all.filter((d) => d.kind === k).length})</button>`).join('')}</div>
  ${rows.length ? `<div class="grid g3">${rows.map((d) => `<article class="panel" style="cursor:pointer" data-doc="${d.id}"><div class="panel-b">
    <div class="row between"><span class="badge">${esc(d.kind.replace(/_/g, ' '))}</span><span class="badge ${d.status === 'approved' ? 'green' : ''}">${esc(d.status)}</span></div>
    <div style="font-weight:600;margin:10px 0 6px">${esc(d.title)}</div>
    <div class="small ink2" style="display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${esc(d.preview.replace(/[#*_>`]/g, ''))}</div>
    <div class="row between" style="margin-top:12px">${agentChip(d.agent_id)}<span class="tiny mute">${ago(d.created_at)}</span></div>
  </div></article>`).join('')}</div>` : `<section class="panel">${emptyState('Library is empty', 'Outreach drafts, SOPs, research reports, build plans and campaigns appear here as agents produce them.')}</section>`}`;
  $$('[data-kind]', el).forEach((b) => b.onclick = () => { kind = b.dataset.kind; docs(el); });
  $$('[data-doc]', el).forEach((c) => c.onclick = () => openDoc(c.dataset.doc));
}

async function openDoc(id) {
  const d = await api('/deliverables/' + id);
  if (!d.id) return;
  modal({
    title: esc(d.title), wide: true,
    body: `<div class="row wrap" style="gap:8px;margin-bottom:14px"><span class="badge">${esc(d.kind.replace(/_/g, ' '))}</span>${agentChip(d.agent_id)}${d.task_id ? `<a class="small" href="#/tasks/${d.task_id}">task #${d.task_id}</a>` : ''}<span class="tiny mute">${ago(d.created_at)}</span></div><div class="md">${await md(d.body)}</div>`,
    actions: `<button class="btn" id="copy">${icon('doc')}Copy</button>${d.status !== 'approved' ? '<button class="btn" id="arch">Archive</button><button class="btn primary" id="appr">Mark approved</button>' : '<button class="btn" data-close>Close</button>'}`,
    onMount: (m, close) => {
      $('#copy', m).onclick = () => navigator.clipboard.writeText(d.body).then(() => toast('Copied'));
      const set = async (status) => { await api('/deliverables/' + d.id, { method: 'PATCH', body: { status } }); close(); toast('Updated'); if (tab === 'docs') docs($('#lib', root)); };
      $('#appr', m)?.addEventListener('click', () => set('approved'));
      $('#arch', m)?.addEventListener('click', () => set('archived'));
    },
  });
}

async function workspaces(el) {
  const ws = await api('/workspaces');
  el.innerHTML = `<div class="notice info" style="margin-bottom:14px">${icon('code')}<div>Forge (Builder Agent) works only inside these isolated folders under <code>hq/workspaces/</code>. Nothing here is executed or deployed automatically; deployment always requires your approval.</div></div>
  ${ws.length ? ws.map((w) => `<section class="panel" style="margin-bottom:12px"><div class="panel-h"><h3 style="text-transform:none;letter-spacing:0">${icon('folder')} ${esc(w.name)}</h3><span class="count">${w.files.length} files</span></div>
    <div class="panel-b flush"><table class="t"><tbody>${w.files.map((f) => `<tr class="click" data-ws="${esc(w.name)}" data-path="${esc(f.path)}"><td class="mono small">${esc(f.path)}</td><td class="small mute right">${(f.bytes / 1024).toFixed(1)} KB · ${ago(f.modified)}</td></tr>`).join('')}</tbody></table></div></section>`).join('') : `<section class="panel">${emptyState('No workspaces yet', 'Workspaces are created when the Builder Agent writes its first file.')}</section>`}`;
  $$('[data-ws]', el).forEach((r) => r.onclick = async () => {
    const f = await api(`/workspaces/${encodeURIComponent(r.dataset.ws)}/file?path=${encodeURIComponent(r.dataset.path)}`);
    const isMd = /\.md$/i.test(f.path);
    modal({ title: esc(`${r.dataset.ws}/${f.path}`), wide: true, body: isMd ? `<div class="md">${await md(f.content)}</div>` : `<pre class="md" style="white-space:pre-wrap;max-height:65vh;overflow:auto;background:rgba(0,0,0,.4);padding:14px;border-radius:10px"><code>${esc(f.content)}</code></pre>` });
  });
}

export function live(p) { if (root?.isConnected && p.events.some((e) => /deliverable|build/.test(e.type))) render(root, {}); }
