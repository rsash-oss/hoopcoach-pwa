# HoopCoach (`hoopcoach-pwa`)

A zero-cost, privacy-first **Progressive Web App (PWA)** that uses your phone or tablet camera and any regular basketball to track dribbling, measure form, and give instant coaching feedback — no special smart ball, sensors, or paid subscriptions required.

> **Visibility Note:** This repository is temporarily **Public** so it can be hosted for free on GitHub Pages for mobile camera testing (HTTPS required). **Reminder:** Switch this repository to **Private** (and move hosting to Cloudflare Pages or a private host if needed) once full features are added.

---

## Quick Start (On Your Phone or iPad)

1. Open the live GitHub Pages URL in **Chrome (Android)** or **Safari (iPad/iPhone)**.
2. Tap **Start Camera** and prop the device **6–8 ft away** so the player's full body and the floor are visible.
3. *(Optional)* Tap the basketball on screen to lock its colour if lighting is dim.
4. Pick a drill (**Free Dribble**, **Right Hand**, **Left Hand**, **Crossovers**) and tap **Start Drill**.
5. After the drill, view your stats + coaching feedback, or tap **Export Session JSON** to save/share the raw telemetry for tuning.
6. Use **Add to Home Screen** to install HoopCoach as a standalone offline-capable app.

You can also tap **Test Video** to run any pre-recorded `.mp4`/`.mov` clip through the exact same AI pipeline.

---

## Documentation

- See [ARCHITECTURE_AND_PROGRESS.md](./ARCHITECTURE_AND_PROGRESS.md) for the **overall architecture**, **implemented features**, **current status**, and **pending roadmap**.

---

## Local Development & Testing

```bash
# Run unit tests (Node 22+)
node test/dribble.test.mjs

# Serve locally (camera requires HTTPS on mobile, or localhost on desktop)
python3 -m http.server 8080
```
