// Puts files somewhere Creatomate can download them from.
//   STORAGE=local → served by this app at PUBLIC_BASE_URL/media/...
//   STORAGE=s3    → any S3-compatible bucket (Cloudflare R2, AWS S3).
//                   Private by default: Creatomate gets a temporary signed
//                   link per render. Set S3_PUBLIC_BASE_URL only if the
//                   bucket is deliberately public.
import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';

export const LOCAL_MEDIA_DIR = path.resolve('uploads');
const SIGNED_URL_SECONDS = 7 * 24 * 3600; // longest a signed link may last

const CONTENT_TYPES = { '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.m4v': 'video/mp4', '.jpg': 'image/jpeg', '.webm': 'video/webm' };
const mode = () => process.env.STORAGE || 'local';

let s3Client;
async function s3() {
  if (!s3Client) {
    const { S3Client } = await import('@aws-sdk/client-s3');
    s3Client = new S3Client({
      region: process.env.S3_REGION || 'auto',
      endpoint: process.env.S3_ENDPOINT || undefined,
      // Custom endpoints (R2, MinIO): bucket in the path, the form they all accept.
      forcePathStyle: Boolean(process.env.S3_ENDPOINT),
      credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY },
    });
  }
  return s3Client;
}

// key: path inside storage, e.g. "p_abc/clip_1.mp4".
// Returns { key, url }; url is null for a private bucket (see urlFor).
export async function put(localFile, key) {
  if (mode() === 's3') {
    const { PutObjectCommand } = await import('@aws-sdk/client-s3');
    const stat = await fs.stat(localFile);
    await (await s3()).send(new PutObjectCommand({
      Bucket: process.env.S3_BUCKET,
      Key: key,
      Body: createReadStream(localFile),
      ContentLength: stat.size,
      ContentType: CONTENT_TYPES[path.extname(key).toLowerCase()] || 'application/octet-stream',
    }));
    const base = process.env.S3_PUBLIC_BASE_URL;
    return { key, url: base ? `${base.replace(/\/$/, '')}/${key}` : null };
  }
  const dest = path.join(LOCAL_MEDIA_DIR, key);
  await fs.mkdir(path.dirname(dest), { recursive: true });
  if (path.resolve(localFile) !== dest) await fs.copyFile(localFile, dest);
  return { key, url: `${(process.env.PUBLIC_BASE_URL || 'http://localhost:3000').replace(/\/$/, '')}/media/${key}` };
}

// The URL to hand Creatomate for a stored clip, made fresh for each render.
export async function urlFor(clip) {
  if (mode() === 's3' && !process.env.S3_PUBLIC_BASE_URL && clip.storageKey) {
    const { GetObjectCommand } = await import('@aws-sdk/client-s3');
    const { getSignedUrl } = await import('@aws-sdk/s3-request-presigner');
    return getSignedUrl(await s3(), new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: clip.storageKey }), { expiresIn: SIGNED_URL_SECONDS });
  }
  return clip.url;
}

export function storageWarning() {
  if (mode() === 's3') {
    const missing = ['S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'].filter((k) => !process.env[k]);
    return missing.length ? `STORAGE=s3 but missing: ${missing.join(', ')}` : null;
  }
  const base = process.env.PUBLIC_BASE_URL || 'http://localhost:3000';
  return /localhost|127\.0\.0\.1/.test(base)
    ? 'STORAGE=local with a localhost PUBLIC_BASE_URL: Creatomate cannot download your clips. Use a tunnel (ngrok/cloudflared) or STORAGE=s3.'
    : null;
}
