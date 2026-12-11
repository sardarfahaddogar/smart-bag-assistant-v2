import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { useTheme } from '../context/AppContext';
import { RADII } from '../theme';
import { isValidHHMM, pad2, to12Hour, toHHMM } from '../logic/time';
import { AnimatedPressable } from './AnimatedPressable';
import { Button, Label } from './FormBits';
import { GlassModal } from './GlassModal';

const StepBtn: React.FC<{ label: string; onPress: () => void }> = ({ label, onPress }) => {
  const p = useTheme();
  return (
    <AnimatedPressable
      onPress={onPress}
      accessibilityLabel={`Adjust ${label}`}
      style={[styles.stepBtn, { backgroundColor: p.inputBackground, borderColor: p.border }]}
    >
      <Text style={[styles.stepText, { color: p.textPrimary }]}>{label}</Text>
    </AnimatedPressable>
  );
};

export const InlineTimePicker: React.FC<{ value: string; onChange: (hhmm: string) => void }> = ({ value, onChange }) => {
  const p = useTheme();
  const safe = isValidHHMM(value) ? value : '09:00';
  const [h, m] = safe.split(':').map(Number);
  const setH = (d: number) => onChange(toHHMM((h + d + 24) % 24, m));
  const setM = (d: number) => onChange(toHHMM(h, (m + d + 60) % 60));
  return (
    <View style={styles.picker}>
      <View style={styles.col}>
        <Text style={[styles.colLabel, { color: p.textMuted }]}>HOUR</Text>
        <Text style={[styles.big, { color: p.textPrimary }]}>{pad2(h)}</Text>
        <View style={styles.stepRow}>
          <StepBtn label="−1" onPress={() => setH(-1)} />
          <StepBtn label="+1" onPress={() => setH(1)} />
        </View>
      </View>
      <Text style={[styles.colon, { color: p.textMuted }]}>:</Text>
      <View style={styles.col}>
        <Text style={[styles.colLabel, { color: p.textMuted }]}>MINUTE</Text>
        <Text style={[styles.big, { color: p.textPrimary }]}>{pad2(m)}</Text>
        <View style={styles.stepRow}>
          <StepBtn label="−5" onPress={() => setM(-5)} />
          <StepBtn label="−1" onPress={() => setM(-1)} />
          <StepBtn label="+1" onPress={() => setM(1)} />
          <StepBtn label="+5" onPress={() => setM(5)} />
        </View>
      </View>
    </View>
  );
};

/** Tap the row to expand an inline picker — no nested Modal, so nothing can get stuck on top of another modal. */
export const TimeField: React.FC<{ label: string; value: string; onChange: (hhmm: string) => void }> = ({ label, value, onChange }) => {
  const p = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Label>{label}</Label>
      <AnimatedPressable
        onPress={() => setOpen((o) => !o)}
        accessibilityLabel={`${label}: ${to12Hour(value)}. Tap to change`}
        style={[styles.row, { backgroundColor: p.inputBackground, borderColor: open ? p.accent : p.border }]}
      >
        <Text style={[styles.rowValue, { color: p.textPrimary }]}>{to12Hour(value)}</Text>
        <Text style={[styles.rowSub, { color: p.textMuted }]}>{value}</Text>
        {open ? <ChevronUp size={18} color={p.icon} /> : <ChevronDown size={18} color={p.icon} />}
      </AnimatedPressable>
      {open ? (
        <View style={[styles.pickerBox, { backgroundColor: p.inputBackground, borderColor: p.border }]}>
          <InlineTimePicker value={value} onChange={onChange} />
        </View>
      ) : null}
    </View>
  );
};

/** For the Settings screen (a single, top-level modal — never opened from inside another modal). */
export const TimePickerModal: React.FC<{
  visible: boolean;
  title: string;
  value: string;
  onClose: () => void;
  onConfirm: (hhmm: string) => void;
}> = ({ visible, title, value, onClose, onConfirm }) => {
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    if (visible) setDraft(value);
  }, [visible, value]);
  return (
    <GlassModal
      visible={visible}
      onClose={onClose}
      title={title}
      subtitle={to12Hour(draft)}
      footer={
        <>
          <Button label="Cancel" variant="secondary" onPress={onClose} style={styles.flex} />
          <Button label="Save time" onPress={() => { onConfirm(draft); onClose(); }} style={styles.flex} />
        </>
      }
    >
      <InlineTimePicker value={draft} onChange={setDraft} />
    </GlassModal>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  picker: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 6 },
  col: { alignItems: 'center', gap: 8, flexShrink: 1 },
  colLabel: { fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  big: { fontSize: 44, fontWeight: '800', fontVariant: ['tabular-nums'] },
  colon: { fontSize: 36, fontWeight: '800', marginTop: 24 },
  stepRow: { flexDirection: 'row', gap: 6 },
  stepBtn: { minWidth: 46, height: 44, borderRadius: RADII.sm, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  stepText: { fontSize: 15, fontWeight: '800' },
  row: { minHeight: 48, borderWidth: 1, borderRadius: RADII.md, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowValue: { flex: 1, fontSize: 16, fontWeight: '700' },
  rowSub: { fontSize: 13, fontVariant: ['tabular-nums'] },
  pickerBox: { marginTop: 8, borderWidth: 1, borderRadius: RADII.md, padding: 10 },
});
