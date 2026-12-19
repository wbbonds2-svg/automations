// Local video inspection with ffprobe/ffmpeg: duration, orientation, audio,
// and a few small JPEG frames per clip so Claude can "see" the footage.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';

const run = promisify(execFile);

export async function probe(file) {
  const { stdout } = await run('ffprobe', [
    '-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file,
  ]);
  const info = JSON.parse(stdout);
  const video = info.streams.find((s) => s.codec_type === 'video');
  if (!video) throw new Error('No video stream found');
  let width = Number(video.width);
  let height = Number(video.height);
  // Phones record landscape pixels + a rotation flag.
  const rotation = Math.abs(Number(
    video.tags?.rotate ?? video.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? 0,
  ));
  if (rotation === 90 || rotation === 270) [width, height] = [height, width];
  return {
    duration: Number(info.format.duration) || Number(video.duration) || 0,
    width,
    height,
    hasAudio: info.streams.some((s) => s.codec_type === 'audio'),
  };
}

// Frames at evenly spaced points, 512 px wide (small = cheap to send to Claude).
export async function extractFrames(file, duration, outDir, count = 3) {
  await fs.mkdir(outDir, { recursive: true });
  const frames = [];
  for (let i = 0; i < count; i++) {
    const t = duration * ((i + 0.5) / count);
    const out = path.join(outDir, `frame-${i}.jpg`);
    await run('ffmpeg', [
      '-v', 'error', '-y', '-ss', t.toFixed(2), '-i', file,
      '-frames:v', '1', '-vf', 'scale=512:-2', '-q:v', '5', out,
    ]);
    frames.push({ time: Number(t.toFixed(2)), file: out });
  }
  return frames;
}
