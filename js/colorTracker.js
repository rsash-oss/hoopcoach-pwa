// Motion + HSV colour-blob ball tracker with grid clustering.
// Ignores stationary background (wood floors, walls) by requiring motion when
// searching, and clusters pixels so distant background objects don't pull the centroid.

function rgb2hsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) {
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return [h, mx ? d / mx : 0, mx];
}

export class ColorTracker {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.W = 160;
    this.target = { h: 18, s: 0.65, v: 0.55 }; // default orange basketball
    this.tolH = 18;
    this.locked = false;
    this.last = null;
    this.prevGray = null;
    this.lostFrames = 0;
  }

  _draw(src, vw, vh) {
    const W = this.W, H = Math.max(1, Math.round((W * vh) / vw));
    if (this.canvas.width !== W || this.canvas.height !== H) {
      this.canvas.width = W; this.canvas.height = H;
      this.prevGray = null;
    }
    this.ctx.drawImage(src, 0, 0, W, H);
    return { W, H, data: this.ctx.getImageData(0, 0, W, H).data };
  }

  /** Sample the ball colour around a normalised point (e.g. where the user tapped). */
  sampleAt(src, vw, vh, nx, ny, radiusN = 0.025) {
    const { W, H, data } = this._draw(src, vw, vh);
    const cx = Math.round(nx * W), cy = Math.round(ny * H), rr = Math.max(2, Math.round(radiusN * W));
    let hs = 0, hc = 0, ss = 0, vs = 0, n = 0;
    for (let y = cy - rr; y <= cy + rr; y++) for (let x = cx - rr; x <= cx + rr; x++) {
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const i = (y * W + x) * 4;
      const [h, s, v] = rgb2hsv(data[i], data[i + 1], data[i + 2]);
      hs += Math.sin((h * Math.PI) / 180); hc += Math.cos((h * Math.PI) / 180); ss += s; vs += v; n++;
    }
    if (!n) return null;
    let h = (Math.atan2(hs, hc) * 180) / Math.PI; if (h < 0) h += 360;
    this.target = { h: Math.round(h), s: +(ss / n).toFixed(2), v: +(vs / n).toFixed(2) };
    this.locked = true;
    this.last = { x: nx, y: ny, r: radiusN };
    this.lostFrames = 0;
    return this.target;
  }

  /**
   * @param {HTMLVideoElement} src
   * @param {number} vw
   * @param {number} vh
   * @param {{wrists?: Array<{x:number,y:number}>, shoulderW?: number}} hint
   */
  detect(src, vw, vh, hint = {}) {
    const { W, H, data } = this._draw(src, vw, vh);
    const N = W * H;
    const gray = new Uint8Array(N);
    for (let p = 0, i = 0; p < N; p++, i += 4) {
      gray[p] = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
    }
    const prev = this.prevGray;
    this.prevGray = gray;

    const t = this.target;
    const minS = this.locked ? Math.max(0.14, t.s - 0.35) : 0.22;
    const minV = this.locked ? Math.max(0.12, t.v - 0.42) : 0.16;
    const tolH = this.locked ? this.tolH : 26;

    // Search window around last known position (expands if lost briefly)
    let x0 = 0, y0 = 0, x1 = W, y1 = H;
    if (this.last && this.lostFrames < 6) {
      const rw = Math.max(0.22, this.last.r * 5) * (1 + this.lostFrames * 0.4);
      x0 = Math.max(0, Math.floor((this.last.x - rw) * W));
      x1 = Math.min(W, Math.ceil((this.last.x + rw) * W));
      y0 = Math.max(0, Math.floor(this.last.y * H - rw * W));
      y1 = Math.min(H, Math.ceil(this.last.y * H + rw * W));
    }

    // Group matching pixels into 8x8 grid cells to isolate distinct blobs
    const CELL = 8;
    const gw = Math.ceil(W / CELL), gh = Math.ceil(H / CELL);
    const cells = new Map();

    for (let y = y0; y < y1; y++) {
      const gy = (y / CELL) | 0;
      for (let x = x0; x < x1; x++) {
        const p = y * W + x;
        const i = p * 4;
        const [h, s, v] = rgb2hsv(data[i], data[i + 1], data[i + 2]);
        let dh = Math.abs(h - t.h); if (dh > 180) dh = 360 - dh;
        if (dh > tolH || s < minS || v < minV) continue;

        const moved = prev ? Math.abs(gray[p] - prev[p]) > 14 : false;
        // If not locked yet, require motion so stationary wood/walls are ignored
        if (!this.locked && prev && !moved) continue;

        const gx = (x / CELL) | 0;
        const key = gy * gw + gx;
        let c = cells.get(key);
        if (!c) { c = { gx, gy, n: 0, m: 0, sx: 0, sy: 0 }; cells.set(key, c); }
        c.n++;
        if (moved) c.m++;
        c.sx += x; c.sy += y;
      }
    }

    if (!cells.size) {
      // Wrist-guided motion auto-lock for non-orange balls or dim lighting
      if (!this.locked && prev && hint.wrists?.length) {
        for (const w of hint.wrists) {
          const wx0 = Math.max(0, Math.floor((w.x - 0.14) * W)), wx1 = Math.min(W, Math.ceil((w.x + 0.14) * W));
          const wy0 = Math.max(0, Math.floor(w.y * H)), wy1 = Math.min(H, Math.ceil((w.y + 0.36) * H));
          let msx = 0, msy = 0, mn = 0;
          for (let y = wy0; y < wy1; y++) for (let x = wx0; x < wx1; x++) {
            const p = y * W + x;
            if (Math.abs(gray[p] - prev[p]) > 22) { msx += x; msy += y; mn++; }
          }
          if (mn >= 18 && mn < 450) {
            const bx = msx / mn / W, by = msy / mn / H;
            this.sampleAt(src, vw, vh, bx, by, 0.025);
            return { x: bx, y: by, r: 0.04, score: 0.6 };
          }
        }
      }
      this.lostFrames++;
      if (this.lostFrames > 8) this.last = null;
      return null;
    }

    // Merge 3x3 neighbouring cells around each candidate cell and score
    let best = null, bestScore = -1;
    for (const c of cells.values()) {
      let n = 0, m = 0, sx = 0, sy = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nb = cells.get((c.gy + dy) * gw + (c.gx + dx));
        if (nb) { n += nb.n; m += nb.m; sx += nb.sx; sy += nb.sy; }
      }
      if (n < 5) continue;
      const bx = sx / n / W, by = sy / n / H;
      const br = Math.sqrt(n / Math.PI) / W;
      // Reject huge background blobs (e.g. a whole orange wall)
      if (br > 0.18) continue;

      let score = n + m * 1.5;
      if (this.last) score -= 220 * Math.hypot(bx - this.last.x, by - this.last.y);
      else if (hint.wrists?.length) {
        const dWrist = Math.min(...hint.wrists.map((w) => Math.hypot(bx - w.x, by - w.y)));
        score -= 100 * dWrist;
      }
      if (score > bestScore) { bestScore = score; best = { x: bx, y: by, r: br, score: Math.min(1, n / 50) }; }
    }

    if (!best) {
      this.lostFrames++;
      if (this.lostFrames > 8) this.last = null;
      return null;
    }
    this.last = best;
    this.lostFrames = 0;
    return best;
  }
}
