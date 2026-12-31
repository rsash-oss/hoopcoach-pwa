// State-of-the-art browser basketball + rim detector using D-FINE-Small (Apache-2.0)
// via ONNX Runtime Web (WebGPU with single-thread WASM fallback).
import * as ort from '../vendor/ort/ort.webgpu.min.mjs';

const ORT_WASM_DIR = new URL('../vendor/ort/', import.meta.url).href;
const MODEL_URL = new URL('../models/dfine-s-ball-fp16.onnx', import.meta.url).href;
const SIZE = 640;

ort.env.wasm.wasmPaths = ORT_WASM_DIR;
ort.env.wasm.numThreads = 1; // GitHub Pages lacks COOP/COEP headers for SharedArrayBuffer
ort.env.logLevel = 'error';

const sigmoid = (x) => 1 / (1 + Math.exp(-Math.max(-60, Math.min(60, x))));

export class DFineDetector {
  constructor(log = () => {}) {
    this.log = log;
    this.session = null;
    this.provider = null;
    this.inputName = null;
    this.canvas = document.createElement('canvas');
    this.canvas.width = SIZE;
    this.canvas.height = SIZE;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.buf = new Float32Array(3 * SIZE * SIZE);
    this.busy = false;
  }

  async init() {
    const hasWebGPU = typeof navigator !== 'undefined' && 'gpu' in navigator;
    const providers = hasWebGPU ? ['webgpu', 'wasm'] : ['wasm'];
    for (const ep of providers) {
      try {
        this.session = await ort.InferenceSession.create(MODEL_URL, {
          executionProviders: [ep],
          graphOptimizationLevel: 'all',
        });
        this.provider = ep.toUpperCase();
        this.inputName = this.session.inputNames[0];
        this.log(`D-FINE Ball AI: ready (${this.provider})`);
        return this.provider;
      } catch (e) {
        this.log(`D-FINE ${ep} failed: ${e.message || e}`);
      }
    }
    throw new Error('No ONNX Runtime execution provider available');
  }

  /** Preprocess frame to 640x640 NCHW RGB [0,1] and run inference. */
  async detect(src, confThresh = 0.4) {
    if (!this.session || this.busy) return null;
    this.busy = true;
    try {
      this.ctx.drawImage(src, 0, 0, SIZE, SIZE);
      const rgba = this.ctx.getImageData(0, 0, SIZE, SIZE).data;
      const plane = SIZE * SIZE;
      const buf = this.buf;
      for (let i = 0, p = 0; i < plane; i++, p += 4) {
        buf[i] = rgba[p] / 255;
        buf[plane + i] = rgba[p + 1] / 255;
        buf[plane * 2 + i] = rgba[p + 2] / 255;
      }
      const tensor = new ort.Tensor('float32', buf, [1, 3, SIZE, SIZE]);
      const out = await this.session.run({ [this.inputName]: tensor });
      const logits = out.logits?.data || out[this.session.outputNames[0]].data;
      const boxes = out.pred_boxes?.data || out[this.session.outputNames[1]].data;

      let bestBall = null, bestRim = null;
      for (let q = 0; q < 300; q++) {
        const bScore = sigmoid(logits[q * 3]);     // class 0: ball
        const rScore = sigmoid(logits[q * 3 + 1]); // class 1: rim
        if (bScore >= confThresh && (!bestBall || bScore > bestBall.score)) {
          const cx = boxes[q * 4], cy = boxes[q * 4 + 1], bw = boxes[q * 4 + 2], bh = boxes[q * 4 + 3];
          bestBall = { x: cx, y: cy, r: Math.max(bw, bh) * 0.5, score: bScore };
        }
        if (rScore >= confThresh && (!bestRim || rScore > bestRim.score)) {
          const cx = boxes[q * 4], cy = boxes[q * 4 + 1], bw = boxes[q * 4 + 2], bh = boxes[q * 4 + 3];
          bestRim = { x: cx, y: cy, w: bw, h: bh, score: rScore };
        }
      }
      return { ball: bestBall, rim: bestRim };
    } finally {
      this.busy = false;
    }
  }
}
