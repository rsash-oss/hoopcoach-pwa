// Age-aware, kid-friendly coaching feedback grounded in coaching norms.
// Adjusts expectations gently for ages 6-8, 9-12, and 13+.

export function normsForAge(age = 10) {
  if (age <= 8) {
    return { maxHeightRatio: 1.25, weakHandRatio: 0.65, maxRhythmCV: 0.35, maxKneeAngle: 168, minBallCoverage: 65 };
  }
  if (age <= 12) {
    return { maxHeightRatio: 1.12, weakHandRatio: 0.75, maxRhythmCV: 0.32, maxKneeAngle: 162, minBallCoverage: 70 };
  }
  return { maxHeightRatio: 1.05, weakHandRatio: 0.82, maxRhythmCV: 0.28, maxKneeAngle: 156, minBallCoverage: 70 };
}

export function buildFeedback(s, drill = 'free', age = 10, prevBest = null) {
  const N = normsForAge(age);
  const out = []; // {level: 'good'|'tip'|'warn', title, detail}

  if (prevBest != null && s.dribbles > prevBest) {
    out.push({
      level: 'good',
      title: `New Personal Best! (+${s.dribbles - prevBest} dribbles)`,
      detail: `You beat your old record of ${prevBest} dribbles. Way to work!`,
    });
  }

  if (s.ballCoverage < N.minBallCoverage) {
    out.push({
      level: 'warn',
      title: `Camera lost the ball sometimes (${s.ballCoverage}%)`,
      detail: 'Try brighter light and tap the ball once on screen before starting.',
    });
  }
  if (s.dribbles < 5) {
    out.push({ level: 'warn', title: 'Need a few more dribbles!', detail: 'Try a 30-second drill standing 6–8 feet back.' });
    return out;
  }

  if (s.avgHeight != null) {
    const cmTxt = s.avgHeightCm ? ` (~${s.avgHeightCm} cm)` : '';
    if (s.avgHeight > N.maxHeightRatio) {
      out.push({
        level: 'tip',
        title: 'Keep the ball a little lower',
        detail: `Your bounces reached ${Math.round(s.avgHeight * 100)}% of waist height${cmTxt}. Push the ball down below your waist so defenders can't steal it!`,
      });
    } else {
      out.push({
        level: 'good',
        title: 'Awesome low dribble!',
        detail: `You kept the ball at ${Math.round(s.avgHeight * 100)}% of waist height${cmTxt}.`,
      });
    }
  }

  const L = s.left, R = s.right;
  if ((drill === 'free' || drill === 'crossover' || drill === 'targets') && L.count + R.count >= 10) {
    const strong = L.count >= R.count ? L : R, weak = L.count >= R.count ? R : L;
    const weakName = L.count >= R.count ? 'right' : 'left';
    if (weak.count < strong.count * N.weakHandRatio) {
      out.push({
        level: 'tip',
        title: `Give your ${weakName} hand more turns`,
        detail: `${weak.count} vs ${strong.count} dribbles. Try a quick 30s ${weakName}-hand drill next!`,
      });
    } else {
      out.push({ level: 'good', title: 'Great two-hand balance!', detail: `Left ${L.count} / Right ${R.count}.` });
    }
  }

  if ((drill === 'right' || drill === 'v_right') && L.count > R.count * 0.25)
    out.push({ level: 'tip', title: 'Left hand snuck in!', detail: `Try keeping all bounces on your right hand (${R.count} right / ${L.count} left).` });
  if ((drill === 'left' || drill === 'v_left') && R.count > L.count * 0.25)
    out.push({ level: 'tip', title: 'Right hand snuck in!', detail: `Try keeping all bounces on your left hand (${L.count} left / ${R.count} right).` });

  if ((drill === 'v_right' || drill === 'v_left' || drill === 'v_dribble' || drill === 'in_out') && (s.moves?.v_dribble || 0) < 3) {
    out.push({ level: 'tip', title: 'Make the side-to-side fake wider!', detail: 'Push the ball further toward the middle of your body before pulling it back.' });
  }
  if (s.targetStats && s.targetStats.reps > 0) {
    const ts = s.targetStats;
    const bestSec = ts.bestRepMs ? `${(ts.bestRepMs / 1000).toFixed(2)}s` : '';
    const spdTxt = ts.avgMoveMps ? ` (~${ts.avgMoveMps} m/s)` : '';
    out.push({
      level: 'good',
      title: `Completed ${ts.reps} guided reps (${ts.score} targets)!`,
      detail: `Fastest move: ${bestSec}${spdTxt}. Keep hitting Start → Bounce → Catch cleanly!`,
    });
  }
  if (drill === 'two_cross') {
    const c = s.combos?.twoCross || 0;
    out.push({
      level: c >= 3 ? 'good' : 'tip',
      title: c >= 3 ? `${c} clean 1-2-CROSS combos!` : 'Work on the 1-2-CROSS rhythm',
      detail: 'Count "Pound, Pound, Cross!" so every 3rd bounce switches hands.',
    });
  }
  if (drill === 'inout_cross') {
    const c = s.combos?.inoutCross || 0;
    out.push({
      level: c >= 3 ? 'good' : 'tip',
      title: c >= 3 ? `${c} In-Out → Cross combos!` : 'Chain the fake right into the cross',
      detail: 'Fake toward the middle first, then immediately snap the crossover!',
    });
  }
  if (drill === 'btl' && (s.moves?.between_legs || 0) < 3) {
    out.push({ level: 'tip', title: 'Snap it between your ankles', detail: 'Widen your stance a little and pound the ball right between your feet.' });
  }
  if (drill === 'speed' && s.perSec >= 3.0) {
    out.push({ level: 'good', title: `Blazing hands (${s.perSec}/sec)!`, detail: 'Great max-speed effort!' });
  }

  if (s.rhythmCV != null) {
    if (s.rhythmCV > N.maxRhythmCV)
      out.push({ level: 'tip', title: 'Smooth out your rhythm', detail: 'Try counting "1-2-3-4" out loud to keep every bounce on the same beat.' });
    else
      out.push({ level: 'good', title: 'Super steady beat!', detail: 'Your dribble timing stayed very consistent.' });
  }

  if (s.avgKnee != null) {
    if (s.avgKnee > N.maxKneeAngle)
      out.push({ level: 'tip', title: 'Bend your knees more!', detail: 'Drop your hips into a ready basketball stance — it makes you faster.' });
    else
      out.push({ level: 'good', title: 'Strong basketball stance!', detail: 'Great knee bend and balance.' });
  }

  if (s.fatigueDropPct != null && s.fatigueDropPct > 18) {
    out.push({ level: 'tip', title: 'Finished a bit slower', detail: `Speed slowed ${s.fatigueDropPct}% in the second half. Keep pushing through the last 10 seconds!` });
  }
  return out;
}
