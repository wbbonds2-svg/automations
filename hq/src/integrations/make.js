// Make.com integration (API v2, token auth).
// Agents (Forge) can create and edit automations ("scenarios") in the owner's Make account, but
// every scenario is created SWITCHED OFF. Agents can only edit scenarios that HQ itself created.
// Turning a scenario on happens only through an owner approval (action_type "activate_automation").
//
// Env: MAKE_API_TOKEN (scopes: scenarios:read, scenarios:write, scenarios:run, teams:read,
//      organizations:read, user:read), MAKE_ZONE (e.g. us1, us2, eu1, eu2), MAKE_TEAM_ID (optional).
import { get, run, parseJson } from '../db.js';
import { logEvent } from '../events.js';

const env = process.env;
export const makeConfigured = () => Boolean(env.MAKE_API_TOKEN);
const zone = () => (env.MAKE_ZONE || 'us1').replace(/\.make\.com.*$/, '').replace(/^https?:\/\//, '');
const base = () => env.MAKE_BASE_URL || `https://${zone()}.make.com/api/v2`;
export const scenarioUrl = (id, teamId) => `https://${zone()}.make.com/${teamId}/scenarios/${id}/edit`;

function row() {
  run(`INSERT OR IGNORE INTO integrations (id, status, meta) VALUES ('make', 'disconnected', '{}')`);
  const r = get(`SELECT * FROM integrations WHERE id = 'make'`);
  return { ...r, meta: parseJson(r.meta, {}) };
}
function saveMeta(meta) { run(`UPDATE integrations SET meta = ? WHERE id = 'make'`, JSON.stringify(meta)); }

export function makeStatus() {
  const r = row();
  return {
    id: 'make', name: 'Make', configured: makeConfigured(), zone: zone(),
    status: !makeConfigured() ? 'disconnected' : r.status === 'connected' ? 'connected' : r.status === 'error' ? 'error' : 'untested',
    account: r.account, team_id: r.meta.team_id || null, team_name: r.meta.team_name || null,
    last_error: r.last_error, created_count: (r.meta.created_ids || []).length,
  };
}

async function makeRequest(path, { method = 'GET', body, query } = {}) {
  if (!makeConfigured()) throw new Error('Make is not connected: add MAKE_API_TOKEN (and MAKE_ZONE) to hq/.env and restart.');
  const url = new URL(base() + path);
  for (const [k, v] of Object.entries(query || {})) if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Token ${env.MAKE_API_TOKEN}`, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30000),
  });
  const text = await res.text();
  let data; try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text.slice(0, 500) }; }
  if (!res.ok) {
    const msg = data.message || data.detail || data.error || data.raw || res.statusText;
    const extra = data.suberrors ? ' — ' + JSON.stringify(data.suberrors).slice(0, 600) : '';
    throw new Error(`Make API ${res.status} on ${method} ${path}: ${msg}${extra}`);
  }
  return data;
}

/** Verify the token and pick a team. Used by Settings → "Test connection". */
export async function testConnection() {
  try {
    const me = await makeRequest('/users/me');
    const user = me.authUser || me.user || me;
    let teamId = env.MAKE_TEAM_ID ? Number(env.MAKE_TEAM_ID) : null;
    let teamName = null;
    if (!teamId) {
      const orgs = (await makeRequest('/organizations')).organizations || [];
      for (const o of orgs) {
        const teams = (await makeRequest('/teams', { query: { organizationId: o.id } })).teams || [];
        if (teams.length) { teamId = teams[0].id; teamName = `${teams[0].name} (${o.name})`; break; }
      }
      if (!teamId) throw new Error('Token works, but no team was found. Set MAKE_TEAM_ID in hq/.env.');
    }
    const r = row();
    saveMeta({ ...r.meta, team_id: teamId, team_name: teamName || r.meta.team_name || `Team ${teamId}` });
    run(`UPDATE integrations SET status='connected', account=?, connected_at=COALESCE(connected_at, datetime('now')), last_error=NULL WHERE id='make'`, user.email || user.name || 'Make user');
    logEvent('integration', `Make connected (${user.email || user.name || 'account'}, team ${teamId})`, { agent: 'builder' });
    return makeStatus();
  } catch (e) {
    row();
    run(`UPDATE integrations SET status='error', last_error=? WHERE id='make'`, e.message.slice(0, 800));
    throw e;
  }
}

async function teamId() {
  const r = row();
  if (env.MAKE_TEAM_ID) return Number(env.MAKE_TEAM_ID);
  if (r.meta.team_id) return r.meta.team_id;
  return (await testConnection()).team_id;
}

const ownedIds = () => row().meta.created_ids || [];
function assertOwned(id) {
  if (!ownedIds().includes(Number(id))) throw new Error(`Scenario ${id} was not created by HQ. Agents may only edit scenarios they created; copy ideas from it with make_get_blueprint instead.`);
}

function normalizeBlueprint(bp, name) {
  const b = typeof bp === 'string' ? JSON.parse(bp) : { ...bp };
  if (!Array.isArray(b.flow)) throw new Error('Blueprint must have a "flow" array of modules.');
  b.name = name || b.name || 'HQ automation';
  b.metadata ||= {};
  b.metadata.version ??= 1;
  b.metadata.scenario ||= { roundtrips: 1, maxErrors: 3, autoCommit: true, autoCommitTriggerLast: true, sequential: false, confidential: false, dataloss: false, dlq: false, freshVariables: false };
  b.metadata.designer ||= { orphans: [] };
  b.flow.forEach((m, i) => { m.id ??= i + 1; m.metadata ||= {}; m.metadata.designer ||= { x: i * 300, y: 0 }; m.parameters ||= {}; m.mapper ||= {}; m.version ??= 1; });
  return b;
}

export async function listScenarios() {
  const t = await teamId();
  const d = await makeRequest('/scenarios', { query: { teamId: t } });
  const owned = ownedIds();
  return (d.scenarios || []).map((s) => ({ id: s.id, name: s.name, is_active: !!s.isActive, created_by_hq: owned.includes(s.id), last_edit: s.lastEdit || s.updated || null, url: scenarioUrl(s.id, t) }));
}

export async function getBlueprint(id) {
  const d = await makeRequest(`/scenarios/${Number(id)}/blueprint`);
  return d.response?.blueprint || d.blueprint || d;
}

/** Create a scenario. Always inactive; scheduling defaults to on-demand. */
export async function createScenario({ name, blueprint, interval_minutes }) {
  const t = await teamId();
  const bp = normalizeBlueprint(blueprint, name);
  const scheduling = interval_minutes ? { type: 'indefinitely', interval: Math.max(15, Number(interval_minutes)) * 60 } : { type: 'on-demand' };
  const d = await makeRequest('/scenarios', { method: 'POST', query: { confirmed: true }, body: { blueprint: JSON.stringify(bp), teamId: t, scheduling: JSON.stringify(scheduling) } });
  const s = d.scenario || d;
  if (s.isActive) await makeRequest(`/scenarios/${s.id}/stop`, { method: 'POST' }).catch(() => {});
  const r = row();
  saveMeta({ ...r.meta, created_ids: [...(r.meta.created_ids || []), Number(s.id)] });
  return { scenario_id: s.id, name: bp.name, active: false, url: scenarioUrl(s.id, t) };
}

export async function updateScenario(id, { blueprint, name }) {
  assertOwned(id);
  const s = (await makeRequest(`/scenarios/${Number(id)}`)).scenario || {};
  if (s.isActive) throw new Error('That scenario is live. Live automations cannot be edited by agents; ask the owner to switch it off first.');
  const bp = normalizeBlueprint(blueprint, name || s.name);
  await makeRequest(`/scenarios/${Number(id)}`, { method: 'PATCH', query: { confirmed: true }, body: { blueprint: JSON.stringify(bp) } });
  return { scenario_id: Number(id), updated: true, url: scenarioUrl(id, await teamId()) };
}

/** Owner-approved only (called from the approval executor). */
export async function activateScenario(id) {
  await makeRequest(`/scenarios/${Number(id)}/start`, { method: 'POST' });
  return { scenario_id: Number(id), active: true, url: scenarioUrl(id, await teamId()) };
}
