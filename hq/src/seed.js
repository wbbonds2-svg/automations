// Idempotent startup seeding: agent rows, starter goals.
import fs from 'node:fs';
import { get, insert, run } from './db.js';
import { AGENTS } from './agents/registry.js';
import { config } from './config.js';

export function seed() {
  for (const a of AGENTS) {
    if (!get('SELECT id FROM agents WHERE id = ?', a.id)) insert('agents', { id: a.id, name: a.name, role: a.role, status: 'idle' });
    else run('UPDATE agents SET name = ?, role = ? WHERE id = ?', a.name, a.role, a.id);
  }
  if (!get('SELECT id FROM goals LIMIT 1') && !get("SELECT key FROM settings WHERE key = 'state:goals_seeded'")) {
    const q = new Date(); q.setMonth(q.getMonth() + 3);
    const due = q.toISOString().slice(0, 10);
    insert('goals', { title: 'Sign founding clients', metric: 'clients_won', target: 3, unit: 'clients', due });
    insert('goals', { title: 'Build a qualified pipeline', metric: 'leads_qualified', target: 25, unit: 'leads', due });
    insert('goals', { title: 'Reusable automation templates', metric: 'automations_built', target: 5, unit: 'templates', due });
    insert('goals', { title: 'Monthly recurring revenue', metric: 'revenue', target: 5000, unit: 'USD/mo', due });
    run(`INSERT OR REPLACE INTO settings (key, value) VALUES ('state:goals_seeded', 'true')`);
  }
  fs.mkdirSync(config.workspacesDir, { recursive: true });
}
