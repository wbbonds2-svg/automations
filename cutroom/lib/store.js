// Tiny JSON-file store. Good enough for one workspace; swap for Postgres/
// Supabase before you have multiple customers.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const FILE = path.resolve('data/db.json');
let db = { projects: {} };
try { db = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { /* first run */ }

let saving = Promise.resolve();
export function save() {
  saving = saving.then(async () => {
    await fs.promises.mkdir(path.dirname(FILE), { recursive: true });
    const tmp = `${FILE}.tmp`;
    await fs.promises.writeFile(tmp, JSON.stringify(db, null, 2));
    await fs.promises.rename(tmp, FILE);
  });
  return saving;
}

export const newId = (prefix) => `${prefix}_${crypto.randomBytes(6).toString('hex')}`;

export function createProject(name) {
  const p = { id: newId('p'), name: name || 'Untitled', createdAt: new Date().toISOString(), clips: [], edits: [] };
  db.projects[p.id] = p;
  save();
  return p;
}

export const getProject = (id) => db.projects[id];
export const listProjects = () => Object.values(db.projects).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
