// Preflight: tests every key and connection before you spend money on a
// render. Run with `npm run check`. Nothing here is billed except one tiny
// file written to (and deleted from) your bucket.
import 'dotenv/config';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const run = promisify(execFile);
let failed = 0;
const ok = (m) => console.log(`  ✓ ${m}`);
const bad = (m, fix) => { failed++; console.log(`  ✗ ${m}${fix ? `\n      → ${fix}` : ''}`); };

console.log('\nCutroom preflight\n');

// 1. ffmpeg
try {
  await run('ffmpeg', ['-version']); await run('ffprobe', ['-version']);
  ok('ffmpeg + ffprobe installed');
} catch {
  bad('ffmpeg not found', 'Mac: brew install ffmpeg · Windows: winget install ffmpeg · Linux: apt install ffmpeg');
}

// 2. Claude
if (process.env.MOCK_AI === '1') ok('Claude skipped (MOCK_AI=1)');
else {
  try {
    const { default: Anthropic } = await import('@anthropic-ai/sdk');
    const model = process.env.CLAUDE_MODEL || 'claude-opus-5-5';
    await new Anthropic().models.retrieve(model);
    ok(`Claude key works, ${model} available`);
  } catch (e) {
    bad(`Claude: ${e.message}`,
      e.status === 401 ? 'ANTHROPIC_API_KEY is wrong or revoked' : e.status === 404 ? 'Model not available on this account: set CLAUDE_MODEL' : 'Check ANTHROPIC_API_KEY in .env and that billing is set up at console.anthropic.com');
  }
}

// 3. Creatomate
if (process.env.DRY_RUN === '1') ok('Creatomate skipped (DRY_RUN=1)');
else if (!process.env.CREATOMATE_API_KEY) bad('CREATOMATE_API_KEY is empty', 'Creatomate dashboard → Project settings → API key');
else {
  try {
    const res = await fetch('https://api.creatomate.com/v1/templates', { headers: { Authorization: `Bearer ${process.env.CREATOMATE_API_KEY}` } });
    if (res.status === 401 || res.status === 403) bad(`Creatomate rejected the key (HTTP ${res.status})`, 'Copy the API key again from Project settings');
    else if (!res.ok) bad(`Creatomate answered HTTP ${res.status}`, (await res.text()).slice(0, 200));
    else ok('Creatomate key works');
  } catch (e) { bad(`Can't reach Creatomate: ${e.message}`); }
}

// 4. Storage: upload a tiny file, fetch it back through the same kind of link Creatomate gets, delete it.
const { put, urlFor, storageWarning } = await import('./lib/storage.js');
const warn = storageWarning();
if (warn) bad(warn);
else if ((process.env.STORAGE || 'local') !== 's3') ok(`Storage: local, served at ${process.env.PUBLIC_BASE_URL} (make sure that URL is reachable from the internet)`);
else {
  const key = `_preflight/${Date.now()}.txt`;
  const tmp = path.join(os.tmpdir(), 'cutroom-preflight.txt');
  await fs.writeFile(tmp, 'cutroom preflight');
  try {
    const stored = await put(tmp, key);
    ok(`Uploaded test file to bucket "${process.env.S3_BUCKET}"`);
    const url = await urlFor({ storageKey: key, url: stored.url });
    const res = await fetch(url);
    if (res.ok && (await res.text()) === 'cutroom preflight') ok(`Download link works (${process.env.S3_PUBLIC_BASE_URL ? 'public' : 'private bucket, signed link'})`);
    else bad(`Download link returned HTTP ${res.status}`, process.env.S3_PUBLIC_BASE_URL ? 'S3_PUBLIC_BASE_URL is set but the bucket is not public: clear it to use signed links' : 'Token needs Object Read & Write on this bucket');
    const { DeleteObjectCommand, S3Client } = await import('@aws-sdk/client-s3');
    await new S3Client({
      region: process.env.S3_REGION || 'auto', endpoint: process.env.S3_ENDPOINT || undefined, forcePathStyle: Boolean(process.env.S3_ENDPOINT),
      credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY },
    }).send(new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }));
  } catch (e) {
    const name = e.name || '';
    bad(`Bucket${e.$metadata?.httpStatusCode ? ` (HTTP ${e.$metadata.httpStatusCode})` : ''}: ${e.message.split('\n')[0]}`,
      /NoSuchBucket/.test(name) ? 'S3_BUCKET name is wrong'
        : /InvalidAccessKeyId|SignatureDoesNotMatch|Unauthorized|AccessDenied/.test(name + e.message) ? 'Access key/secret wrong, or the token is not scoped to this bucket with Object Read & Write'
          : /ENOTFOUND|getaddrinfo/.test(e.message) ? 'S3_ENDPOINT is wrong: https://<ACCOUNT_ID>.r2.cloudflarestorage.com'
            : 'Check the S3_* values in .env');
  } finally { await fs.rm(tmp, { force: true }); }
}

console.log(failed ? `\n${failed} problem(s) to fix before rendering.\n` : '\nAll good. Run `npm start` and make your first edit.\n');
process.exit(failed ? 1 : 0);
