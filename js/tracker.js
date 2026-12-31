// Wraps MediaPipe pose + fast motion/colour ball tracker (and optional AI ball detector).
import { FilesetResolver, PoseLandmarker, ObjectDetector } from '../vendor/mediapipe/vision_bundle.mjs';
import { ColorTracker } from './colorTracker.js';
import { LM } from './dribble.js';

const WASM = new URL('../vendor/mediapipe/wasm', import.meta.url).href;
const POSE_MODEL = new URL('../models/pose_landmarker_lite.task', import.meta.url).href;
const BALL_MODEL = new URL('../models/efficientdet_lite0.tflite', import.meta.url).href;

let filesetP = null;
const fileset = () => (filesetP ||= FilesetResolver.forVisionTasks(WASM));

async function create(Cls, label, opts, log) {
  let lastErr;
  for (const delegate of ['GPU', 'CPU']) {
    try {
      const task = await Cls.createFromOptions(await fileset(), {
        ...opts, baseOptions: { ...opts.baseOptions, delegate },
      });
      log(`${label}: ready (${delegate})`);
      return { task, delegate };
    } catch (e) {
      lastErr = e;
      log(`${label}: ${delegate} failed (${e.message || e})`);
    }
  }
  throw lastErr;
}

export class Tracker {
  /** mode: 'fast' (Pose + Motion/Color, recommended) | 'hybrid' | 'color' (no AI) */
  constructor({ mode = 'fast', poseEvery = 2, log = () => {} } = {}) {
    this.mode = mode;
    this.poseEvery = poseEvery;
    this.log = log;
    this.color = new ColorTracker();
    this.pose = null; this.det = null;
    this.frameNo = 0;
    this.lastPose = null;
    this.lastBall = null;
    this.delegates = {};
  }

  async init() {
    if (this.mode !== 'color') {
      try {
        const p = await create(PoseLandmarker, 'Pose', {
          baseOptions: { modelAssetPath: POSE_MODEL },
          runningMode: 'VIDEO', numPoses: 1,
          minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
        }, this.log);
        this.pose = p.task; this.delegates.pose = p.delegate;
      } catch (e) {
        this.log('Pose model unavailable on this device; continuing without body tracking.');
      }
    }
    if (this.mode === 'hybrid') {
      try {
        const d = await create(ObjectDetector, 'Ball AI', {
          baseOptions: { modelAssetPath: BALL_MODEL },
          runningMode: 'VIDEO', scoreThreshold: 0.25, maxResults: 3,
          categoryAllowlist: ['sports ball'],
        }, this.log);
        this.det = d.task; this.delegates.ball = d.delegate;
      } catch (e) {
        this.log('Ball AI unavailable; using motion + colour tracking.');
      }
    }
  }

  _pickBall(dets, vw, vh) {
    if (!dets || !dets.length) return null;
    let best = null, bestScore = -1;
    for (const d of dets) {
      const bb = d.boundingBox, sc = d.categories[0]?.score ?? 0;
      const b = {
        x: (bb.originX + bb.width / 2) / vw,
        y: (bb.originY + bb.height / 2) / vh,
        r: Math.max(bb.width, bb.height) / 2 / vw,
        score: sc,
      };
      if (b.r > 0.16) continue;
      let s = sc;
      if (this.lastBall) s -= 1.5 * Math.hypot(b.x - this.lastBall.x, b.y - this.lastBall.y);
      if (s > bestScore) { bestScore = s; best = b; }
    }
    return best;
  }

  /**
   * @param {HTMLVideoElement} video
   * @param {number} tsMs  strictly increasing timestamp for MediaPipe
   */
  process(video, tsMs) {
    const vw = video.videoWidth, vh = video.videoHeight;
    this.frameNo++;

    // Run pose first (at poseEvery cadence) so wrist positions can guide ball search
    let pose = this.lastPose;
    if (this.pose && this.poseEvery > 0 && this.frameNo % this.poseEvery === 0) {
      const r = this.pose.detectForVideo(video, tsMs);
      pose = r.landmarks && r.landmarks[0] ? r.landmarks[0] : null;
      this.lastPose = pose;
    }

    const wrists = pose ? [pose[LM.L_WR], pose[LM.R_WR]].filter((p) => p && (p.visibility ?? 1) >= 0.4) : [];
    let ball = null, src = null;

    if (this.det && this.mode === 'hybrid' && !this.color.locked) {
      const r = this.det.detectForVideo(video, tsMs + 0.5);
      ball = this._pickBall(r.detections, vw, vh);
      if (ball) {
        src = 'ai';
        if (ball.score > 0.45) this.color.sampleAt(video, vw, vh, ball.x, ball.y, ball.r * 0.5);
      }
    }
    if (!ball) {
      ball = this.color.detect(video, vw, vh, { wrists });
      if (ball) src = 'color';
    }
    this.lastBall = ball;

    return { ball, pose, src };
  }
}
