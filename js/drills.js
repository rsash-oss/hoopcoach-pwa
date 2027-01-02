// Complete ball-handling drill catalog inspired by Level Up Basketball & Ball AI.
// Every drill has kid-friendly instructions, coaching cues, and target metrics.

export const DRILLS = [
  {
    id: 'free', cat: 'Warmup', icon: '🏀', name: 'Free Play', short: 'Any move',
    defaultSec: 30,
    goal: 'Dribble freely using both hands and keep the ball below your waist.',
    cues: ['Eyes up at the camera', 'Push the ball hard with your fingertips', 'Keep knees bent in an athletic stance'],
  },
  {
    id: 'pounds', cat: 'Control', icon: '💪', name: 'Power Pounds', short: 'R or L · Guided',
    defaultSec: 30, hasHand: true, hasGuide: true,
    goal: 'Pound the ball straight down into the floor target and snap it back to your waist target!',
    cues: ['Pick Right or Left hand above', 'Hit the Waist → Floor → Waist green targets', 'Stay low — bend your knees'],
  },
  {
    id: 'v_dribble', cat: 'Control', icon: '🔽', name: 'V-Dribble', short: 'R or L · Guided',
    defaultSec: 30, hasHand: true, hasGuide: true,
    goal: 'Sweep the ball in a wide V across your front using one hand: Outside → Low Middle → Inside!',
    cues: ['Same hand only (no switching)', 'Hit the middle floor target between sweeps', 'Keep hips low and steady'],
  },
  {
    id: 'in_out', cat: 'Combos', icon: '🎭', name: 'In-and-Out', short: 'R or L · Guided',
    defaultSec: 30, hasHand: true, hasGuide: true,
    goal: 'Start outside, fake to the middle bounce target, then pull the ball back outside on the same hand!',
    cues: ['Follow Start → Mid Bounce → Pull Back targets', 'Roll your hand over the top of the ball', 'Keep it on the same hand'],
  },
  {
    id: 'crossover', cat: 'Combos', icon: '⚡', name: 'Crossovers', short: 'Guided Path',
    defaultSec: 30, hasGuide: true,
    goal: 'Start on one hip, snap a low bounce to the middle target, and catch it on the other hip!',
    cues: ['Follow Start → Middle Bounce → Catch targets', 'Beat your fastest crossover time!', 'Wide, balanced base'],
  },
  {
    id: 'btl', cat: 'Combos', icon: '🦵', name: 'Between Legs', short: 'Guided Path',
    defaultSec: 30, hasGuide: true,
    goal: 'Split your stance and snap the ball through the middle target between your legs!',
    cues: ['Hit Start → Between Feet → Catch targets', 'Drop your hips low', 'Catch strong with the other hand'],
  },
  {
    id: 'two_cross', cat: 'Combos', icon: '2️⃣', name: '2-Dribble Cross', short: 'Pound-Pound-X',
    defaultSec: 30,
    goal: 'Do TWO hard pounds on one side, then snap ONE low crossover to the other hand!',
    cues: ['Rhythm: 1-2-CROSS!', 'Keep the cross below your knees', 'Repeat on the other side'],
  },
  {
    id: 'inout_cross', cat: 'Combos', icon: '🌀', name: 'In-Out → Cross', short: 'Fake + Cross',
    defaultSec: 30,
    goal: 'Fake the In-and-Out first, then explode into a fast Crossover to the other hand!',
    cues: ['Slow fake, fast cross (change pace!)', 'Keep hips low', 'Eyes up'],
  },
  {
    id: 'speed', cat: 'Speed', icon: '🚀', name: 'Speed Finisher', short: 'Max 20s',
    defaultSec: 20,
    goal: 'Go as fast as you can for 20 seconds while keeping the ball under control!',
    cues: ['Short, rapid fingertip bounces', 'Stay super low', 'Push through the last 5 seconds!'],
  },
  {
    id: 'targets', cat: 'Games', icon: '🎯', name: 'Target Game', short: '1–2m Rhythm',
    defaultSec: 60, hasGuide: true,
    goal: 'Follow the glowing rhythmic target sequences (Pounds, Crossovers, In-and-Outs, 2-Dribble Cross, Between-the-Legs) for 1–2 minutes!',
    cues: ['Hit the bright green target, then follow the dashed line to the next one', 'Listen for the voice coach announcing each new move', 'Stay low and keep a steady rhythm!'],
  },
  {
    id: 'combine', cat: 'Test', icon: '🏅', name: '30s Combine', short: 'Official Rank',
    defaultSec: 30,
    goal: 'Official 30-second Combine Test! Mix hard pounds and fast crossovers to earn your Rookie → Pro Pace tier rank.',
    cues: ['Give 100% effort for all 30 seconds', 'Use both hands equally', 'Stay low and keep your eyes up!'],
  },
];

const LEGACY_MAP = { right: 'pounds', left: 'pounds', v_right: 'v_dribble', v_left: 'v_dribble' };
export const getDrill = (id) => {
  const mapped = LEGACY_MAP[id] || id;
  return DRILLS.find((d) => d.id === mapped) || DRILLS[0];
};
