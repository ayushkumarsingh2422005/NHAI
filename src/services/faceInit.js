import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { FACE_CONFIG } from '../constants/app';

let initialized = false;
let faceModule = null;

export function isNativeFaceModuleLinked() {
  if (Platform.OS !== 'android') return false;
  return Boolean(requireOptionalNativeModule('ExpoFaceDetection'));
}

export function getFaceRuntimeHint() {
  if (Platform.OS !== 'android') {
    return 'Native face stack is Android-only today. Use an Android dev build.';
  }
  if (!isNativeFaceModuleLinked()) {
    return 'Expo Go does not include native face models. Run: npx expo prebuild && npx expo run:android';
  }
  return null;
}

export async function getFaceDetectionModule() {
  if (!isNativeFaceModuleLinked()) {
    const hint = getFaceRuntimeHint();
    throw new Error(hint || 'Native face module unavailable.');
  }
  if (!faceModule) {
    faceModule = await import('expo-face-detection');
  }
  return faceModule;
}

export async function initFaceEngine() {
  if (initialized) return;

  const FaceDetection = await getFaceDetectionModule();
  FaceDetection.setMatchThreshold(FACE_CONFIG.MAX_MATCH_L2_DISTANCE);
  FaceDetection.setDetectionConfidenceThreshold(FACE_CONFIG.MIN_DETECTION_SCORE);
  FaceDetection.setLivenessThreshold(FACE_CONFIG.LIVENESS_SCORE_THRESHOLD);
  FaceDetection.setSharpnessThreshold(FACE_CONFIG.SHARPNESS_THRESHOLD);
  FaceDetection.setMinFaceRatio(0.15);

  initialized = true;
}

export function areFaceModelsReady() {
  return initialized;
}
