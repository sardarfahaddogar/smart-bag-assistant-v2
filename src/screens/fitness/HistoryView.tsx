import React, { useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../context/AppContext';
import { useHealth } from '../../context/HealthContext';
import { Button, ChipRow, Label } from '../../components/FormBits';
import { GlassCard } from '../../components/GlassCard';
import { MonthCalendar, MonthPicker } from '../../components/MonthControls';
import { StatGrid, StatTile } from '../../components/StatTile';
import { DateKey } from '../../types';
import { friendlyDate, todayKey } from '../../logic/dates';
import { entryOn, fitnessMonthSummary, gymStatusFor } from '../../logic/fitness';
import { Muted } from './parts';

export const HistoryView: React.FC = () => {
  const p = useTheme();
  const h = useHealth();
  const today = todayKey();
  const now = new Date();
  const [y, setY] = useState(now.getFullYear());
  const [m0, setM0] = useState(now.getMonth());
  const [sel, setSel] = useState<DateKey | null>(today);
  const [dayId, setDayId] = useState<string | null>(null);
  const statusFor = (d: DateKey) => gymStatusFor(d, today, h.gymLog, h.fitness.planStartDate);
  const sum = useMemo(() => fitnessMonthSummary(h.gymLog, h.manualPRs, y, m0, today, h.fitness.planStartDate), [h.gymLog, h.manualPRs, y, m0, today, h.fitness.planStartDate]);
  const entry = sel ? entryOn(h.gymLog, sel) : undefined;
  const st = sel ? statusFor(sel) : 'none';
  const canEdit = !!sel && sel <= today;
  const label = st === 'done' ? 'Trained' : st === 'rest' ? 'Rest day' : st === 'missed' ? 'Missed' : st === 'ready' ? 'Marked ready' : st === 'pending' ? 'Not answered yet' : st === 'upcoming' ? 'Upcoming' : 'Before tracking started';

  return (
    <View style={styles.gap}>
      <MonthPicker y={y} m0={m0} onChange={(ny, nm) => { setY(ny); setM0(nm); setSel(null); }} />
      <GlassCard><MonthCalendar y={y} m0={m0} statusFor={statusFor} selected={sel} today={today} onSelect={(d) => { setSel(d); setDayId(null); }} /></GlassCard>
      <StatGrid>
        <StatTile value={sum.done} label="Trained" tone="good" />
        <StatTile value={sum.rest} label="Rest" />
        <StatTile value={sum.missed} label="Missed" tone={sum.missed ? 'bad' : 'default'} />
        <StatTile value={sum.attendancePct === null ? '—' : `${sum.attendancePct}%`} label="Attendance" />
      </StatGrid>
      {sel ? (
        <GlassCard style={styles.gap}>
          <Text style={[styles.title, { color: p.textPrimary }]}>{friendlyDate(sel)}</Text>
          <Text style={{ color: p.textSecondary, fontWeight: '700' }}>{label}{entry && entry.status === 'done' ? ` · ${entry.dayTitle}` : ''}</Text>
          {entry?.status === 'done' ? (
            entry.exercises.length ? entry.exercises.map((ex) => (
              <View key={ex.id} style={styles.ex}>
                <Text style={[styles.exName, { color: p.textPrimary }]}>{ex.name || 'Exercise'}</Text>
                <Text style={{ color: p.textSecondary, fontSize: 13 }}>{ex.sets.map((s) => `${s.weight ?? '–'}kg × ${s.reps ?? '–'}`).join('   ·   ') || 'no sets'}</Text>
                {ex.note ? <Muted>{ex.note}</Muted> : null}
              </View>
            )) : <Muted>No exercises were recorded.</Muted>
          ) : null}
          {canEdit ? (
            <View style={styles.gap}>
              <Label>CORRECT THIS DAY</Label>
              <View style={styles.row}>
                <Button label="Mark rest" variant="secondary" onPress={() => h.gymSetPast(sel, 'rest')} style={styles.flex} />
                {entry ? <Button label="Clear" variant="secondary" onPress={() => Alert.alert('Clear this day?', 'Removes the record for this date.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Clear', style: 'destructive', onPress: () => h.gymClear(sel) }])} style={styles.flex} /> : null}
              </View>
              {h.fitness.plan.length ? (
                <>
                  <ChipRow options={h.fitness.plan.map((d, i) => ({ value: d.id, label: `D${i + 1} ${d.title}` }))} value={dayId} onChange={setDayId} />
                  <Button label="Mark trained with selected day" disabled={!dayId} onPress={() => { if (dayId) h.gymSetPast(sel, 'done', dayId); }} />
                </>
              ) : null}
            </View>
          ) : null}
        </GlassCard>
      ) : null}
    </View>
  );
};
const styles = StyleSheet.create({
  gap: { gap: 12 }, flex: { flex: 1 }, row: { flexDirection: 'row', gap: 8 }, title: { fontSize: 18, fontWeight: '800' },
  ex: { gap: 2, paddingTop: 4 }, exName: { fontSize: 15, fontWeight: '800' },
});
