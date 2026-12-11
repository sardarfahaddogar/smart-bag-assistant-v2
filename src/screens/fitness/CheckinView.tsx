import React, { useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Camera, Trash2 } from 'lucide-react-native';
import { useTheme } from '../../context/AppContext';
import { useHealth } from '../../context/HealthContext';
import { AnimatedPressable } from '../../components/AnimatedPressable';
import { Collapsible } from '../../components/Collapsible';
import { Button, Field, InlineMessage, Label } from '../../components/FormBits';
import { GlassCard } from '../../components/GlassCard';
import { LineChart } from '../../components/LineChart';
import { NumberBox } from '../../components/NumberBox';
import { PhotoCaptureModal } from '../../components/PhotoCaptureModal';
import { StatGrid, StatTile } from '../../components/StatTile';
import { friendlyDate, todayKey } from '../../logic/dates';
import { isCheckinDue, sortedCheckins, weightSeries } from '../../logic/health';
import { latestForPose, photosOn, posesInUse } from '../../logic/photos';
import { loadPhotoData } from '../../services/photos';
import { Muted, PhotoThumb } from './parts';

export const CheckinView: React.FC = () => {
  const p = useTheme();
  const h = useHealth();
  const today = todayKey();
  const sorted = useMemo(() => sortedCheckins(h.checkins), [h.checkins]);
  const todays = sorted.find((c) => c.date === today);
  const last = [...sorted].reverse().find((c) => c.date !== today);
  const [w, setW] = useState<number | null>(null); const [waist, setWaist] = useState<number | null>(null); const [muac, setMuac] = useState<number | null>(null);
  const [chest, setChest] = useState<number | null>(null); const [height, setHeight] = useState<number | null>(null); const [note, setNote] = useState('');
  const [msg, setMsg] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null);
  const [capturePose, setCapturePose] = useState<string | null>(null);
  const [ghost, setGhost] = useState<string | null>(null);
  const [newPose, setNewPose] = useState('');

  useEffect(() => {
    const src = todays;
    setW(src?.weightKg ?? null); setWaist(src?.waistCm ?? null); setMuac(src?.muacCm ?? null); setChest(src?.chestCm ?? null);
    setHeight(src?.heightCm ?? sorted[sorted.length - 1]?.heightCm ?? h.profile.heightCm ?? null); setNote(src?.note ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todays?.id]);

  const save = () => {
    if ([w, waist, muac, chest, height].every((v) => v === null)) { setErr('Enter at least one measurement.'); setMsg(null); return; }
    h.saveCheckin({ date: today, weightKg: w, waistCm: waist, muacCm: muac, chestCm: chest, heightCm: height, note: note.trim() || undefined });
    setErr(null); setMsg(todays ? 'Today’s check-in updated.' : 'Check-in saved.');
  };

  const openCamera = async (pose: string) => {
    const prev = latestForPose(h.photos, pose, today);
    setGhost(prev ? await loadPhotoData(prev.id) : null);
    setCapturePose(pose);
  };
  const poses = posesInUse(h.photos);
  const todaysPhotos = photosOn(h.photos, today);
  const dates = [...new Set(h.photos.map((x) => x.date))].sort().reverse().slice(0, 12);
  const series = weightSeries(h.checkins);
  const delta = (cur: number | null | undefined, prev: number | null | undefined) => (cur != null && prev != null ? `${cur - prev > 0 ? '+' : ''}${Math.round((cur - prev) * 10) / 10}` : '—');

  return (
    <View style={styles.gap}>
      {isCheckinDue(h.checkins, today) ? <InlineMessage tone="warning">Your weekly check-in is due — add today’s measurements and photos below.</InlineMessage> : null}
      <Collapsible title="Today’s measurements" subtitle={todays ? 'Saved today — you can edit' : 'Not saved yet'} defaultOpen>
        <View style={styles.grid}>
          <View style={styles.cell}><Label>WEIGHT</Label><NumberBox value={w} onChange={setW} suffix="kg" /></View>
          <View style={styles.cell}><Label>WAIST</Label><NumberBox value={waist} onChange={setWaist} suffix="cm" /></View>
          <View style={styles.cell}><Label>MUAC (upper arm)</Label><NumberBox value={muac} onChange={setMuac} suffix="cm" /></View>
          <View style={styles.cell}><Label>CHEST</Label><NumberBox value={chest} onChange={setChest} suffix="cm" /></View>
          <View style={styles.cell}><Label>HEIGHT</Label><NumberBox value={height} onChange={setHeight} suffix="cm" /></View>
        </View>
        <Field value={note} onChangeText={setNote} placeholder="Note (optional)" />
        {err ? <InlineMessage tone="error">{err}</InlineMessage> : null}
        {msg ? <InlineMessage tone="success">{msg}</InlineMessage> : null}
        <Button label={todays ? 'Update today’s check-in' : 'Save check-in'} onPress={save} />
      </Collapsible>

      <Collapsible title="Progress photos" subtitle="Front, back, sides, biceps… with outline & ghost of last time" defaultOpen>
        <Muted>Tap a pose to open the camera. The dashed outline helps you stand the same way every time; the ghost shows your previous photo of that pose. The self-timer takes the shot for you.</Muted>
        {poses.map((pose) => {
          const done = todaysPhotos.filter((x) => x.pose.toLowerCase() === pose.toLowerCase());
          return (
            <View key={pose} style={styles.poseRow}>
              <View style={styles.flex}><Text style={[styles.poseName, { color: p.textPrimary }]}>{pose}</Text><Text style={{ color: done.length ? p.success : p.textMuted, fontSize: 12, fontWeight: '700' }}>{done.length ? `${done.length} photo today ✓` : 'not taken today'}</Text></View>
              <Button label="Camera" icon={<Camera size={16} color={p.textPrimary} />} variant="secondary" onPress={() => { void openCamera(pose); }} style={styles.camBtn} />
            </View>
          );
        })}
        <View style={styles.poseRow}>
          <Field style={styles.flex} value={newPose} onChangeText={setNewPose} placeholder="Add your own pose (e.g. Calves)" autoCapitalize="words" />
          <Button label="Add" variant="secondary" disabled={!newPose.trim()} onPress={() => { const n = newPose.trim(); setNewPose(''); void openCamera(n); }} style={styles.camBtn} />
        </View>
        {todaysPhotos.length ? (
          <>
            <Label>TODAY</Label>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbs}>
              {todaysPhotos.map((ph) => (
                <View key={ph.id} style={styles.thumbBox}>
                  <PhotoThumb id={ph.id} />
                  <Text style={{ color: p.textSecondary, fontSize: 10, width: 84 }} numberOfLines={1}>{ph.pose}</Text>
                  <AnimatedPressable onPress={() => Alert.alert('Delete photo?', ph.pose, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { void h.deletePhoto(ph.id); } }])} accessibilityLabel="Delete photo" style={styles.del}><Trash2 size={14} color={p.danger} /></AnimatedPressable>
                </View>
              ))}
            </ScrollView>
          </>
        ) : null}
      </Collapsible>

      <Collapsible title="Weight trend" subtitle={series.length ? `${series[series.length - 1].value} kg latest` : 'No weight entries yet'}>
        <LineChart points={series.map((s) => ({ label: s.date.slice(5), value: s.value }))} unit="kg" />
        {todays && last ? (
          <StatGrid>
            <StatTile value={delta(todays.weightKg, last.weightKg)} label="Weight vs last (kg)" />
            <StatTile value={delta(todays.waistCm, last.waistCm)} label="Waist (cm)" />
            <StatTile value={delta(todays.muacCm, last.muacCm)} label="MUAC (cm)" />
            <StatTile value={delta(todays.chestCm, last.chestCm)} label="Chest (cm)" />
          </StatGrid>
        ) : null}
      </Collapsible>

      <Collapsible title="Photo timeline" subtitle={`${h.photos.length} photos`}>
        {dates.length === 0 ? <Muted>No photos yet.</Muted> : dates.map((d) => (
          <View key={d} style={styles.gap}>
            <Text style={{ color: p.textPrimary, fontWeight: '800' }}>{friendlyDate(d)}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbs}>
              {photosOn(h.photos, d).map((ph) => <View key={ph.id} style={styles.thumbBox}><PhotoThumb id={ph.id} width={72} height={96} /><Text style={{ color: p.textSecondary, fontSize: 10, width: 72 }} numberOfLines={1}>{ph.pose}</Text></View>)}
            </ScrollView>
          </View>
        ))}
      </Collapsible>

      <Collapsible title="All check-ins" subtitle={`${sorted.length} entries`}>
        {sorted.length === 0 ? <Muted>Nothing saved yet.</Muted> : [...sorted].reverse().map((c) => (
          <GlassCard key={c.id} padding={10} style={styles.entry}>
            <View style={styles.flex}>
              <Text style={{ color: p.textPrimary, fontWeight: '800' }}>{friendlyDate(c.date)}</Text>
              <Text style={{ color: p.textSecondary, fontSize: 12 }}>{[c.weightKg != null && `${c.weightKg} kg`, c.waistCm != null && `waist ${c.waistCm}`, c.muacCm != null && `MUAC ${c.muacCm}`, c.chestCm != null && `chest ${c.chestCm}`, c.heightCm != null && `${c.heightCm} cm tall`].filter(Boolean).join(' · ')}</Text>
            </View>
            <AnimatedPressable onPress={() => Alert.alert('Delete check-in?', friendlyDate(c.date), [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => h.deleteCheckin(c.id) }])} accessibilityLabel="Delete check-in" style={styles.del}><Trash2 size={16} color={p.danger} /></AnimatedPressable>
          </GlassCard>
        ))}
      </Collapsible>

      <PhotoCaptureModal
        visible={capturePose !== null}
        pose={capturePose ?? ''}
        previousBase64={ghost}
        onClose={() => setCapturePose(null)}
        onCaptured={async (b64) => { if (capturePose) await h.addPhoto(today, capturePose, b64); setCapturePose(null); }}
      />
    </View>
  );
};
const styles = StyleSheet.create({
  gap: { gap: 10 }, flex: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, cell: { flexBasis: '47%', flexGrow: 1 },
  poseRow: { flexDirection: 'row', alignItems: 'center', gap: 8 }, poseName: { fontSize: 15, fontWeight: '800' }, camBtn: { minHeight: 40, paddingHorizontal: 12 },
  thumbs: { gap: 8 }, thumbBox: { gap: 3 }, del: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
