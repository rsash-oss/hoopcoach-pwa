// Free on-device audio coach using Web Speech API + Web Audio API chimes.
// No external APIs or costs.

let audioCtx = null;
let lastSpokenAt = 0;

export function chime(freq = 660, ms = 90) {
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.value = 0.08;
    o.connect(g); g.connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + ms / 1000);
  } catch {}
}

export function beatTick(accent = false) {
  chime(accent ? 1200 : 880, 28);
}

export function speak(text, enabled = true, minGapMs = 4500) {
  if (!enabled || typeof speechSynthesis === 'undefined') return;
  const now = performance.now();
  if (now - lastSpokenAt < minGapMs) return;
  lastSpokenAt = now;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.05;
    u.pitch = 1.05;
    speechSynthesis.speak(u);
  } catch {}
}
