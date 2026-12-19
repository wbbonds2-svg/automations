// Puts files somewhere Creatomate can download them from.
//   STORAGE=local → served by this app at PUBLIC_BASE_URL/media/...
//   STORAGE=s3    → any S3-compatible bucket (AWS S3, Cloudflare R2)
import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';

export const LOCAL_MEDIA_DIR = path.resolve('uploads');

const CONTENT_TYPES = { '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.m4v': 'video/mp4', '.jpg': 'image/jpeg', '.webm': 'video/webm' };

let s3Client;
async function s3() {
  if (!s3Client) {
    const { S3Client } = await import('@aws-sdk/client-s3');
    s3Client = new S3Client({
      region: process.env.S3_REGION || 'auto',
      endpoint: process.env.S3_ENDPOINT || undefined,
      credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY },
    });
  }
  return s3Client;
}

// key: path inside storage, e.g. "p_abc/clip_1.mp4". Returns the public URL.
export async function put(localFile, key) {
  const mode = process.env.STORAGE || 'local';
  if (mode === 's3') {
    const { PutObjectCommand } = await import('@aws-sdk/client-s3');
    const stat = await fs.stat(localFile);
    await (await s3()).send(new PutObjectCommand({
      Bucket: process.env.S3_BUCKET,
      Key: key,
      Body: createReadStream(localFile),
      ContentLength: stat.size,
      ContentType: CONTENT_TYPES[path.extname(key).toLowerCase()] || 'application/octet-stream',
    }));
    return `${process.env.S3_PUBLIC_BASE_URL.replace(/\/$/, '')}/${key}`;
  }
  const dest = path.join(LOCAL_MEDIA_DIR, key);
  await fs.mkdir(path.dirname(dest), { recursive: true });
  if (path.resolve(localFile) !== dest) await fs.copyFile(localFile, dest);
  return `${(process.env.PUBLIC_BASE_URL || 'http://localhost:3000').replace(/\/$/, '')}/media/${key}`;
}

export function storageWarning() {
  const mode = process.env.STORAGE || 'local';
  if (mode === 's3') {
    const missing = ['S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY', 'S3_PUBLIC_BASE_URL'].filter((k) => !process.env[k]);
    return missing.length ? `STORAGE=s3 but missing: ${missing.join(', ')}` : null;
  }
  const base = process.env.PUBLIC_BASE_URL || 'http://localhost:3000';
  return /localhost|127\.0\.0\.1/.test(base)
    ? 'STORAGE=local with a localhost PUBLIC_BASE_URL: Creatomate cannot download your clips. Use a tunnel (ngrok/cloudflared) or STORAGE=s3.'
    : null;
}
