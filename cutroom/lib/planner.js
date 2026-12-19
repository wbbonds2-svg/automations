// Claude looks at frames from every clip + the user's brief and returns an
// edit decision list: which clips, which seconds, what order, plus the hook
// text and the post caption. Output is schema-constrained JSON, then checked
// and clamped in code so a bad plan can never produce a broken render.
import fs from 'node:fs/promises';
import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { STYLES, MUSIC_MOODS } from './styles.js';

const PlanSchema = z.object({
  title: z.string(),
  hook_text: z.string(),
  segments: z.array(z.object({
    clip_id: z.string(),
    trim_start: z.number(),
    trim_duration: z.number(),
    reason: z.string(),
  })),
  music_mood: z.enum(MUSIC_MOODS),
  post_caption: z.string(),
  hashtags: z.array(z.string()),
  edit_notes: z.array(z.string()),
});

function jsonSchema(clipIds) {
  return {
    type: 'object',
    additionalProperties: false,
    required: ['title', 'hook_text', 'segments', 'music_mood', 'post_caption', 'hashtags', 'edit_notes'],
    properties: {
      title: { type: 'string', description: 'Short internal title for this edit' },
      hook_text: { type: 'string', description: 'On-screen hook for the first ~2.5 s, max 6 words. Empty string if the style has no hook.' },
      segments: {
        type: 'array',
        description: 'The edit, in playback order. The same clip may appear more than once with different trims.',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['clip_id', 'trim_start', 'trim_duration', 'reason'],
          properties: {
            clip_id: { type: 'string', enum: clipIds },
            trim_start: { type: 'number', description: 'Seconds into the source clip where this segment starts' },
            trim_duration: { type: 'number', description: 'Length of the segment in seconds' },
            reason: { type: 'string', description: 'Why this shot, in a few words' },
          },
        },
      },
      music_mood: { type: 'string', enum: MUSIC_MOODS },
      post_caption: { type: 'string', description: 'Instagram/TikTok caption, in the creator\'s voice, 1–2 sentences, no hashtags' },
      hashtags: { type: 'array', items: { type: 'string' }, description: '3–6 hashtags without the # sign' },
      edit_notes: { type: 'array', items: { type: 'string' }, description: '3–5 short bullets on what you did, for the creator to read' },
    },
  };
}

const SYSTEM = `You are a senior short-form video editor for Instagram Reels and TikTok.
You receive raw clips (as a few still frames each, with timestamps and durations), an edit style, a target length and the creator's brief.
Return an edit decision list. Rules:
- The first segment is the hook: the most striking or intriguing shot. Viewers decide in 1–2 seconds.
- Skip frames that look blurry, dark, shaky, accidental (pocket shots, floor) or redundant.
- trim_start + trim_duration must stay inside the clip's duration. Prefer segments around the frame timestamps you actually saw.
- Hit the target length within about 10%, unless the style says to keep clips whole.
- Follow the brief over the style when they conflict.
- Write the caption like a real creator, not a brand. No emojis unless the brief asks for them.`;

const client = () => new Anthropic();

export async function planEdit({ clips, styleId, brief, targetSeconds, previous, feedback }) {
  const style = STYLES[styleId];
  if (!style) throw new Error(`Unknown style: ${styleId}`);
  if (process.env.MOCK_AI === '1') return sanitize(mockPlan(clips, style, targetSeconds), clips, style, targetSeconds);

  const framesPerClip = clips.length > 40 ? 1 : clips.length > 20 ? 2 : 3;
  const content = [];
  for (const c of clips) {
    const frames = c.frames.slice(0, framesPerClip);
    content.push({
      type: 'text',
      text: `Clip ${c.id} ("${c.originalName}"): ${c.duration.toFixed(1)} s, ${c.height > c.width ? 'portrait' : 'landscape'}, ${c.hasAudio ? 'has audio' : 'no audio'}. Frames at ${frames.map((f) => `${f.time}s`).join(', ')}:`,
    });
    for (const f of frames) {
      const data = (await fs.readFile(f.file)).toString('base64');
      content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } });
    }
  }
  let task = `STYLE: ${style.name}\n${style.planning}\nShots should be ${style.pacing.minClip}–${style.pacing.maxClip} s each.\n\nTARGET LENGTH: ${targetSeconds} seconds\n\nCREATOR'S BRIEF:\n${brief || '(none: use your judgement for this style)'}`;
  if (previous && feedback) {
    task += `\n\nThis is a REVISION. Your previous edit was:\n${JSON.stringify(previous)}\n\nThe creator asked for these changes:\n${feedback}\n\nKeep what they didn't ask to change.`;
  }
  content.push({ type: 'text', text: task });

  const response = await client().beta.messages.create({
    model: process.env.CLAUDE_MODEL || 'claude-opus-5-5',
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: jsonSchema(clips.map((c) => c.id)) } },
    system: SYSTEM,
    messages: [{ role: 'user', content }],
  });

  if (response.stop_reason === 'refusal') {
    throw new Error(`Claude declined to plan this edit${response.stop_details?.explanation ? `: ${response.stop_details.explanation}` : ''}`);
  }
  if (response.stop_reason === 'max_tokens') throw new Error('Edit plan was cut off (max_tokens). Try fewer clips.');
  const text = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  const plan = PlanSchema.parse(JSON.parse(text));
  return sanitize(plan, clips, style, targetSeconds, response.usage);
}

// Make the plan physically valid: known clips, trims inside the source,
// shot lengths inside the style's pacing, total near the target.
export function sanitize(plan, clips, style, targetSeconds, usage) {
  const byId = new Map(clips.map((c) => [c.id, c]));
  const keepWhole = style.pacing.maxClip >= 600;
  let segments = [];
  for (const s of plan.segments) {
    const clip = byId.get(s.clip_id);
    if (!clip || clip.duration < 0.3) continue;
    const start = Math.min(Math.max(0, s.trim_start || 0), Math.max(0, clip.duration - 0.3));
    const room = clip.duration - start;
    const min = Math.min(style.pacing.minClip, room);
    const dur = Math.min(Math.max(s.trim_duration || min, min), style.pacing.maxClip, room);
    segments.push({ clip_id: clip.id, trim_start: round(start), trim_duration: round(dur), reason: s.reason || '' });
  }
  if (!segments.length) segments = mockPlan(clips, style, targetSeconds).segments;

  if (!keepWhole && targetSeconds) {
    const limit = targetSeconds * 1.1;
    let total = 0;
    const kept = [];
    for (const s of segments) {
      if (total >= limit) break;
      const left = limit - total;
      if (s.trim_duration > left) {
        if (left < style.pacing.minClip) break;
        s.trim_duration = round(left);
      }
      kept.push(s);
      total += s.trim_duration;
    }
    segments = kept;
  }
  const hook = style.hook ? (plan.hook_text || '').split(/\s+/).filter(Boolean).slice(0, 8).join(' ') : '';
  return {
    ...plan,
    hook_text: hook,
    segments,
    hashtags: (plan.hashtags || []).map((h) => h.replace(/^#/, '').replace(/\s+/g, '')).filter(Boolean).slice(0, 8),
    total_seconds: round(segments.reduce((a, s) => a + s.trim_duration, 0)),
    usage: usage ? { input_tokens: usage.input_tokens, output_tokens: usage.output_tokens } : undefined,
  };
}

// No-AI plan: clips in upload order, evenly sized. Used by MOCK_AI=1 and as
// a last-resort fallback.
export function mockPlan(clips, style, targetSeconds) {
  const keepWhole = style.pacing.maxClip >= 600;
  const per = keepWhole ? Infinity : Math.max(style.pacing.minClip, Math.min(style.pacing.maxClip, (targetSeconds || 30) / Math.max(1, clips.length)));
  return {
    title: 'Draft edit',
    hook_text: style.hook ? 'Watch till the end' : '',
    segments: clips.map((c) => ({
      clip_id: c.id,
      trim_start: keepWhole ? 0 : Math.max(0, c.duration / 2 - per / 2),
      trim_duration: Math.min(per, c.duration),
      reason: 'upload order',
    })),
    music_mood: style.music?.mood || 'none',
    post_caption: 'New video is up.',
    hashtags: [],
    edit_notes: ['Rule-based draft (MOCK_AI=1): clips in upload order, evenly trimmed.'],
  };
}

const round = (n) => Math.round(n * 100) / 100;
