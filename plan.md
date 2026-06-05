# NHAI Hackathon 7.0 Project Plan

## 1) Goal and Success Criteria
- Build a **React Native (Android + iOS)** prototype for **offline facial recognition + offline liveness detection**.
- Keep AI model footprint around **20 MB or less**.
- Achieve end-to-end verification time **under 1 second** on mid-range devices.
- Target **>95% facial recognition accuracy** with robust behavior under varied Indian outdoor lighting.
- Use **open-source technologies only** and provide complete source code.

## 2) Scope (from problem statement)
- Offline enrollment/verification flow for field personnel.
- Offline anti-spoofing actions (blink/smile/head-turn challenge).
- Local secure storage for face templates and logs.
- Sync & purge capability when internet returns (prepare hooks to AWS sync endpoint).
- Technical documentation + final presentation.

## 3) Proposed Technical Approach
### A. Face Recognition Pipeline (offline, lightweight)
- Use a lightweight on-device face embedding model (MobileFaceNet/ArcFace-lite style).
- Run model inference on device (TFLite for Android + iOS compatible runtime for React Native).
- Compare embeddings with cosine similarity and threshold tuning.
- Persist only encrypted templates (not raw face images unless explicitly required).

### B. Liveness Detection (offline challenge-response)
- Rule-based active liveness sequence:
  - Randomly ask 1-2 actions: blink, smile, turn-left/turn-right.
  - Validate action from facial landmarks across consecutive frames.
- Add basic anti-spoof checks:
  - Motion consistency and depth proxy cues (pose/landmark dynamics).
  - Reject static photo/screen replay patterns where possible.

### C. React Native Integration
- Camera capture + frame pipeline in RN.
- Native bridge/module for model inference and landmark extraction.
- Shared JS service layer for:
  - enrollment,
  - verification,
  - liveness orchestration,
  - local queue for sync.

### D. Offline-first Data and Sync
- Local DB for:
  - user template metadata,
  - auth events,
  - pending sync queue.
- Sync manager:
  - retry on connectivity restore,
  - successful upload acknowledgement,
  - local purge policy after sync confirmation.

## 4) Work Breakdown (Execution Plan)
## Phase 0 - Setup and baseline (Day 1)
- Finalize architecture and folder structure.
- Confirm Expo/React Native compatibility path for native inference integration.
- Create evaluation dataset plan and benchmark script placeholders.

## Phase 1 - Face detection + embedding MVP (Days 1-3)
- Integrate camera stream and face detection.
- Generate embeddings for enrollment and verification.
- Implement cosine match + threshold configuration.
- Measure baseline latency and memory usage on one Android device.

## Phase 2 - Offline liveness MVP (Days 3-5)
- Implement action challenge generator (random prompt).
- Implement blink/smile/head-turn validators.
- Add fail/pass decision logic with timeout and retry policy.
- Validate against print/photo and screen replay attempts.

## Phase 3 - Security, storage, and sync (Days 5-6)
- Add encrypted local storage for templates and logs.
- Implement pending-sync queue and network restoration listener.
- Implement mock AWS sync API contract + purge after success.
- Add audit trail fields for each auth event.

## Phase 4 - Optimization and tuning (Days 6-8)
- Model compression/quantization and size checks (target <=20 MB).
- Pipeline profiling to keep full verification <1s.
- Threshold tuning for FAR/FRR tradeoff and >95% target.
- Improve robustness for low-light/harsh-light/shadow samples.

## Phase 5 - QA and deliverables (Days 8-10)
- Cross-device tests (Android 8+, iOS 12+, min 3GB RAM class).
- Stress tests for no-network mode.
- Prepare:
  - final source package,
  - technical documentation,
  - performance benchmark report,
  - PPT/PDF presentation.

## 5) Deliverables Checklist
- [ ] Working React Native prototype (Android + iOS).
- [ ] Offline face recognition flow.
- [ ] Offline liveness challenge flow.
- [ ] Sync and purge mechanism (or clearly demonstrable mock integration).
- [ ] Source code with setup instructions.
- [ ] Technical documentation (architecture, model, integration, benchmarks).
- [ ] Final presentation deck/PDF.

## 6) Risks and Mitigations
- **Model too large** -> quantization/pruning + lightweight backbone selection.
- **Latency above 1s** -> frame sampling, native optimization, pre-processing reductions.
- **False accepts/rejects** -> threshold tuning with validation splits by lighting/demographics.
- **Spoof vulnerability** -> multi-action random challenge + temporal consistency checks.
- **RN-native integration delays** -> lock stable bridge interface early; isolate inference layer.

## 7) Immediate Next Steps (Start Now)
1. Finalize stack decision for on-device inference runtime in this repo.
2. Scaffold modules:
   - `src/camera`,
   - `src/face`,
   - `src/liveness`,
   - `src/storage`,
   - `src/sync`.
3. Build enrollment + verification happy path first (without sync UI polish).
4. Add benchmark logging from day one (latency/model size/success rates).
5. Begin documentation in parallel (do not postpone to final day).
