# HoopCoach — Architecture, Current Status & Roadmap

**Repository:** `hoopcoach-pwa`  
**Current Phase:** Phase 1 Complete (Dribble Tracking Prototype v0.3 — D-FINE WebGPU AI + PWA Installability)  
**Cost:** \$0 (100% client-side in the browser, self-hosted models, IndexedDB local storage, GitHub Pages hosting)

> [!IMPORTANT]
> **Reminder:** Keep track of when you want to switch `hoopcoach-pwa` from **Public** to **Private**. GitHub Pages on the free plan requires a public repo; when you're ready to make it private, you can deploy the exact same static files for free on **Cloudflare Pages** (which supports private GitHub repos).

---

## 1. Overall Architecture

HoopCoach runs **100% on-device** inside the browser. No video ever leaves the phone/tablet.

```mermaid
flowchart TD
    Cam["Camera / Test Video (requestVideoFrameCallback)"] --> Trk["Tracker (js/tracker.js)"]
    Trk -->|"MediaPipe PoseLandmarker"| Pose["33 Body Keypoints"]
    Trk -->|"Async D-FINE-Small ONNX (js/dfineDetector.js)"| BallAI["AI Ball + Rim Detection (WebGPU / WASM)"]
    Trk -->|"Motion + HSV Grid Tracker (js/colorTracker.js)"| BallCol["Full-FPS Ball Tracking"]
    BallAI -->|"Auto-locks colour & position"| BallCol
    BallCol --> Ball["Normalized Ball (x, y, r)"]
    Pose --> Anz["DribbleAnalyzer (js/dribble.js)"]
    Ball --> Anz
    Anz -->|"Bounce & Apex Events"| HUD["Live Canvas Overlay & HUD (js/app.js)"]
    Anz -->|"Session Summary"| FB["Coaching Rules Engine (js/feedback.js)"]
    FB --> Res["Results Tab + JSON Export"]
    Res --> DB["IndexedDB (js/storage.js)"]
```

### Module Breakdown

| File / Folder | Responsibility |
| :--- | :--- |
| `index.html`, `css/style.css` | Mobile-first dark UI with **Train**, **Results**, and **History** tabs, **Install App** button, dynamic portrait/landscape camera stage, **Expand** fullscreen button, and live HUD. |
| `manifest.json`, `sw.js`, `icons/` | PWA installability and Service Worker that caches the app shell on install and lazily caches self-hosted MediaPipe + ONNX Runtime Web WASM/models for offline use. |
| `js/dfineDetector.js` | State-of-the-art **D-FINE-Small** basketball + rim detector (`dfine-s-ball-fp16.onnx`, Apache-2.0) running via **ONNX Runtime Web** (WebGPU with WASM fallback). |
| `js/tracker.js` | Orchestrates MediaPipe `PoseLandmarker`, async non-blocking `D-FINE` auto-locking, and full-FPS Motion/Color tracking. |
| `js/colorTracker.js` | Fast 160px-wide frame-to-frame motion + HSV grid-clustered blob tracker so stationary background is ignored and fast dribbles stay tracked between AI frames. |
| `js/dribble.js` | **Pure, DOM-free** dribble state machine (`unknown` → `down` → `up`) with hysteresis. Computes bounces, hand assignment (nearest wrist/index keypoint), dribble height vs. waist, rhythm consistency (CV), knee-bend angle, and head-tilt proxy. |
| `js/feedback.js` | Rule-based coaching engine (`NORMS` thresholds) that turns session stats into actionable **Good / Tip / Warn** cards. |
| `js/storage.js` | Local-first IndexedDB persistence for workout history and frame-level telemetry. |
| `js/app.js` | Orchestrates camera (`getUserMedia`), test-video playback, canvas skeleton/ball/waist overlays, drill timers, and **Session JSON Export**. |
| `vendor/mediapipe/`, `models/` | Self-hosted `@mediapipe/tasks-vision` v1.5.0 WASM + `pose_landmarker_lite.task` + `efficientdet_lite0.tflite`. |
| `test/dribble.test.mjs` | Node unit tests for dribble counting, crossovers, and feedback warnings. |

---

## 2. Features Added (Current Status: Working v0)

- [x] **Installable Offline PWA:** Self-hosted models + Service Worker caching (`sw.js`).
- [x] **Regular-Ball Tracking (3 Modes):**
  - `Hybrid (AI + Color)` — AI ball detection with HSV colour gap-filling.
  - `AI Only` — Pure MediaPipe `ObjectDetector`.
  - `Color Only` + `Pose: Off` — Ultra-lightweight mode for older iPads/phones, with tap-to-sample ball colour.
- [x] **Live Visual Feedback:** Real-time canvas overlay showing pose skeleton, dashed waist-height reference line, and tracked ball circle (green = AI, orange = colour).
- [x] **4 Dribble Drills:** `Free Dribble`, `Right Hand`, `Left Hand`, and `Crossovers` with 30s / 60s / Free timers.
- [x] **Dribble & Form Metrics:** Total dribbles, dribbles/sec, Left vs. Right hand count & speed split, dribble height % vs. waist, bounce rhythm consistency, average knee-bend angle, ball tracking coverage %, and experimental "eyes up" metric.
- [x] **Rule-Based Coaching Feedback:** Actionable tips (e.g., weak-hand usage/speed gap, dribble above waist, standing too tall, uneven rhythm).
- [x] **Test Video Uploader:** Run pre-recorded `.mp4`/`.mov` videos through the exact same pipeline for debugging and tuning.
- [x] **Local History & JSON Export:** Save sessions in IndexedDB and export full summary + compressed frame coordinates as JSON for offline analysis.
- [x] **Automated Tests Passing:** Unit tests (`node test/dribble.test.mjs`) and headless Chrome E2E verification with a synthetic bouncing-ball video.

---

## 3. Pending Features & Roadmap

### Tier 1 — Kid-Friendly Multi-Screen & Virtual Ruler (v1.0 Complete)
- [x] **Multi-Kid Profiles:** Local profile cards (Name, Avatar, Age, Height, Weight, Ball Size 3–7) with Personal Best tracking.
- [x] **Ball-Size Virtual Ruler:** Converts bounce height to `cm` and ball speed to `m/s` using Size 3–7 diameters.
- [x] **Spoken AI Voice Coach:** Web Speech API + chimes (`"Go!"`, `"Lower!"`, `"Bend your knees!"`, `"10 seconds left!"`).
- [x] **AR Target Game:** Interactive glowing left/right targets on screen.
- [x] **Dribble Move Classifier & Fatigue Check:** Tags `pound`, `crossover`, `between_legs`, plus 1st-half vs 2nd-half speed drop-off and streak-aware rhythm.
- [x] **Pre-Drill Framing Check & Kid-Friendly 4-Screen Nav:** Players / Play / Progress / Parent Settings.

### Phase 2 — Dribble Move Recognition
- [ ] **Move Classification:** Distinguish **Pound**, **Crossover**, **Between-the-Legs** (ball passing between ankle keypoints), and **Behind-the-Back** (ball occluded behind hip midline).
- [ ] **In-App Correction Button:** Simple "Was this count/move right?" feedback button to build a clean personal dataset.

### Phase 3 — Shooting Form & Shot Tracking
- [ ] **Side-View Shooting Form (Live):** Track knee dip, elbow alignment under the ball, release angle, release height, follow-through hold, and dip-to-release time.
- [ ] **Record → Analyze Make/Miss & Arc:** Record shooting sets and process frames offline at full resolution to detect rim/hoop entry, makes/misses, and approximate shot arc.
- [ ] **Shot Charts:** Hot/cold zone court map (manual spot tap first, auto court mapping later).

### Phase 4 — Progress, Comparison & Adaptive Coaching
- [ ] **Multi-Kid Profiles:** Local profile switcher so each child tracks their own personal bests and streaks.
- [ ] **Session-over-Session Trends:** Weekly charts for dribble speed, weak-hand ratio, knee bend, and shooting %.
- [ ] **Adaptive Drill Recommendations:** Auto-suggest the next drill based on the weakest metric from the last 3 sessions.
- [ ] **Custom Fine-Tuned Ball Detector (If Needed):** Train a lightweight Apache/MIT detector (e.g., EfficientDet-Lite / YOLOX) on real basketball clips if generic `sports ball` detection struggles in dim gyms or fast crossovers.
