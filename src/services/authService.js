import * as Crypto from 'expo-crypto';
import { registerMultiAngleFace, matchBestFrame } from './faceEngine';
import {
  buildLivenessChallenge,
  addLivenessFrame,
  evaluateLiveness,
  evaluateAntiSpoof,
  getLivenessInstruction,
} from './livenessEngine';
import { insertAuthEvent, upsertUser, getUserById } from '../db/database';
import { isLegacyVector } from './faceEngine';

function nowIso() {
  return new Date().toISOString();
}

function newEventId() {
  try {
    return Crypto.randomUUID();
  } catch {
    return `evt_${Date.now()}`;
  }
}

export async function enrollUser({ userId, name, frontBase64, leftBase64, rightBase64 }) {
  const id = String(userId ?? '').trim();
  const displayName = String(name ?? '').trim();
  if (!id || !displayName) {
    return { ok: false, reason: 'missing_user_fields' };
  }
  if (!frontBase64 || !leftBase64 || !rightBase64) {
    return { ok: false, reason: 'missing_angle_photos' };
  }

  const face = await registerMultiAngleFace(frontBase64, leftBase64, rightBase64);
  if (!face.ok) {
    return { ok: false, reason: face.reason, angle: face.angle };
  }

  await upsertUser({
    id,
    name: displayName,
    face_vector: JSON.stringify(face.descriptor),
    created_at: nowIso(),
  });

  await insertAuthEvent({
    id: newEventId(),
    userId: id,
    eventType: 'enroll',
    confidence: face.score,
    livenessPassed: true,
    createdAt: nowIso(),
  });

  return { ok: true, score: face.score };
}

export async function verifyUser({ userId, imagesBase64, challenge }) {
  const user = await getUserById(userId);
  if (!user) {
    return { ok: false, reason: 'user_not_found' };
  }

  const storedDescriptor = JSON.parse(user.face_vector);
  if (isLegacyVector(storedDescriptor)) {
    return { ok: false, reason: 're_enroll_required' };
  }

  const activeChallenge = challenge || buildLivenessChallenge();
  for (const frame of imagesBase64) {
    await addLivenessFrame(activeChallenge, frame);
  }

  const live = evaluateLiveness(activeChallenge);
  const antiSpoofResults = [];
  for (const frame of imagesBase64.slice(-3)) {
    // eslint-disable-next-line no-await-in-loop
    antiSpoofResults.push(await evaluateAntiSpoof(frame));
  }
  const antiSpoof = antiSpoofResults.some((r) => r.passed)
    ? { passed: true, reason: 'ok' }
    : antiSpoofResults[antiSpoofResults.length - 1] || { passed: false, reason: 'spoof_detected' };

  if (!live.passed || !antiSpoof.passed) {
    await insertAuthEvent({
      id: newEventId(),
      userId: String(userId).trim(),
      eventType: 'verify',
      confidence: 0,
      livenessPassed: false,
      createdAt: nowIso(),
    });
    return {
      ok: false,
      reason: 'liveness_failed',
      liveness: live,
      antiSpoof,
      challengeAction: activeChallenge.action,
      instruction: getLivenessInstruction(activeChallenge.action),
    };
  }

  const face = await matchBestFrame(storedDescriptor, imagesBase64);
  if (!face.ok) {
    return { ok: false, reason: face.reason, liveness: live };
  }

  await insertAuthEvent({
    id: newEventId(),
    userId: String(userId).trim(),
    eventType: 'verify',
    confidence: Number(face.similarity) || 0,
    livenessPassed: true,
    createdAt: nowIso(),
  });

  return {
    ok: face.matched,
    reason: face.matched ? 'verified' : 'face_mismatch',
    similarity: face.similarity,
    distance: face.distance,
    liveness: live,
    antiSpoof,
    challengeAction: activeChallenge.action,
    instruction: getLivenessInstruction(activeChallenge.action),
  };
}

export function startVerificationChallenge() {
  return buildLivenessChallenge();
}
