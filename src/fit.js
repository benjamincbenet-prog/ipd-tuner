// Pure logic for the fitting procedure: no three.js, no WebXR.
export const TRIALS = 4;
export const EXTRA = 2;
export const MOVED_MM = 0.4;   // wheel travel below this means "not reporting"
export const WIDE_SPREAD = 2;  // mm between picks before we call it uncertain

/** Lens spacing in mm from an XRViewerPose's views, or null. */
export function spacingFromViews(views) {
  const l = views.find(v => v.eye === 'left'), r = views.find(v => v.eye === 'right');
  if (!l || !r) return null;
  const a = l.transform.position, b = r.transform.position;
  const mm = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) * 1000;
  return mm > 40 && mm < 90 ? mm : null;
}

/** Alternate the starting end so overshoot in one direction cancels out. */
export const startEnd = i => (i % 2 ? 'widest' : 'narrowest');

export function summarize(picks) {
  if (!picks.length) return null;
  const s = [...picks].sort((a, b) => a - b), m = s.length >> 1;
  const median = s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  const spread = s[s.length - 1] - s[0];
  return { target: Math.round(median * 2) / 2, spread, certain: picks.length > 1 && spread <= WIDE_SPREAD };
}

/** Turn the check answers into one headline and one piece of advice, most fixable cause first. */
export function advise({ left, right, grid, lines }) {
  if (!left && !right) return { ok: false, title: 'Both eyes are blurry',
    body: 'Re-seat the headset, moving it up and down first, and wipe the lenses. Then start over.' };
  if (!left || !right) return { ok: false, title: `Your ${left ? 'right' : 'left'} eye is blurry`,
    body: 'Shift the headset a few millimetres sideways and check again. If it never clears, your eyes may sit unevenly '
      + 'or need different correction, which one wheel cannot fix.' };
  if (lines === 'double') return { ok: false, title: 'You are seeing double',
    body: 'Take a short rest, set the wheel to your best setting and check again. If lines still double, stop using '
      + 'this setting. If you also see double outside the headset, see an eye doctor.' };
  if (grid === 'side') return { ok: false, title: 'One side is worse than the other',
    body: 'The headset is probably sitting off-centre or tilted. Even out the side straps, then check again.' };
  return { ok: true, title: 'You are set', body: (grid === 'edges' ? 'Some softness all round the edges is normal. ' : '')
    + 'Note your number, in case someone else moves the wheel.' };
}

/** Tracks how far the reading travelled during one round. */
export class Travel {
  reset() { this.min = Infinity; this.max = -Infinity; }
  constructor() { this.reset(); }
  add(mm) { if (mm != null) { this.min = Math.min(this.min, mm); this.max = Math.max(this.max, mm); } }
  get moved() { return this.max - this.min >= MOVED_MM; }
}
