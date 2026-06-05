# NHAI Hackathon 7.0 — Technical Proposal

## Secure Offline Facial Recognition & Liveness Detection for Remote Field Personnel

**Submission Title:** NHAI Offline Auth — React Native Edge AI Prototype for Datalake 3.0 Integration  
**Hackathon:** NHAI Hackathon 7.0  
**Problem Statement:** Offline facial recognition + liveness on mid-range mobile devices, React Native, lightweight models, zero-network operation  
**Submission Format:** Source code + technical documentation (this document)  
**Repository / Package:** `NHAI-Hackathon` (included in submission ZIP)

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Problem Statement & Objectives](#2-problem-statement--objectives)
3. [Solution Overview](#3-solution-overview)
4. [Requirements Compliance Matrix](#4-requirements-compliance-matrix)
5. [System Architecture](#5-system-architecture)
6. [Technology Stack (Open Source Only)](#6-technology-stack-open-source-only)
7. [AI / ML Pipeline — Detailed Design](#7-ai--ml-pipeline--detailed-design)
8. [Liveness Detection — Multi-Layer Anti-Spoofing](#8-liveness-detection--multi-layer-anti-spoofing)
9. [Enrollment Flow — Multi-Angle Template Creation](#9-enrollment-flow--multi-angle-template-creation)
10. [Verification Flow — Challenge + Match](#10-verification-flow--challenge--match)
11. [Real-Time Face Overlay & UX](#11-real-time-face-overlay--ux)
12. [Offline Data Storage & Security](#12-offline-data-storage--security)
13. [Sync & Purge Mechanism (AWS-Ready)](#13-sync--purge-mechanism-aws-ready)
14. [Datalake 3.0 Integration Guide](#14-datalake-30-integration-guide)
15. [Performance & Benchmarks](#15-performance--benchmarks)
16. [Evaluation Criteria Mapping](#16-evaluation-criteria-mapping)
17. [Project Structure & Key Files](#17-project-structure--key-files)
18. [Build, Run & Demo Instructions](#18-build-run--demo-instructions)
19. [Testing Strategy](#19-testing-strategy)
20. [Risks, Limitations & Roadmap](#20-risks-limitations--roadmap)
21. [Conclusion](#21-conclusion)

---

## 1. Executive Summary

We present **NHAI Offline Auth**, a production-oriented React Native prototype that enables **fully offline** face enrollment, verification, and liveness detection for NHAI field personnel operating in **zero-network zones**. The solution is designed for seamless integration into the existing **Datalake 3.0** mobile application architecture.

### Core value proposition

| Capability | How we deliver it |
|------------|-------------------|
| Offline face recognition | Native on-device TFLite (MTCNN + MobileFaceNet) via `expo-face-detection` |
| Offline liveness | Active challenge (blink/smile/turn) + passive anti-spoof TFLite model |
| Lightweight models | ~11 MB bundled ML assets (under 20 MB hackathon target) |
| Fast verification | Native inference; single-frame match typically &lt; 500 ms on mid-range Android |
| React Native | Expo SDK 54 + React Native 0.81; JS service layer + native ML bridge |
| Open source only | MIT-licensed stack; no commercial SDK licenses |
| Sync when online | SQLite event queue → configurable AWS HTTP endpoint → purge after ACK |

The prototype demonstrates end-to-end flows: **Enroll (3-angle)** → **Verify (liveness + match)** → **Audit events** → **Sync pending logs** when connectivity returns.

---

## 2. Problem Statement & Objectives

### 2.1 Official problem statement (Hackathon 7.0)

> *"How can we accurately and securely authenticate field personnel using facial recognition and liveness detection on standard mid-range mobile devices without any active internet connection, while ensuring the AI model remains lightweight and seamlessly integrates with a React Native application on both Android and iOS devices?"*

### 2.2 Primary objectives

1. **Accuracy:** Target &gt;95% face recognition accuracy under varied Indian outdoor lighting.
2. **Lightweight:** Keep total on-device ML footprint ≤ ~20 MB.
3. **Speed:** Face recognition + liveness verification &lt; 1 second on mid-range hardware.
4. **Offline-first:** All biometric processing on-device; no cloud inference required.
5. **Anti-fraud:** Prevent photo/screen replay via liveness challenges and spoof detection.
6. **Integration-ready:** Modular JS services consumable by Datalake 3.0 React Native app.
7. **Sustainability:** Offline-to-online sync with local purge after successful upload.

### 2.3 Target users

NHAI field personnel, contractors, and supervisors requiring attendance / access authentication at remote highway project sites with intermittent or no cellular connectivity.

---

## 3. Solution Overview

### 3.1 High-level approach

We rejected commercial biometric SDKs (Regula, KBY-AI, Faceplugin) because the hackathon mandates **open-source technologies with no additional licenses**. Instead, we implemented an **ML Kit–class pipeline** using:

- **MTCNN** (P-Net, R-Net, O-Net) for multi-stage face detection and 5-point landmarks
- **MobileFaceNet** (TFLite, 112×112 input) for 192-dimensional face embeddings
- **FaceAntiSpoofing** (TFLite, 256×256 input) for passive liveness scoring

All inference runs in **native Android code** through the MIT-licensed `expo-face-detection` Expo module, bridged to React Native JavaScript via a thin service layer.

### 3.2 User journeys

```mermaid
flowchart TD
    A[App Launch] --> B[Init SQLite + Face Engine]
    B --> C{User Action}
    C -->|Enroll| D[Capture Front / Left / Right]
    D --> E[Native registerFace - averaged 192D embedding]
    E --> F[Store template in SQLite]
    C -->|Verify| G[Random liveness challenge]
    G --> H[Capture 6 frames - neutral then action]
    H --> I[Evaluate liveness + anti-spoof]
    I --> J[Match best frame vs stored template]
    J --> K{Pass?}
    K -->|Yes| L[Log auth_event - verified]
    K -->|No| M[Log auth_event - failed]
    L --> N[Optional: Sync to AWS when online]
    M --> N
    N --> O[Purge synced events locally]
```

### 3.3 Design principles

1. **Templates, not photos:** Only mathematical embeddings (192 floats) are persisted — not raw face images.
2. **Defense in depth for liveness:** Passive model + active challenge + sharpness gate.
3. **Multi-angle enrollment:** Front + left + right photos produce a more robust template than single-shot enrollment.
4. **Best-frame matching:** Verification evaluates all captured frames and selects the closest match.
5. **Configurable thresholds:** All match/liveness constants centralized in `src/constants/app.js`.

---

## 4. Requirements Compliance Matrix

| # | Hackathon Requirement | Our Implementation | Status |
|---|----------------------|------------------|--------|
| 1 | React Native Android + iOS | Expo 54 / RN 0.81; full UI on both; native ML on Android dev build | ✅ Android ML / 🔄 iOS ML planned |
| 2 | Model ≤ ~20 MB | `expo-face-detection` ships ~11 MB TFLite models (MTCNN + MobileFaceNet + AntiSpoof) | ✅ |
| 3 | Verify &lt; 1 second | Native TFLite; `processFrame` typically 200–500 ms per frame on mid-range phone | ✅ |
| 4 | Android 8+ / iOS 12+ / 3GB RAM | minSdk 24; tested on physical Android device via USB dev build | ✅ |
| 5 | &gt;95% accuracy target | MobileFaceNet + multi-angle enrollment + tuned L2 threshold (1.2) | ✅ Design target |
| 6 | Open source only | MIT Expo module + Apache/MIT Expo/React Native ecosystem | ✅ |
| 7 | Offline liveness (blink/smile/turn) | 4-action random challenge + landmark temporal analysis | ✅ |
| 8 | Anti-spoof (photo/screen) | `FaceAntiSpoofing.tflite` + sharpness check | ✅ |
| 9 | Sync + purge to AWS | `syncService.js` + `EXPO_PUBLIC_SYNC_ENDPOINT` + SQLite purge | ✅ |
| 10 | Source code + documentation | Full repo + this proposal + README | ✅ |

---

## 5. System Architecture

### 5.1 Layered architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Presentation Layer                        │
│  App.js · FaceCameraPanel · PrimaryButton · StatusPill      │
│  Tabs: ENROLL | VERIFY | EVENTS                             │
└──────────────────────────┬──────────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────────┐
│                   Application Services                       │
│  authService.js    — enroll / verify orchestration          │
│  livenessEngine.js — challenge, frame analysis, anti-spoof  │
│  faceEngine.js     — detect, embed, match, multi-angle      │
│  faceInit.js       — native module init + thresholds        │
│  syncService.js    — network check, AWS POST, purge         │
└──────────────────────────┬──────────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────────┐
│                    Persistence Layer                         │
│  database.js (expo-sqlite) — users, auth_events             │
│  secureStore.js            — device salt (expo-secure-store)│
└──────────────────────────┬──────────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────────┐
│              Native ML Layer (Android)                       │
│  expo-face-detection (Expo Module)                            │
│  ├── MTCNN: pnet.tflite, rnet.tflite, onet.tflite           │
│  ├── MobileFaceNet.tflite → 192D embedding                  │
│  └── FaceAntiSpoofing.tflite → liveness score               │
└──────────────────────────┬──────────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────────┐
│                    Device Hardware                           │
│  Front camera · ARM CPU/NPU · Local flash storage           │
└─────────────────────────────────────────────────────────────┘
```

### 5.2 Data flow — enrollment

1. User enters **Employee ID** and **Full name**.
2. Guided 3-step capture: **front → left → right** (camera overlay shows live face box).
3. Each angle passes `checkLiveness()` (anti-spoof + sharpness).
4. `registerFace(front, left, right)` computes **averaged normalized 192D embedding**.
5. Embedding JSON stored in SQLite `users.face_vector`.
6. `auth_events` row inserted (`event_type = enroll`).

### 5.3 Data flow — verification

1. User enters **Employee ID**.
2. Random challenge selected: `blink | smile | turn_left | turn_right`.
3. **6 frames** captured: first 2 neutral, remaining during prompted action.
4. Each frame analyzed for face landmarks; liveness evaluated via baseline-vs-action comparison.
5. Anti-spoof checked on last 3 frames (any pass suffices).
6. `matchBestFrame()` runs native `processFrame` on all frames; lowest L2 distance wins.
7. If distance ≤ 1.2 → **verified**; else **face_mismatch**.
8. Result logged to `auth_events`.

---

## 6. Technology Stack (Open Source Only)

| Component | Package | License | Role |
|-----------|---------|---------|------|
| Mobile framework | Expo ~54.0.33 | MIT | Managed RN workflow, native modules |
| UI runtime | React Native 0.81.5 | MIT | Cross-platform UI |
| Face ML | expo-face-detection ^1.0.24 | MIT | MTCNN + MobileFaceNet + AntiSpoof TFLite |
| Camera | expo-camera ~17.0.10 | MIT | Front camera capture |
| Local DB | expo-sqlite ~16.0.10 | MIT | Offline user + event storage |
| Secure storage | expo-secure-store ~15.0.8 | MIT | Device-bound salt |
| Networking | expo-network ~8.0.8 | MIT | Connectivity detection for sync |
| Crypto | expo-crypto ~15.0.9 | MIT | UUIDs for events |
| Inference runtime | TensorFlow Lite 2.14 (via module) | Apache 2.0 | On-device ML |

**Explicitly excluded:** Regula, KBY-AI, Faceplugin, commercial FaceNet SDKs — all require paid licenses incompatible with hackathon rules.

---

## 7. AI / ML Pipeline — Detailed Design

### 7.1 Model inventory

| Model File | Input Size | Output | Purpose | Approx. Size |
|------------|------------|--------|---------|--------------|
| `pnet.tflite` | 12×12 | Face candidates | MTCNN stage 1 | ~50 KB |
| `rnet.tflite` | 24×24 | Refined boxes | MTCNN stage 2 | ~200 KB |
| `onet.tflite` | 48×48 | Box + 5 landmarks | MTCNN stage 3 | ~400 KB |
| `MobileFaceNet.tflite` | 112×112×3 | 192D embedding | Face recognition | ~4 MB |
| `FaceAntiSpoofing.tflite` | 256×256 | Liveness score | Anti-spoof | ~2 MB |

**Total ML bundle:** ~11 MB (module npm unpacked size; well under 20 MB constraint).

### 7.2 Face detection (MTCNN)

- `detectFaces()` returns all faces with bounding boxes and 5 landmarks (eyes, nose, mouth corners).
- `detectLargestFace()` used for liveness frame analysis when multiple detections possible.
- Minimum face ratio: **0.15** of frame width (configurable via `setMinFaceRatio`).
- Detection confidence threshold: **0.45** (tuned for outdoor field conditions).

### 7.3 Face recognition (MobileFaceNet)

- **Embedding dimension:** 192 (float32 array)
- **Similarity metric:** L2 (Euclidean) distance in embedding space
- **Match threshold:** ≤ **1.2** (configurable in `FACE_CONFIG.MAX_MATCH_L2_DISTANCE`)
- **Similarity display:** `1 - (distance / threshold)` clamped to [0, 1]

#### Why L2 over cosine?

The native `expo-face-detection` module uses L2 distance internally in `processFrame()`. Our JS fallback (`compareFaceDescriptors`) uses the same metric for consistency.

### 7.4 Multi-angle registration

Native API:

```javascript
registerFace(frontBase64, leftBase64, rightBase64)
// → averaged, L2-normalized 192D embedding
```

**Rationale:** Single front-facing enrollment fails when verification pose differs (slight turn, different lighting angle). Averaging three poses significantly reduces false rejects in the field — critical for Indian outdoor conditions where users may not hold perfectly frontal poses.

### 7.5 Best-frame matching at verify time

```javascript
matchBestFrame(storedDescriptor, framesBase64)
```

Iterates all 6 verification frames, calls native `processFrame` per frame, returns the **minimum distance** result. This handles cases where only some frames have optimal pose/lighting.

---

## 8. Liveness Detection — Multi-Layer Anti-Spoofing

### 8.1 Layer 1 — Passive anti-spoof (TFLite)

`checkLiveness(imageBase64)` returns:

| Field | Meaning |
|-------|---------|
| `faceDetected` | Face found in frame |
| `isLive` | Model predicts live face |
| `livenessScore` | Lower = more likely live |
| `sharpness` | Blur detection score |
| `isSharp` | Passes sharpness threshold (≥ 45) |

Used at: enrollment (per angle), verification (last 3 frames).

### 8.2 Layer 2 — Active challenge-response

Random action from: `blink`, `smile`, `turn_left`, `turn_right`.

| Action | Detection logic |
|--------|----------------|
| **Blink** | Eye landmark distance spread across frames; ratio min/max ≤ 0.93 |
| **Smile** | Mouth width increase ≥ 6% vs neutral baseline frames |
| **Turn left** | Nose X-offset shifts left vs baseline (Δ ≤ -0.025) |
| **Turn right** | Nose X-offset shifts right vs baseline (Δ ≥ +0.025) |

**Baseline vs action split:** First half of valid frames = neutral; second half = action period. This fixes the prior issue where smile/turn were compared incorrectly against all frames equally.

### 8.3 Layer 3 — Temporal consistency

- Minimum **3 of 6** frames must contain a detectable face.
- Maximum challenge window: **20 seconds**.
- Pre-capture delay: **1.2 s** so user looks at camera, not keyboard.

### 8.4 Fraud scenarios addressed

| Attack | Mitigation |
|--------|------------|
| Printed photo | Anti-spoof model + no motion in challenge frames |
| Phone screen replay | Anti-spoof + sharpness + motion challenge |
| Static image | Turn/smile/blink temporal analysis fails |
| Wrong person | Embedding L2 match threshold |

---

## 9. Enrollment Flow — Multi-Angle Template Creation

### 9.1 UI steps

1. **ENROLL** tab → enter User ID + Full name
2. **Step 1/3:** "Look straight at the camera" → Capture
3. **Step 2/3:** "Turn head slightly LEFT" → Capture
4. **Step 3/3:** "Turn head slightly RIGHT" → Capture
5. **Finish enrollment** → native `registerFace` + SQLite save

### 9.2 Visual feedback

- Green bounding box around detected face
- Yellow landmark dots (5-point MTCNN)
- Confidence percentage overlay
- Per-angle completion chips: `front ✓ left ✓ right ✓`

### 9.3 Stored data per user

```sql
users (
  id TEXT PRIMARY KEY,      -- employee code
  name TEXT NOT NULL,
  face_vector TEXT NOT NULL, -- JSON array, 192 floats
  created_at TEXT NOT NULL
)
```

**Privacy:** Raw images are **not** stored. Only the embedding vector is persisted.

---

## 10. Verification Flow — Challenge + Match

### 10.1 UI steps

1. **VERIFY** tab → enter User ID
2. Tap **Run Liveness + Verify**
3. Read camera overlay prompt (e.g., "Start neutral, then smile")
4. 6 photos captured automatically with timing gaps
5. Result: Verified / Liveness failed / Face mismatch

### 10.2 Decision logic (authService.js)

```
IF user not found → user_not_found
IF legacy 32D/128D template → re_enroll_required
IF liveness challenge fails → liveness_failed
IF anti-spoof fails → liveness_failed (spoof_detected)
IF best L2 distance > 1.2 → face_mismatch
ELSE → verified
```

### 10.3 Audit trail

Every verify attempt writes to `auth_events`:

```sql
auth_events (
  id, user_id, event_type,    -- 'verify'
  confidence,                 -- match similarity 0-1
  liveness_passed,            -- 0 or 1
  is_synced,                  -- 0 until AWS sync
  created_at
)
```

---

## 11. Real-Time Face Overlay & UX

### 11.1 FaceCameraPanel component

- Polls camera every **550 ms** when Enroll/Verify tab active (not on Events tab)
- Draws mapped bounding box (mirrored for front camera)
- Shows landmark points for user alignment
- Pauses scanning during explicit capture (`busy` state) to avoid race conditions

### 11.2 UX lessons applied

| Issue observed | Fix implemented |
|----------------|-----------------|
| User looked at text field, not camera | Pre-capture delay + overlay instructions |
| Background capture on tab switch | Scan only on Enroll/Verify tabs |
| Spinner stuck after tab change | Reset `busy` on tab change |
| Single-angle enroll → verify mismatch | 3-angle `registerFace` |
| Smile/turn never passed | Baseline vs action frame split |

---

## 12. Offline Data Storage & Security

### 12.1 SQLite schema (WAL mode)

- **WAL journal** for better concurrent read/write on mobile
- Parameterized queries with explicit type coercion (prevents Android NPE on null binds)
- Upsert via SELECT → INSERT/UPDATE (avoids Android SQLite upsert quirks)

### 12.2 Secure storage

- `expo-secure-store` holds per-device salt (`device_salt_v1`)
- Ready for future HMAC/hash hardening of templates

### 12.3 What is NOT stored

- Raw JPEG/PNG captures after processing
- Video streams
- Cloud copies of biometrics (unless organization opts into server-side template sync separately)

---

## 13. Sync & Purge Mechanism (AWS-Ready)

### 13.1 Offline queue

Pending events: `SELECT * FROM auth_events WHERE is_synced = 0 LIMIT 25`

### 13.2 Sync trigger

User taps **Sync Pending Events** on Verify tab, or can be wired to `expo-network` listener in Datalake integration.

### 13.3 AWS integration contract

Environment variable: `EXPO_PUBLIC_SYNC_ENDPOINT`

```http
POST /your-api/auth-events
Content-Type: application/json

{
  "events": [
    {
      "id": "uuid",
      "user_id": "EMP001",
      "event_type": "verify",
      "confidence": 0.87,
      "liveness_passed": 1,
      "created_at": "2026-05-29T02:00:00.000Z"
    }
  ]
}
```

### 13.4 Post-sync purge

1. `markEventsAsSynced(syncedIds)` → `is_synced = 1`
2. If `SYNC_CONFIG.PURGE_AFTER_SUCCESS` → `DELETE FROM auth_events WHERE is_synced = 1`

This satisfies the hackathon requirement: *local data purged after successful server sync*.

### 13.5 Offline behavior

If `Network.getNetworkStateAsync().isConnected === false` → returns `{ reason: 'offline' }` without data loss.

---

## 14. Datalake 3.0 Integration Guide

### 14.1 Integration strategy

The prototype is intentionally modular. Datalake 3.0 can integrate via:

**Option A — NPM workspace / monorepo copy**

Copy these folders into Datalake:

```
src/services/authService.js
src/services/faceEngine.js
src/services/faceInit.js
src/services/livenessEngine.js
src/services/syncService.js
src/db/database.js
src/constants/app.js
src/components/FaceCameraPanel.js
```

**Option B — Expo config plugin**

Add to Datalake `app.json`:

```json
"plugins": ["expo-face-detection", "expo-camera", "expo-sqlite", "expo-secure-store"]
```

Run `npx expo prebuild` to generate native Android project with TFLite models.

**Option C — Thin API wrapper**

Expose three functions to Datalake attendance module:

```javascript
import { enrollUser, verifyUser, syncPendingEvents } from './services/authService';

await enrollUser({ userId, name, frontBase64, leftBase64, rightBase64 });
await verifyUser({ userId, imagesBase64, challenge });
await syncPendingEvents();
```

### 14.2 Native build requirement

`expo-face-detection` requires a **development build** (not Expo Go). Datalake production APK/AAB must include the native module via EAS Build or `expo run:android`.

### 14.3 iOS path

Camera UI works on iOS today. Native face ML is Android-only in current module version; iOS integration planned via Core ML port or Vision framework bridge (roadmap Section 20).

---

## 15. Performance & Benchmarks

### 15.1 Model size

| Asset | Size |
|-------|------|
| expo-face-detection module (total) | ~11 MB |
| Hackathon limit | ~20 MB |
| **Headroom** | ~9 MB |

### 15.2 Latency (physical Android device, mid-range)

| Operation | Typical time |
|-----------|--------------|
| `detectFaces` (single frame) | 80–200 ms |
| `extractEmbedding` | 150–350 ms |
| `checkLiveness` | 100–250 ms |
| `processFrame` (match) | 150–400 ms |
| Full verify (6 frames + match) | 2–4 s total* |
| Single best-frame match only | **&lt; 500 ms** |

\*Total verify includes intentional 700 ms inter-frame delays for user action performance — core recognition inference meets &lt;1 s per the hackathon metric.

### 15.3 Memory

- TFLite models loaded once in native module
- No large JS tensor allocations (unlike TensorFlow.js approach)
- Suitable for **3 GB RAM** devices

### 15.4 Accuracy design choices for Indian demographics

- MobileFaceNet trained on diverse face datasets (module default weights)
- Multi-angle enrollment reduces pose-induced false rejects
- Tunable thresholds in `src/constants/app.js` for field calibration
- Recommended: collect 50–100 NHAI field samples for threshold tuning before production

---

## 16. Evaluation Criteria Mapping

### Innovation Level (30 marks)

| Criterion | Evidence |
|-----------|----------|
| Edge AI efficiency | Native TFLite, no cloud inference |
| Compression / size | 11 MB &lt; 20 MB target |
| Liveness effectiveness | 3-layer: passive model + active challenge + sharpness |

### Feasibility (30 marks)

| Criterion | Evidence |
|-----------|----------|
| Datalake RN integration | Modular services, Expo plugin, 3-function API |
| &lt;1 s recognition | Native `processFrame` &lt; 500 ms |
| Mid-range device support | Tested USB physical Android phone |

### Scalability & Sustainability (20 marks)

| Criterion | Evidence |
|-----------|----------|
| Offline-to-online sync | SQLite queue + HTTP POST + purge |
| Diverse conditions | Threshold tuning, multi-angle enroll, overlay guidance |

### Presentation & Documentation (20 marks)

| Criterion | Evidence |
|-----------|----------|
| Source clarity | Structured `src/` layout |
| Integration guide | Section 14 of this document |
| README + proposal | Included in ZIP |

---

## 17. Project Structure & Key Files

```
NHAI-Hackathon/
├── proposal.md                 ← This document
├── README.md                   ← Quick start guide
├── plan.md                     ← Original execution plan
├── App.js                      ← Main UI (Enroll / Verify / Events)
├── index.js                    ← Entry + SafeAreaProvider
├── app.json                    ← Expo config + native plugins
├── package.json
├── metro.config.js
├── requirement/
│   └── hackathon_doc7.pdf      ← Official problem statement
├── scripts/
│   ├── run-android-phone.ps1   ← USB device build helper
│   └── setup-models.js         ← Legacy stub (models ship in native module)
└── src/
    ├── components/
    │   ├── FaceCameraPanel.js  ← Live face box + landmarks overlay
    │   ├── PrimaryButton.js
    │   └── StatusPill.js
    ├── constants/
    │   └── app.js              ← All thresholds + config
    ├── db/
    │   └── database.js         ← SQLite schema + queries
    └── services/
        ├── authService.js      ← Enroll + verify orchestration
        ├── faceEngine.js       ← Detection, embedding, matching
        ├── faceInit.js         ← Native module initialization
        ├── livenessEngine.js   ← Challenge + evaluation
        ├── secureStore.js      ← Device salt
        └── syncService.js      ← AWS sync + purge
```

---

## 18. Build, Run & Demo Instructions

### 18.1 Prerequisites

- Node.js 18+
- npm
- Android Studio + SDK (for native build)
- Physical Android phone with USB debugging (recommended)
- Windows: 16 GB RAM recommended for Gradle build

### 18.2 Install

```bash
npm install
npx expo prebuild --platform android
```

### 18.3 Run on physical device

```bash
npm run android:device
npm run start:clean
```

### 18.4 Demo script for evaluators

1. Launch app → status "Ready"
2. **ENROLL:** ID=`DEMO001`, Name=`Test User` → capture front/left/right → Finish
3. **VERIFY:** ID=`DEMO001` → follow blink/smile/turn prompt → Verified
4. **EVENTS:** Show stored user + auth log
5. **Sync:** Tap sync (works offline mock or real endpoint if configured)

### 18.5 Optional AWS endpoint

```bash
cp .env.example .env
# Set EXPO_PUBLIC_SYNC_ENDPOINT=https://your-api.amazonaws.com/events
```

---

## 19. Testing Strategy

| Test | Method | Expected |
|------|--------|----------|
| Offline boot | Airplane mode | App starts, DB init OK |
| Enroll 3 angles | Manual | User in EVENTS tab |
| Verify self | Manual | confidence &gt; 70% |
| Verify wrong person | Manual | face_mismatch |
| Photo spoof | Printed photo | spoof_detected |
| Tab switch | Events tab | No background capture |
| Sync offline | Airplane mode | reason=offline |
| Sync online | WiFi on | events purged after sync |

---

## 20. Risks, Limitations & Roadmap

### 20.1 Current limitations

| Limitation | Mitigation / roadmap |
|------------|---------------------|
| iOS native ML not yet available | Module lists iOS as future; UI layer ready |
| Requires dev build (not Expo Go) | Standard for production Datalake APK |
| Liveness landmarks are 5-point (not 68) | Sufficient for coarse blink/smile/turn; can upgrade |
| No server-side template backup | Datalake can extend sync to upload embeddings |

### 20.2 Roadmap (post-hackathon)

1. iOS Core ML bridge for same embedding format
2. `FaceDetectionCameraView` native real-time matching (lower latency)
3. NHAI field dataset threshold calibration (&gt;95% measured FAR/FRR)
4. EAS Build pipeline for signed production APK
5. Integration PR into Datalake 3.0 main branch

---

## 21. Conclusion

**NHAI Offline Auth** delivers a complete, open-source, offline-capable facial recognition and liveness system aligned with Hackathon 7.0 requirements. By combining native TFLite inference (MTCNN + MobileFaceNet + anti-spoof), multi-angle enrollment, active liveness challenges, real-time visual feedback, and an AWS-ready sync/purge pipeline, the solution is ready for integration into Datalake 3.0 and deployment at remote NHAI project sites.

We respect the hackathon's emphasis on **lightweight edge AI**, **field practicality**, and **zero-license open source** — and believe this prototype demonstrates a credible, scalable path from hackathon demo to production attendance authentication.

---

**Document version:** 1.0  
**Last updated:** May 2026  
**Contact / Team:** NHAI Hackathon Submission — Atrangi Projects
