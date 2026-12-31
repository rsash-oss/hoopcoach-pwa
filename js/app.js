import { DribbleAnalyzer, KEEP_LANDMARKS } from './dribble.js';
import { buildFeedback } from './feedback.js';
import { Tracker } from './tracker.js';
import { saveSession, listSessions, getSession, deleteSession } from './storage.js';

const $ = (id) => document.getElementById(id);
const video = $('video');
const overlay = $('overlay');
const stage = $('stage');
const ctx = overlay.getContext('2d');

let tracker = null;
let analyzer = null;
let stream = null;
let running = false;
let recording = false;
let recStart = 0;
let recTimer = null;
let recordedFrames = [];
let lastVideoTime = -1;
let lastTs = 0;
let fpsTimes = [];
let facingMode = 'environment';
let deferredInstall = null;

const statusEl = $('status');
const log = (msg) => { statusEl.textContent = msg; };

// ---- PWA registration & Install App handling ----
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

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
  const isIOS = /iPad|iPhone|iPod/.test(ua);
  const isBrave = !!navigator.brave || /Brave/i.test(ua);
  if (isIOS) {
    showInstallTip('iPad/iPhone: tap the Share icon ↑ then "Add to Home Screen" to install HoopCoach.');
  } else if (isBrave) {
    showInstallTip('Brave on Android often hides standalone PWA install. For a true full-screen app install, open this URL in Google Chrome → Menu → "Install app".');
  }
}

function showInstallTip(msg) {
  const el = $('installTip');
  el.innerHTML = `<span>${msg}</span><button type="button" aria-label="Dismiss">✕</button>`;
  el.classList.remove('hidden');
  el.querySelector('button').addEventListener('click', () => el.classList.add('hidden'));
}

// ---- Tabs ----
function showTab(name) {
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('.panel').forEach((p) => p.classList.toggle('hidden', p.id !== `tab-${name}`));
  if (name === 'history') renderHistory();
}
document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));

// ---- Tracker & Camera ----
async function ensureTracker() {
  const mode = $('mode').value;
  const poseEvery = +$('poseEvery').value;
  if (tracker && tracker.mode === mode && tracker.poseEvery === poseEvery) return tracker;
  $('btnStart').disabled = true;
  log('Loading AI models (cached offline after first load)…');
  tracker = new Tracker({ mode, poseEvery, log });
  await tracker.init();
  $('btnStart').disabled = false;
  const bDesc = tracker.delegates.ball ? `D-FINE (${tracker.delegates.ball})` : 'Motion/Color';
  log(`Ready (${bDesc} + ${tracker.delegates.pose || 'no'} pose). Tap Start Camera.`);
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
  } catch (e) {
    log(`Camera error: ${e.message}. Needs HTTPS or localhost.`);
  }
}

function stopAll() {
  running = false;
  if (recording) finishDrill();
  if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
  video.srcObject = null;
  $('btnRecord').disabled = true;
}

function scheduleNextFrame() {
  if (!running) return;
  if ('requestVideoFrameCallback' in video) {
    video.requestVideoFrameCallback(onFrame);
  } else {
    requestAnimationFrame(() => onFrame(performance.now()));
  }
}

function startLoop() {
  running = true;
  lastVideoTime = -1;
  fpsTimes = [];
  const vw = video.videoWidth || 640, vh = video.videoHeight || 480;
  overlay.width = vw; overlay.height = vh;
  stage.style.aspectRatio = `${vw} / ${vh}`;
  analyzer = new DribbleAnalyzer({ aspect: vw / vh, drill: $('drill').value });
  $('btnRecord').disabled = false;
  updateLockBadge();
  log('Live! Pro AI auto-detects the ball (or tap the ball once to lock faster).');
  scheduleNextFrame();
}

function updateLockBadge() {
  const el = $('lockBadge');
  if (!tracker) return;
  if (tracker.color.locked) {
    const t = tracker.color.target;
    el.textContent = tracker.lastAiBall ? 'AI + Color Locked ✅' : 'Ball Locked ✅';
    el.className = 'lock-badge locked';
    el.style.borderColor = `hsl(${t.h}, 85%, 55%)`;
  } else {
    el.textContent = tracker.dfine ? 'AI Searching… (or tap ball)' : 'Tap ball to lock';
    el.className = 'lock-badge';
    el.style.borderColor = '';
  }
}

$('videoFile').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  stopAll();
  await ensureTracker();
  video.src = URL.createObjectURL(file);
  video.loop = false;
  await new Promise((res) => { video.onloadeddata = res; });
  lastTs = Math.max(lastTs + 1, performance.now());
  tracker.process(video, lastTs);
  startLoop();
  beginDrill();
  await video.play();
  video.onended = () => { if (recording) finishDrill(); running = false; };
});

overlay.addEventListener('click', (e) => {
  if (!running || !tracker || !video.videoWidth) return;
  const r = overlay.getBoundingClientRect();
  const nx = (e.clientX - r.left) / r.width;
  const ny = (e.clientY - r.top) / r.height;
  const t = tracker.color.sampleAt(video, video.videoWidth, video.videoHeight, nx, ny);
  updateLockBadge();
  if (t) log(`Ball colour locked (H:${t.h}°). Now tap Start Drill!`);
});

function beginDrill() {
  if (!running) return;
  const vw = video.videoWidth || 640, vh = video.videoHeight || 480;
  analyzer = new DribbleAnalyzer({ aspect: vw / vh, drill: $('drill').value });
  recordedFrames = [];
  recording = true;
  recStart = performance.now();
  $('btnRecord').textContent = 'Stop Drill';
  $('btnRecord').classList.add('recording');
  const limit = +$('duration').value * 1000;
  clearInterval(recTimer);
  recTimer = setInterval(() => {
    const elapsed = performance.now() - recStart;
    const rem = limit > 0 ? Math.max(0, Math.ceil((limit - elapsed) / 1000)) : Math.floor(elapsed / 1000);
    $('hudTime').textContent = `${rem}s`;
    if (limit > 0 && elapsed >= limit) finishDrill();
  }, 200);
}

async function finishDrill() {
  recording = false;
  clearInterval(recTimer);
  $('btnRecord').textContent = 'Start Drill';
  $('btnRecord').classList.remove('recording');
  if (stage.classList.contains('expanded')) toggleExpand();
  if (!analyzer) return;
  const dur = stream ? performance.now() - recStart : (video.duration ? video.duration * 1000 : performance.now() - recStart);
  const summary = analyzer.summarize(dur);
  const feedback = buildFeedback(summary, analyzer.drill);
  const session = {
    id: Date.now(),
    date: new Date().toISOString(),
    drill: analyzer.drill,
    mode: tracker.mode,
    delegates: tracker.delegates,
    videoSize: { w: video.videoWidth, h: video.videoHeight },
    summary,
    feedback,
    dribbles: analyzer.dribbles,
    frames: recordedFrames,
  };
  await saveSession(session).catch(() => {});
  renderResults(session);
  showTab('results');
}

function toggleExpand() {
  const on = stage.classList.toggle('expanded');
  $('btnExpand').textContent = on ? 'Exit Full' : 'Expand';
}
$('btnExpand').addEventListener('click', toggleExpand);
$('btnStart').addEventListener('click', startCamera);
$('btnFlip').addEventListener('click', () => {
  facingMode = facingMode === 'environment' ? 'user' : 'environment';
  if (stream) startCamera();
});
$('btnRecord').addEventListener('click', () => (recording ? finishDrill() : beginDrill()));

function onFrame() {
  if (!running) return;
  if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
    lastVideoTime = video.currentTime;
    const now = performance.now();
    const ts = Math.max(lastTs + 1, now);
    lastTs = ts;

    const { ball, pose, src } = tracker.process(video, ts);
    const tRel = recording ? (stream ? now - recStart : video.currentTime * 1000) : now;
    analyzer.push({ t: tRel, ball, pose });

    if (recording) {
      recordedFrames.push({
        t: Math.round(tRel),
        b: ball ? [+ball.x.toFixed(4), +ball.y.toFixed(4), +ball.r.toFixed(4), +(ball.score ?? 0).toFixed(2), src] : null,
        p: pose ? KEEP_LANDMARKS.map((i) => pose[i] ? [+pose[i].x.toFixed(4), +pose[i].y.toFixed(4), +(pose[i].visibility ?? 1).toFixed(2)] : null) : null,
      });
    }

    fpsTimes.push(now);
    while (fpsTimes.length && now - fpsTimes[0] > 1000) fpsTimes.shift();
    drawOverlay(ball, pose, src);
    updateHud();
    if (tracker.frameNo % 10 === 0) updateLockBadge();
  }
  scheduleNextFrame();
}

const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
function drawOverlay(ball, pose, src) {
  const W = overlay.width, H = overlay.height;
  ctx.clearRect(0, 0, W, H);
  if (pose) {
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
    ctx.lineWidth = Math.max(2, W / 240);
    for (const [a, b] of BONES) {
      const pa = pose[a], pb = pose[b];
      if (!pa || !pb || (pa.visibility ?? 1) < 0.4 || (pb.visibility ?? 1) < 0.4) continue;
      ctx.beginPath(); ctx.moveTo(pa.x * W, pa.y * H); ctx.lineTo(pb.x * W, pb.y * H); ctx.stroke();
    }
    if (analyzer.body?.hipY != null) {
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.5)';
      ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.moveTo(0, analyzer.body.hipY * H); ctx.lineTo(W, analyzer.body.hipY * H); ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  if (ball) {
    ctx.strokeStyle = src === 'ai' ? '#22c55e' : '#f97316';
    ctx.lineWidth = Math.max(3, W / 140);
    ctx.beginPath(); ctx.arc(ball.x * W, ball.y * H, Math.max(12, ball.r * W), 0, Math.PI * 2); ctx.stroke();
  }
}

function updateHud() {
  const ds = analyzer.dribbles;
  $('hudCount').textContent = ds.length;
  $('hudL').textContent = ds.filter((d) => d.hand === 'L').length;
  $('hudR').textContent = ds.filter((d) => d.hand === 'R').length;
  $('hudFps').textContent = `${fpsTimes.length} fps`;
}

function renderResults(s) {
  const sum = s.summary;
  $('resultsBody').innerHTML = `
    <div class="stat-grid">
      <div class="stat"><div class="v">${sum.dribbles}</div><div class="l">Dribbles (${sum.durationSec}s)</div></div>
      <div class="stat"><div class="v">${sum.perSec}</div><div class="l">Dribbles / sec</div></div>
      <div class="stat"><div class="v">${sum.left.count} / ${sum.right.count}</div><div class="l">Left / Right</div></div>
      <div class="stat"><div class="v">${sum.avgHeight != null ? Math.round(sum.avgHeight * 100) + '%' : '—'}</div><div class="l">Height vs Waist</div></div>
      <div class="stat"><div class="v">${sum.avgKnee != null ? sum.avgKnee + '°' : '—'}</div><div class="l">Knee Angle</div></div>
      <div class="stat"><div class="v">${sum.ballCoverage}%</div><div class="l">Ball Tracked</div></div>
    </div>
    <h3>Coaching Feedback</h3>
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
  a.download = `hoopcoach-${s.drill}-${new Date(s.id).toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
  a.click();
}

async function renderHistory() {
  const list = await listSessions();
  const el = $('historyList');
  if (!list.length) { el.innerHTML = '<p class="muted">No saved drills yet.</p>'; return; }
  el.innerHTML = list.map((s) => `
    <div class="hist-item" data-id="${s.id}">
      <div><strong>${s.drill.toUpperCase()}</strong> · ${s.summary.dribbles} dribbles (${s.summary.durationSec}s) · ${s.summary.ballCoverage}% tracked
        <div class="muted">${new Date(s.id).toLocaleString()}</div>
      </div>
      <div class="hist-btns">
        <button class="btn small view">View</button>
        <button class="btn small del">Delete</button>
      </div>
    </div>
  `).join('');
  el.querySelectorAll('.view').forEach((b) => b.addEventListener('click', async (e) => {
    const s = await getSession(+e.target.closest('.hist-item').dataset.id);
    if (s) { renderResults(s); showTab('results'); }
  }));
  el.querySelectorAll('.del').forEach((b) => b.addEventListener('click', async (e) => {
    await deleteSession(+e.target.closest('.hist-item').dataset.id);
    renderHistory();
  }));
}
