import * as Crypto from 'expo-crypto';
import { LIVENESS_ACTIONS, LIVENESS_CONFIG } from '../constants/app';
import { checkNativeLiveness, detectFace } from './faceEngine';

function getRandomAction() {
  const bytes = Crypto.getRandomBytes(1);
  return LIVENESS_ACTIONS[bytes[0] % LIVENESS_ACTIONS.length];
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function extractMetrics(detection) {
  const { landmarks, box, score } = detection;
  const positions = landmarks.positions;
  const faceCenterX = box.x + box.width / 2;

  const eyeDistance =
    positions.length >= 2 ? dist(positions[0], positions[1]) / Math.max(box.width, 1) : 1;

  const mouthWidth =
    positions.length >= 5 ? dist(positions[3], positions[4]) / Math.max(box.width, 1) : 0;

  const nose = positions.length >= 3 ? positions[2] : { x: faceCenterX, y: box.y };
  const turnOffset = (nose.x - faceCenterX) / Math.max(box.width, 1);

  return { eyeDistance, mouthWidth, turnOffset, faceWidth: box.width, score };
}

function splitBaselineAction(samples) {
  const valid = samples.filter((s) => s.ok);
  if (valid.length < 3) {
    return { baseline: valid.slice(0, 1), action: valid.slice(1) };
  }
  const split = Math.max(1, Math.floor(valid.length / 2));
  return {
    baseline: valid.slice(0, split),
    action: valid.slice(split),
  };
}

function avgMetric(list, key) {
  if (!list.length) return 0;
  return list.reduce((sum, s) => sum + s.metrics[key], 0) / list.length;
}

export function buildLivenessChallenge() {
  return {
    action: getRandomAction(),
    startedAt: Date.now(),
    samples: [],
  };
}

export function getLivenessInstruction(action) {
  switch (action) {
    case 'blink':
      return 'Blink your eyes clearly (start neutral, then blink)';
    case 'smile':
      return 'Start neutral, then smile naturally';
    case 'turn_left':
      return 'Look straight first, then turn head LEFT';
    case 'turn_right':
      return 'Look straight first, then turn head RIGHT';
    default:
      return 'Follow the liveness prompt';
  }
}

export async function addLivenessFrame(challenge, base64Image) {
  const face = await detectFace(base64Image);
  if (!face.ok) {
    challenge.samples.push({ ok: false, reason: face.reason });
    return challenge;
  }

  challenge.samples.push({
    ok: true,
    metrics: extractMetrics(face),
    score: face.score,
    overlay: face.overlay,
  });
  return challenge;
}

function evaluateBlink(samples) {
  const eyeDistances = samples.filter((s) => s.ok).map((s) => s.metrics.eyeDistance);
  if (eyeDistances.length < 2) return false;
  const min = Math.min(...eyeDistances);
  const max = Math.max(...eyeDistances);
  return (
    max - min >= LIVENESS_CONFIG.BLINK_EYE_DISTANCE_DELTA ||
    min / Math.max(max, 0.001) <= 0.93
  );
}

function evaluateSmile(samples) {
  const { baseline, action } = splitBaselineAction(samples);
  if (!action.length) return false;

  const baseMouth = avgMetric(baseline, 'mouthWidth') || 0.001;
  const peakMouth = Math.max(...action.map((s) => s.metrics.mouthWidth));
  const actionAvg = avgMetric(action, 'mouthWidth');

  return (
    peakMouth >= baseMouth * LIVENESS_CONFIG.SMILE_RATIO_INCREASE ||
    actionAvg >= baseMouth * 1.04 ||
    peakMouth - baseMouth >= 0.02
  );
}

function evaluateTurn(samples, direction) {
  const { baseline, action } = splitBaselineAction(samples);
  if (!action.length) return false;

  const baseTurn = avgMetric(baseline, 'turnOffset');
  const actionTurn = avgMetric(action, 'turnOffset');
  const delta = actionTurn - baseTurn;

  if (direction === 'turn_left') {
    return delta <= -LIVENESS_CONFIG.TURN_OFFSET_DELTA || actionTurn <= -0.03;
  }
  return delta >= LIVENESS_CONFIG.TURN_OFFSET_DELTA || actionTurn >= 0.03;
}

export function evaluateLiveness(challenge) {
  const elapsedMs = Date.now() - challenge.startedAt;
  const validSamples = challenge.samples.filter((s) => s.ok);
  const enoughFrames = validSamples.length >= LIVENESS_CONFIG.MIN_VALID_FRAMES;
  const withinTime = elapsedMs <= LIVENESS_CONFIG.MAX_DURATION_MS;

  let actionPassed = false;
  if (enoughFrames) {
    switch (challenge.action) {
      case 'blink':
        actionPassed = evaluateBlink(validSamples);
        break;
      case 'smile':
        actionPassed = evaluateSmile(validSamples);
        break;
      case 'turn_left':
        actionPassed = evaluateTurn(validSamples, 'turn_left');
        break;
      case 'turn_right':
        actionPassed = evaluateTurn(validSamples, 'turn_right');
        break;
      default:
        actionPassed = false;
    }
  }

  return {
    passed: enoughFrames && withinTime && actionPassed,
    elapsedMs,
    validFrames: validSamples.length,
    totalFrames: challenge.samples.length,
    reason: !enoughFrames
      ? 'insufficient_valid_frames'
      : !withinTime
        ? 'timeout'
        : actionPassed
          ? 'ok'
          : `action_not_detected:${challenge.action}`,
  };
}

export async function evaluateAntiSpoof(base64Image) {
  const result = await checkNativeLiveness(base64Image);
  if (!result.faceDetected) {
    return { passed: false, reason: 'no_face_detected' };
  }
  if (!result.isSharp) {
    return { passed: false, reason: 'image_too_blurry' };
  }
  if (!result.isLive) {
    return { passed: false, reason: 'spoof_detected' };
  }
  return { passed: true, reason: 'ok', score: result.livenessScore };
}
