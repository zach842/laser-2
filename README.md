# Laser Timer PWA (Tactical Edition v1.0)

Installable, offline-ready web app for laser dry-fire training. Auto-detects your target via ArUco markers, runs a 10-second tactical countdown, detects red-laser flashes, plays a steel *ping*, and scores hits based on the target profile.

## Features
- OD green / tan tactical UI
- Always-visible **START** (camera starts on press)
- 10-second countdown with beeps
- Auto target recognition (ArUco IDs 10–13 corners + 100–103 profile)
- Red-flash detection with debounce
- Game modes: 5 / 10 / 25 shots
- Steel-hit sound effect
- Settings drawer: sound toggle, reset scores, dark theme
- Offline PWA (installable)

## GitHub Pages
1. New repo (e.g., `laser-timer-pwz`), upload all files.
2. Settings → Pages → Branch `main` / folder `/root` → Save.
3. Open the Pages URL. First load requires internet to cache OpenCV.js.
4. Tap **START** to activate camera. Choose game size, shoot after countdown.

## Raspberry Pi (Chromium)
- Copy the folder to `/var/www/html/laser-timer/` or open `index.html` directly in Chromium.
- For kiosk: launch Chromium with `--kiosk` and this index.
- First run needs internet to cache OpenCV.js; afterward it works offline.

## Notes
- If auto-detection struggles (lighting/angle), select the target manually from the Target dropdown.
- Adjust scoring in `scorePoint()` inside `main.js`.
- Assets are web-optimized (~1080px targets, small WAVs).

## Credits
- OpenCV.js
- ArUco (4x4_50 dictionary)
- Procedural audio generation
