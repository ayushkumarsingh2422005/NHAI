import { useEffect, useMemo, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Camera } from 'expo-camera';
import { FaceCameraPanel } from './src/components/FaceCameraPanel';
import { PrimaryButton } from './src/components/PrimaryButton';
import { StatusPill } from './src/components/StatusPill';
import { APP_NAME, ENROLL_ANGLES, LIVENESS_CONFIG } from './src/constants/app';
import { initDb, listUsers, getRecentEvents } from './src/db/database';
import { enrollUser, verifyUser, startVerificationChallenge } from './src/services/authService';
import { initFaceEngine, getFaceRuntimeHint } from './src/services/faceInit';
import { getLivenessInstruction } from './src/services/livenessEngine';
import { syncPendingEvents } from './src/services/syncService';

const TABS = {
  ENROLL: 'enroll',
  VERIFY: 'verify',
  EVENTS: 'events',
};

function delay(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export default function App() {
  const cameraRef = useRef(null);
  const verifyInputRef = useRef(null);
  const [hasCameraPermission, setHasCameraPermission] = useState(null);

  const [tab, setTab] = useState(TABS.ENROLL);
  const [booting, setBooting] = useState(true);
  const [busy, setBusy] = useState(false);

  const [userId, setUserId] = useState('');
  const [name, setName] = useState('');
  const [users, setUsers] = useState([]);
  const [events, setEvents] = useState([]);

  const [verifyUserId, setVerifyUserId] = useState('');
  const [statusText, setStatusText] = useState('Ready');
  const [statusTone, setStatusTone] = useState('neutral');

  const [livenessPrompt, setLivenessPrompt] = useState('Enter User ID, then tap Verify');
  const [captureHint, setCaptureHint] = useState('Face the camera — green box = detected');
  const [syncResult, setSyncResult] = useState('');

  const [enrollStep, setEnrollStep] = useState(0);
  const [enrollPhotos, setEnrollPhotos] = useState({ front: null, left: null, right: null });

  const canSubmitEnroll = useMemo(() => userId.trim() && name.trim(), [userId, name]);
  const enrollAngle = ENROLL_ANGLES[enrollStep];
  const enrollPhotosDone = ENROLL_ANGLES.every((a) => enrollPhotos[a.key]);

  async function refreshData() {
    const [loadedUsers, loadedEvents] = await Promise.all([listUsers(), getRecentEvents(20)]);
    setUsers(loadedUsers);
    setEvents(loadedEvents);
  }

  useEffect(() => {
    async function boot() {
      try {
        const permission = await Camera.getCameraPermissionsAsync();
        if (permission.granted) {
          setHasCameraPermission(true);
        } else {
          const req = await Camera.requestCameraPermissionsAsync();
          setHasCameraPermission(req.granted);
        }
        await initDb();
        await initFaceEngine();
        await refreshData();
      } catch (err) {
        const hint = getFaceRuntimeHint();
        const message = err?.message || String(err) || 'Failed to initialize app.';
        Alert.alert('Startup error', hint ? `${message}\n\n${hint}` : message);
      } finally {
        setBooting(false);
      }
    }
    boot();
  }, []);

  const cameraScanActive = tab === TABS.ENROLL || tab === TABS.VERIFY;

  useEffect(() => {
    // Stop any in-flight capture/scan when leaving a tab (prevents stuck spinner + background photos).
    setBusy(false);

    if (tab === TABS.ENROLL) {
      setEnrollStep(0);
      setEnrollPhotos({ front: null, left: null, right: null });
      setCaptureHint(ENROLL_ANGLES[0].label);
    } else if (tab === TABS.VERIFY) {
      setCaptureHint('Face the camera — follow the liveness prompt');
    } else {
      setCaptureHint('Camera preview only — open Enroll or Verify to scan');
    }
  }, [tab]);

  async function captureFrame() {
    if (!cameraRef.current) throw new Error('Camera is not ready.');
    const image = await cameraRef.current.takePictureAsync({
      base64: true,
      quality: 0.75,
      skipProcessing: false,
      shutterSound: false,
    });
    if (!image?.base64) throw new Error('Camera frame capture failed.');
    return image.base64;
  }

  async function captureLivenessFrames(challenge) {
    const instruction = getLivenessInstruction(challenge.action);
    setCaptureHint(`${instruction}`);
    setLivenessPrompt('Start neutral, then do the action while photos are taken');
    await delay(LIVENESS_CONFIG.PRE_CAPTURE_MS);

    const frames = [];
    const total = LIVENESS_CONFIG.CAPTURE_FRAMES;

    for (let i = 0; i < total; i += 1) {
      const phase = i < 2 ? 'Hold neutral' : 'Do the action now';
      setCaptureHint(`${instruction} — ${phase} (${i + 1}/${total})`);
      setLivenessPrompt(`Capturing ${i + 1}/${total}`);
      // eslint-disable-next-line no-await-in-loop
      const frame = await captureFrame();
      frames.push(frame);
      if (i < total - 1) {
        // eslint-disable-next-line no-await-in-loop
        await delay(LIVENESS_CONFIG.FRAME_INTERVAL_MS);
      }
    }

    setCaptureHint('Face the camera — green box = detected');
    return frames;
  }

  async function handleEnrollCapture() {
    if (!canSubmitEnroll || !enrollAngle) return;
    Keyboard.dismiss();
    setBusy(true);
    setStatusTone('warning');
    setStatusText(`Capturing ${enrollAngle.key} angle…`);
    try {
      await delay(350);
      const photo = await captureFrame();
      setEnrollPhotos((prev) => ({ ...prev, [enrollAngle.key]: photo }));
      setStatusText(`${enrollAngle.key} photo saved (${enrollStep + 1}/3)`);
      setStatusTone('success');

      if (enrollStep < ENROLL_ANGLES.length - 1) {
        const next = enrollStep + 1;
        setEnrollStep(next);
        setCaptureHint(ENROLL_ANGLES[next].label);
      } else {
        setCaptureHint('All angles captured — tap Finish enrollment');
      }
    } catch (err) {
      setStatusText(`Capture failed: ${err?.message || 'error'}`);
      setStatusTone('danger');
    } finally {
      setBusy(false);
    }
  }

  async function handleEnrollFinish() {
    if (!enrollPhotosDone) return;
    Keyboard.dismiss();
    setBusy(true);
    setStatusText('Building multi-angle face template…');
    setStatusTone('warning');
    try {
      const result = await enrollUser({
        userId: userId.trim(),
        name: name.trim(),
        frontBase64: enrollPhotos.front,
        leftBase64: enrollPhotos.left,
        rightBase64: enrollPhotos.right,
      });
      if (!result.ok) {
        const reasonMap = {
          missing_user_fields: 'Enter both User ID and Full name.',
          missing_angle_photos: 'Capture all 3 angles first.',
          no_face_detected: `No face on ${result.angle || 'photo'}. Retake that angle.`,
          multiple_faces_detected: 'Only one person in frame.',
          spoof_detected: `Liveness failed on ${result.angle || 'photo'}. Use live face.`,
          image_too_blurry: 'Too blurry. Retake in better light.',
        };
        throw new Error(reasonMap[result.reason] || `Enrollment failed (${result.reason})`);
      }

      setStatusText('Enrollment successful (3-angle template saved)');
      setStatusTone('success');
      setUserId('');
      setName('');
      setEnrollStep(0);
      setEnrollPhotos({ front: null, left: null, right: null });
      await refreshData();
    } catch (err) {
      setStatusText(`Enroll failed: ${err?.message || 'Unexpected error'}`);
      setStatusTone('danger');
    } finally {
      setBusy(false);
    }
  }

  async function handleVerify() {
    if (!verifyUserId.trim()) return;
    Keyboard.dismiss();
    verifyInputRef.current?.blur();
    setBusy(true);
    setStatusText('Preparing liveness check…');
    setStatusTone('warning');
    try {
      const challenge = startVerificationChallenge();
      setLivenessPrompt(getLivenessInstruction(challenge.action));

      const frames = await captureLivenessFrames(challenge);

      setStatusText('Matching face across frames…');
      setLivenessPrompt('Processing…');

      const result = await verifyUser({
        userId: verifyUserId.trim(),
        imagesBase64: frames,
        challenge,
      });

      if (result.reason === 'user_not_found') {
        setStatusText('User not found. Enroll first (3 angles).');
        setStatusTone('danger');
      } else if (result.reason === 're_enroll_required') {
        setStatusText('Old profile — enroll again with 3-angle capture.');
        setStatusTone('danger');
      } else if (result.reason === 'liveness_failed') {
        const detail = result.liveness?.reason || result.antiSpoof?.reason || 'action mismatch';
        setStatusText(`Liveness failed: ${detail}`);
        setStatusTone('danger');
      } else if (result.ok) {
        setStatusText(
          `Verified · match ${(result.similarity * 100).toFixed(0)}% · distance ${result.distance?.toFixed(2)}`
        );
        setStatusTone('success');
      } else if (result.reason === 'face_mismatch') {
        setStatusText(
          `No match · ${(result.similarity * 100).toFixed(0)}% · distance ${result.distance?.toFixed(2)} (re-enroll if needed)`
        );
        setStatusTone('danger');
      } else {
        setStatusText(`Verify failed (${result.reason})`);
        setStatusTone('danger');
      }

      setLivenessPrompt(
        result.ok ? 'Done' : `Tip: re-enroll with front + left + right angles`
      );
      await refreshData();
    } catch (err) {
      setStatusText(`Verify failed: ${err?.message || 'Unexpected error'}`);
      setStatusTone('danger');
    } finally {
      setBusy(false);
    }
  }

  async function handleSync() {
    setBusy(true);
    try {
      const result = await syncPendingEvents();
      setSyncResult(`${result.reason} (${result.syncedCount} events)`);
      await refreshData();
    } catch (err) {
      setSyncResult(`sync_failed: ${err?.message || 'Unexpected error'}`);
    } finally {
      setBusy(false);
    }
  }

  if (booting) {
    return (
      <SafeAreaView style={styles.loadingRoot}>
        <ActivityIndicator size="large" />
        <Text style={styles.loadingText}>Starting offline face engine…</Text>
      </SafeAreaView>
    );
  }

  if (hasCameraPermission === null) return <View style={styles.loadingRoot} />;

  if (!hasCameraPermission) {
    return (
      <SafeAreaView style={styles.loadingRoot}>
        <Text style={styles.title}>Camera permission required</Text>
        <PrimaryButton
          label="Grant Camera Access"
          onPress={async () => {
            const req = await Camera.requestCameraPermissionsAsync();
            setHasCameraPermission(req.granted);
          }}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <Text style={styles.title}>{APP_NAME}</Text>
        <StatusPill text={statusText} tone={statusTone} />
      </View>

      <FaceCameraPanel
        cameraRef={cameraRef}
        hint={captureHint}
        busy={busy}
        scanEnabled={cameraScanActive && !busy}
      />

      <View style={styles.tabRow}>
        {Object.values(TABS).map((t) => (
          <Pressable
            key={t}
            onPress={() => {
              Keyboard.dismiss();
              setTab(t);
            }}
            style={[styles.tabBtn, tab === t && styles.tabBtnActive]}
          >
            <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>{t.toUpperCase()}</Text>
          </Pressable>
        ))}
      </View>

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentInner}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {tab === TABS.ENROLL && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Enroll Personnel (3 angles)</Text>
            <Text style={styles.hint}>
              Capture front, left, and right while watching the green face box above. Better angles =
              better verify match.
            </Text>
            <TextInput
              style={styles.input}
              placeholder="User ID (employee code)"
              value={userId}
              onChangeText={setUserId}
              autoCapitalize="none"
              editable={!busy}
            />
            <TextInput
              style={styles.input}
              placeholder="Full name"
              value={name}
              onChangeText={setName}
              editable={!busy}
            />
            <Text style={styles.stepText}>
              Step {enrollStep + 1}/3: {enrollAngle?.label}
              {enrollPhotos[enrollAngle?.key] ? ' ✓' : ''}
            </Text>
            <View style={styles.angleRow}>
              {ENROLL_ANGLES.map((a) => (
                <Text key={a.key} style={[styles.angleChip, enrollPhotos[a.key] && styles.angleDone]}>
                  {a.key}
                  {enrollPhotos[a.key] ? ' ✓' : ''}
                </Text>
              ))}
            </View>
            <PrimaryButton
              label={
                enrollPhotosDone
                  ? 'Finish enrollment'
                  : `Capture ${enrollAngle?.key || 'photo'} (${enrollStep + 1}/3)`
              }
              onPress={enrollPhotosDone ? handleEnrollFinish : handleEnrollCapture}
              disabled={!canSubmitEnroll || busy}
            />
            {enrollStep > 0 ? (
              <PrimaryButton
                label="Retake from front"
                onPress={() => {
                  setEnrollStep(0);
                  setEnrollPhotos({ front: null, left: null, right: null });
                  setCaptureHint(ENROLL_ANGLES[0].label);
                }}
                disabled={busy}
              />
            ) : null}
          </View>
        )}

        {tab === TABS.VERIFY && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Verify Personnel</Text>
            <Text style={styles.hint}>
              1. Enter User ID{'\n'}
              2. Tap Verify — watch camera overlay{'\n'}
              3. First 2 photos: neutral face · last photos: do the action (blink / smile / turn)
            </Text>
            <TextInput
              ref={verifyInputRef}
              style={styles.input}
              placeholder="User ID for verification"
              value={verifyUserId}
              onChangeText={setVerifyUserId}
              autoCapitalize="none"
              returnKeyType="done"
              onSubmitEditing={Keyboard.dismiss}
              editable={!busy}
            />
            <Text style={styles.hint}>{livenessPrompt}</Text>
            <PrimaryButton
              label={busy ? 'Capturing…' : 'Run Liveness + Verify'}
              onPress={handleVerify}
              disabled={busy || !verifyUserId.trim()}
            />
            <View style={styles.spacer} />
            <PrimaryButton label="Sync Pending Events" onPress={handleSync} disabled={busy} />
            {syncResult ? <Text style={styles.hint}>Last sync: {syncResult}</Text> : null}
          </View>
        )}

        {tab === TABS.EVENTS && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Stored Users ({users.length})</Text>
            {users.slice(0, 10).map((u) => (
              <Text key={u.id} style={styles.rowText}>
                {u.id} - {u.name}
              </Text>
            ))}
            {!users.length ? <Text style={styles.hint}>No enrolled users yet.</Text> : null}
            <View style={styles.divider} />
            <Text style={styles.cardTitle}>Recent Events ({events.length})</Text>
            {events.map((e) => (
              <Text key={e.id} style={styles.rowText}>
                {e.event_type} / {e.user_id} / {e.liveness_passed ? 'live' : 'spoof?'} / conf{' '}
                {Number(e.confidence).toFixed(3)}
              </Text>
            ))}
            {!events.length ? <Text style={styles.hint}>No events yet.</Text> : null}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F8FAFC' },
  loadingRoot: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  loadingText: { color: '#334155' },
  header: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 8, gap: 8 },
  title: { fontSize: 20, fontWeight: '800', color: '#0F172A' },
  tabRow: {
    flexDirection: 'row',
    gap: 8,
    padding: 16,
    paddingBottom: 8,
  },
  tabBtn: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  tabBtnActive: {
    backgroundColor: '#0B57D0',
    borderColor: '#0B57D0',
  },
  tabText: { color: '#1E293B', fontWeight: '700', fontSize: 12 },
  tabTextActive: { color: '#fff' },
  content: { flex: 1, paddingHorizontal: 16 },
  contentInner: { paddingBottom: 28 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 10,
  },
  cardTitle: { fontWeight: '800', color: '#0F172A', fontSize: 15 },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#fff',
  },
  hint: { color: '#475569', fontSize: 12, lineHeight: 18 },
  stepText: { color: '#0B57D0', fontWeight: '700', fontSize: 13 },
  angleRow: { flexDirection: 'row', gap: 8 },
  angleChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#f1f5f9',
    color: '#64748b',
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  angleDone: { backgroundColor: '#dcfce7', color: '#166534' },
  spacer: { height: 2 },
  divider: { height: 1, backgroundColor: '#E2E8F0', marginVertical: 8 },
  rowText: { color: '#334155', fontSize: 12 },
});
