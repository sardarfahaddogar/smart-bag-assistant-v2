import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Check, Trash2 } from 'lucide-react-native';
import { useTheme } from '../context/AppContext';
import { DAY_SHORT, DAYS_OF_WEEK, Lecture } from '../types';
import { draftProblems, draftsToLectures, LectureInput, refreshDuplicates, ScanDraft } from '../logic/timetable';
import { RADII } from '../theme';
import { AnimatedPressable } from './AnimatedPressable';
import { Button, ChipRow, Field, InlineMessage } from './FormBits';
import { GlassModal } from './GlassModal';

interface Props {
  visible: boolean;
  drafts: ScanDraft[];
  existing: Lecture[];
  onChange: (next: ScanDraft[]) => void;
  onClose: () => void;
  onSave: (lectures: LectureInput[]) => void;
}

const DAY_OPTIONS = DAYS_OF_WEEK.map((d) => ({ value: d, label: DAY_SHORT[d] }));

export const ScanPreviewModal: React.FC<Props> = ({ visible, drafts, existing, onChange, onClose, onSave }) => {
  const p = useTheme();
  const update = (id: string, patch: Partial<ScanDraft>) =>
    onChange(refreshDuplicates(drafts.map((d) => (d.id === id ? { ...d, ...patch } : d)), existing));
  const remove = (id: string) => onChange(refreshDuplicates(drafts.filter((d) => d.id !== id), existing));

  const { lectures, blocked } = useMemo(() => draftsToLectures(drafts), [drafts]);
  const dupCount = drafts.filter((d) => d.duplicate).length;

  return (
    <GlassModal
      visible={visible}
      onClose={onClose}
      title="Review scanned timetable"
      subtitle="Check every class, fix anything the scan got wrong, untick or delete what you don’t want."
      dismissOnBackdrop={false}
      footer={
        <>
          <Button label="Discard" variant="secondary" onPress={onClose} style={styles.flex} />
          <Button
            label={lectures.length ? `Save ${lectures.length} class${lectures.length === 1 ? '' : 'es'}` : 'Nothing to save'}
            disabled={lectures.length === 0 || blocked > 0}
            onPress={() => onSave(lectures)}
            style={styles.flex}
          />
        </>
      }
    >
      {blocked > 0 ? <InlineMessage tone="warning">{blocked} selected class{blocked === 1 ? ' needs' : 'es need'} a fix (highlighted in red) before you can save.</InlineMessage> : null}
      {dupCount > 0 ? <InlineMessage tone="info">{dupCount} class{dupCount === 1 ? ' is' : 'es are'} already in your timetable and will not be added again.</InlineMessage> : null}
      {drafts.length === 0 ? <InlineMessage tone="info">No classes left in this list.</InlineMessage> : null}

      {drafts.map((d) => {
        const problems = draftProblems(d);
        const bad = d.selected && !d.duplicate && problems.length > 0;
        return (
          <View key={d.id} style={[styles.card, { backgroundColor: p.surfaceElevated, borderColor: bad ? p.danger : p.border, opacity: d.duplicate ? 0.6 : 1 }]}>
            <View style={styles.topRow}>
              <AnimatedPressable
                disabled={d.duplicate}
                onPress={() => update(d.id, { selected: !d.selected })}
                accessibilityLabel={d.selected ? 'Exclude this class' : 'Include this class'}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: d.selected && !d.duplicate, disabled: d.duplicate }}
                style={[styles.check, { borderColor: p.accent, backgroundColor: d.selected && !d.duplicate ? p.accent : 'transparent' }]}
              >
                {d.selected && !d.duplicate ? <Check size={16} color={p.accentText} /> : null}
              </AnimatedPressable>
              <Field style={styles.flex} value={d.subject} onChangeText={(t) => update(d.id, { subject: t })} placeholder="Subject" error={bad && !d.subject.trim()} />
              <AnimatedPressable onPress={() => remove(d.id)} accessibilityLabel={`Remove ${d.subject || 'class'}`} style={[styles.trash, { borderColor: p.border }]}>
                <Trash2 size={18} color={p.danger} />
              </AnimatedPressable>
            </View>
            <ChipRow options={DAY_OPTIONS} value={d.day} onChange={(day) => update(d.id, { day })} />
            <View style={styles.timeRow}>
              <Field style={styles.flex} label="START" value={d.startText} onChangeText={(t) => update(d.id, { startText: t })} placeholder="09:00 or 9 AM" autoCapitalize="characters" error={bad && !!problems.find((x) => x.startsWith('Start'))} />
              <Field style={styles.flex} label="END" value={d.endText} onChangeText={(t) => update(d.id, { endText: t })} placeholder="10:30 or 10:30 AM" autoCapitalize="characters" error={bad && !!problems.find((x) => x.startsWith('End'))} />
            </View>
            {d.duplicate ? <Text style={[styles.note, { color: p.textMuted }]}>Already in your timetable</Text> : null}
            {bad ? <Text style={[styles.note, { color: p.danger }]}>{problems.join(' · ')}</Text> : null}
          </View>
        );
      })}
    </GlassModal>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { borderWidth: 1, borderRadius: RADII.lg, padding: 12, gap: 10 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  check: { width: 30, height: 30, borderRadius: 9, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  trash: { width: 40, height: 40, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  timeRow: { flexDirection: 'row', gap: 10 },
  note: { fontSize: 12, fontWeight: '700' },
});
