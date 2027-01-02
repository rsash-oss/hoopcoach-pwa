// Video-based Drill Demo Viewer: plays looping 6-second 30fps MP4 coaching videos
// with 0.5x slow-mo, play/pause, and a dedicated Hand & Finger Grip close-up tab.

const DRILL_TO_VIDEO = {
  free: './assets/demos/vid_crossover.mp4',
  pounds: './assets/demos/vid_pound.mp4',
  right: './assets/demos/vid_pound.mp4',
  left: './assets/demos/vid_pound.mp4',
  speed: './assets/demos/vid_pound.mp4',
  v_dribble: './assets/demos/vid_v_dribble.mp4',
  v_right: './assets/demos/vid_v_dribble.mp4',
  v_left: './assets/demos/vid_v_dribble.mp4',
  in_out: './assets/demos/vid_in_out.mp4',
  crossover: './assets/demos/vid_crossover.mp4',
  targets: './assets/demos/vid_crossover.mp4',
  combine: './assets/demos/vid_crossover.mp4',
  two_cross: './assets/demos/vid_two_cross.mp4',
  inout_cross: './assets/demos/vid_inout_cross.mp4',
  btl: './assets/demos/vid_btl.mp4',
};

export class DemoViewer {
  constructor(videoEl) {
    this.videoEl = videoEl;
    this.speed = 1.0;
  }

  start(drillId) {
    const src = DRILL_TO_VIDEO[drillId] || DRILL_TO_VIDEO.pounds;
    if (!this.videoEl.src.endsWith(src.replace('./', '/'))) {
      this.videoEl.src = src;
    }
    this.videoEl.playbackRate = this.speed;
    this.videoEl.currentTime = 0;
    this.videoEl.play().catch(() => {});
  }

  stop() {
    this.videoEl.pause();
  }

  setSpeed(s) {
    this.speed = s;
    this.videoEl.playbackRate = s;
  }

  togglePause() {
    if (this.videoEl.paused) {
      this.videoEl.play().catch(() => {});
      return false;
    }
    this.videoEl.pause();
    return true;
  }
}
