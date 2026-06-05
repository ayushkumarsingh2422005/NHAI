export const APP_NAME = 'NHAI Offline Auth';

export const STORAGE_KEYS = {
  DEVICE_SALT: 'device_salt_v1',
};

export const DB_NAME = 'offline_auth.db';

export const LIVENESS_ACTIONS = ['blink', 'smile', 'turn_left', 'turn_right'];

export const ENROLL_ANGLES = [
  { key: 'front', label: 'Look straight at the camera' },
  { key: 'left', label: 'Turn your head slightly LEFT' },
  { key: 'right', label: 'Turn your head slightly RIGHT' },
];

export const LIVENESS_CONFIG = {
  CAPTURE_FRAMES: 6,
  MIN_VALID_FRAMES: 3,
  PRE_CAPTURE_MS: 1200,
  FRAME_INTERVAL_MS: 700,
  MAX_DURATION_MS: 20_000,
  BLINK_EYE_DISTANCE_DELTA: 0.015,
  SMILE_RATIO_INCREASE: 1.06,
  TURN_OFFSET_DELTA: 0.025,
};

export const FACE_CONFIG = {
  MAX_MATCH_L2_DISTANCE: 1.2,
  MIN_DETECTION_SCORE: 0.45,
  DESCRIPTOR_LENGTH: 192,
  LIVENESS_SCORE_THRESHOLD: 0.25,
  SHARPNESS_THRESHOLD: 45,
  LEGACY_VECTOR_BUCKETS: 32,
  SCAN_INTERVAL_MS: 550,
};

export const SYNC_CONFIG = {
  BATCH_SIZE: 25,
  PURGE_AFTER_SUCCESS: true,
};
