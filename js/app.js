import { DribbleAnalyzer, KEEP_LANDMARKS, BALL_SIZES } from './dribble.js';
import { buildFeedback } from './feedback.js';
import { DRILLS, getDrill } from './drills.js';
import { DemoViewer } from './demoViewer.js';
import { STARS, getStar, jerseySvg } from './stars.js';
import { TargetGame } from './targetGame.js';
import { buildPlayerReport } from './report.js';
import { Tracker } from './tracker.js';
import { chime, beatTick, speak } from './audio.js';
import { ReactionEngine, DefenderEngine, RhythmBeat } from './engagement.js';
import {
  saveSession, listSessions, getSession, deleteSession,
  saveProfile, listProfiles, deleteProfile,
} from './storage.js';

const $ = (id) => document.getElementById(id);
const video = $('video');
const overlay = $('overlay');
const stage = $('stage');
const ctx = overlay.getContext('2d');
const demoViewer = new DemoViewer($('demoVideo'));
const targetGame = new TargetGame();
const reactionEngine = new ReactionEngine();
const defenderEngine = new DefenderEngine();
const rhythmBeat = new RhythmBeat();

let profiles = [];
let activeProfile = null;
let selectedDrill = 'free';
let selectedStar = 'curry';
let tracker = null;
let analyzer = null;
let stream = null;
let running = false;
let recording = false;
let paused = false;
let recStart = 0;
let pauseStartedAt = 0;
let pausedAccumMs = 0;
let recTimer = null;
let recordedFrames = [];
let lastVideoTime = -1;
let lastTs = 0;
let fpsTimes = [];
let facingMode = 'environment';
let deferredInstall = null;
let warnedTenSec = false;

const statusEl = $('status');
const log = (msg) => { statusEl.textContent = msg; };

// ---- PWA Registration & Install ----
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
const isStandalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstall = e;
  $('btnInstall').classList.remove('hidden');
  $('installTip').classList.add('hidden');
});
$('btnInstall').addEventListener('click', async () => {
  if (!deferredInstall) return;
  deferredInstall.prompt();
  await deferredInstall.userChoice;
  deferredInstall = null;
  $('btnInstall').classList.add('hidden');
});
if (!isStandalone) {
  const ua = navigator.userAgent || '';
  if (/iPad|iPhone|iPod/.test(ua)) showInstallTip('iPad/iPhone: tap Share ↑ then "Add to Home Screen" to install HoopCoach.');
  else if (!!navigator.brave || /Brave/i.test(ua)) showInstallTip('Tip: Brave Android hides standalone PWA install. Use Google Chrome → Menu → "Install app".');
}
function showInstallTip(msg) {
  const el = $('installTip');
  el.innerHTML = `<span>${msg}</span><button type="button" aria-label="Dismiss">✕</button>`;
  el.classList.remove('hidden');
  el.querySelector('button').addEventListener('click', () => el.classList.add('hidden'));
}

// ---- Multi-Screen Navigation ----
function showScreen(name) {
  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.screen === name));
  document.querySelectorAll('.panel').forEach((p) => p.classList.toggle('hidden', p.id !== `screen-${name}`));
  if (name === 'progress') renderProgressScreen();
}
document.querySelectorAll('.nav-btn').forEach((b) => b.addEventListener('click', () => showScreen(b.dataset.screen)));

// ---- Profiles & NBA Star Jersey Picker ----
function renderStarPicker() {
  $('starPicker').innerHTML = STARS.map((s) => `
    <button type="button" class="star-btn ${s.id === selectedStar ? 'active' : ''}" data-star="${s.id}">
      ${jerseySvg(s.id, 34)}
      <b>${s.name}</b>
      <small>${s.style}</small>
    </button>
  `).join('');
  document.querySelectorAll('.star-btn').forEach((b) => b.addEventListener('click', () => {
    selectedStar = b.dataset.star;
    document.querySelectorAll('.star-btn').forEach((x) => x.classList.toggle('active', x.dataset.star === selectedStar));
  }));
}
renderStarPicker();

async function loadProfiles() {
  profiles = await listProfiles().catch(() => []);
  const savedId = +localStorage.getItem('hoopcoach_active_profile');
  activeProfile = profiles.find((p) => p.id === savedId) || profiles[0] || null;
  renderProfiles();
  updateActivePill();
}
function updateActivePill() {
  const el = $('activePlayerPill');
  if (!activeProfile) { el.textContent = 'Pick or add a player'; return; }
  const st = getStar(activeProfile.starId);
  el.textContent = `${activeProfile.name} · #${st.num} ${st.name} · Size ${activeProfile.ballSize}`;
}
function renderProfiles() {
  const el = $('profileList');
  if (!profiles.length) { el.innerHTML = '<p class="muted">No players yet — pick a star jersey and add your player below!</p>'; return; }
  el.innerHTML = profiles.map((p) => {
    const st = getStar(p.starId);
    return `
      <div class="profile-card ${activeProfile?.id === p.id ? 'active' : ''}" data-id="${p.id}">
        <button type="button" class="pdel" title="Remove">✕</button>
        <div>${jerseySvg(st.id, 46)}</div>
        <div class="pname">${p.name}</div>
        <div class="pmeta">${st.name} #${st.num} · Age ${p.age} · Size ${p.ballSize}</div>
      </div>
    `;
  }).join('');
  el.querySelectorAll('.profile-card').forEach((c) => c.addEventListener('click', (e) => {
    if (e.target.classList.contains('pdel')) return;
    activeProfile = profiles.find((p) => p.id === +c.dataset.id);
    localStorage.setItem('hoopcoach_active_profile', activeProfile.id);
    renderProfiles(); updateActivePill(); showScreen('play');
  }));
  el.querySelectorAll('.pdel').forEach((b) => b.addEventListener('click', async (e) => {
    e.stopPropagation();
    await deleteProfile(+e.target.closest('.profile-card').dataset.id);
    await loadProfiles();
  }));
}
$('profileForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const p = {
    id: Date.now(), createdAt: Date.now(),
    name: $('pName').value.trim(), starId: selectedStar,
    age: +$('pAge').value || 10, ballSize: +$('pBallSize').value || 5,
    height: $('pHeight').value.trim(), weight: $('pWeight').value.trim(),
  };
  await saveProfile(p);
  localStorage.setItem('hoopcoach_active_profile', p.id);
  $('profileForm').reset();
  await loadProfiles(); showScreen('play');
});

// ---- Drill Cards & Pro Coach Demo ----
function renderDrillCards() {
  $('drillCards').innerHTML = DRILLS.map((d) => `
    <button type="button" class="drill-card ${d.id === selectedDrill ? 'active' : ''}" data-drill="${d.id}">
      <span>${d.icon}</span><strong>${d.name}</strong><small>${d.short}</small>
    </button>
  `).join('');
  document.querySelectorAll('.drill-card').forEach((c) => c.addEventListener('click', () => selectDrill(c.dataset.drill)));
}
const isGuidedActive = () => {
  const d = getDrill(selectedDrill);
  return d.id === 'targets' || (!!d.hasGuide && $('guidedOn').checked);
};

function selectDrill(id) {
  const d = getDrill(id);
  selectedDrill = d.id;
  document.querySelectorAll('.drill-card').forEach((x) => x.classList.toggle('active', x.dataset.drill === d.id));
  $('handSelect').classList.toggle('hidden', !d.hasHand);
  $('guideToggleWrap').classList.toggle('hidden', !d.hasGuide || d.id === 'targets');
  $('duration').value = String(d.defaultSec);
  $('hudTime').textContent = d.defaultSec ? `${d.defaultSec}s` : 'Free';
  $('hudScoreBox').classList.toggle('hidden', !isGuidedActive());
}
$('guidedOn').addEventListener('change', () => $('hudScoreBox').classList.toggle('hidden', !isGuidedActive()));
renderDrillCards();

function showDemoTab(tab) {
  const isMove = tab === 'move';
  $('demoMovePane').classList.toggle('hidden', !isMove);
  $('demoGripPane').classList.toggle('hidden', isMove);
  $('tabDemoMove').classList.toggle('primary', isMove);
  $('tabDemoGrip').classList.toggle('primary', !isMove);
}
$('tabDemoMove').addEventListener('click', () => showDemoTab('move'));
$('tabDemoGrip').addEventListener('click', () => showDemoTab('grip'));

function openDemo() {
  const d = getDrill(selectedDrill);
  $('demoTitle').textContent = `${d.icon} ${d.name} Demo`;
  $('demoGoal').textContent = d.goal;
  $('demoCues').innerHTML = d.cues.map((c) => `<li>${c}</li>`).join('');
  showDemoTab('move');
  $('demoModal').classList.remove('hidden');
  demoViewer.start(d.id);
}
function closeDemo() {
  demoViewer.stop();
  $('demoModal').classList.add('hidden');
}
$('btnDemo').addEventListener('click', openDemo);
$('btnCloseDemo').addEventListener('click', closeDemo);
$('btnDemoSlow').addEventListener('click', () => {
  demoViewer.setSpeed(0.5);
  $('btnDemoSlow').classList.add('primary'); $('btnDemoNorm').classList.remove('primary');
});
$('btnDemoNorm').addEventListener('click', () => {
  demoViewer.setSpeed(1.0);
  $('btnDemoNorm').classList.add('primary'); $('btnDemoSlow').classList.remove('primary');
});
$('btnDemoPause').addEventListener('click', () => {
  const paused = demoViewer.togglePause();
  $('btnDemoPause').textContent = paused ? '▶ Play' : '⏸ Pause';
});
$('btnDemoGo').addEventListener('click', () => {
  closeDemo();
  if (running && !recording) startWithCountdown();
  else if (!running) startCamera();
});

let countingDown = false;
async function startWithCountdown() {
  if (countingDown || recording || !running) return;
  countingDown = true;
  if (!stage.classList.contains('expanded')) toggleExpand();
  const cd = $('countdownOverlay');
  cd.classList.remove('hidden');
  for (const n of ['3', '2', '1']) {
    if (!running) break;
    cd.textContent = n; chime(660, 60);
    await new Promise((r) => setTimeout(r, 800));
  }
  cd.classList.add('hidden');
  countingDown = false;
  if (running && !recording) beginDrill();
}

// ---- Tracker & Camera ----
async function ensureTracker() {
  const mode = $('mode').value, poseEvery = +$('poseEvery').value;
  if (tracker && tracker.mode === mode && tracker.poseEvery === poseEvery) return tracker;
  $('btnStart').disabled = true;
  log('Loading AI models (first time takes a few seconds, then cached)…');
  tracker = new Tracker({ mode, poseEvery, log });
  await tracker.init();
  $('btnStart').disabled = false;
  log('Ready! Tap Start Camera.');
  return tracker;
}
async function startCamera() {
  stopAll();
  await ensureTracker();
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } },
      audio: false,
    });
    video.srcObject = stream;
    await video.play();
    startLoop();
  } catch (e) { log(`Camera error: ${e.message}. Needs HTTPS or localhost.`); }
}
function setRecordButtons(isRec) {
  for (const b of [$('btnRecord'), $('btnStageRecord')]) {
    b.textContent = isRec ? 'Stop Drill' : 'Start Drill';
    b.classList.toggle('recording', isRec);
    b.classList.toggle('primary', !isRec);
  }
  $('btnStagePause').classList.toggle('hidden', !isRec);
}

function stopAll() {
  running = false;
  if (recording) finishDrill();
  if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
  video.srcObject = null;
  $('btnRecord').disabled = true;
  $('btnStageRecord').disabled = true;
}
function scheduleNextFrame() {
  if (!running) return;
  if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(onFrame);
  else requestAnimationFrame(() => onFrame());
}
function startLoop() {
  running = true; lastVideoTime = -1; fpsTimes = [];
  const vw = video.videoWidth || 640, vh = video.videoHeight || 480;
  overlay.width = vw; overlay.height = vh;
  stage.style.aspectRatio = `${vw} / ${vh}`;
  if (!stage.classList.contains('expanded')) toggleExpand();
  analyzer = new DribbleAnalyzer({ aspect: vw / vh, drill: selectedDrill, ballSize: activeProfile?.ballSize || 5 });
  $('btnRecord').disabled = false;
  $('btnStageRecord').disabled = false;
  updateLockBadge();
  log('Live! Tap the ball once to lock it, or Demo, then tap Start Drill.');
  scheduleNextFrame();
}
function updateLockBadge() {
  const el = $('lockBadge');
  if (!tracker) return;
  if (tracker.color.locked) {
    el.textContent = 'Ball Locked ✅';
    el.style.borderColor = `hsl(${tracker.color.target.h}, 85%, 55%)`;
  } else {
    el.textContent = tracker.dfine ? 'AI Searching… (or tap ball)' : 'Tap ball or start dribbling';
    el.style.borderColor = '';
  }
}

$('videoFile').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  showScreen('play');
  stopAll();
  await ensureTracker();
  video.src = URL.createObjectURL(file);
  video.loop = false;
  await new Promise((res) => { video.onloadeddata = res; });
  lastTs = Math.max(lastTs + 1, performance.now());
  tracker.process(video, lastTs);
  startLoop(); beginDrill();
  await video.play();
  video.onended = () => { if (recording) finishDrill(); running = false; };
});

overlay.addEventListener('click', (e) => {
  if (!running || !tracker || !video.videoWidth) return;
  const r = overlay.getBoundingClientRect();
  const t = tracker.color.sampleAt(video, video.videoWidth, video.videoHeight, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  updateLockBadge();
  if (t) { chime(740, 70); log('Ball locked! Tap Start Drill when ready.'); }
});

function updateTargetBanner() {
  const tb = $('targetBanner');
  if (!recording || !isGuidedActive()) { tb.classList.add('hidden'); return; }
  const cur = targetGame.currentTarget(analyzer?.body);
  const spd = targetGame.lastRepMs ? ` · ⚡ ${(targetGame.lastRepMs / 1000).toFixed(2)}s (${targetGame.lastSpeedMps} m/s)` : '';
  const strk = targetGame.streak >= 3 ? ` · 🔥${targetGame.streak}x` : '';
  tb.textContent = `${cur.roundName} · ${cur.step}/${cur.total}${spd}${strk}`;
  tb.classList.remove('hidden');
}

function beginDrill() {
  if (!running) return;
  const vw = video.videoWidth || 640, vh = video.videoHeight || 480;
  analyzer = new DribbleAnalyzer({ aspect: vw / vh, drill: selectedDrill, ballSize: activeProfile?.ballSize || 5 });
  recordedFrames = []; warnedTenSec = false; paused = false; pausedAccumMs = 0;
  targetGame.reset(selectedDrill, $('handSelect').value);
  reactionEngine.reset();
  defenderEngine.reset();
  rhythmBeat.reset(+$('beatBpm').value || 0);
  $('hudTargetScore').textContent = '0';
  $('btnStagePause').textContent = '⏸ Pause';
  $('reactionBanner').classList.toggle('hidden', !$('reactionOn').checked);
  $('beatBadge').classList.toggle('hidden', !rhythmBeat.bpm);
  $('beatBadge').textContent = `🎵 ${rhythmBeat.bpm} BPM`;

  recording = true; recStart = performance.now();
  setRecordButtons(true);
  updateTargetBanner();
  chime(880, 120);
  speak(isGuidedActive() ? targetGame.currentRound().voice : 'Go!', $('voiceOn').checked, 0);

  const limit = +$('duration').value * 1000;
  clearInterval(recTimer);
  recTimer = setInterval(() => {
    if (paused) return;
    const elapsed = performance.now() - recStart - pausedAccumMs;
    const rem = limit > 0 ? Math.max(0, Math.ceil((limit - elapsed) / 1000)) : Math.floor(elapsed / 1000);
    $('hudTime').textContent = `${rem}s`;
    if (limit > 0 && rem <= 10 && rem > 0 && !warnedTenSec) {
      warnedTenSec = true; speak('10 seconds left!', $('voiceOn').checked, 0);
    }
    if (limit > 0 && elapsed >= limit) finishDrill();
  }, 200);
}

function togglePause() {
  if (!recording) return;
  paused = !paused;
  if (paused) {
    pauseStartedAt = performance.now();
    $('btnStagePause').textContent = '▶ Resume';
    log('Drill paused');
  } else {
    pausedAccumMs += performance.now() - pauseStartedAt;
    $('btnStagePause').textContent = '⏸ Pause';
    log('Drill resumed!');
  }
}

async function finishDrill() {
  recording = false; paused = false; clearInterval(recTimer);
  setRecordButtons(false);
  $('targetBanner').classList.add('hidden');
  $('reactionBanner').classList.add('hidden');
  $('beatBadge').classList.add('hidden');
  if (stage.classList.contains('expanded')) toggleExpand();
  if (!analyzer) return;

  chime(523, 180);
  const rawDur = performance.now() - recStart - pausedAccumMs;
  const dur = stream ? rawDur : (video.duration ? video.duration * 1000 : rawDur);
  const summary = analyzer.summarize(dur, isGuidedActive() ? targetGame.getStats() : null);
  summary.engagement = {
    reactionCues: $('reactionOn').checked ? reactionEngine.cuesShown : 0,
    defenderSteals: $('defenderOn').checked ? defenderEngine.steals : null,
    bpm: rhythmBeat.bpm || 0,
    onBeatHits: rhythmBeat.onBeatHits,
    onBeatBestStreak: rhythmBeat.bestStreak,
  };
  const past = await listSessions(activeProfile?.id || null).catch(() => []);
  const sameDrill = past.filter((x) => x.drill === analyzer.drill);
  const prevBest = sameDrill.length ? Math.max(...sameDrill.map((x) => x.summary.dribbles)) : null;
  const feedback = buildFeedback(summary, analyzer.drill, activeProfile?.age || 10, prevBest);

  const session = {
    id: Date.now(), date: new Date().toISOString(),
    profileId: activeProfile?.id || null, playerName: activeProfile?.name || 'Guest',
    playerAge: activeProfile?.age || 10, ballSize: activeProfile?.ballSize || 5,
    drill: analyzer.drill, mode: tracker.mode, delegates: tracker.delegates,
    videoSize: { w: video.videoWidth, h: video.videoHeight },
    summary, feedback, dribbles: analyzer.dribbles, frames: recordedFrames,
  };
  await saveSession(session).catch(() => {});
  await renderProgressScreen(session, prevBest);
  showScreen('progress');
}

function toggleExpand() {
  const on = stage.classList.toggle('expanded');
  $('btnExpand').textContent = on ? 'Exit Full' : 'Expand';
}
$('btnExpand').addEventListener('click', toggleExpand);
$('btnStart').addEventListener('click', startCamera);
const flipCam = () => { facingMode = facingMode === 'environment' ? 'user' : 'environment'; if (stream) startCamera(); };
$('btnFlip').addEventListener('click', flipCam);
$('btnStageFlip').addEventListener('click', flipCam);
$('btnStageDemo').addEventListener('click', openDemo);
$('btnStagePause').addEventListener('click', togglePause);
const toggleRec = () => (recording ? finishDrill() : startWithCountdown());
$('btnRecord').addEventListener('click', toggleRec);
$('btnStageRecord').addEventListener('click', toggleRec);

function onFrame() {
  if (!running) return;
  if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
    lastVideoTime = video.currentTime;
    const now = performance.now(), ts = Math.max(lastTs + 1, now); lastTs = ts;
    const { ball, pose, src } = tracker.process(video, ts);
    const tRel = recording ? (stream ? now - recStart - pausedAccumMs : video.currentTime * 1000) : now;

    if (!paused) {
      const events = analyzer.push({ t: tRel, ball, pose });

      if (recording && isGuidedActive() && ball) {
        const hit = targetGame.checkHit(ball, tRel, analyzer.body, analyzer.aspect);
        if (hit) {
          $('hudTargetScore').textContent = hit.score;
          if (hit.repCompleted) chime(1046, 45);
          if (hit.nextVoice) speak(hit.nextVoice, $('voiceOn').checked, 9000);
          updateTargetBanner();
        }
      }
      if (recording && $('reactionOn').checked) {
        const rc = reactionEngine.update(tRel);
        if (rc.changed) {
          $('reactionBanner').textContent = `${rc.cue.icon} ${rc.cue.label}`;
          speak(rc.cue.voice, $('voiceOn').checked, 13000);
        }
      }
      if (recording && $('defenderOn').checked) {
        const df = defenderEngine.check(ball, tRel, analyzer.body);
        if (df.stolen) {
          chime(260, 100);
          speak('Stay low!', $('voiceOn').checked, 12000);
        }
      }
      if (recording && rhythmBeat.bpm > 0) {
        const bt = rhythmBeat.tick(tRel);
        if (bt) beatTick(bt.accent);
        const bb = $('beatBadge');
        bb.style.transform = tRel < rhythmBeat.pulseUntilT ? 'scale(1.14)' : 'scale(1.0)';
        if (events.some((ev) => ev.type === 'bounce') && rhythmBeat.registerBounce(tRel)) {
          bb.textContent = `🎵 ON-BEAT! ${rhythmBeat.streak}x`;
        } else if (tRel > rhythmBeat.onBeatUntilT) {
          bb.textContent = `🎵 ${rhythmBeat.bpm} BPM`;
        }
      }
      if (recording && $('voiceOn').checked && events.some((ev) => ev.type === 'bounce')) {
        const lastD = analyzer.dribbles[analyzer.dribbles.length - 1];
        if (lastD?.heightRatio > 1.3) speak('Lower!', true, 12000);
        else if (lastD?.knee > 170) speak('Bend your knees!', true, 14000);
      }
      if (recording) {
        recordedFrames.push({
          t: Math.round(tRel),
          b: ball ? [+ball.x.toFixed(4), +ball.y.toFixed(4), +ball.r.toFixed(4), +(ball.score ?? 0).toFixed(2), src] : null,
          p: pose ? KEEP_LANDMARKS.map((i) => pose[i] ? [+pose[i].x.toFixed(4), +pose[i].y.toFixed(4), +(pose[i].visibility ?? 1).toFixed(2)] : null) : null,
        });
      }
    }
    fpsTimes.push(now);
    while (fpsTimes.length && now - fpsTimes[0] > 1000) fpsTimes.shift();
    drawOverlay(ball, pose, src, recording ? (stream ? now - recStart - pausedAccumMs : video.currentTime * 1000) : now); updateHud();
    if (tracker.frameNo % 10 === 0) updateLockBadge();
  }
  scheduleNextFrame();
}

const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
function drawOverlay(ball, pose, src, tRel = 0) {
  const W = overlay.width, H = overlay.height;
  ctx.clearRect(0, 0, W, H);
  if (pose) {
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)'; ctx.lineWidth = Math.max(2, W / 240);
    for (const [a, b] of BONES) {
      const pa = pose[a], pb = pose[b];
      if (!pa || !pb || (pa.visibility ?? 1) < 0.4 || (pb.visibility ?? 1) < 0.4) continue;
      ctx.beginPath(); ctx.moveTo(pa.x * W, pa.y * H); ctx.lineTo(pb.x * W, pb.y * H); ctx.stroke();
    }
    if (analyzer.body?.hipY != null) {
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.5)'; ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.moveTo(0, analyzer.body.hipY * H); ctx.lineTo(W, analyzer.body.hipY * H); ctx.stroke(); ctx.setLineDash([]);
    }
  }
  if (recording && $('defenderOn').checked) {
    const df = defenderEngine.state(tRel, analyzer?.body);
    ctx.fillStyle = df.alerting ? 'rgba(239, 68, 68, 0.85)' : 'rgba(234, 179, 8, 0.78)';
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(df.x * W, df.y * H, df.r * W, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#020617'; ctx.font = `bold ${Math.max(11, Math.round(W / 38))}px system-ui`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(df.alerting ? 'STEAL!' : 'HAND', df.x * W, df.y * H);
  }
  if (recording && isGuidedActive()) {
    const cur = targetGame.currentTarget(analyzer?.body), nxt = targetGame.nextTarget(analyzer?.body);
    // Dashed path guide to next target
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)'; ctx.lineWidth = 3; ctx.setLineDash([7, 6]);
    ctx.beginPath(); ctx.moveTo(cur.x * W, cur.y * H); ctx.lineTo(nxt.x * W, nxt.y * H); ctx.stroke(); ctx.setLineDash([]);
    // Next target preview (dimmer)
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(nxt.x * W, nxt.y * H, nxt.r * W * 0.76, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(226, 232, 240, 0.75)'; ctx.font = `600 ${Math.max(11, Math.round(W / 38))}px system-ui`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(nxt.lbl, nxt.x * W, nxt.y * H);
    // Active target (role-colored pulsing ring)
    const pulse = 1 + 0.08 * Math.sin(performance.now() / 140);
    const col = cur.role === 'bounce' ? '#facc15' : cur.role === 'end' ? '#34d399' : '#22c55e';
    const fill = cur.role === 'bounce' ? 'rgba(250, 204, 21, 0.28)' : 'rgba(34, 197, 94, 0.30)';
    ctx.strokeStyle = col; ctx.fillStyle = fill; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cur.x * W, cur.y * H, cur.r * W * pulse, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.max(13, Math.round(W / 28))}px system-ui`;
    ctx.fillText(cur.lbl, cur.x * W, cur.y * H);
  }
  if (ball) {
    ctx.strokeStyle = src === 'ai' ? '#22c55e' : '#f97316'; ctx.lineWidth = Math.max(3, W / 140);
    ctx.beginPath(); ctx.arc(ball.x * W, ball.y * H, Math.max(12, ball.r * W), 0, Math.PI * 2); ctx.stroke();
  }
}

function updateHud() {
  const ds = analyzer.dribbles;
  $('hudCount').textContent = ds.length;
  $('hudL').textContent = ds.filter((d) => d.hand === 'L').length;
  $('hudR').textContent = ds.filter((d) => d.hand === 'R').length;
  $('hudFps').textContent = `${fpsTimes.length}`;
  $('frameBadge').textContent = analyzer.framingOk ? 'Body framed ✅' : (analyzer.poseFrames ? 'Step back to show feet' : 'Looking for player…');
}

async function renderProgressScreen(latestSession = null, prevBest = null) {
  const list = await listSessions(activeProfile?.id || null).catch(() => []);
  const rep = buildPlayerReport(list, activeProfile?.age || 10);
  const repEl = $('playerReport');
  if (rep) {
    const st = getStar(activeProfile?.starId);
    repEl.innerHTML = `
      <div class="report-card">
        <div class="report-head">
          <div style="display:flex;align-items:center;gap:8px;">
            ${jerseySvg(st.id, 38)}
            <div><strong>${activeProfile?.name || 'Player'} Report Card</strong><span class="tier-pill">${rep.tier.icon} ${rep.tier.name}</span>
              <div class="muted">${st.name} #${st.num} · ${rep.totalSessions} drills · ${rep.totalDribbles} dribbles${rep.streakDays ? ` · 🔥 ${rep.streakDays}d streak` : ''}</div>
            </div>
          </div>
          <div class="ovr-badge">${rep.overall} OVR</div>
        </div>
        ${rep.pillars.map((p) => `
          <div class="pillar-row">
            <span>${p.label}</span>
            <div class="bar-bg"><div class="bar-fill" style="width:${p.score}%;background:${p.score >= 75 ? '#22c55e' : '#eab308'}"></div></div>
            <strong>${p.score}</strong>
          </div>
        `).join('')}
        <div class="mt"><strong>🔬 Science &amp; Open-Data Benchmarks (${rep.ageBand}):</strong></div>
        <div class="bench-grid">
          ${rep.benchmarks.map((b) => `
            <div class="bench-item">
              <div class="muted">${b.label}</div>
              <div class="bv" style="color:${b.ok ? '#22c55e' : '#eab308'}">${b.actual}</div>
              <div class="muted">Goal: ${b.target}${b.pct != null ? ` · ${b.pct}th %ile` : ''}</div>
            </div>
          `).join('')}
        </div>
        <div class="muted" style="font-size:.72rem;">Sources: ${rep.sources}</div>
        ${rep.ovrHistory.length >= 2 ? `<div class="spark-wrap"><div class="muted" style="margin-bottom:4px;">📈 Recent OVR Trend (${rep.ovrHistory.length} sessions)</div><canvas id="ovrSpark" width="360" height="64"></canvas></div>` : ''}
        <div class="mt"><strong>✅ Strong Points:</strong><div class="muted">${rep.strong.join(' ')}</div></div>
        <div class="mt"><strong>🎯 Work On Next:</strong><div class="muted">${rep.weak.join(' ')}</div></div>
        <div class="rec-row">
          ${rep.recommendations.map((r) => `<button type="button" class="btn small primary rec-btn" data-drill="${r.drillId}">Try ${getDrill(r.drillId).name}</button>`).join('')}
        </div>
      </div>
    `;
    if (rep.ovrHistory.length >= 2) {
      const sp = $('ovrSpark'), sctx = sp.getContext('2d');
      const W = sp.width, H = sp.height, pts = rep.ovrHistory;
      sctx.strokeStyle = '#22c55e'; sctx.lineWidth = 3; sctx.beginPath();
      pts.forEach((v, i) => {
        const x = 10 + (i / (pts.length - 1)) * (W - 20);
        const y = H - 10 - ((Math.max(40, Math.min(99, v)) - 40) / 59) * (H - 20);
        if (i === 0) sctx.moveTo(x, y); else sctx.lineTo(x, y);
      });
      sctx.stroke();
    }
    repEl.querySelectorAll('.rec-btn').forEach((b) => b.addEventListener('click', () => {
      selectDrill(b.dataset.drill); showScreen('play'); openDemo();
    }));
  } else {
    repEl.innerHTML = '';
  }

  if (latestSession) renderResults(latestSession, prevBest);

  const hEl = $('historyList');
  if (!list.length) { hEl.innerHTML = '<p class="muted">No saved drills for this player yet.</p>'; return; }
  hEl.innerHTML = list.map((s) => `
    <div class="hist-item" data-id="${s.id}">
      <div><strong>${getDrill(s.drill).name}</strong> · ${s.summary.dribbles} dribbles (${s.summary.durationSec}s) · ${s.summary.ballCoverage}% tracked
        <div class="muted">${new Date(s.id).toLocaleString()}</div>
      </div>
      <div class="hist-btns">
        <button class="btn small view">View</button>
        <button class="btn small del">Delete</button>
      </div>
    </div>
  `).join('');
  hEl.querySelectorAll('.view').forEach((b) => b.addEventListener('click', async (e) => {
    const s = await getSession(+e.target.closest('.hist-item').dataset.id);
    if (s) renderResults(s);
  }));
  hEl.querySelectorAll('.del').forEach((b) => b.addEventListener('click', async (e) => {
    await deleteSession(+e.target.closest('.hist-item').dataset.id);
    renderProgressScreen();
  }));
}

function renderResults(s, prevBest = null) {
  const sum = s.summary, dInfo = getDrill(s.drill);
  const pbTxt = prevBest != null
    ? (sum.dribbles > prevBest ? `🏆 New Best! (+${sum.dribbles - prevBest})` : `Best: ${prevBest}`)
    : 'First run!';
  $('resultsBody').innerHTML = `
    <div class="hero-banner">
      <div><strong>${s.playerName}</strong> · ${dInfo.icon} ${dInfo.name} (Size ${s.ballSize || 5})<div class="muted">${pbTxt}</div></div>
      <div style="font-size:1.5rem;font-weight:800">${sum.dribbles} 🏀</div>
    </div>
    <div class="stat-grid">
      <div class="stat"><div class="v">${sum.perSec}</div><div class="l">Dribbles / sec</div></div>
      <div class="stat"><div class="v">${sum.left.count} / ${sum.right.count}</div><div class="l">Left / Right</div></div>
      <div class="stat"><div class="v">${sum.avgHeightCm != null ? sum.avgHeightCm + ' cm' : '—'}</div><div class="l">Bounce Height</div></div>
      <div class="stat"><div class="v">${sum.avgSpeedMps != null ? sum.avgSpeedMps + ' m/s' : '—'}</div><div class="l">Ball Speed</div></div>
      <div class="stat"><div class="v">${sum.moves?.v_dribble || 0} / ${sum.moves?.crossover || 0}</div><div class="l">Fakes / Cross</div></div>
      <div class="stat"><div class="v">${sum.ballCoverage}%</div><div class="l">Ball Tracked</div></div>
    </div>
    <h3>Coach Tips</h3>
    <div class="fb-list">
      ${s.feedback.map((f) => `<div class="fb fb-${f.level}"><strong>${f.title}</strong><p>${f.detail}</p></div>`).join('')}
    </div>
    <div class="actions">
      <button id="btnExport" class="btn primary">Export Session JSON</button>
    </div>
  `;
  $('btnExport').addEventListener('click', () => exportSession(s));
}

function exportSession(s) {
  const blob = new Blob([JSON.stringify(s)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `hoopcoach-${s.playerName}-${s.drill}-${new Date(s.id).toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
  a.click();
}

// ---- Backup / Restore (Zero-DB Sync) ----
$('btnBackup').addEventListener('click', async () => {
  const data = { exportedAt: new Date().toISOString(), profiles: await listProfiles(), sessions: await listSessions() };
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `hoopcoach-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
});
$('restoreFile').addEventListener('change', async (e) => {
  const f = e.target.files?.[0];
  if (!f) return;
  const data = JSON.parse(await f.text());
  for (const p of data.profiles || []) await saveProfile(p);
  for (const s of data.sessions || []) await saveSession(s);
  await loadProfiles();
  alert(`Restored ${(data.profiles || []).length} players and ${(data.sessions || []).length} sessions!`);
});

loadProfiles();
