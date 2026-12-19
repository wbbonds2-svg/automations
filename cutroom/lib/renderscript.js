// Turns (plan + style + clips) into a Creatomate RenderScript.
// Layout of tracks:
//   1  the cut: one composition per segment (video + its auto captions)
//   2  hook text over the first seconds
//   3  end card (promo style)
//   4  music bed
import { STYLES, ASPECTS } from './styles.js';

const CAPTION_Y = { bottom: '74%', center: '50%' };

export function buildRenderScript({ plan, styleId, clips, aspect = '9:16', brand = {} }) {
  const style = STYLES[styleId];
  if (!style) throw new Error(`Unknown style: ${styleId}`);
  const size = ASPECTS[aspect] || ASPECTS['9:16'];
  const font = brand.font || 'Montserrat';
  const accent = brand.accent || '#C6F24E';
  const byId = new Map(clips.map((c) => [c.id, c]));

  const elements = [];
  plan.segments.forEach((seg, i) => {
    const clip = byId.get(seg.clip_id);
    if (!clip) return;
    const videoId = `seg-${i}-video`;
    const inner = [{
      id: videoId,
      type: 'video',
      source: clip.url,
      trim_start: seg.trim_start,
      trim_duration: seg.trim_duration,
      fit: 'cover',
      volume: style.keepAudio ? '100%' : '0%',
      ...(style.colorFilter || {}),
    }];
    if (style.captions && style.keepAudio && clip.hasAudio) {
      inner.push({
        type: 'text',
        transcript_source: videoId,
        transcript_effect: style.captions.effect,
        transcript_maximum_length: style.captions.maxLength,
        transcript_color: accent,
        y: CAPTION_Y[style.captions.position] || CAPTION_Y.bottom,
        width: '84%',
        height: '30%',
        x_alignment: '50%',
        y_alignment: '50%',
        font_family: font,
        font_weight: '800',
        font_size: '7.5 vmin',
        fill_color: '#ffffff',
        stroke_color: '#000000',
        stroke_width: '1.4 vmin',
      });
    }
    const comp = { type: 'composition', track: 1, duration: seg.trim_duration, elements: inner };
    if (style.transition && i > 0) {
      comp.animations = [{ time: 'start', duration: style.transition.duration, transition: true, type: style.transition.type }];
    }
    elements.push(comp);
  });

  const total = plan.segments.reduce((a, s) => a + s.trim_duration, 0);

  if (plan.hook_text) {
    elements.push({
      type: 'text',
      track: 2,
      time: 0,
      duration: Math.min(2.5, total),
      text: plan.hook_text,
      y: '18%',
      width: '86%',
      x_alignment: '50%',
      y_alignment: '50%',
      font_family: font,
      font_weight: '800',
      font_size: '8.5 vmin',
      fill_color: '#0E0E11',
      background_color: accent,
      background_x_padding: '30%',
      background_y_padding: '18%',
      background_border_radius: '20%',
      animations: [{ time: 'start', duration: 0.4, type: 'scale', start_scale: '80%', easing: 'quadratic-out' }],
    });
  }

  if (style.endCard) {
    const d = Math.min(style.endCard.duration, total);
    elements.push({
      type: 'text',
      track: 3,
      time: Math.max(0, total - d),
      duration: d,
      text: style.endCard.text,
      y: '50%',
      width: '80%',
      x_alignment: '50%',
      y_alignment: '50%',
      font_family: font,
      font_weight: '800',
      font_size: '11 vmin',
      fill_color: '#ffffff',
      background_color: 'rgba(0,0,0,0.55)',
      background_x_padding: '40%',
      background_y_padding: '30%',
      animations: [{ time: 'start', duration: 0.4, type: 'fade' }],
    });
  }

  const musicUrl = style.music && plan.music_mood !== 'none' ? brand.music?.[plan.music_mood] || brand.music?.[style.music.mood] : null;
  if (musicUrl) {
    elements.push({
      type: 'audio',
      track: 4,
      time: 0,
      duration: total,
      source: musicUrl,
      volume: style.music.volume,
      audio_fade_out: Math.min(1.5, total / 4),
    });
  }

  return {
    output_format: 'mp4',
    width: size.width,
    height: size.height,
    frame_rate: 30,
    elements,
  };
}
