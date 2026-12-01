// Process configuration from environment variables. Secrets live only here (server side)
// and are never sent to the browser.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '..');

const env = process.env;
export const config = {
  port: Number(env.PORT || 4317),
  host: env.HOST || '127.0.0.1',
  publicUrl: env.PUBLIC_URL || `http://localhost:${env.PORT || 4317}`,
  dbPath: path.resolve(ROOT, env.DB_PATH || 'data/hq.db'),
  workspacesDir: path.resolve(ROOT, env.WORKSPACES_DIR || 'workspaces'),
  dashboardPassword: env.DASHBOARD_PASSWORD || '',
  encryptionKey: env.ENCRYPTION_KEY || '',
  google: {
    clientId: env.GOOGLE_CLIENT_ID || '',
    clientSecret: env.GOOGLE_CLIENT_SECRET || '',
  },
};

/** True when any credential source the Anthropic SDK understands is present. */
export function aiConfigured() {
  return Boolean(env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN);
}
