import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitize, mockPlan } from '../lib/planner.js';
import { buildRenderScript } from '../lib/renderscript.js';
import { STYLES } from '../lib/styles.js';

const clips = [
  { id: 'clip_a', url: 'https://cdn.example/a.mp4', duration: 12, width: 1080, height: 1920, hasAudio: true },
  { id: 'clip_b', url: 'https://cdn.example/b.mp4', duration: 4, width: 1920, height: 1080, hasAudio: false },
  { id: 'clip_c', url: 'https://cdn.example/c.mp4', duration: 30, width: 1080, height: 1920, hasAudio: true },
];
const basePlan = (segments) => ({ title: 't', hook_text: 'LA in 48 hours no really', segments, music_mood: 'upbeat', post_caption: 'c', hashtags: ['#LA', 'vlog life'], edit_notes: [] });

test('sanitize drops unknown clips and clamps trims inside the source', () => {
  const plan = sanitize(basePlan([
    { clip_id: 'nope', trim_start: 0, trim_duration: 2, reason: '' },
    { clip_id: 'clip_b', trim_start: 3.9, trim_duration: 9, reason: '' },
    { clip_id: 'clip_a', trim_start: -5, trim_duration: 0.1, reason: '' },
  ]), clips, STYLES.vlog, 30);
  assert.equal(plan.segments.length, 2);
  const [b, a] = plan.segments;
  assert.ok(b.trim_start + b.trim_duration <= 4 + 1e-9, 'stays inside clip_b');
  assert.equal(a.trim_start, 0);
  assert.ok(a.trim_duration >= STYLES.vlog.pacing.minClip, 'respects min shot length');
  assert.deepEqual(plan.hashtags, ['LA', 'vloglife']);
});

test('sanitize trims the edit to about the target length', () => {
  const segs = Array.from({ length: 20 }, (_, i) => ({ clip_id: 'clip_c', trim_start: i, trim_duration: 4, reason: '' }));
  const plan = sanitize(basePlan(segs), clips, STYLES.vlog, 15);
  assert.ok(plan.total_seconds <= 15 * 1.1 + 1e-9, `total ${plan.total_seconds}`);
  assert.ok(plan.total_seconds >= 13, `total ${plan.total_seconds}`);
});

test('sanitize falls back to a rule-based plan when nothing is usable', () => {
  const plan = sanitize(basePlan([]), clips, STYLES.captions, 30);
  assert.equal(plan.segments.length, 3);
  assert.equal(plan.segments[2].trim_duration, 30, 'captions style keeps clips whole');
  assert.equal(plan.hook_text, '', 'captions style has no hook');
});

test('render script: one composition per shot, captions only where there is speech', () => {
  const plan = sanitize(mockPlan(clips, STYLES.vlog, 12), clips, STYLES.vlog, 12);
  const rs = buildRenderScript({ plan, styleId: 'vlog', clips, aspect: '9:16', brand: { accent: '#C6F24E', music: { upbeat: 'https://cdn.example/m.mp3' } } });
  assert.equal(rs.width, 1080); assert.equal(rs.height, 1920);
  const comps = rs.elements.filter((e) => e.type === 'composition');
  assert.equal(comps.length, plan.segments.length);
  comps.forEach((c, i) => {
    assert.equal(c.track, 1);
    const v = c.elements[0];
    assert.equal(v.type, 'video');
    assert.equal(v.trim_duration, plan.segments[i].trim_duration);
    const cap = c.elements.find((e) => e.transcript_source);
    const clip = clips.find((x) => x.id === plan.segments[i].clip_id);
    assert.equal(Boolean(cap), clip.hasAudio, 'captions iff clip has audio');
    if (cap) assert.equal(cap.transcript_source, v.id);
    assert.equal(Boolean(c.animations), i > 0, 'transition on every shot but the first');
  });
  assert.ok(rs.elements.find((e) => e.type === 'text' && e.track === 2), 'hook overlay');
  const music = rs.elements.find((e) => e.type === 'audio');
  assert.equal(music.source, 'https://cdn.example/m.mp3');
});

test('render script: travel mutes audio, no captions; promo gets an end card', () => {
  const travel = buildRenderScript({ plan: sanitize(mockPlan(clips, STYLES.travel, 10), clips, STYLES.travel, 10), styleId: 'travel', clips, aspect: '16:9' });
  assert.equal(travel.width, 1920);
  for (const c of travel.elements.filter((e) => e.type === 'composition')) {
    assert.equal(c.elements[0].volume, '0%');
    assert.equal(c.elements.length, 1);
  }
  assert.ok(!travel.elements.some((e) => e.type === 'audio'), 'no music URL configured → no audio element');
  const promo = buildRenderScript({ plan: sanitize(mockPlan(clips, STYLES.promo, 10), clips, STYLES.promo, 10), styleId: 'promo', clips });
  assert.ok(promo.elements.find((e) => e.track === 3 && e.text === 'Link in bio'));
});
