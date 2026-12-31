// State-of-the-art 2D Canvas animated basketball coach demo.
// Renders an articulated athletic player (bent knees, off-hand arm bar, eyes-up head)
// + rotating basketball with seams, motion trail, and waist/knee reference lines.
// Runs 100% offline at 60fps with 0.5x slow-mo support and phase callouts.

export class DemoAnimator {
  constructor(canvas, captionEl) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.captionEl = captionEl;
    this.drillId = 'free';
    this.speed = 1.0;
    this.raf = null;
    this.t0 = 0;
  }

  start(drillId) {
    this.drillId = drillId;
    this.t0 = performance.now();
    this.stop();
    const loop = (now) => {
      const elapsed = ((now - this.t0) / 1000) * this.speed;
      this.drawFrame(elapsed);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    if (this.raf) { cancelAnimationFrame(this.raf); this.raf = null; }
  }

  setSpeed(s) { this.speed = s; }

  // Returns { ballX, ballY, activeHand, cue, trail: [...] } in normalized [0..1]
  _poseAndBall(t) {
    const d = this.drillId;
    // Default stance center (0.5, floor = 0.88)
    let bx = 0.65, by = 0.72, hand = 'R', cue = 'Keep knees bent & eyes up!', hipShift = 0, kneeDip = 0;

    if (d === 'right' || d === 'left') {
      const side = d === 'right' ? 1 : -1;
      hand = d === 'right' ? 'R' : 'L';
      const ph = (t * 2.4) % 1;
      const bounce = Math.abs(Math.sin(ph * Math.PI));
      bx = 0.5 + side * 0.17;
      by = 0.86 - bounce * 0.28; // below waist (~0.56)
      cue = bounce > 0.7 ? 'Push down hard with finger pads!' : 'Off-hand up as a shield!';
    } else if (d === 'speed') {
      const ph = (t * 4.2) % 1;
      const bounce = Math.abs(Math.sin(ph * Math.PI));
      bx = 0.65;
      by = 0.86 - bounce * 0.18; // very low & fast
      cue = 'Rapid fingertip taps — stay super low!';
    } else if (d === 'v_right' || d === 'v_left') {
      const isR = d === 'v_right';
      hand = isR ? 'R' : 'L';
      const cyc = (t * 1.1) % 2; // 0..1 out->in, 1..2 in->out
      const s = isR ? 1 : -1;
      const sweep = cyc < 1 ? cyc : 2 - cyc;
      bx = 0.5 + s * (0.19 - sweep * 0.21); // sweeps across front with same hand
      const bounce = Math.abs(Math.sin((cyc % 1) * Math.PI));
      by = 0.86 - bounce * 0.26;
      cue = cyc < 1 ? 'Snap diagonally across front!' : 'Pull back to outside with same hand!';
    } else if (d === 'in_out') {
      const cyc = (t * 1.0) % 2;
      const fake = cyc < 1 ? Math.sin(cyc * Math.PI) : 0;
      bx = 0.67 - fake * 0.16;
      const bounce = Math.abs(Math.sin((cyc % 1) * Math.PI));
      by = 0.86 - bounce * 0.29;
      hipShift = -fake * 0.03;
      cue = cyc < 1 ? '1. Roll hand over top — fake crossover!' : '2. Pull back outside & explode!';
    } else if (d === 'crossover' || d === 'targets' || d === 'free') {
      const cyc = (t * 1.35) % 2;
      const goLeft = cyc < 1;
      const p = goLeft ? cyc : cyc - 1;
      bx = goLeft ? (0.67 - p * 0.34) : (0.33 + p * 0.34);
      by = 0.86 - Math.sin(p * Math.PI) * 0.24; // low arc peaking at hands, hitting floor at center
      by = 0.60 + Math.sin(p * Math.PI) * 0.26; // hands at 0.60 -> floor at 0.86
      hand = p < 0.5 ? (goLeft ? 'R' : 'L') : (goLeft ? 'L' : 'R');
      hipShift = (bx - 0.5) * 0.12;
      cue = d === 'targets' ? 'Cross sides to hit each glowing target!' : 'Snap low below the knees!';
    } else if (d === 'two_cross') {
      // 3 beats: 0..1 pound, 1..2 pound, 2..3 cross (then mirror)
      const cyc = (t * 1.5) % 6;
      const isRightSide = cyc < 3;
      const beat = cyc % 3;
      const s = isRightSide ? 1 : -1;
      if (beat < 2) {
        const b = Math.abs(Math.sin((beat % 1) * Math.PI));
        bx = 0.5 + s * 0.17;
        by = 0.86 - b * 0.26;
        hand = isRightSide ? 'R' : 'L';
        cue = beat < 1 ? 'Beat 1: Hard pound!' : 'Beat 2: Hard pound!';
      } else {
        const p = beat - 2;
        bx = 0.5 + s * (0.17 - p * 0.34);
        by = 0.60 + Math.sin(p * Math.PI) * 0.26;
        hand = p < 0.5 ? (isRightSide ? 'R' : 'L') : (isRightSide ? 'L' : 'R');
        cue = 'Beat 3: Low crossover!';
      }
    } else if (d === 'inout_cross') {
      const cyc = (t * 1.1) % 4;
      const isR = cyc < 2;
      const s = isR ? 1 : -1;
      const sub = cyc % 2;
      if (sub < 1) {
        const fake = Math.sin(sub * Math.PI);
        bx = 0.5 + s * (0.17 - fake * 0.14);
        by = 0.86 - Math.sin(sub * Math.PI) * 0.28;
        hand = isR ? 'R' : 'L';
        hipShift = -s * fake * 0.03;
        cue = '1. Slow In-and-Out fake!';
      } else {
        const p = sub - 1;
        bx = 0.5 + s * (0.17 - p * 0.34);
        by = 0.60 + Math.sin(p * Math.PI) * 0.26;
        hand = p < 0.5 ? (isR ? 'R' : 'L') : (isR ? 'L' : 'R');
        kneeDip = 0.02;
        cue = '2. Snap low Crossover!';
      }
    } else if (d === 'btl') {
      const cyc = (t * 1.1) % 2;
      const goLeft = cyc < 1;
      const p = goLeft ? cyc : cyc - 1;
      bx = goLeft ? (0.66 - p * 0.32) : (0.34 + p * 0.32);
      by = 0.62 + Math.sin(p * Math.PI) * 0.24;
      hand = p < 0.5 ? (goLeft ? 'R' : 'L') : (goLeft ? 'L' : 'R');
      kneeDip = 0.03;
      cue = 'Drop hips & snap between the ankles!';
    }

    return { bx, by, hand, cue, hipShift, kneeDip };
  }

  drawFrame(t) {
    const W = this.canvas.width, H = this.canvas.height;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, W, H);

    // Court background gradient + floor
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0f172a');
    bg.addColorStop(0.84, '#1e293b');
    bg.addColorStop(1, '#334155');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const floorY = H * 0.88;
    ctx.strokeStyle = 'rgba(148,163,184,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, floorY); ctx.lineTo(W, floorY); ctx.stroke();

    // Waist & Knee guide lines
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
    ctx.beginPath(); ctx.moveTo(0, H * 0.55); ctx.lineTo(W, H * 0.55); ctx.stroke();
    ctx.fillStyle = 'rgba(250, 204, 21, 0.65)';
    ctx.font = 'bold 11px system-ui';
    ctx.fillText('WAIST LINE', 8, H * 0.55 - 4);
    ctx.setLineDash([]);

    const { bx, by, hand, cue, hipShift, kneeDip } = this._poseAndBall(t);
    if (this.captionEl) this.captionEl.textContent = cue;

    // Motion trail (last 6 steps)
    for (let k = 5; k >= 1; k--) {
      const prev = this._poseAndBall(Math.max(0, t - k * 0.035));
      ctx.fillStyle = `rgba(249, 115, 22, ${0.08 * (6 - k)})`;
      ctx.beginPath();
      ctx.arc(prev.bx * W, prev.by * H, 12 - k, 0, Math.PI * 2);
      ctx.fill();
    }

    // Articulated Player Skeleton
    const cx = (0.5 + hipShift) * W;
    const hipY = (0.54 + kneeDip) * H;
    const shY = (0.33 + kneeDip) * H;
    const headY = (0.21 + kneeDip) * H;
    const footL = 0.39 * W, footR = 0.61 * W;
    const kneeL = 0.41 * W, kneeR = 0.59 * W;
    const kneeY = 0.71 * H;

    // Legs (bent athletic stance)
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(cx - 18, hipY); ctx.lineTo(kneeL, kneeY); ctx.lineTo(footL, floorY);
    ctx.moveTo(cx + 18, hipY); ctx.lineTo(kneeR, kneeY); ctx.lineTo(footR, floorY);
    ctx.stroke();

    // Torso
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.roundRect(cx - 24, shY, 48, hipY - shY + 6, 10);
    ctx.fill();

    // Head + headband (eyes up!)
    ctx.fillStyle = '#fde68a';
    ctx.beginPath(); ctx.arc(cx, headY, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f97316';
    ctx.fillRect(cx - 17, headY - 9, 34, 6);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.arc(cx - 5, headY - 1, 2.2, 0, Math.PI * 2); ctx.arc(cx + 5, headY - 1, 2.2, 0, Math.PI * 2); ctx.fill();

    // Arms: active hand follows ball X/Y, off-hand holds arm-bar shield
    const bpx = bx * W, bpy = by * H;
    const rHandX = hand === 'R' ? bpx : cx + 38;
    const rHandY = hand === 'R' ? Math.min(bpy - 14, H * 0.66) : shY + 26;
    const lHandX = hand === 'L' ? bpx : cx - 38;
    const lHandY = hand === 'L' ? Math.min(bpy - 14, H * 0.66) : shY + 26;

    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 7;
    ctx.beginPath();
    // Right arm
    ctx.moveTo(cx + 22, shY + 6);
    ctx.lineTo((cx + 22 + rHandX) / 2 + 8, (shY + rHandY) / 2);
    ctx.lineTo(rHandX, rHandY);
    // Left arm
    ctx.moveTo(cx - 22, shY + 6);
    ctx.lineTo((cx - 22 + lHandX) / 2 - 8, (shY + lHandY) / 2);
    ctx.lineTo(lHandX, lHandY);
    ctx.stroke();

    // Ball floor shadow
    const shadowScale = Math.max(0.35, 1 - (floorY - bpy) / (H * 0.45));
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(bpx, floorY + 3, 18 * shadowScale, 5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Basketball with rotating seams
    const br = 15;
    ctx.save();
    ctx.translate(bpx, bpy);
    ctx.rotate(t * 5);
    ctx.fillStyle = '#f97316';
    ctx.strokeStyle = '#431407';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, br, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-br, 0); ctx.lineTo(br, 0); ctx.moveTo(0, -br); ctx.lineTo(0, br); ctx.stroke();
    ctx.restore();
  }
}
