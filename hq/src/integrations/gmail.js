// Gmail integration (OAuth 2.0, Google's REST API via fetch).
// Scopes: gmail.readonly (read & analyse) + gmail.compose (create drafts / send — used ONLY
// when the owner approves an action in the Approval Center).
// Tokens are stored AES-256-GCM encrypted in the integrations table.
import crypto from 'node:crypto';
import { get, run, insert } from '../db.js';
import { config } from '../config.js';
import { encrypt, decrypt } from '../crypto.js';
import { logEvent } from '../events.js';
import { htmlToText } from '../tools/web.js';

const SCOPES = ['https://www.googleapis.com/auth/gmail.readonly', 'https://www.googleapis.com/auth/gmail.compose'];
const API = 'https://gmail.googleapis.com/gmail/v1/users/me';
export const redirectUri = () => `${config.publicUrl.replace(/\/$/, '')}/api/integrations/gmail/callback`;

export function gmailConfigured() { return Boolean(config.google.clientId && config.google.clientSecret); }

export function gmailStatus() {
  const row = get(`SELECT status, account, connected_at, last_sync_at, last_error FROM integrations WHERE id = 'gmail'`);
  return {
    id: 'gmail', name: 'Gmail',
    configured: gmailConfigured(),
    status: row?.status || 'disconnected',
    account: row?.account || null,
    connected_at: row?.connected_at || null,
    last_sync_at: row?.last_sync_at || null,
    last_error: row?.last_error || null,
    redirect_uri: redirectUri(),
  };
}

const pendingStates = new Map();
export function authUrl() {
  if (!gmailConfigured()) throw new Error('Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in hq/.env first.');
  const state = crypto.randomBytes(16).toString('hex');
  pendingStates.set(state, Date.now());
  const p = new URLSearchParams({
    client_id: config.google.clientId, redirect_uri: redirectUri(), response_type: 'code',
    scope: SCOPES.join(' '), access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

export async function handleCallback(code, state) {
  const t = pendingStates.get(state);
  pendingStates.delete(state);
  if (!t || Date.now() - t > 15 * 60000) throw new Error('OAuth state invalid or expired. Try connecting again.');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: config.google.clientId, client_secret: config.google.clientSecret, redirect_uri: redirectUri(), grant_type: 'authorization_code' }),
  });
  const tok = await res.json();
  if (!res.ok) throw new Error(`Token exchange failed: ${tok.error_description || tok.error || res.status}`);
  const secret = { access_token: tok.access_token, refresh_token: tok.refresh_token, expires_at: Date.now() + (tok.expires_in - 60) * 1000 };
  const profile = await gfetch('/profile', {}, secret);
  run(`INSERT INTO integrations (id, status, account, secret, connected_at, last_error) VALUES ('gmail','connected',?,?,datetime('now'),NULL)
       ON CONFLICT(id) DO UPDATE SET status='connected', account=excluded.account, secret=excluded.secret, connected_at=excluded.connected_at, last_error=NULL`,
    profile.emailAddress, encrypt(secret));
  logEvent('integration', `Gmail connected (${profile.emailAddress})`, { agent: 'email' });
  return profile.emailAddress;
}

export function disconnect() {
  run(`UPDATE integrations SET status='disconnected', secret=NULL, account=NULL WHERE id='gmail'`);
  logEvent('integration', 'Gmail disconnected', { agent: 'email' });
}

async function token(secret) {
  if (secret.expires_at > Date.now()) return secret.access_token;
  if (!secret.refresh_token) throw new Error('Gmail session expired; reconnect.');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: config.google.clientId, client_secret: config.google.clientSecret, refresh_token: secret.refresh_token, grant_type: 'refresh_token' }),
  });
  const tok = await res.json();
  if (!res.ok) {
    run(`UPDATE integrations SET status='error', last_error=? WHERE id='gmail'`, `Token refresh failed: ${tok.error || res.status}`);
    throw new Error(`Gmail token refresh failed (${tok.error || res.status}). Reconnect Gmail in Settings.`);
  }
  secret.access_token = tok.access_token;
  secret.expires_at = Date.now() + (tok.expires_in - 60) * 1000;
  run(`UPDATE integrations SET secret=? WHERE id='gmail'`, encrypt(secret));
  return secret.access_token;
}

function loadSecret() {
  const row = get(`SELECT status, secret FROM integrations WHERE id='gmail'`);
  if (!row?.secret || row.status === 'disconnected') return null;
  return decrypt(row.secret);
}

async function gfetch(path, opts = {}, secret = loadSecret()) {
  if (!secret) throw new Error('Gmail is not connected.');
  const res = await fetch(API + path, {
    ...opts,
    headers: { Authorization: `Bearer ${await token(secret)}`, 'Content-Type': 'application/json', ...(opts.headers || {}) },
    signal: AbortSignal.timeout(20000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Gmail API ${res.status}: ${body.error?.message || ''}`);
  return body;
}

const b64d = (s) => Buffer.from(String(s || '').replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
function extractBody(payload) {
  let plain = ''; let html = '';
  (function walk(p) {
    if (!p) return;
    if (p.mimeType === 'text/plain' && p.body?.data) plain += b64d(p.body.data);
    else if (p.mimeType === 'text/html' && p.body?.data) html += b64d(p.body.data);
    (p.parts || []).forEach(walk);
  })(payload);
  return (plain || htmlToText(html)).slice(0, 12000);
}

/** Pull recent inbox messages into the local emails table. Returns count of new messages. */
export async function syncInbox({ max = 40 } = {}) {
  const secret = loadSecret();
  if (!secret) return 0;
  const last = get(`SELECT last_sync_at FROM integrations WHERE id='gmail'`)?.last_sync_at;
  const q = last ? `in:inbox after:${Math.floor(new Date(last + 'Z').getTime() / 1000) - 3600}` : 'in:inbox newer_than:7d';
  let added = 0;
  try {
    const list = await gfetch(`/messages?maxResults=${max}&q=${encodeURIComponent(q)}`, {}, secret);
    for (const m of list.messages || []) {
      if (get('SELECT id FROM emails WHERE id = ?', m.id)) continue;
      const full = await gfetch(`/messages/${m.id}?format=full`, {}, secret);
      const h = Object.fromEntries((full.payload?.headers || []).map((x) => [x.name.toLowerCase(), x.value]));
      insert('emails', {
        id: full.id, thread_id: full.threadId, from_addr: h.from || '', to_addr: h.to || '', subject: h.subject || '(no subject)',
        snippet: full.snippet || '', body: extractBody(full.payload), labels: (full.labelIds || []).join(','),
        received_at: new Date(Number(full.internalDate)).toISOString(),
      });
      added++;
    }
    run(`UPDATE integrations SET last_sync_at=datetime('now'), last_error=NULL, status='connected' WHERE id='gmail'`);
    if (added) logEvent('email_sync', `Inbox synced: ${added} new email${added === 1 ? '' : 's'}`, { agent: 'email', data: { added } });
  } catch (e) {
    run(`UPDATE integrations SET last_error=? WHERE id='gmail'`, e.message);
    throw e;
  }
  return added;
}

function rawMessage({ to, subject, body, inReplyTo, threadSubject }) {
  const headers = [`To: ${to}`, `Subject: ${subject || threadSubject || ''}`, 'Content-Type: text/plain; charset="UTF-8"', 'MIME-Version: 1.0'];
  if (inReplyTo) headers.push(`In-Reply-To: ${inReplyTo}`, `References: ${inReplyTo}`);
  return Buffer.from(`${headers.join('\r\n')}\r\n\r\n${body}`).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Send an email. Only ever called by the approval executor after owner approval. */
export async function sendEmail({ to, subject, body, thread_id }) {
  const msg = { raw: rawMessage({ to, subject, body }) };
  if (thread_id) msg.threadId = thread_id;
  const r = await gfetch('/messages/send', { method: 'POST', body: JSON.stringify(msg) });
  return { sent_message_id: r.id };
}

/** Save as a Gmail draft (owner chose "approve as draft"). */
export async function createDraft({ to, subject, body, thread_id }) {
  const message = { raw: rawMessage({ to, subject, body }) };
  if (thread_id) message.threadId = thread_id;
  const r = await gfetch('/drafts', { method: 'POST', body: JSON.stringify({ message }) });
  return { draft_id: r.id };
}
