// Runtime-configurable settings (schedules, limits, model, company profile), stored in SQLite
// so both the dashboard and the worker see the same values.
import { get, run, parseJson } from './db.js';

export const DEFAULT_SETTINGS = {
  // Master switch for autonomous (scheduled) work. Manual actions still work when off.
  autonomy_enabled: true,
  model: 'claude-opus-5-5',
  effort: 'medium',                 // low | medium | high | xhigh | max
  use_fallbacks: true,              // server-side refusal fallbacks
  daily_budget_usd: 5,              // hard stop for AI spend per UTC day
  max_concurrent_agents: 2,
  worker_tick_seconds: 15,
  ceo_cycle_minutes: 120,           // strategic review cadence
  email_sync_minutes: 30,
  daily_report_hour: 18,            // local server hour
  weekly_report_day: 5,             // 0=Sun .. 6=Sat
  max_turns_per_task: 14,           // model round-trips per task
  max_tasks_per_cycle: 4,           // new tasks the CEO may create per cycle
  max_open_tasks_per_agent: 4,
  max_delegation_depth: 3,          // follow-up chain depth limit (loop guard)
  max_proposals_per_agent_per_day: 3,
  max_task_attempts: 3,
  web_search_enabled: true,
  web_search_max_uses: 5,
  emails_per_analysis_batch: 15,
};

export const DEFAULT_COMPANY = {
  name: 'Loopwright',
  owner: 'Owner',
  tagline: 'AI automation, built and run for you.',
  description:
    'Loopwright builds and runs AI automations for small teams (done-for-you service, not software). ' +
    'We find the repetitive work eating a team\'s week, wire up AI to handle it on the tools they already use ' +
    '(Gmail, Outlook, Slack, HubSpot, QuickBooks, Google Sheets, Shopify), put human approval on anything sensitive, and keep it running with 24/7 monitoring.',
  services: [
    'Inbox & lead handling (~8 hrs/week saved)',
    'Back-office paperwork: invoices, receipts, contracts (~6 hrs/week)',
    'Customer support replies from the client\'s own docs (~10 hrs/week)',
    'Automated reporting (~3 hrs/week)',
    'Scheduling & follow-ups (~4 hrs/week)',
    'Custom automations',
  ].join('\n'),
  process: 'Map (45-min call + written automation plan, day 1-3) → Build on client accounts with approvals (day 4-12) → Run (monitoring, fixes, monthly hours-saved report).',
  target_customers: 'Small teams (2-50 people) with repetitive email, admin, support or reporting work: agencies, professional services, e-commerce, clinics, trades, real estate.',
  pricing: 'Flat monthly fee based on number of automations; founding cohort gets 30% off for life, a free automation audit and the first automation free. Exact prices not yet published.',
  stage: 'Pre-launch: building a waitlist for the founding cohort.',
  priorities: 'Win the first paying founding clients; build a qualified pipeline; create proof (case studies, templates); keep costs low.',
  constraints: 'Owner approves every external action (emails, publishing, spending, commitments). No spam. Use only public, appropriate information about people.',
};

export function getSetting(key) {
  const row = get('SELECT value FROM settings WHERE key = ?', key);
  if (row) return parseJson(row.value, DEFAULT_SETTINGS[key]);
  return DEFAULT_SETTINGS[key];
}

export function getSettings() {
  const out = { ...DEFAULT_SETTINGS };
  for (const k of Object.keys(DEFAULT_SETTINGS)) out[k] = getSetting(k);
  return out;
}

export function setSetting(key, value) {
  run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, JSON.stringify(value));
}

export function getCompany() {
  return { ...DEFAULT_COMPANY, ...(parseJson(get("SELECT value FROM settings WHERE key = 'company'")?.value, {}) || {}) };
}
export function setCompany(c) { setSetting('company', c); }

/** Internal key/value state (scheduler timestamps, worker heartbeat). */
export function getState(key, fallback = null) {
  return getSetting('state:' + key) ?? fallback;
}
export function setState(key, value) { setSetting('state:' + key, value); }
