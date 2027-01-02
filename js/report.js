// Unified Player Report Card generator (aggregates all drills for a player).
// Produces 5 skill pillars (0..100), plain-English strong points, weak points,
// and concrete next-drill recommendations.

const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, Math.round(v)));

export function buildPlayerReport(sessions, age = 10) {
  if (!sessions || !sessions.length) return null;
  const recent = sessions.slice(0, 20);
  const valid = recent.filter((s) => s.summary && s.summary.dribbles >= 5);
  if (!valid.length) return null;

  const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);

  // 1. Control (low bounce height relative to waist + tracking consistency)
  const heights = valid.map((s) => s.summary.avgHeight).filter((v) => v != null);
  const avgH = avg(heights);
  const control = avgH != null ? clamp(115 - (avgH - 0.5) * 85) : 70;

  // 2. Hand Speed (dribbles per sec, scaled gently by age)
  const targetRate = age <= 8 ? 2.2 : age <= 12 ? 3.0 : 3.6;
  const rates = valid.map((s) => s.summary.perSec).filter((v) => v > 0);
  const avgRate = avg(rates) || 0;
  const speed = clamp((avgRate / targetRate) * 88);

  // 3. Weak-Hand Balance (L vs R across all sessions)
  const totalL = valid.reduce((a, s) => a + (s.summary.left?.count || 0), 0);
  const totalR = valid.reduce((a, s) => a + (s.summary.right?.count || 0), 0);
  const balance = totalL + totalR >= 10
    ? clamp((Math.min(totalL, totalR) / Math.max(totalL, totalR)) * 100)
    : 75;

  // 4. Athletic Stance (knee angle: ~140-155 good, 175+ straight)
  const knees = valid.map((s) => s.summary.avgKnee).filter((v) => v != null);
  const avgK = avg(knees);
  const stance = avgK != null ? clamp(100 - Math.max(0, avgK - 148) * 2.8) : 75;

  // 5. Rhythm & Endurance
  const cvs = valid.map((s) => s.summary.rhythmCV).filter((v) => v != null);
  const avgCV = avg(cvs);
  const rhythm = avgCV != null ? clamp(105 - avgCV * 130) : 75;

  const pillars = [
    { key: 'control', label: 'Ball Control', score: control },
    { key: 'speed', label: 'Hand Speed', score: speed },
    { key: 'balance', label: '2-Hand Balance', score: balance },
    { key: 'stance', label: 'Athletic Stance', score: stance },
    { key: 'rhythm', label: 'Rhythm', score: rhythm },
  ];

  const sorted = [...pillars].sort((a, b) => b.score - a.score);
  const strong = [];
  const weak = [];
  const recs = [];

  for (const p of sorted) {
    if (p.score >= 78) {
      if (p.key === 'control') strong.push('Keeps the ball low and protected below the waist.');
      if (p.key === 'speed') strong.push(`Great dribble pace (${avgRate.toFixed(1)} dribbles/sec).`);
      if (p.key === 'balance') strong.push(`Balanced both hands (${totalL} left / ${totalR} right).`);
      if (p.key === 'stance') strong.push('Stays low in a strong, bent-knee basketball stance.');
      if (p.key === 'rhythm') strong.push('Smooth, steady dribble beat.');
    }
  }
  if (!strong.length) strong.push(`Showing up and putting in reps (${valid.length} sessions completed)!`);

  const weakHand = totalL < totalR ? 'left' : 'right';
  for (const p of [...pillars].sort((a, b) => a.score - b.score)) {
    if (p.score < 75) {
      if (p.key === 'balance') {
        weak.push(`${weakHand[0].toUpperCase() + weakHand.slice(1)} hand gets fewer reps (${Math.min(totalL, totalR)} vs ${Math.max(totalL, totalR)}).`);
        recs.push({ drillId: 'pounds', reason: `Build up your ${weakHand} hand power` });
      } else if (p.key === 'stance') {
        weak.push('Standing a bit too tall during drills.');
        recs.push({ drillId: 'in_out', reason: 'Forces you to drop your hips low' });
      } else if (p.key === 'control') {
        weak.push('Dribble bounces a little high near/above the waist.');
        recs.push({ drillId: 'v_dribble', reason: 'Tightens low ball control' });
      } else if (p.key === 'speed') {
        weak.push('Hand speed has room to get quicker.');
        recs.push({ drillId: 'speed', reason: '20s max-speed sprint builds fast hands' });
      } else if (p.key === 'rhythm') {
        weak.push('Bounce timing speeds up and slows down.');
        recs.push({ drillId: 'two_cross', reason: 'Builds a steady 1-2-CROSS beat' });
      }
    }
  }
  if (!weak.length) weak.push('All core skills look solid — time to level up to harder combos!');
  if (!recs.length) recs.push({ drillId: 'inout_cross', reason: 'Challenge yourself with game-speed combos' });

  const overall = Math.round(pillars.reduce((a, p) => a + p.score, 0) / pillars.length);
  const totalDribbles = sessions.reduce((a, s) => a + (s.summary?.dribbles || 0), 0);

  return {
    overall,
    totalSessions: sessions.length,
    totalDribbles,
    pillars,
    strong: strong.slice(0, 3),
    weak: weak.slice(0, 3),
    recommendations: recs.slice(0, 2),
  };
}
