// Wraps MediaPipe Pose + Motion/Color tracker + async D-FINE Basketball AI.
// D-FINE runs in the background (non-blocking) to auto-locate & lock the ball,
// while ColorTracker + Pose keep every frame running at full camera speed.
import { FilesetResolver, PoseLandmarker } from '../vendor/mediapipe/vision_bundle.mjs';
import { ColorTracker } from './colorTracker.js';
import { DFineDetector } from './dfineDetector.js';
import { LM } from './dribble.js';

const WASM = new URL('../vendor/mediapipe/wasm', import.meta.url).href;
const POSE_MODEL = new URL('../models/pose_landmarker_lite.task', import.meta.url).href;

let filesetP = null;
const fileset = () => (filesetP ||= FilesetResolver.forVisionTasks(WASM));

async function createPose(log) {
  for (const delegate of ['GPU', 'CPU']) {
    try {
      const task = await PoseLandmarker.createFromOptions(await fileset(), {
        baseOptions: { modelAssetPath: POSE_MODEL, delegate },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
      log(`Pose: ready (${delegate})`);
      return { task, delegate };
    } catch (e) {
      log(`Pose ${delegate} failed (${e.message || e})`);
    }
  }
  return null;
}

export class Tracker {
  /** mode: 'dfine' (D-FINE AI + Pose + Motion/Color) | 'fast' (Pose + Motion/Color) | 'color' */
  constructor({ mode = 'dfine', poseEvery = 2, log = () => {} } = {}) {
    this.mode = mode;
    this.poseEvery = poseEvery;
    this.log = log;
    this.color = new ColorTracker();
    this.pose = null;
    this.dfine = null;
    this.frameNo = 0;
    this.lastPose = null;
    this.lastBall = null;
    this.lastAiBall = null;
    this.lastAiFrame = -999;
    this.delegates = {};
  }

  async init() {
    if (this.mode !== 'color') {
      const p = await createPose(this.log);
      if (p) { this.pose = p.task; this.delegates.pose = p.delegate; }
    }
    if (this.mode === 'dfine') {
      try {
        this.dfine = new DFineDetector(this.log);
        this.delegates.ball = await this.dfine.init();
      } catch (e) {
        this.log('D-FINE AI unavailable; using Motion/Color + Pose.');
        this.dfine = null;
      }
    }
  }

  _kickDFine(video, vw, vh) {
    if (!this.dfine || this.dfine.busy) return;
    // Run D-FINE every few frames without blocking the camera loop
    const frameAtStart = this.frameNo;
    this.dfine.detect(video, 0.38).then((res) => {
      if (res?.ball) {
        this.lastAiBall = { ...res.ball, frame: frameAtStart };
        this.color.sampleAt(video, vw, vh, res.ball.x, res.ball.y, Math.max(0.02, res.ball.r * 0.45));
      }
    }).catch(() => {});
  }

  /**
   * @param {HTMLVideoElement} video
   * @param {number} tsMs strictly increasing timestamp for MediaPipe
   */
  process(video, tsMs) {
    const vw = video.videoWidth, vh = video.videoHeight;
    this.frameNo++;

    let pose = this.lastPose;
    if (this.pose && this.poseEvery > 0 && this.frameNo % this.poseEvery === 0) {
      const r = this.pose.detectForVideo(video, tsMs);
      pose = r.landmarks && r.landmarks[0] ? r.landmarks[0] : null;
      this.lastPose = pose;
    }

    if (this.dfine && (this.frameNo % 4 === 1 || !this.color.locked)) {
      this._kickDFine(video, vw, vh);
    }

    const wrists = pose ? [pose[LM.L_WR], pose[LM.R_WR]].filter((p) => p && (p.visibility ?? 1) >= 0.4) : [];
    let ball = this.color.detect(video, vw, vh, { wrists });
    let src = ball ? 'color' : null;

    if (!ball && this.lastAiBall && this.frameNo - this.lastAiBall.frame <= 3) {
      ball = this.lastAiBall;
      src = 'ai';
    } else if (ball && this.lastAiBall && this.frameNo - this.lastAiBall.frame <= 2) {
      src = 'ai';
    }
    this.lastBall = ball;

    return { ball, pose, src };
  }
}
