import React from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { useTheme } from '../../context/AppContext';
import { useHealth } from '../../context/HealthContext';
import { ChipRow, InlineMessage, Label } from '../../components/FormBits';
import { GlassCard } from '../../components/GlassCard';
import { TimeField } from '../../components/TimeControls';
import { DAY_SHORT, DAYS_OF_WEEK } from '../../types';
import { timeToMinutes } from '../../logic/time';
import { Muted } from './parts';

const LEAD = [0, 5, 10, 15, 20, 30, 45, 60].map((n) => ({ value: String(n), label: n === 0 ? 'At start' : `${n} min` }));
const REPORT = [{ value: '0', label: 'Last day' }, { value: '28', label: '28th' }, { value: '25', label: '25th' }, { value: '20', label: '20th' }, { value: '15', label: '15th' }];

export const GymSettingsView: React.FC = () => {
  const p = useTheme();
  const { fitness, updateFitnessSettings } = useHealth();
  const s = fitness.settings;
  const sw = { trackColor: { false: p.borderStrong, true: p.accent }, thumbColor: '#FFFFFF', ios_backgroundColor: p.borderStrong } as const;
  const overnight = timeToMinutes(s.gymEnd) <= timeToMinutes(s.gymStart);
  return (
    <View style={styles.gap}>
      <InlineMessage tone="info">Changing your gym time only affects upcoming days — your history is never rewritten.</InlineMessage>
      <GlassCard style={styles.gap}>
        <View style={styles.row}><View style={styles.flex}><Text style={[styles.title, { color: p.textPrimary }]}>Gym alerts</Text><Muted>“Gym time” reminder before you start, and a “Done or Rest?” question at the end (only if you answered Ready).</Muted></View><Switch {...sw} value={s.enabled} onValueChange={(v) => updateFitnessSettings({ enabled: v })} accessibilityLabel="Gym alerts" /></View>
        <TimeField label="GYM STARTS" value={s.gymStart} onChange={(t) => updateFitnessSettings({ gymStart: t })} />
        <TimeField label="GYM ENDS" value={s.gymEnd} onChange={(t) => updateFitnessSettings({ gymEnd: t })} />
        {overnight ? <InlineMessage tone="warning">End time is not after start time — it will be treated as after midnight.</InlineMessage> : null}
        <Label>REMIND ME BEFORE START</Label>
        <ChipRow options={LEAD} value={String(s.notifyLeadMinutes)} onChange={(v) => updateFitnessSettings({ notifyLeadMinutes: Number(v) })} />
      </GlassCard>
      <GlassCard style={styles.gap}>
        <View style={styles.row}><View style={styles.flex}><Text style={[styles.title, { color: p.textPrimary }]}>Weekly check-in</Text><Muted>Weight, waist, MUAC, chest, height and progress photos.</Muted></View><Switch {...sw} value={s.checkinEnabled} onValueChange={(v) => updateFitnessSettings({ checkinEnabled: v })} accessibilityLabel="Weekly check-in" /></View>
        <Label>DAY</Label>
        <ChipRow options={DAYS_OF_WEEK.map((d) => ({ value: d, label: DAY_SHORT[d] }))} value={s.checkinWeekday} onChange={(d) => updateFitnessSettings({ checkinWeekday: d })} />
        <TimeField label="TIME" value={s.checkinTime} onChange={(t) => updateFitnessSettings({ checkinTime: t })} />
      </GlassCard>
      <GlassCard style={styles.gap}>
        <View style={styles.row}><View style={styles.flex}><Text style={[styles.title, { color: p.textPrimary }]}>Monthly report alert</Text><Muted>Fires at 8 PM on the chosen day and opens your report.</Muted></View><Switch {...sw} value={s.reportEnabled} onValueChange={(v) => updateFitnessSettings({ reportEnabled: v })} accessibilityLabel="Monthly report alert" /></View>
        <ChipRow options={REPORT} value={String(s.reportDay)} onChange={(v) => updateFitnessSettings({ reportDay: Number(v) })} />
      </GlassCard>
    </View>
  );
};
const styles = StyleSheet.create({ gap: { gap: 12 }, flex: { flex: 1 }, row: { flexDirection: 'row', alignItems: 'center', gap: 12 }, title: { fontSize: 16, fontWeight: '800' } });
