import React, { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Camera, Image as ImageIcon, Plus } from 'lucide-react-native';
import { useApp, useTheme } from '../context/AppContext';
import { useNav } from '../context/NavContext';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { Button, InlineMessage } from '../components/FormBits';
import { GlassCard } from '../components/GlassCard';
import { LectureEditModal } from '../components/LectureEditModal';
import { ScanPreviewModal } from '../components/ScanPreviewModal';
import { ScreenHeader } from '../components/ScreenHeader';
import { SwipeToDeleteRow } from '../components/SwipeToDeleteRow';
import { TAB_BAR_SPACE } from '../components/FloatingTabBar';
import { DAY_SHORT, DAYS_OF_WEEK, DayOfWeek, Lecture } from '../types';
import { dayFromDate } from '../logic/days';
import { ImageError, PreparedImage } from '../logic/image';
import { buildDrafts, LectureInput, ScanDraft } from '../logic/timetable';
import { timeToMinutes, to12Hour } from '../logic/time';
import { RADII } from '../theme';
import { GeminiError, parseTimetableImage } from '../services/gemini';
import { pickTimetableImage } from '../services/imageInput';
import { openOsSettings } from '../services/notifications';

type Phase = 'idle' | 'picking' | 'analyzing';
interface ScanError {
  message: string;
  canRetry: boolean;
  goKeySettings?: boolean;
  goOsSettings?: boolean;
}

function toScanError(e: unknown): ScanError {
  if (e instanceof GeminiError) {
    return {
      message: e.message,
      canRetry: e.retryable,
      goKeySettings: e.kind === 'no_key' || e.kind === 'auth' || e.kind === 'model',
    };
  }
  if (e instanceof ImageError) return { message: e.message, canRetry: false };
  return { message: 'Something went wrong while reading the picture. Please try again.', canRetry: false };
}

export const CollegeScreen: React.FC = () => {
  const p = useTheme();
  const insets = useSafeAreaInsets();
  const { openPage } = useNav();
  const { lectures, settings, keyStatus, addLecture, addLectures, updateLecture, deleteLecture } = useApp();

  const today = dayFromDate(new Date());
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>(today);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<Lecture | null>(null);

  const [phase, setPhase] = useState<Phase>('idle');
  const [scanError, setScanError] = useState<ScanError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<ScanDraft[]>([]);
  const [previewOpen, setPreviewOpen] = useState(false);
  const imageRef = useRef<PreparedImage | null>(null);
  const tokenRef = useRef(0);
  const lecturesRef = useRef(lectures);
  lecturesRef.current = lectures;

  const counts = useMemo(() => {
    const c: Record<DayOfWeek, number> = { Monday: 0, Tuesday: 0, Wednesday: 0, Thursday: 0, Friday: 0, Saturday: 0, Sunday: 0 };
    for (const l of lectures) c[l.day] += 1;
    return c;
  }, [lectures]);

  const dayLectures = useMemo(
    () => lectures.filter((l) => l.day === selectedDay).sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime)),
    [lectures, selectedDay]
  );

  const analyze = async (image: PreparedImage, token: number) => {
    setPhase('analyzing');
    setScanError(null);
    try {
      const rows = await parseTimetableImage(image, settings.geminiModel);
      if (token !== tokenRef.current) return;
      const d = buildDrafts(rows, lecturesRef.current);
      if (d.length === 0) {
        setScanError({ message: 'No classes were found in that picture. Try a clearer, straight-on photo of the whole timetable.', canRetry: true });
        return;
      }
      setDrafts(d);
      setPreviewOpen(true);
    } catch (e) {
      if (token !== tokenRef.current) return;
      setScanError(toScanError(e));
    } finally {
      if (token === tokenRef.current) setPhase('idle');
    }
  };

  const startScan = async (source: 'camera' | 'library') => {
    setNotice(null);
    if (keyStatus === 'none') {
      setScanError({ message: 'Add your Gemini API key first (Settings → Gemini). It is stored securely on this device.', canRetry: false, goKeySettings: true });
      return;
    }
    const token = ++tokenRef.current;
    setScanError(null);
    setPhase('picking');
    try {
      const res = await pickTimetableImage(source);
      if (token !== tokenRef.current) return;
      if (res.status === 'cancelled') {
        setPhase('idle');
        return;
      }
      if (res.status === 'denied') {
        setScanError({
          message: `${source === 'camera' ? 'Camera' : 'Photo'} access is turned off for this app. Enable it in the iPhone Settings app.`,
          canRetry: false,
          goOsSettings: !res.canAskAgain,
        });
        setPhase('idle');
        return;
      }
      imageRef.current = res.image;
      await analyze(res.image, token);
    } catch (e) {
      if (token !== tokenRef.current) return;
      setScanError(toScanError(e));
      setPhase('idle');
    }
  };

  const retry = () => {
    if (!imageRef.current) return;
    const token = ++tokenRef.current;
    void analyze(imageRef.current, token);
  };

  const cancelScan = () => {
    tokenRef.current += 1;
    setPhase('idle');
  };

  const saveScan = (items: LectureInput[]) => {
    const added = addLectures(items);
    setPreviewOpen(false);
    setDrafts([]);
    imageRef.current = null;
    setNotice(added === 0 ? 'Nothing new was added — those classes were already saved.' : `Added ${added} class${added === 1 ? '' : 'es'} to your timetable.`);
    if (added > 0) setSelectedDay(items[0].day);
  };

  const openEditor = (l: Lecture | null) => {
    setEditing(l);
    setEditorOpen(true);
  };

  const busy = phase !== 'idle';

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: TAB_BAR_SPACE + insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        <ScreenHeader menu title="College" subtitle={`${lectures.length} saved class${lectures.length === 1 ? '' : 'es'} · today is ${today}`} />

        <GlassCard style={styles.gap}>
          <Text style={[styles.cardTitle, { color: p.textPrimary }]}>Scan your timetable</Text>
          <Text style={[styles.cardText, { color: p.textSecondary }]}>
            Take or choose a photo. You can review and correct every class before it is saved.
          </Text>
          <View style={styles.row}>
            <Button label="Photo library" variant="secondary" disabled={busy} icon={<ImageIcon size={18} color={p.icon} />} onPress={() => startScan('library')} style={styles.flex} />
            <Button label="Camera" variant="secondary" disabled={busy} icon={<Camera size={18} color={p.icon} />} onPress={() => startScan('camera')} style={styles.flex} />
          </View>
          {busy ? (
            <View style={[styles.progress, { backgroundColor: p.accentSoft, borderColor: p.border }]}>
              <ActivityIndicator color={p.accent} />
              <Text style={[styles.progressText, { color: p.textPrimary }]}>{phase === 'picking' ? 'Opening picker…' : 'Reading your timetable…'}</Text>
              <Button label="Cancel" variant="secondary" onPress={cancelScan} style={styles.cancelBtn} />
            </View>
          ) : null}
          {scanError ? (
            <View style={styles.gap}>
              <InlineMessage tone="error">{scanError.message}</InlineMessage>
              <View style={styles.row}>
                {scanError.canRetry && imageRef.current ? <Button label="Retry" onPress={retry} style={styles.flex} /> : null}
                {scanError.goKeySettings ? <Button label="Open Gemini settings" onPress={() => { setScanError(null); openPage('settings'); }} style={styles.flex} /> : null}
                {scanError.goOsSettings ? <Button label="Open iPhone settings" onPress={() => { void openOsSettings(); }} style={styles.flex} /> : null}
                <Button label="Dismiss" variant="secondary" onPress={() => setScanError(null)} style={styles.flex} />
              </View>
            </View>
          ) : null}
          {notice ? <InlineMessage tone="success">{notice}</InlineMessage> : null}
        </GlassCard>

        <View style={styles.dayRow}>
          {DAYS_OF_WEEK.map((d) => {
            const active = d === selectedDay;
            return (
              <AnimatedPressable
                key={d}
                onPress={() => setSelectedDay(d)}
                accessibilityLabel={`${d}, ${counts[d]} classes`}
                accessibilityState={{ selected: active }}
                style={[styles.dayPill, { backgroundColor: active ? p.accent : p.surface, borderColor: active ? p.accent : p.border }]}
              >
                <Text style={[styles.dayText, { color: active ? p.accentText : p.textPrimary }]}>{DAY_SHORT[d]}</Text>
                <Text style={[styles.dayCount, { color: active ? p.accentText : d === today ? p.accent : p.textMuted }]}>{counts[d] > 0 ? counts[d] : d === today ? '•' : ' '}</Text>
              </AnimatedPressable>
            );
          })}
        </View>

        <Text style={[styles.sectionTitle, { color: p.textPrimary }]}>{selectedDay}{selectedDay === today ? ' · Today' : ''}</Text>

        {dayLectures.length === 0 ? (
          <GlassCard>
            <Text style={[styles.empty, { color: p.textSecondary }]}>No classes on {selectedDay}. Add one below or scan your timetable.</Text>
          </GlassCard>
        ) : (
          dayLectures.map((l) => (
            <SwipeToDeleteRow key={l.id} itemName={l.subject} onDelete={() => deleteLecture(l.id)}>
              <AnimatedPressable onPress={() => openEditor(l)} haptic={false} accessibilityLabel={`${l.subject}, ${to12Hour(l.startTime)} to ${to12Hour(l.endTime)}. Tap to edit`}>
                <GlassCard style={styles.lectureCard} padding={14}>
                  <View style={[styles.timeBox, { backgroundColor: p.accentSoft }]}>
                    <Text style={[styles.timeMain, { color: p.accent }]} numberOfLines={1} adjustsFontSizeToFit>{to12Hour(l.startTime)}</Text>
                    <Text style={[styles.timeSub, { color: p.textMuted }]} numberOfLines={1} adjustsFontSizeToFit>{to12Hour(l.endTime)}</Text>
                  </View>
                  <View style={styles.flex}>
                    <Text style={[styles.subject, { color: p.textPrimary }]} numberOfLines={2}>{l.subject}</Text>
                    {l.room || l.instructor ? (
                      <Text style={[styles.meta, { color: p.textSecondary }]} numberOfLines={1}>{[l.room, l.instructor].filter(Boolean).join(' · ')}</Text>
                    ) : null}
                  </View>
                </GlassCard>
              </AnimatedPressable>
            </SwipeToDeleteRow>
          ))
        )}

        <Button label="Add class" icon={<Plus size={18} color={p.accentText} />} onPress={() => openEditor(null)} />
      </ScrollView>

      <LectureEditModal
        visible={editorOpen}
        onClose={() => setEditorOpen(false)}
        lecture={editing}
        defaultDay={selectedDay}
        onSave={(input, id) => (id ? updateLecture({ ...input, id }) : addLecture(input))}
      />
      <ScanPreviewModal
        visible={previewOpen}
        drafts={drafts}
        existing={lectures}
        onChange={setDrafts}
        onClose={() => { setPreviewOpen(false); setDrafts([]); }}
        onSave={saveScan}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 18, gap: 14 },
  flex: { flex: 1 },
  gap: { gap: 12 },
  row: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  cardTitle: { fontSize: 18, fontWeight: '800' },
  cardText: { fontSize: 14, lineHeight: 20 },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: RADII.md, borderWidth: 1 },
  progressText: { flex: 1, fontSize: 14, fontWeight: '700' },
  cancelBtn: { minHeight: 40, paddingHorizontal: 12 },
  dayRow: { flexDirection: 'row', gap: 6 },
  dayPill: { flex: 1, minHeight: 56, borderRadius: RADII.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  dayText: { fontSize: 13, fontWeight: '800' },
  dayCount: { fontSize: 12, fontWeight: '800' },
  sectionTitle: { fontSize: 20, fontWeight: '800', marginTop: 4 },
  empty: { fontSize: 15, lineHeight: 22 },
  lectureCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  timeBox: { width: 96, borderRadius: RADII.md, paddingVertical: 8, paddingHorizontal: 6, alignItems: 'center', gap: 2 },
  timeMain: { fontSize: 14, fontWeight: '800' },
  timeSub: { fontSize: 12, fontWeight: '700' },
  subject: { fontSize: 17, fontWeight: '800' },
  meta: { fontSize: 13, marginTop: 3 },
});
