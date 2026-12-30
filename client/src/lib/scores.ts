import type { ScoreScale } from './types';

/** Canonical score is 0-100 (null = unrated). All scales convert through it. */
export function clampScore(n: number): number {
  return Math.min(100, Math.max(0, Math.round(n)));
}

/** Format a canonical score for display in the chosen scale. */
export function formatScore(score: number | null, scale: ScoreScale): string {
  if (score == null) return '—';
  if (scale === 'hundred') return String(score);
  if (scale === 'ten') return (score / 10).toFixed(score % 10 === 0 ? 0 : 1);
  const stars = score / 20;
  const full = Math.floor(stars);
  const half = stars - full >= 0.25 && stars - full < 0.75;
  return '★'.repeat(full) + (half ? '½' : '') + (full === 0 && !half ? '☆' : '');
}

/** Selectable values per scale, as canonical scores with labels. */
export function scoreOptions(scale: ScoreScale): { value: number; label: string }[] {
  if (scale === 'hundred') {
    return Array.from({ length: 101 }, (_, i) => ({ value: i, label: String(i) }));
  }
  if (scale === 'ten') {
    return Array.from({ length: 20 }, (_, i) => {
      const v = (i + 1) * 5; // 0.5 steps on the 10-point scale
      return { value: v, label: (v / 10).toFixed(1).replace(/\.0$/, '') };
    });
  }
  return Array.from({ length: 10 }, (_, i) => {
    const v = (i + 1) * 10; // half-star steps
    return { value: v, label: formatScore(v, 'stars') + ` (${(v / 20).toFixed(1)})` };
  });
}

/** Snap an arbitrary canonical score to the nearest selectable step of a scale. */
export function snapToScale(score: number, scale: ScoreScale): number {
  if (scale === 'hundred') return clampScore(score);
  const step = scale === 'ten' ? 5 : 10;
  return clampScore(Math.round(score / step) * step);
}

export function scaleLabel(scale: ScoreScale): string {
  return scale === 'ten' ? '10-point' : scale === 'hundred' ? '100-point' : '5-star';
}
