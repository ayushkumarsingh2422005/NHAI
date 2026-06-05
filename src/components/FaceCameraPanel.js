import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { CameraView } from 'expo-camera';
import { FACE_CONFIG } from '../constants/app';
import { analyzeFrame, mapBoxToView, mapPointToView } from '../services/faceEngine';

export function FaceCameraPanel({
  cameraRef,
  hint,
  busy,
  scanEnabled,
  onScanUpdate,
}) {
  const [viewSize, setViewSize] = useState({ width: 0, height: 0 });
  const [overlay, setOverlay] = useState(null);
  const [scanLabel, setScanLabel] = useState('Scanning…');
  const scanningRef = useRef(false);

  const runScan = useCallback(async () => {
    if (!scanEnabled || busy || scanningRef.current || !cameraRef.current) return;
    scanningRef.current = true;
    try {
      const image = await cameraRef.current.takePictureAsync({
        base64: true,
        quality: 0.25,
        skipProcessing: true,
        shutterSound: false,
      });
      if (!image?.base64) return;

      const result = await analyzeFrame(image.base64);
      if (!result.ok) {
        setOverlay(null);
        setScanLabel(
          result.reason === 'multiple_faces_detected'
            ? 'Multiple faces — only one person'
            : 'No face — center yourself in frame'
        );
        onScanUpdate?.({ ok: false, reason: result.reason });
        return;
      }

      setOverlay(result.overlay);
      const pct = Math.round((result.score || 0) * 100);
      setScanLabel(`Face detected · confidence ${pct}%`);
      onScanUpdate?.({ ok: true, confidence: result.score, overlay: result.overlay });
    } catch {
      setScanLabel('Camera scan paused');
    } finally {
      scanningRef.current = false;
    }
  }, [busy, cameraRef, onScanUpdate, scanEnabled]);

  useEffect(() => {
    if (!scanEnabled || busy) {
      scanningRef.current = false;
      setOverlay(null);
      setScanLabel('');
      return undefined;
    }
    const timer = setInterval(runScan, FACE_CONFIG.SCAN_INTERVAL_MS);
    return () => {
      clearInterval(timer);
      scanningRef.current = false;
    };
  }, [busy, runScan, scanEnabled]);

  const mappedBox =
    overlay && viewSize.width
      ? mapBoxToView(
          overlay.box,
          overlay.frameWidth,
          overlay.frameHeight,
          viewSize.width,
          viewSize.height,
          true
        )
      : null;

  const mappedLandmarks =
    overlay && viewSize.width
      ? overlay.landmarks.map((point) =>
          mapPointToView(
            point,
            overlay.frameWidth,
            overlay.frameHeight,
            viewSize.width,
            viewSize.height,
            true
          )
        )
      : [];

  return (
    <View
      style={styles.wrap}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setViewSize({ width, height });
      }}
    >
      <CameraView style={styles.camera} facing="front" ref={cameraRef} />

      {mappedBox ? (
        <View
          pointerEvents="none"
          style={[
            styles.faceBox,
            {
              left: mappedBox.left,
              top: mappedBox.top,
              width: mappedBox.width,
              height: mappedBox.height,
            },
          ]}
        />
      ) : null}

      {mappedLandmarks.map((point, index) => (
        <View
          key={`lm-${index}`}
          pointerEvents="none"
          style={[styles.landmark, { left: point.x - 4, top: point.y - 4 }]}
        />
      ))}

      <View style={styles.hud} pointerEvents="none">
        <Text style={styles.hudTitle}>{hint}</Text>
        <Text style={styles.hudSub}>
          {scanEnabled && !busy ? scanLabel : busy ? 'Processing…' : 'Preview paused'}
        </Text>
        {busy && scanEnabled ? <ActivityIndicator color="#fff" style={styles.spinner} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    height: 280,
    borderRadius: 12,
    overflow: 'hidden',
    marginHorizontal: 16,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#0f172a',
  },
  camera: { flex: 1 },
  faceBox: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: '#22c55e',
    borderRadius: 8,
    backgroundColor: 'rgba(34, 197, 94, 0.08)',
  },
  landmark: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#fbbf24',
    borderWidth: 1,
    borderColor: '#fff',
  },
  hud: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'flex-end',
    padding: 12,
    backgroundColor: 'rgba(15, 23, 42, 0.35)',
  },
  hudTitle: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  hudSub: {
    color: '#e2e8f0',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
    minHeight: 16,
  },
  spinner: { marginTop: 8, alignSelf: 'center' },
});
