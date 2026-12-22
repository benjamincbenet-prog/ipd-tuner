# IPD Tuner

WebXR app for Quest 3 that finds your sharpest lens spacing: four rounds from alternating ends of the IPD wheel, the median of your picks, then checks of each eye, a fine grid (edge clarity and distortion) and a pair of lines (double vision).

    npm install
    npm run build   # writes dist/
    npm test        # logic tests, plus a run on an emulated Quest 3 (needs Playwright)

Every push to `main` publishes `dist/` to GitHub Pages (Settings > Pages > Source must be "GitHub Actions").
Open that address in Quest Browser. For local development, connect by USB, run
`npx serve dist -l 8080` and `adb reverse tcp:8080 tcp:8080`, then open `http://localhost:8080` on the headset.

Lens spacing is the distance between the left and right WebXR view positions. If that value does not move
with the wheel, the app asks for the number the headset itself displays.
