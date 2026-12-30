// Rule-based coaching feedback (v0 heuristics).
// Thresholds are deliberately generous ranges based on common coaching
// guidance, NOT medical/biomechanical truth. They are meant to be tuned once
// we look at real session data from your kids.

export const NORMS = {
  maxHeightRatio: 1.1,   // 1.0 = ball apex at hip/waist height. Coaches: "dribble at or below the waist".
  weakHandRatio: 0.8,    // weak hand should reach >= 80% of strong hand speed/volume
  maxRhythmCV: 0.25,     // bounce-to-bounce time variation; lower = steadier rhythm
  maxKneeAngle: 160,     // ~180 = straight legs; athletic stance is clearly bent
  maxHeadDownPct: 50,    // experimental: % of frames with head tilted down
  minBallCoverage: 70,   // below this the numbers aren't trustworthy
};

export function buildFeedback(s, drill = 'free') {
  const out = []; // {level: 'good'|'tip'|'warn', title, detail}
  if (s.ballCoverage < NORMS.minBallCoverage) {
    out.push({
      level: 'warn',
      title: `Ball only tracked in ${s.ballCoverage}% of frames`,
      detail: 'Stats below may be off. Try brighter light, plain background, and keep the whole body + ball in frame.',
    });
  }
  if (s.dribbles < 5) {
    out.push({ level: 'warn', title: 'Too few dribbles detected to analyse', detail: 'Try a longer set (30s+) facing the camera.' });
    return out;
  }

  if (s.avgHeight != null) {
    if (s.avgHeight > NORMS.maxHeightRatio)
      out.push({ level: 'tip', title: 'Dribble is above the waist', detail: `Average top of dribble is ${Math.round(s.avgHeight * 100)}% of waist height. Push the ball harder and keep it at or below the waist for control.` });
    else
      out.push({ level: 'good', title: 'Good dribble height', detail: `Average top of dribble is ${Math.round(s.avgHeight * 100)}% of waist height.` });
  }

  const L = s.left, R = s.right;
  if (drill === 'free' || drill === 'crossover') {
    if (L.count + R.count >= 10) {
      const strong = L.count >= R.count ? L : R, weak = L.count >= R.count ? R : L;
      const weakName = L.count >= R.count ? 'right' : 'left';
      if (weak.count < strong.count * NORMS.weakHandRatio)
        out.push({ level: 'tip', title: `Use your ${weakName} hand more`, detail: `${weak.count} vs ${strong.count} dribbles. Add a 30s ${weakName}-hand pound drill every session.` });
      else out.push({ level: 'good', title: 'Balanced hand usage', detail: `Left ${L.count} / Right ${R.count}.` });
    }
  }
  if (L.perSec && R.perSec) {
    const slow = L.perSec < R.perSec ? 'left' : 'right';
    const ratio = Math.min(L.perSec, R.perSec) / Math.max(L.perSec, R.perSec);
    if (ratio < NORMS.weakHandRatio)
      out.push({ level: 'tip', title: `${slow[0].toUpperCase() + slow.slice(1)} hand is ${Math.round((1 - ratio) * 100)}% slower`, detail: 'Do quick low pound dribbles with that hand to build speed.' });
  }
  if (drill === 'right' && L.count > R.count * 0.2)
    out.push({ level: 'tip', title: 'Left hand crept in', detail: `This was a right-hand drill but ${L.count} dribbles looked left-handed.` });
  if (drill === 'left' && R.count > L.count * 0.2)
    out.push({ level: 'tip', title: 'Right hand crept in', detail: `This was a left-hand drill but ${R.count} dribbles looked right-handed.` });
  if (drill === 'crossover' && s.crossovers < s.dribbles * 0.5)
    out.push({ level: 'tip', title: 'Fewer crossovers than expected', detail: `${s.crossovers} hand switches in ${s.dribbles} dribbles. Every bounce should switch hands.` });

  if (s.rhythmCV != null) {
    if (s.rhythmCV > NORMS.maxRhythmCV)
      out.push({ level: 'tip', title: 'Rhythm is uneven', detail: `Bounce timing varies by ${Math.round(s.rhythmCV * 100)}%. Try to keep a steady beat (count out loud or use music).` });
    else out.push({ level: 'good', title: 'Steady rhythm', detail: `Bounce timing varies by only ${Math.round(s.rhythmCV * 100)}%.` });
  }
  if (s.avgKnee != null) {
    if (s.avgKnee > NORMS.maxKneeAngle)
      out.push({ level: 'tip', title: 'Standing too tall', detail: `Average knee angle ${s.avgKnee}° (180° = straight). Bend the knees and get low in an athletic stance.` });
    else out.push({ level: 'good', title: 'Nice athletic stance', detail: `Average knee angle ${s.avgKnee}°.` });
  }
  if (s.headDownPct != null && s.headDownPct > NORMS.maxHeadDownPct)
    out.push({ level: 'tip', title: 'Eyes up! (experimental)', detail: `Head looked down in about ${s.headDownPct}% of frames. Try to look at the camera while dribbling.` });
  return out;
}
