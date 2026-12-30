// Lightweight colour-blob ball tracker. Works on very old devices with no
// WebGL. Used on its own ("Color" mode) or to fill gaps when the AI detector
// misses a blurry ball ("Hybrid" mode).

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
    // default: typical orange/brown basketball
    this.target = { h: 18, s: 0.7, v: 0.6 };
    this.tolH = 14;
    this.last = null;
  }

  _draw(src, vw, vh) {
    const W = this.W, H = Math.round((W * vh) / vw);
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
    this.ctx.drawImage(src, 0, 0, W, H);
    return { W, H, data: this.ctx.getImageData(0, 0, W, H).data };
  }

  /** Sample the ball colour around a normalised point (e.g. where the user tapped). */
  sampleAt(src, vw, vh, nx, ny, radiusN = 0.02) {
    const { W, H, data } = this._draw(src, vw, vh);
    const cx = Math.round(nx * W), cy = Math.round(ny * H), rr = Math.max(1, Math.round(radiusN * W));
    let hs = 0, hc = 0, ss = 0, vs = 0, n = 0;
    for (let y = cy - rr; y <= cy + rr; y++) for (let x = cx - rr; x <= cx + rr; x++) {
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const i = (y * W + x) * 4;
      const [h, s, v] = rgb2hsv(data[i], data[i + 1], data[i + 2]);
      hs += Math.sin((h * Math.PI) / 180); hc += Math.cos((h * Math.PI) / 180); ss += s; vs += v; n++;
    }
    if (!n) return;
    let h = (Math.atan2(hs, hc) * 180) / Math.PI; if (h < 0) h += 360;
    this.target = { h, s: ss / n, v: vs / n };
    this.last = { x: nx, y: ny, r: radiusN };
  }

  /** Returns {x,y,r,score} normalised, or null. */
  detect(src, vw, vh) {
    const { W, H, data } = this._draw(src, vw, vh);
    const t = this.target;
    const minS = Math.max(0.3, t.s - 0.3), minV = Math.max(0.12, t.v - 0.45);
    // search window around last known position, else whole frame
    let x0 = 0, y0 = 0, x1 = W, y1 = H;
    if (this.last) {
      const rw = Math.max(0.18, this.last.r * 5);
      x0 = Math.max(0, Math.floor((this.last.x - rw) * W));
      x1 = Math.min(W, Math.ceil((this.last.x + rw) * W));
      y0 = Math.max(0, Math.floor(this.last.y * H - rw * W));
      y1 = Math.min(H, Math.ceil(this.last.y * H + rw * W));
    }
    let sx = 0, sy = 0, n = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = (y * W + x) * 4;
      const [h, s, v] = rgb2hsv(data[i], data[i + 1], data[i + 2]);
      let dh = Math.abs(h - t.h); if (dh > 180) dh = 360 - dh;
      if (dh <= this.tolH && s >= minS && v >= minV) { sx += x; sy += y; n++; }
    }
    if (n < 6) { this.last = null; return null; }
    const res = { x: sx / n / W, y: sy / n / H, r: Math.sqrt(n / Math.PI) / W, score: Math.min(1, n / 60) };
    this.last = res;
    return res;
  }
}
