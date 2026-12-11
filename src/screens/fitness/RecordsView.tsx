import React, { useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { Plus } from 'lucide-react-native';
import { useTheme } from '../../context/AppContext';
import { useHealth } from '../../context/HealthContext';
import { Button, Field, InlineMessage, Label } from '../../components/FormBits';
import { Collapsible } from '../../components/Collapsible';
import { GlassModal } from '../../components/GlassModal';
import { LineChart } from '../../components/LineChart';
import { NumberBox } from '../../components/NumberBox';
import { friendlyDate, isDateKey, todayKey } from '../../logic/dates';
import { computePRs, exerciseHistory, exKey } from '../../logic/fitness';
import { Muted } from './parts';

export const RecordsView: React.FC = () => {
  const p = useTheme();
  const h = useHealth();
  const prs = useMemo(() => computePRs(h.gymLog, h.manualPRs), [h.gymLog, h.manualPRs]);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [w, setW] = useState<number | null>(null);
  const [r, setR] = useState<number | null>(null);
  const [date, setDate] = useState(todayKey());
  const [err, setErr] = useState<string | null>(null);
  const save = () => {
    if (!name.trim()) return setErr('Enter the exercise name.');
    if (!w || w <= 0 || !r || r <= 0) return setErr('Enter weight and reps (both above 0).');
    if (!isDateKey(date)) return setErr('Date must look like 2026-12-31.');
    h.addManualPR({ exercise: name.trim(), weight: w, reps: r, date });
    setOpen(false); setName(''); setW(null); setR(null); setErr(null);
  };
  return (
    <View style={styles.gap}>
      <Muted>Records are picked up automatically from sessions you mark Done (heaviest set per exercise). You can also add a record by hand.</Muted>
      {prs.length === 0 ? <InlineMessage tone="info">No records yet — finish a session with weights filled in, or add one manually.</InlineMessage> : null}
      {prs.map((pr) => {
        const hist = exerciseHistory(h.gymLog, pr.exercise);
        const manual = h.manualPRs.filter((m) => exKey(m.exercise) === exKey(pr.exercise));
        return (
          <Collapsible key={exKey(pr.exercise)} title={pr.exercise} subtitle={`${pr.weight} kg × ${pr.reps} · est. 1RM ${pr.e1rm} kg`} badge={`${pr.weight} kg`}>
            <Muted>Best set on {friendlyDate(pr.date)} ({pr.source === 'manual' ? 'added by hand' : 'from your sessions'}).</Muted>
            {hist.length > 1 ? <LineChart points={hist.map((x) => ({ label: x.date.slice(5), value: x.weight }))} unit="kg" /> : null}
            {hist.slice(-6).reverse().map((x) => <Text key={x.date} style={{ color: p.textSecondary, fontSize: 13 }}>{friendlyDate(x.date)} — {x.weight} kg × {x.reps} (volume {Math.round(x.volume)} kg)</Text>)}
            {manual.map((m) => (
              <View key={m.id} style={styles.row}>
                <Text style={[styles.flex, { color: p.textPrimary, fontSize: 13 }]}>Manual: {m.weight} kg × {m.reps} · {friendlyDate(m.date)}</Text>
                <Button label="Delete" variant="danger" onPress={() => Alert.alert('Delete record?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => h.deleteManualPR(m.id) }])} style={styles.small} />
              </View>
            ))}
          </Collapsible>
        );
      })}
      <Button label="Add a record" icon={<Plus size={18} color={p.accentText} />} onPress={() => setOpen(true)} />
      <GlassModal visible={open} onClose={() => setOpen(false)} title="Add personal record" footer={<><Button label="Cancel" variant="secondary" onPress={() => setOpen(false)} style={styles.flex} /><Button label="Save" onPress={save} style={styles.flex} /></>}>
        <Field label="EXERCISE" value={name} onChangeText={setName} placeholder="Bench press" autoCapitalize="words" />
        <View style={styles.row}><View style={styles.flex}><Label>WEIGHT</Label><NumberBox value={w} onChange={setW} suffix="kg" /></View><View style={styles.flex}><Label>REPS</Label><NumberBox value={r} onChange={setR} suffix="reps" /></View></View>
        <Field label="DATE (YYYY-MM-DD)" value={date} onChangeText={setDate} keyboardType="numbers-and-punctuation" maxLength={10} />
        {err ? <InlineMessage tone="error">{err}</InlineMessage> : null}
      </GlassModal>
    </View>
  );
};
const styles = StyleSheet.create({ gap: { gap: 12 }, flex: { flex: 1 }, row: { flexDirection: 'row', alignItems: 'center', gap: 10 }, small: { minHeight: 36, paddingHorizontal: 10 } });
