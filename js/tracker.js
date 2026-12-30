// Wraps MediaPipe pose + object detection and the colour tracker into one
// "give me the ball and the body for this frame" call.
import { FilesetResolver, PoseLandmarker, ObjectDetector } from '../vendor/mediapipe/vision_bundle.mjs';
import { ColorTracker } from './colorTracker.js';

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
  /** mode: 'hybrid' | 'ai' | 'color' */
  constructor({ mode = 'hybrid', poseEvery = 1, log = () => {} } = {}) {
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
    if (this.mode !== 'color') {
      try {
        const d = await create(ObjectDetector, 'Ball AI', {
          baseOptions: { modelAssetPath: BALL_MODEL },
          runningMode: 'VIDEO', scoreThreshold: 0.2, maxResults: 5,
          categoryAllowlist: ['sports ball'],
        }, this.log);
        this.det = d.task; this.delegates.ball = d.delegate;
      } catch (e) {
        this.log('Ball AI unavailable on this device; falling back to colour tracking.');
        this.mode = 'color';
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
      // prefer detections close to where the ball was last frame
      let s = sc;
      if (this.lastBall) s -= 1.5 * Math.hypot(b.x - this.lastBall.x, b.y - this.lastBall.y);
      if (s > bestScore) { bestScore = s; best = b; }
    }
    return best;
  }

  /**
   * @param {HTMLVideoElement} video
   * @param {number} tsMs  strictly increasing timestamp for MediaPipe
   * @returns {{ball:object|null, pose:Array|null, src:string|null}}
   */
  process(video, tsMs) {
    const vw = video.videoWidth, vh = video.videoHeight;
    this.frameNo++;
    let ball = null, src = null;

    if (this.det && this.mode !== 'color') {
      const r = this.det.detectForVideo(video, tsMs);
      ball = this._pickBall(r.detections, vw, vh);
      if (ball) {
        src = 'ai';
        // keep colour model in sync with the real ball for gap filling
        if (this.mode === 'hybrid' && ball.score > 0.4 && this.frameNo % 5 === 0) {
          this.color.sampleAt(video, vw, vh, ball.x, ball.y, ball.r * 0.5);
        }
        if (this.mode === 'hybrid') this.color.last = ball;
      }
    }
    if (!ball && (this.mode === 'color' || (this.mode === 'hybrid' && this.lastBall))) {
      ball = this.color.detect(video, vw, vh);
      if (ball) src = 'color';
    }
    this.lastBall = ball;

    let pose = this.lastPose;
    if (this.pose && this.poseEvery > 0 && this.frameNo % this.poseEvery === 0) {
      const r = this.pose.detectForVideo(video, tsMs + 0.5);
      pose = r.landmarks && r.landmarks[0] ? r.landmarks[0] : null;
      this.lastPose = pose;
    }
    return { ball, pose, src };
  }
}
