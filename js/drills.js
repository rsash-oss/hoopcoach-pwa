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
    id: 'right', cat: 'Control', icon: '👉', name: 'Right Pounds', short: 'Low & hard',
    defaultSec: 30,
    goal: 'Pound the ball hard with your right hand below your waist. Keep your left hand up as a shield!',
    cues: ['Right hand only', 'Pound hard into the floor', 'Stay low — bend your knees'],
  },
  {
    id: 'left', cat: 'Control', icon: '👈', name: 'Left Pounds', short: 'Weak hand',
    defaultSec: 30,
    goal: 'Build your left-hand power! Pound hard and keep your eyes up.',
    cues: ['Left hand only', 'Use your finger pads, not your palm', 'Match your right-hand speed'],
  },
  {
    id: 'v_right', cat: 'Control', icon: '🔽', name: 'V-Dribble (R)', short: 'Wiper move',
    defaultSec: 30,
    goal: 'Push the ball across your front in a V-shape and pull it back with your RIGHT hand.',
    cues: ['Same hand only (no switching)', 'Sweep wide side-to-center-to-side', 'Keep hips low and steady'],
  },
  {
    id: 'v_left', cat: 'Control', icon: '🔹', name: 'V-Dribble (L)', short: 'Wiper move',
    defaultSec: 30,
    goal: 'Push the ball across your front in a V-shape and pull it back with your LEFT hand.',
    cues: ['Same hand only (no switching)', 'Snap the wrist on the pullback', 'Stay in your athletic stance'],
  },
  {
    id: 'in_out', cat: 'Combos', icon: '🎭', name: 'In-and-Out', short: 'Fake cross',
    defaultSec: 30,
    goal: 'Fake a crossover toward the middle of your body, then pull it back to the same side!',
    cues: ['Roll your hand over the top of the ball', 'Sell the fake with your shoulders & eyes', 'Keep it on the same hand'],
  },
  {
    id: 'crossover', cat: 'Combos', icon: '⚡', name: 'Crossovers', short: 'Switch fast',
    defaultSec: 30,
    goal: 'Snap the ball low from hand to hand below your knees.',
    cues: ['Every bounce switches hands', 'Snap below knee height', 'Wide, balanced base'],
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
    id: 'btl', cat: 'Combos', icon: '🦵', name: 'Between Legs', short: 'Through legs',
    defaultSec: 30,
    goal: 'Split your stance slightly and snap the ball cleanly between your legs!',
    cues: ['Pound through between your ankles', 'Drop your hips low', 'Catch strong with the other hand'],
  },
  {
    id: 'speed', cat: 'Speed', icon: '🚀', name: 'Speed Finisher', short: 'Max 20s',
    defaultSec: 20,
    goal: 'Go as fast as you can for 20 seconds while keeping the ball under control!',
    cues: ['Short, rapid fingertip bounces', 'Stay super low', 'Push through the last 5 seconds!'],
  },
  {
    id: 'targets', cat: 'Games', icon: '🎯', name: 'Target Game', short: '1–2m Rhythm',
    defaultSec: 60,
    goal: 'Follow the glowing rhythmic target sequences (Pounds, Crossovers, In-and-Outs, 2-Dribble Cross, Between-the-Legs) for 1–2 minutes!',
    cues: ['Hit the bright green target, then follow the dashed line to the next one', 'Listen for the voice coach announcing each new move', 'Stay low and keep a steady rhythm!'],
  },
];

export const getDrill = (id) => DRILLS.find((d) => d.id === id) || DRILLS[0];
