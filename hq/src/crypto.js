// AES-256-GCM encryption for integration tokens stored in the database.
// Key comes from ENCRYPTION_KEY, or a random key generated once into data/.secret (mode 600).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

let key;
function getKey() {
  if (key) return key;
  if (config.encryptionKey) {
    key = crypto.createHash('sha256').update(config.encryptionKey).digest();
    return key;
  }
  const file = path.join(path.dirname(config.dbPath), '.secret');
  if (!fs.existsSync(file)) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  }
  key = crypto.createHash('sha256').update(fs.readFileSync(file, 'utf8').trim()).digest();
  return key;
}

export function encrypt(obj) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  const data = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), data].map((b) => b.toString('base64')).join('.');
}

export function decrypt(s) {
  if (!s) return null;
  const [iv, tag, data] = s.split('.').map((p) => Buffer.from(p, 'base64'));
  const d = crypto.createDecipheriv('aes-256-gcm', getKey(), iv);
  d.setAuthTag(tag);
  return JSON.parse(Buffer.concat([d.update(data), d.final()]).toString('utf8'));
}
