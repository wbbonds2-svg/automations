// Settings: AI engine, integrations, operating schedule & limits, company profile, shared knowledge.
import { icon } from '../icons.js';
import { api, esc, $, $$, toast, ago, usd, formData, confirmBox, agentsIndex } from '../ui.js';

let root;
const FIELDS = [
  ['Operating cadence', [
    ['ceo_cycle_minutes', 'CEO strategic review every (minutes)', 'Skipped automatically when nothing changed and work is queued.'],
    ['worker_tick_seconds', 'Worker tick (seconds)', 'How often the worker checks queues and schedules.'],
    ['email_sync_minutes', 'Inbox sync every (minutes)'],
    ['daily_report_hour', 'Daily report hour (server local, 0-23)', 'Skipped when there was no activity.'],
    ['weekly_report_day', 'Weekly report day (0 = Sun … 6 = Sat)'],
  ]],
  ['Cost & usage limits', [
    ['daily_budget_usd', 'Daily AI budget (USD)', 'Hard stop: no model calls once today\'s spend reaches this.'],
    ['max_concurrent_agents', 'Agents working at the same time'],
    ['max_turns_per_task', 'Max model round-trips per task'],
    ['web_search_max_uses', 'Max web searches per model call'],
    ['emails_per_analysis_batch', 'Emails per analysis task'],
  ]],
  ['Loop & quality guards', [
    ['max_tasks_per_cycle', 'New tasks the CEO may create per cycle'],
    ['max_open_tasks_per_agent', 'Max open tasks per agent'],
    ['max_delegation_depth', 'Max follow-up chain depth'],
    ['max_proposals_per_agent_per_day', 'Task proposals per agent per day'],
    ['max_task_attempts', 'Attempts before a task is marked failed'],
  ]],
];

export async function render(el, { query }) {
  root = el;
  const [d, usage, mem] = await Promise.all([api('/settings'), api('/usage'), api('/memories')]);
  const s = d.settings; const sys = d.system; const g = sys.integrations.gmail; const mk = sys.integrations.make; const c = d.company;
  const banner = query?.get('gmail') === 'connected' ? `<div class="notice ok" style="margin-bottom:14px">${icon('check')}<div>Gmail connected. The first sync is running in the background.</div></div>`
    : query?.get('gmail_error') ? `<div class="notice" style="margin-bottom:14px">${icon('alert')}<div>Gmail connection failed: ${esc(query.get('gmail_error'))}</div></div>` : '';
  el.innerHTML = `${banner}
  <div class="grid g2" style="align-items:start">
    <div class="col" style="gap:16px">
      <section class="panel"><div class="panel-h"><h3>AI engine</h3><span class="act badge ${sys.ai.configured ? 'green' : 'red'} dot">${sys.ai.configured ? 'Connected' : 'Not configured'}</span></div><div class="panel-b col">
        ${sys.ai.configured ? `<div class="small ink2">Claude API key loaded from the server environment (never sent to the browser). Spend today: <b class="mono">${usd(usage.today.cost)}</b> across ${usage.today.calls} calls.</div>` : `<div class="notice">${icon('alert')}<div>Add <code>ANTHROPIC_API_KEY=...</code> to <code>hq/.env</code> and restart <code>npm start</code>. Until then, agents stay idle — nothing is simulated.</div></div>`}
        <form id="ai" class="form-grid">
          <label class="f">Default model<select class="in" name="model">${d.models.map((m) => `<option ${s.model === m ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
          <label class="f">Effort<span class="hint">Higher = more thorough, more tokens.</span><select class="in" name="effort">${['low', 'medium', 'high', 'xhigh', 'max'].map((e) => `<option ${s.effort === e ? 'selected' : ''}>${e}</option>`).join('')}</select></label>
          <label class="row small full"><span class="switch"><input type="checkbox" name="web_search_enabled" ${s.web_search_enabled ? 'checked' : ''}><span></span></span>Allow web search for research agents</label>
          <label class="row small full"><span class="switch"><input type="checkbox" name="use_fallbacks" ${s.use_fallbacks ? 'checked' : ''}><span></span></span>Server-side refusal fallbacks (retry declined requests on a fallback model)</label>
        </form>
        <div class="row"><button class="btn primary sm" data-save="ai">Save AI settings</button></div>
      </div></section>

      <section class="panel"><div class="panel-h"><h3>Integrations</h3></div><div class="panel-b col">
        <div class="row" style="align-items:flex-start"><div class="feed"><div class="av" style="width:36px;height:36px;color:var(--cyan)">${icon('mail')}</div></div>
          <div class="grow"><div class="row between"><b>Gmail</b><span class="badge ${g.status === 'connected' ? 'green' : g.status === 'error' ? 'red' : 'amber'} dot">${g.status}</span></div>
          <div class="small ink2" style="margin-top:4px">${g.status === 'connected' ? `Connected as <b>${esc(g.account)}</b> · last sync ${ago(g.last_sync_at)}` : 'Read & analyse your inbox; send only what you approve.'}</div>
          ${g.last_error ? `<div class="small" style="color:var(--amber);margin-top:4px">${esc(g.last_error)}</div>` : ''}
          <div class="row" style="margin-top:10px">${g.status === 'connected' ? '<button class="btn sm" id="g-sync">Sync now</button><button class="btn sm danger" id="g-disc">Disconnect</button>' : g.configured ? '<a class="btn sm primary" href="/api/integrations/gmail/connect">Connect Gmail</a>' : '<span class="badge amber">Needs Google OAuth credentials</span>'}</div>
          ${!g.configured ? `<details style="margin-top:10px"><summary class="small" style="cursor:pointer">How to set up Gmail</summary><ol class="small ink2" style="padding-left:18px">
            <li>In Google Cloud Console create a project and enable the <b>Gmail API</b>.</li>
            <li>Configure the OAuth consent screen (External, add yourself as a test user).</li>
            <li>Create an OAuth client ID of type <b>Web application</b> with redirect URI:<br><code>${esc(g.redirect_uri)}</code></li>
            <li>Put <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> in <code>hq/.env</code> and restart.</li>
            <li>Click <b>Connect Gmail</b>. Scopes requested: read-only + compose (used only for approved sends/drafts).</li></ol></details>` : ''}</div></div>
        <div class="row" style="align-items:flex-start"><div class="feed"><div class="av" style="width:36px;height:36px;color:var(--violet)">${icon('bolt')}</div></div>
          <div class="grow"><div class="row between"><b>Make (automation builder)</b><span class="badge ${mk.status === 'connected' ? 'green' : mk.status === 'error' ? 'red' : 'amber'} dot">${mk.status}</span></div>
          <div class="small ink2" style="margin-top:4px">${mk.status === 'connected' ? `Connected as <b>${esc(mk.account || '')}</b> · ${esc(mk.team_name || 'team ' + mk.team_id)} · ${mk.created_count} automation(s) built by Forge` : 'Lets Forge build client automations in your Make account. They are always created switched off; turning one on needs your approval.'}</div>
          ${mk.last_error ? `<div class="small" style="color:var(--amber);margin-top:4px;overflow-wrap:anywhere">${esc(mk.last_error)}</div>` : ''}
          <div class="row" style="margin-top:10px">${mk.configured ? '<button class="btn sm primary" id="mk-test">Test connection</button>' : '<span class="badge amber">Add MAKE_API_TOKEN to .env</span>'}</div>
          ${!mk.configured ? `<details style="margin-top:10px"><summary class="small" style="cursor:pointer">How to set up Make</summary><ol class="small ink2" style="padding-left:18px">
            <li>Sign up at make.com and note the address in your browser, e.g. <code>us2.make.com</code> → your zone is <code>us2</code>.</li>
            <li>Click your profile picture → <b>Profile</b> → <b>API</b> tab → <b>Add token</b>. Tick: scenarios read/write/run, teams read, organizations read, user read.</li>
            <li>Add to <code>hq/.env</code>: <code>MAKE_API_TOKEN=...</code> and <code>MAKE_ZONE=us2</code>. Restart, then click Test connection.</li></ol></details>` : ''}</div></div>
        <div class="row" style="opacity:.7"><div class="feed"><div class="av" style="width:36px;height:36px">${icon('chart')}</div></div><div class="grow"><b>Accounting / payments</b><div class="small mute">Not connected — record actual revenue & expenses in Business Intel. Add an integration module in <code>src/integrations/</code>.</div></div><span class="badge">disconnected</span></div>
        <div class="row" style="opacity:.7"><div class="feed"><div class="av" style="width:36px;height:36px">${icon('megaphone')}</div></div><div class="grow"><b>Social publishing</b><div class="small mute">Not connected — approved content is published manually.</div></div><span class="badge">disconnected</span></div>
      </div></section>

      <section class="panel"><div class="panel-h"><h3>Company controls</h3></div><div class="panel-b col">
        <label class="row"><span class="switch"><input type="checkbox" id="autonomy" ${s.autonomy_enabled ? 'checked' : ''}><span></span></span><span><b>Autonomous operation</b><div class="small mute">Scheduled CEO reviews and reports. When off, agents only work on tasks you or the CEO already queued.</div></span></label>
        <div class="row wrap"><button class="btn sm" id="pause-all">${icon('pause')}Pause all agents</button><button class="btn sm" id="resume-all">${icon('play')}Resume all agents</button></div>
      </div></section>
    </div>

    <div class="col" style="gap:16px">
      <section class="panel"><div class="panel-h"><h3>Company profile</h3><span class="act small mute">Context every agent receives</span></div><div class="panel-b">
        <form id="co" class="form-grid">
          <label class="f">Company name<input class="in" name="name" value="${esc(c.name)}"></label>
          <label class="f">Owner name<input class="in" name="owner" value="${esc(c.owner)}"></label>
          <label class="f full">Tagline<input class="in" name="tagline" value="${esc(c.tagline)}"></label>
          ${['description', 'services', 'process', 'target_customers', 'pricing', 'stage', 'priorities', 'constraints'].map((k) => `<label class="f full">${k.replace('_', ' ').replace(/^\w/, (x) => x.toUpperCase())}<textarea class="in" name="${k}" rows="${k === 'services' || k === 'description' ? 4 : 2}">${esc(c[k])}</textarea></label>`).join('')}
        </form>
        <div class="row" style="margin-top:12px"><button class="btn primary sm" data-save="co">Save profile</button></div>
      </div></section>
      <section class="panel"><div class="panel-h"><h3>Company knowledge</h3><span class="count">${mem.length}</span></div><div class="panel-b col">
        <div class="small mute">Shared memories every agent sees. Agents add to this; you can teach it too.</div>
        <div class="row"><input class="in" id="km" placeholder="e.g. Our best-fit clients are 5–30 person agencies."><button class="btn sm" id="km-add">Add</button></div>
        ${mem.map((m) => `<div class="row small" style="align-items:flex-start"><span class="grow ink2">• ${esc(m.content)}</span><button class="btn ghost sm" data-del="${m.id}">${icon('x')}</button></div>`).join('')}
      </div></section>
    </div>
  </div>
  <section class="panel" style="margin-top:16px"><div class="panel-h"><h3>Schedules & limits</h3><span class="act small mute">Applied by the worker on its next tick</span></div><div class="panel-b">
    <form id="lim" class="grid g3">${FIELDS.map(([title, fs]) => `<div class="col"><div class="small mute" style="font-weight:600;letter-spacing:.06em;text-transform:uppercase">${title}</div>${fs.map(([k, l, h]) => `<label class="f">${l}${h ? `<span class="hint">${h}</span>` : ''}<input class="in" type="number" step="any" min="0" name="${k}" value="${s[k]}"></label>`).join('')}</div>`).join('')}</form>
    <div class="row" style="margin-top:14px"><button class="btn primary sm" data-save="lim">Save schedules & limits</button><span class="small mute">Last 7 days spend by agent: ${usage.by_agent.map((u) => `${esc(agentsIndex()[u.agent_id]?.name || u.agent_id)} ${usd(u.cost)}`).join(' · ') || 'none'}</span></div>
  </div></section>`;

  $$('[data-save]', el).forEach((b) => b.onclick = async () => {
    const f = $('#' + b.dataset.save, el);
    try {
      if (b.dataset.save === 'co') await api('/company', { method: 'PUT', body: formData(f) });
      else await api('/settings', { method: 'PUT', body: formData(f) });
      toast('Saved');
    } catch (e) { toast(e.message, true); }
  });
  $('#autonomy', el).onchange = async (e) => { await api('/settings', { method: 'PUT', body: { autonomy_enabled: e.target.checked } }); toast(e.target.checked ? 'Autonomous operation on' : 'Autonomous operation off'); };
  const bulk = async (action) => { for (const id of Object.keys(agentsIndex())) await api(`/agents/${id}/${action}`, { method: 'POST' }); toast(action === 'pause' ? 'All agents paused' : 'All agents resumed'); };
  $('#pause-all', el).onclick = async () => { if (await confirmBox('Pause every agent?', 'Running work finishes its current step; nothing new starts until you resume.', 'Pause all')) bulk('pause'); };
  $('#resume-all', el).onclick = () => bulk('resume');
  $('#mk-test', el)?.addEventListener('click', async (e) => { e.target.disabled = true; e.target.textContent = 'Testing…'; try { await api('/integrations/make/test', { method: 'POST' }); toast('Make connected'); } catch (err) { toast(err.message, true); } render(el, {}); });
  $('#g-sync', el)?.addEventListener('click', async () => { await api('/commands', { body: { kind: 'email_sync' } }); toast('Sync queued'); });
  $('#g-disc', el)?.addEventListener('click', async () => { if (await confirmBox('Disconnect Gmail?', 'Stored tokens are deleted. Synced emails stay in the local database.', 'Disconnect', true)) { await api('/integrations/gmail/disconnect', { method: 'POST' }); render(el, {}); } });
  $('#km-add', el).onclick = async () => { const v = $('#km', el).value.trim(); if (!v) return; await api('/agents/company/memories', { body: { content: v, kind: 'fact' } }); render(el, {}); };
  $$('[data-del]', el).forEach((b) => b.onclick = async () => { await api('/memories/' + b.dataset.del, { method: 'DELETE' }); render(el, {}); });
}
