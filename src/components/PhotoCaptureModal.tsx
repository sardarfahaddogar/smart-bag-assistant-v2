import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, Modal, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Layers, RefreshCcw, ScanLine, Timer, X, Zap, ZapOff, Flashlight } from 'lucide-react-native';
import { useTheme } from '../context/AppContext';
import { AnimatedPressable } from './AnimatedPressable';
import { Button } from './FormBits';
import { PoseGuide } from './PoseGuide';

interface Props {
  visible: boolean;
  pose: string;
  /** base64 JPEG of the previous photo of this pose (ghost overlay) */
  previousBase64: string | null;
  onClose: () => void;
  onCaptured: (base64: string) => void | Promise<void>;
}

const TIMERS = [0, 3, 5, 10] as const;
const GHOST = [0.35, 0.55, 0] as const;
type Light = 'off' | 'flash' | 'torch';

/**
 * Full-screen camera: dashed outline guide, ghost of the previous photo, flash / torch, front-back switch, self-timer
 * (auto-captures after the countdown), review step. NOTE: it cannot detect a "best pose" automatically — that needs an
 * on-device pose-detection model; the timer lets you step back, pose, and have it shoot by itself.
 */
export const PhotoCaptureModal: React.FC<Props> = ({ visible, pose, previousBase64, onClose, onCaptured }) => {
  const p = useTheme();
  const [perm, requestPerm] = useCameraPermissions();
  const cam = useRef<CameraView | null>(null);
  const [facing, setFacing] = useState<'back' | 'front'>('back');
  const [light, setLight] = useState<Light>('off');
  const [timer, setTimer] = useState<(typeof TIMERS)[number]>(5);
  const [ghostIdx, setGhostIdx] = useState(0);
  const [guide, setGuide] = useState(true);
  const [count, setCount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [shot, setShot] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const interval = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopCountdown = useCallback(() => { if (interval.current) { clearInterval(interval.current); interval.current = null; } setCount(null); }, []);
  useEffect(() => { if (!visible) { stopCountdown(); setShot(null); setBusy(false); setError(null); } }, [visible, stopCountdown]);
  useEffect(() => stopCountdown, [stopCountdown]);

  const capture = useCallback(async () => {
    setBusy(true); setError(null);
    try {
      const r = await cam.current?.takePictureAsync({ quality: 0.5, base64: true });
      if (r?.base64) setShot(r.base64); else setError('The camera did not return a picture. Try again.');
    } catch { setError('Could not take the picture. Try again.'); }
    finally { setBusy(false); }
  }, []);

  const shutter = () => {
    if (busy || count !== null) return;
    if (timer === 0) { void capture(); return; }
    let n: number = timer;
    setCount(n);
    interval.current = setInterval(() => {
      n -= 1;
      if (n <= 0) { stopCountdown(); void capture(); } else setCount(n);
    }, 1000);
  };

  const cycleLight = () => setLight((l) => (l === 'off' ? 'flash' : l === 'flash' ? 'torch' : 'off'));
  const ghostOpacity = GHOST[ghostIdx % GHOST.length];

  const use = async () => { if (!shot) return; setBusy(true); try { await onCaptured(shot); } finally { setBusy(false); } };

  const body = () => {
    if (!perm) return <View style={styles.center}><ActivityIndicator color="#fff" /></View>;
    if (!perm.granted) {
      return (
        <View style={styles.center}>
          <Text style={styles.msg}>Camera access is needed to take progress photos.</Text>
          <Button label={perm.canAskAgain ? 'Allow camera' : 'Open iPhone Settings'} onPress={() => { if (perm.canAskAgain) void requestPerm(); else void Linking.openSettings(); }} style={styles.permBtn} />
          <Button label="Close" variant="secondary" onPress={onClose} style={styles.permBtn} />
        </View>
      );
    }
    if (shot) {
      return (
        <View style={styles.flex}>
          <Image source={{ uri: `data:image/jpeg;base64,${shot}` }} style={StyleSheet.absoluteFill} resizeMode="contain" />
          <View style={styles.reviewBar}>
            <Button label="Retake" variant="secondary" onPress={() => setShot(null)} style={styles.flex} disabled={busy} />
            <Button label="Use photo" onPress={use} loading={busy} style={styles.flex} />
          </View>
        </View>
      );
    }
    return (
      <View style={styles.flex}>
        <CameraView ref={cam} style={StyleSheet.absoluteFill} facing={facing} flash={light === 'flash' && facing === 'back' ? 'on' : 'off'} enableTorch={light === 'torch' && facing === 'back'} mode="picture" />
        {previousBase64 && ghostOpacity > 0 ? <Image pointerEvents="none" source={{ uri: `data:image/jpeg;base64,${previousBase64}` }} style={[StyleSheet.absoluteFill, { opacity: ghostOpacity }]} resizeMode="cover" /> : null}
        {guide ? <PoseGuide pose={pose} /> : null}
        {count !== null ? <View pointerEvents="none" style={styles.countWrap}><Text style={styles.count}>{count}</Text></View> : null}
        <View style={styles.top}>
          <AnimatedPressable onPress={onClose} accessibilityLabel="Close camera" style={styles.round}><X size={22} color="#fff" /></AnimatedPressable>
          <Text style={styles.pose} numberOfLines={1}>{pose}</Text>
          <AnimatedPressable onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))} accessibilityLabel="Switch camera" style={styles.round}><RefreshCcw size={20} color="#fff" /></AnimatedPressable>
        </View>
        {error ? <Text style={styles.err}>{error}</Text> : null}
        <View style={styles.bottom}>
          <View style={styles.tools}>
            <AnimatedPressable onPress={cycleLight} accessibilityLabel={`Light: ${light}`} style={[styles.tool, light !== 'off' && styles.toolOn]}>
              {light === 'off' ? <ZapOff size={20} color="#fff" /> : light === 'flash' ? <Zap size={20} color="#fff" /> : <Flashlight size={20} color="#fff" />}
              <Text style={styles.toolText}>{light === 'off' ? 'Off' : light === 'flash' ? 'Flash' : 'Torch'}</Text>
            </AnimatedPressable>
            <AnimatedPressable onPress={() => setTimer((t) => TIMERS[(TIMERS.indexOf(t) + 1) % TIMERS.length])} accessibilityLabel={`Timer ${timer} seconds`} style={[styles.tool, timer > 0 && styles.toolOn]}>
              <Timer size={20} color="#fff" /><Text style={styles.toolText}>{timer === 0 ? 'No timer' : `${timer}s`}</Text>
            </AnimatedPressable>
            <AnimatedPressable onPress={() => setGuide((g) => !g)} accessibilityLabel="Toggle outline guide" style={[styles.tool, guide && styles.toolOn]}>
              <ScanLine size={20} color="#fff" /><Text style={styles.toolText}>Outline</Text>
            </AnimatedPressable>
            <AnimatedPressable disabled={!previousBase64} onPress={() => setGhostIdx((i) => i + 1)} accessibilityLabel="Previous photo overlay" style={[styles.tool, previousBase64 && ghostOpacity > 0 && styles.toolOn]}>
              <Layers size={20} color="#fff" /><Text style={styles.toolText}>{previousBase64 ? (ghostOpacity === 0 ? 'Ghost off' : `Ghost ${Math.round(ghostOpacity * 100)}%`) : 'No ghost'}</Text>
            </AnimatedPressable>
          </View>
          <AnimatedPressable onPress={count !== null ? stopCountdown : shutter} disabled={busy} accessibilityLabel={count !== null ? 'Cancel countdown' : 'Take photo'} style={[styles.shutter, { borderColor: '#fff' }]}>
            {busy ? <ActivityIndicator color="#111" /> : <View style={[styles.shutterInner, count !== null && { backgroundColor: p.danger }]} />}
          </AnimatedPressable>
        </View>
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="fade" statusBarTranslucent supportedOrientations={['portrait']} onRequestClose={onClose}>
      <View style={styles.root}>{visible ? body() : null}</View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 12 },
  msg: { color: '#fff', fontSize: 16, textAlign: 'center', marginBottom: 8 },
  permBtn: { alignSelf: 'stretch' },
  top: { position: 'absolute', top: 54, left: 14, right: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' },
  pose: { flex: 1, color: '#fff', textAlign: 'center', fontSize: 16, fontWeight: '800', backgroundColor: 'rgba(0,0,0,0.45)', paddingVertical: 8, borderRadius: 12, overflow: 'hidden' },
  bottom: { position: 'absolute', bottom: 28, left: 0, right: 0, alignItems: 'center', gap: 16 },
  tools: { flexDirection: 'row', gap: 8, paddingHorizontal: 10 },
  tool: { minWidth: 74, minHeight: 56, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: 8 },
  toolOn: { backgroundColor: 'rgba(14,165,233,0.75)' },
  toolText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  shutter: { width: 78, height: 78, borderRadius: 39, borderWidth: 4, alignItems: 'center', justifyContent: 'center' },
  shutterInner: { width: 58, height: 58, borderRadius: 29, backgroundColor: '#fff' },
  countWrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  count: { color: '#fff', fontSize: 120, fontWeight: '800', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 12 },
  err: { position: 'absolute', top: 112, alignSelf: 'center', color: '#fff', backgroundColor: 'rgba(220,38,38,0.85)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, overflow: 'hidden' },
  reviewBar: { position: 'absolute', bottom: 36, left: 16, right: 16, flexDirection: 'row', gap: 12 },
});
