// Youth Sports-Science & Open Basketball Benchmarks (100% offline).
// Grounded in PubMed/PMC youth dribble kinematics (PMC7433332, PMC11779901)
// and open basketball combine/training standards.

export const BENCHMARK_SOURCES = 'Youth Dribble Kinematics (PMC7433332 / PMC11779901) & Open Basketball Norms';

export function ageNorms(age = 10) {
  if (age <= 8) {
    return {
      band: 'Ages 6–8',
      maxHeightCm: 58,
      targetPerSec: 2.2,
      targetMoveMps: 2.1,
      minBalancePct: 65,
      maxKneeDeg: 165,
      maxFatiguePct: 15,
    };
  }
  if (age <= 12) {
    return {
      band: 'Ages 9–12',
      maxHeightCm: 65,
      targetPerSec: 3.0,
      targetMoveMps: 2.8,
      minBalancePct: 75,
      maxKneeDeg: 160,
      maxFatiguePct: 12,
    };
  }
  return {
    band: 'Ages 13+',
    maxHeightCm: 72,
    targetPerSec: 3.6,
    targetMoveMps: 3.5,
    minBalancePct: 82,
    maxKneeDeg: 155,
    maxFatiguePct: 10,
  };
}

export function computeTier(ovr) {
  if (ovr >= 90) return { name: 'Pro Pace', icon: '💎' };
  if (ovr >= 80) return { name: 'Varsity', icon: '🏆' };
  if (ovr >= 70) return { name: 'All-Star', icon: '⭐' };
  if (ovr >= 58) return { name: 'Starter', icon: '🔥' };
  return { name: 'Rookie', icon: '🏀' };
}

export function percentile(actual, target, higherIsBetter = true) {
  if (actual == null || !target) return null;
  const ratio = higherIsBetter ? actual / target : target / Math.max(1, actual);
  return Math.max(10, Math.min(99, Math.round(50 + (ratio - 0.85) * 115)));
}

export function computeStreakDays(sessions = []) {
  if (!sessions.length) return 0;
  const days = new Set(sessions.map((s) => new Date(s.id).toISOString().slice(0, 10)));
  const today = new Date();
  let streak = 0;
  for (let i = 0; i < 60; i++) {
    const d = new Date(today.getTime() - i * 86400000).toISOString().slice(0, 10);
    if (days.has(d)) streak++;
    else if (i > 0) break;
  }
  return streak;
}
