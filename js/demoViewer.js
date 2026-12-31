// Interactive Step-by-Step Coaching Demo Viewer using studio-illustrated sequences
// + close-up hand/finger grip guide (100% offline).

const DEMO_CONTENT = {
  pound: {
    img: './assets/demos/demo_pound.webp',
    steps: [
      '1. Athletic bent-knee stance, eyes up, off-hand arm bar ready.',
      '2. Snap your wrist down hard — push with finger pads, not your palm.',
      '3. Catch the bounce below waist height and repeat!',
    ],
  },
  v_dribble: {
    img: './assets/demos/demo_v_dribble.webp',
    steps: [
      '1. Start outside your knee with fingers spread wide on the ball.',
      '2. Place hand on the side of the ball and push diagonally across front.',
      '3. Cup the inside-top and snap it back outside with the SAME hand!',
    ],
  },
  in_out: {
    img: './assets/demos/demo_in_out.webp',
    steps: [
      '1. Roll your hand over the top of the ball + fake with your shoulders & eyes.',
      '2. Let the ball float briefly near your middle as you drop your hips.',
      '3. Snap your wrist back outside with the SAME hand to blow by!',
    ],
  },
  crossover: {
    img: './assets/demos/demo_crossover.webp',
    steps: [
      '1. Wide, low athletic stance — hand on the outside of the ball.',
      '2. Snap the ball sharply across below your knees!',
      '3. Catch clean with spread finger pads on the other hand, eyes up.',
    ],
  },
  two_cross: {
    img: './assets/demos/demo_two_cross.webp',
    steps: [
      '1. Beat 1: Hard, low pound dribble on one side.',
      '2. Beat 2: Second quick pound while dropping your hips.',
      '3. Beat 3: Explosive low crossover below knees to the other hand!',
    ],
  },
  btl: {
    img: './assets/demos/demo_btl.webp',
    steps: [
      '1. Split your stance wide with one foot forward, chest up.',
      '2. Snap your wrist downward to send the ball cleanly between your ankles.',
      '3. Catch strong with your opposite hand behind your front leg!',
    ],
  },
};

const DRILL_TO_DEMO = {
  free: 'crossover',
  right: 'pound',
  left: 'pound',
  speed: 'pound',
  v_right: 'v_dribble',
  v_left: 'v_dribble',
  in_out: 'in_out',
  crossover: 'crossover',
  targets: 'crossover',
  two_cross: 'two_cross',
  inout_cross: 'two_cross',
  btl: 'btl',
};

export class DemoViewer {
  constructor({ imgEl, captionEl, stepEls, highlightEl }) {
    this.imgEl = imgEl;
    this.captionEl = captionEl;
    this.stepEls = stepEls;
    this.highlightEl = highlightEl;
    this.timer = null;
    this.step = 0;
    this.speed = 1.0;
    this.paused = false;
    this.cfg = DEMO_CONTENT.pound;
  }

  start(drillId) {
    this.cfg = DEMO_CONTENT[DRILL_TO_DEMO[drillId] || 'pound'];
    this.imgEl.src = this.cfg.img;
    this.paused = false;
    this.setStep(0);
    this._schedule();
  }

  stop() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }

  setSpeed(s) {
    this.speed = s;
    if (!this.paused) this._schedule();
  }

  togglePause() {
    this.paused = !this.paused;
    if (this.paused) this.stop(); else this._schedule();
    return this.paused;
  }

  setStep(idx) {
    this.step = idx % 3;
    this.captionEl.textContent = this.cfg.steps[this.step];
    this.stepEls.forEach((el, i) => el.classList.toggle('active', i === this.step));
    if (this.highlightEl) {
      this.highlightEl.style.left = `${this.step * 33.333}%`;
    }
  }

  _schedule() {
    this.stop();
    const ms = Math.round(1600 / this.speed);
    this.timer = setInterval(() => this.setStep((this.step + 1) % 3), ms);
  }
}
