// Isolated builder workspaces: each is a folder under WORKSPACES_DIR. Paths are confined to the
// workspace root (no traversal, no symlinks out). Nothing here is ever executed or deployed.
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';

const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9-_]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
const SECRET_RE = /(sk-ant-[a-z0-9-_]{10,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|ghp_[A-Za-z0-9]{20,}|xox[bap]-[A-Za-z0-9-]{10,})/;

function root(ws) {
  const name = slug(ws);
  if (!name) throw new Error('Invalid workspace name.');
  const dir = path.join(config.workspacesDir, name);
  return { name, dir };
}

function resolveIn(dir, p) {
  const rel = String(p || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!rel || rel.split('/').some((seg) => seg === '..' || seg === '')) throw new Error('Invalid path.');
  const full = path.resolve(dir, rel);
  if (!full.startsWith(dir + path.sep)) throw new Error('Path escapes the workspace.');
  return { rel, full };
}

function walk(dir, base = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isSymbolicLink()) continue;
    if (e.isDirectory()) walk(full, base, out);
    else out.push({ path: path.relative(base, full).replace(/\\/g, '/'), bytes: fs.statSync(full).size, modified: fs.statSync(full).mtime.toISOString() });
  }
  return out;
}

export function wsList(ws) {
  const { name, dir } = root(ws);
  return { workspace: name, files: walk(dir) };
}

export function wsRead(ws, p) {
  const { dir } = root(ws);
  const { rel, full } = resolveIn(dir, p);
  if (!fs.existsSync(full) || fs.lstatSync(full).isSymbolicLink()) throw new Error('File not found.');
  return { path: rel, content: fs.readFileSync(full, 'utf8').slice(0, 100000) };
}

export function wsWrite(ws, p, content) {
  const { name, dir } = root(ws);
  const { rel, full } = resolveIn(dir, p);
  const text = String(content ?? '');
  if (Buffer.byteLength(text) > 200_000) throw new Error('File too large (200 KB max).');
  if (SECRET_RE.test(text)) throw new Error('Content looks like it contains a secret/credential. Use environment variable placeholders instead.');
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, text);
  return { workspace: name, path: rel, bytes: Buffer.byteLength(text) };
}

export function listWorkspaces() {
  if (!fs.existsSync(config.workspacesDir)) return [];
  return fs.readdirSync(config.workspacesDir, { withFileTypes: true }).filter((e) => e.isDirectory())
    .map((e) => ({ name: e.name, files: walk(path.join(config.workspacesDir, e.name)) }));
}
