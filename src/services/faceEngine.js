import { FACE_CONFIG } from '../constants/app';
import { getFaceDetectionModule, initFaceEngine } from './faceInit';

export function isLegacyVector(vector) {
  return (
    Array.isArray(vector) &&
    (vector.length === FACE_CONFIG.LEGACY_VECTOR_BUCKETS ||
      vector.length === 128 ||
      vector.length !== FACE_CONFIG.DESCRIPTOR_LENGTH)
  );
}

function boxToRect(box) {
  return {
    x: box.left,
    y: box.top,
    width: box.right - box.left,
    height: box.bottom - box.top,
  };
}

function landmarksToPositions(landmarks) {
  return (landmarks || [])
    .filter(Boolean)
    .map((point) => ({ x: point.x, y: point.y }));
}

function l2Distance(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

export function mapBoxToView(box, frameWidth, frameHeight, viewWidth, viewHeight, mirror = true) {
  if (!frameWidth || !frameHeight || !viewWidth || !viewHeight) {
    return null;
  }
  let left = (box.x / frameWidth) * viewWidth;
  let top = (box.y / frameHeight) * viewHeight;
  const width = (box.width / frameWidth) * viewWidth;
  const height = (box.height / frameHeight) * viewHeight;
  if (mirror) {
    left = viewWidth - left - width;
  }
  return { left, top, width, height };
}

export function mapPointToView(point, frameWidth, frameHeight, viewWidth, viewHeight, mirror = true) {
  let x = (point.x / frameWidth) * viewWidth;
  const y = (point.y / frameHeight) * viewHeight;
  if (mirror) {
    x = viewWidth - x;
  }
  return { x, y };
}

export async function analyzeFrame(base64Image) {
  await initFaceEngine();
  const FaceDetection = await getFaceDetectionModule();
  const result = await FaceDetection.detectFaces(base64Image, false);

  if (!result.hasFaces) {
    return { ok: false, reason: 'no_face_detected' };
  }
  if (result.faceCount > 1) {
    return { ok: false, reason: 'multiple_faces_detected' };
  }

  const face = result.faces.reduce((largest, current) => {
    const area = (current.box.right - current.box.left) * (current.box.bottom - current.box.top);
    const largestArea =
      (largest.box.right - largest.box.left) * (largest.box.bottom - largest.box.top);
    return area > largestArea ? current : largest;
  }, result.faces[0]);

  const box = boxToRect(face.box);
  const positions = landmarksToPositions(face.landmarks);

  return {
    ok: true,
    score: face.confidence,
    box,
    landmarks: positions,
    frameWidth: result.frameWidth,
    frameHeight: result.frameHeight,
    overlay: {
      box,
      landmarks: positions,
      frameWidth: result.frameWidth,
      frameHeight: result.frameHeight,
      confidence: face.confidence,
    },
  };
}

export async function detectFace(base64Image) {
  const analysis = await analyzeFrame(base64Image);
  if (!analysis.ok) return analysis;

  return {
    ok: true,
    detection: analysis,
    score: analysis.score,
    landmarks: { positions: analysis.landmarks },
    box: analysis.box,
    overlay: analysis.overlay,
  };
}

export async function registerMultiAngleFace(frontBase64, leftBase64, rightBase64) {
  await initFaceEngine();
  const FaceDetection = await getFaceDetectionModule();

  for (const [label, img] of [
    ['front', frontBase64],
    ['left', leftBase64],
    ['right', rightBase64],
  ]) {
    const live = await FaceDetection.checkLiveness(img);
    if (!live.faceDetected) {
      return { ok: false, reason: 'no_face_detected', angle: label };
    }
    if (!live.isLive) {
      return { ok: false, reason: 'spoof_detected', angle: label };
    }
  }

  const result = await FaceDetection.registerFace(frontBase64, leftBase64, rightBase64);
  if (!result.success || !result.embedding?.length) {
    return {
      ok: false,
      reason: result.errorMessage || 'no_face_detected',
      angle: 'register',
    };
  }

  return {
    ok: true,
    descriptor: result.embedding,
    score: 0.95,
  };
}

export async function createFaceDescriptor(base64Image) {
  await initFaceEngine();
  const FaceDetection = await getFaceDetectionModule();
  const result = await FaceDetection.extractEmbedding(base64Image);

  if (!result.success || !result.embedding?.length) {
    return { ok: false, reason: 'no_face_detected' };
  }

  return {
    ok: true,
    descriptor: result.embedding,
    score: result.faceBox ? 0.9 : 0.75,
  };
}

export async function checkNativeLiveness(base64Image) {
  await initFaceEngine();
  const FaceDetection = await getFaceDetectionModule();
  return FaceDetection.checkLiveness(base64Image);
}

export function compareFaceDescriptors(storedDescriptor, probeDescriptor) {
  const distance = l2Distance(storedDescriptor, probeDescriptor);
  const matched = distance <= FACE_CONFIG.MAX_MATCH_L2_DISTANCE;
  const similarity = Math.max(0, 1 - distance / FACE_CONFIG.MAX_MATCH_L2_DISTANCE);

  return {
    distance,
    similarity,
    matched,
  };
}

export async function matchFaceDescriptor(storedDescriptor, probeBase64) {
  await initFaceEngine();
  const FaceDetection = await getFaceDetectionModule();
  FaceDetection.setTargetEmbedding(storedDescriptor);
  try {
    const result = await FaceDetection.processFrame(probeBase64);
    if (!result.faceDetected) {
      return { ok: false, reason: 'no_face_detected' };
    }
    return {
      ok: true,
      matched: result.isMatch,
      distance: result.distance,
      similarity: result.confidence,
    };
  } finally {
    FaceDetection.clearTarget();
  }
}

/** Try every captured frame; pick the closest match to enrolled template. */
export async function matchBestFrame(storedDescriptor, framesBase64) {
  let best = null;

  for (const frame of framesBase64) {
    // eslint-disable-next-line no-await-in-loop
    const result = await matchFaceDescriptor(storedDescriptor, frame);
    if (!result.ok) {
      // eslint-disable-next-line no-await-in-loop
      const probe = await createFaceDescriptor(frame);
      if (probe.ok) {
        const compared = compareFaceDescriptors(storedDescriptor, probe.descriptor);
        if (!best || compared.distance < best.distance) {
          best = { ok: true, ...compared, method: 'embedding' };
        }
      }
      continue;
    }
    if (!best || result.distance < best.distance) {
      best = { ok: true, ...result, method: 'native' };
    }
  }

  if (!best) {
    return { ok: false, reason: 'no_face_detected' };
  }

  return best;
}
