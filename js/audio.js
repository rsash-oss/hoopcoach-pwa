// Free on-device audio coach using Web Speech API + Web Audio API chimes.
// No external APIs or costs.

let audioCtx = null;
let lastSpokenAt = 0;

export function chime(freq = 660, ms = 70, gain = 0.04) {
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.value = gain;
    o.connect(g); g.connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + ms / 1000);
  } catch {}
}

export function beatTick(accent = false) {
  chime(accent ? 1150 : 860, 24, 0.03);
}

export function speak(text, enabled = true, minGapMs = 8000, priority = false) {
  if (!enabled || typeof speechSynthesis === 'undefined') return;
  const now = performance.now();
  if (!priority && (now - lastSpokenAt < minGapMs || speechSynthesis.speaking)) return;
  lastSpokenAt = now;
  try {
    if (priority) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.02;
    u.pitch = 1.02;
    speechSynthesis.speak(u);
  } catch {}
}
