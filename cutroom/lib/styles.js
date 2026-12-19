// Edit "recipes". Claude decides WHAT goes in the edit (clips, trims, order,
// hook, caption); the recipe decides HOW it looks (pacing, captions,
// transitions, music, overlays). Add a style by adding an entry here.

export const STYLES = {
  grwm: {
    name: 'Get ready with me',
    description: 'Talking + mirror shots, jump cuts, product callouts, soft music',
    planning: 'Get-ready-with-me video. Keep the person talking to camera; cut pauses and dead air hard (jump cuts). Keep product shots short. Chronological order (start of routine → finished look). Hook should tease the final look or the occasion.',
    pacing: { minClip: 1.5, maxClip: 6 },
    keepAudio: true,
    captions: { effect: 'highlight', maxLength: 18, position: 'bottom' },
    transition: null,
    music: { mood: 'chill', volume: '12%' },
    hook: true,
    endCard: null,
  },
  vlog: {
    name: 'Day-in-the-life vlog',
    description: 'Fast montage, beat-synced cuts, location titles, voiceover kept',
    planning: 'Day-in-the-life / travel vlog. Open on the most visually striking shot. Mostly fast cuts (1–3 s) of B-roll; let talking moments run longer when the person says something interesting. Roughly chronological. End on a calm, pretty shot.',
    pacing: { minClip: 0.8, maxClip: 5 },
    keepAudio: true,
    captions: { effect: 'highlight', maxLength: 14, position: 'bottom' },
    transition: { type: 'fade', duration: 0.25 },
    music: { mood: 'upbeat', volume: '22%' },
    hook: true,
    endCard: null,
  },
  captions: {
    name: 'Simple captions',
    description: 'Your clip as-is, clean word-by-word captions, nothing else',
    planning: 'Captions-only edit. Use the clips in upload order, untrimmed unless a clip obviously starts or ends with dead air. Do not reorder or montage.',
    pacing: { minClip: 0.5, maxClip: 600 },
    keepAudio: true,
    captions: { effect: 'highlight', maxLength: 20, position: 'bottom' },
    transition: null,
    music: null,
    hook: false,
    endCard: null,
  },
  talking: {
    name: 'Talking head',
    description: 'Removes ums + pauses, tight captions, punchy hook',
    planning: 'Talking-head video. Keep only the clips/segments where the person is speaking to camera. Trim the slow start of each clip. The hook should state the main point or promise in under 8 words.',
    pacing: { minClip: 2, maxClip: 20 },
    keepAudio: true,
    captions: { effect: 'enlarge', maxLength: 12, position: 'center' },
    transition: null,
    music: { mood: 'chill', volume: '8%' },
    hook: true,
    endCard: null,
  },
  travel: {
    name: 'Travel montage',
    description: 'Cinematic, music-led, no talking, color grade',
    planning: 'Cinematic travel montage with no dialogue. Pick only the most beautiful, steady shots. Build energy: wide establishing shots first, details in the middle, golden-hour / sunset at the end.',
    pacing: { minClip: 1.2, maxClip: 4 },
    keepAudio: false,
    captions: null,
    transition: { type: 'fade', duration: 0.5 },
    music: { mood: 'cinematic', volume: '100%' },
    hook: true,
    endCard: null,
    colorFilter: { color_filter: 'contrast', color_filter_value: '12%' },
  },
  promo: {
    name: 'Product / promo',
    description: 'Hook, benefits, on-screen text, CTA end card',
    planning: 'Product promo. First 2 seconds must show the product or the result. Then 2–4 benefit shots. Close on the product with a clear call to action.',
    pacing: { minClip: 1, maxClip: 4 },
    keepAudio: true,
    captions: { effect: 'highlight', maxLength: 14, position: 'bottom' },
    transition: { type: 'slide', duration: 0.3 },
    music: { mood: 'upbeat', volume: '20%' },
    hook: true,
    endCard: { text: 'Link in bio', duration: 2 },
  },
};

export const MUSIC_MOODS = ['upbeat', 'chill', 'cinematic', 'emotional', 'none'];

export const ASPECTS = {
  '9:16': { width: 1080, height: 1920 },
  '1:1': { width: 1080, height: 1080 },
  '16:9': { width: 1920, height: 1080 },
};

export function publicStyles() {
  return Object.entries(STYLES).map(([id, s]) => ({ id, name: s.name, description: s.description }));
}
