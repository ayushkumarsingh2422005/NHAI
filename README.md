# NHAI Hackathon - Offline Face Auth Prototype

Offline-first React Native (Expo 54) app for field personnel authentication per [hackathon requirements](requirement/hackathon_doc7.pdf):

- On-device face enrollment and verification (192D MobileFaceNet embeddings)
- Offline liveness: blink / smile / head-turn challenge + native anti-spoof model
- Local SQLite storage + secure salt
- Sync queue with optional AWS endpoint + purge

## Why this stack (not commercial SDKs)

The hackathon requires **open-source only** and **no extra licenses**. SDKs like Regula, KBY-AI, or Faceplugin are not eligible.

This project uses **[expo-face-detection](https://www.npmjs.com/package/expo-face-detection)** (MIT):

- MTCNN face detection + MobileFaceNet embeddings (~11 MB models, under the 20 MB target)
- Native TFLite inference on Android (fast, offline)
- Built-in liveness anti-spoofing

This is the same class of solution as **ML Kit + FaceNet**, packaged for Expo.

## Important: Expo Go vs dev build

**Expo Go will not work** for face recognition — the native module is not bundled in Expo Go.

Build and run a **development client** on Android:

```bash
npm install
npx expo prebuild --platform android
```

**Physical phone (USB debugging):**

1. On phone: enable **Developer options** → **USB debugging**, connect USB, accept the trust prompt.
2. Verify PC sees the device: `adb devices` (should show one line ending in `device`).
3. Close the Android emulator if it is open (otherwise Expo may install on the emulator).
4. Run:

```bash
npm run android:device
```

Pick your phone from the list (not `emulator-5554`).

Or use the helper script (auto-picks the USB phone):

```bash
npm run android:device
```

**Build runs out of memory?** (common on 16 GB RAM laptops)

1. **Close the Android emulator** completely (it uses several GB).
2. Close Chrome / other heavy apps.
3. Run `cd android && .\gradlew.bat --stop` then `npm run android:device` again.
4. Optional: Windows → increase **virtual memory (page file)** to 16–24 GB.

Then start Metro:

```bash
npm run start:clean
```

> **Android only** for native face ML today (iOS is listed as future work in the module). Camera UI still runs on other platforms, but enroll/verify needs Android + dev build.

## Usage

1. **Enroll** – User ID + name, center face in good light, tap **Capture + Enroll**.
2. **Verify** – User ID, follow liveness prompt (blink / smile / turn), tap **Run Liveness + Verify**.
3. **Events** – view users and auth logs.

Re-enroll if you used an older TensorFlow.js / face-api build (128D templates are incompatible with 192D native embeddings).

## Matching thresholds

- L2 distance ≤ `1.1` (module default, configurable in `src/constants/app.js`)
- Native anti-spoof: liveness score + sharpness checks on enroll and verify

## Optional sync

Copy `.env.example` to `.env` and set `EXPO_PUBLIC_SYNC_ENDPOINT`.

## Submission alignment

| Requirement | Implementation |
|-------------|----------------|
| React Native Android/iOS | Expo 54 RN app (face ML: Android dev build) |
| ~20 MB model | MTCNN + MobileFaceNet + anti-spoof TFLite in module |
| &lt; 1 s verify | Native TFLite on device |
| Open source | MIT `expo-face-detection` + Expo SDK |
| Offline liveness | Challenge actions + `checkLiveness()` |
| Sync & purge | `src/services/syncService.js` |
