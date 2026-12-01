// Claude API integration: one place for the client, model capabilities, cost accounting and
// the daily budget guard. The API key is read from the environment by the SDK and never leaves
// the server.
import Anthropic from '@anthropic-ai/sdk';
import { get, insert } from '../db.js';
import { getSettings } from '../settings.js';
import { aiConfigured } from '../config.js';

let client;
export function getClient() {
  if (!aiConfigured()) throw new AiNotConfigured();
  if (!client) client = new Anthropic({ maxRetries: 3, timeout: 10 * 60 * 1000 });
  return client;
}

export class AiNotConfigured extends Error { constructor() { super('AI engine not configured: set ANTHROPIC_API_KEY in hq/.env'); } }
export class BudgetExceeded extends Error {}

// USD per million tokens [input, output, cacheRead]. Cache writes bill at 1.25x input.
const PRICING = {
  'claude-fable-5-2': [8, 40, 0.2],
  'claude-fable-5-1': [10, 50, 1],
  'claude-fable-5': [10, 50, 1],
  'claude-opus-5-5': [4, 20, 0.2],
  'claude-opus-5': [5, 25, 0.5],
  'claude-opus-4-8': [5, 25, 0.5],
  'claude-opus-4-7': [5, 25, 0.5],
  'claude-opus-4-6': [5, 25, 0.5],
  'claude-sonnet-5-5': [2, 10, 0.1],
  'claude-sonnet-5': [2, 10, 0.2],
  'claude-sonnet-4-6': [3, 15, 0.3],
  'claude-haiku-5-5': [0.1, 0.5, 0.01],
  'claude-haiku-4-5': [1, 5, 0.1],
};
export const MODELS = Object.keys(PRICING);
const WEB_SEARCH_USD = 10 / 1000;

/** Models that accept the dynamic-filtering web search tool. */
const NEW_WEB_SEARCH = /^(claude-fable|claude-mythos|claude-opus-(5|4-8|4-7|4-6)|claude-sonnet-(5|4-6))/;
export const webSearchType = (model) => (NEW_WEB_SEARCH.test(model) ? 'web_search_20260209' : 'web_search_20250305');

/** Models that support the server-side refusal fallback "default" mode. */
const FALLBACK_MODELS = /^(claude-fable-5-[12]|claude-opus-5|claude-sonnet-5-5)/;

export function costOf(model, u) {
  const [inp, out, cr] = PRICING[model] || PRICING['claude-opus-5-5'];
  const write = (u.cache_creation_input_tokens || 0) * inp * 1.25;
  const tokens = (u.input_tokens || 0) * inp + (u.output_tokens || 0) * out + (u.cache_read_input_tokens || 0) * cr + write;
  return tokens / 1e6 + (u.server_tool_use?.web_search_requests || 0) * WEB_SEARCH_USD;
}

export function spendToday() {
  return get(`SELECT COALESCE(SUM(cost_usd),0) c FROM usage WHERE ts >= date('now')`).c;
}

export function assertBudget() {
  const s = getSettings();
  const spent = spendToday();
  if (spent >= s.daily_budget_usd) throw new BudgetExceeded(`Daily AI budget reached ($${spent.toFixed(2)} of $${s.daily_budget_usd}). Work resumes tomorrow (UTC) or when the budget is raised in Settings.`);
}

/**
 * One Messages API call with usage recording.
 * Returns the full Message. Throws AiNotConfigured / BudgetExceeded / SDK errors.
 */
export async function callModel({ system, messages, tools, agentId, taskId, model, effort, maxTokens = 16000 }) {
  assertBudget();
  const s = getSettings();
  const m = model || s.model;
  const params = {
    model: m,
    max_tokens: maxTokens,
    system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
    messages,
    output_config: { effort: effort || s.effort },
  };
  if (tools?.length) params.tools = tools;

  let res;
  if (s.use_fallbacks && FALLBACK_MODELS.test(m)) {
    res = await getClient().beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
  } else {
    res = await getClient().messages.create(params);
  }

  const u = res.usage || {};
  const served = res.model || m;
  insert('usage', {
    agent_id: agentId, task_id: taskId ?? null, model: served,
    input_tokens: u.input_tokens || 0, output_tokens: u.output_tokens || 0,
    cache_read_tokens: u.cache_read_input_tokens || 0, cache_write_tokens: u.cache_creation_input_tokens || 0,
    web_searches: u.server_tool_use?.web_search_requests || 0,
    cost_usd: costOf(served, u),
  });
  return res;
}

export { Anthropic };
