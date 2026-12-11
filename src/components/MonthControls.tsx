import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useTheme } from '../context/AppContext';
import { DateKey } from '../types';
import { monthGrid, monthLabel, shiftMonth } from '../logic/dates';
import { DayStatus } from '../logic/fitness';
import { AnimatedPressable } from './AnimatedPressable';

export const MonthPicker: React.FC<{ y: number; m0: number; onChange: (y: number, m0: number) => void }> = ({ y, m0, onChange }) => {
  const p = useTheme();
  const go = (d: number) => { const n = shiftMonth(y, m0, d); onChange(n.y, n.m0); };
  return (
    <View style={styles.row}>
      <AnimatedPressable onPress={() => go(-1)} accessibilityLabel="Previous month" style={[styles.arrow, { borderColor: p.border, backgroundColor: p.inputBackground }]}><ChevronLeft size={20} color={p.icon} /></AnimatedPressable>
      <Text style={[styles.label, { color: p.textPrimary }]}>{monthLabel(y, m0)}</Text>
      <AnimatedPressable onPress={() => go(1)} accessibilityLabel="Next month" style={[styles.arrow, { borderColor: p.border, backgroundColor: p.inputBackground }]}><ChevronRight size={20} color={p.icon} /></AnimatedPressable>
    </View>
  );
};

export const STATUS_COLOR = (p: ReturnType<typeof useTheme>): Record<DayStatus, string> => ({
  done: p.success, rest: p.accent, missed: p.danger, ready: p.warning, pending: p.textMuted, upcoming: 'transparent', none: 'transparent',
});

interface CalProps { y: number; m0: number; statusFor: (d: DateKey) => DayStatus; selected: DateKey | null; today: DateKey; onSelect: (d: DateKey) => void }
export const MonthCalendar: React.FC<CalProps> = ({ y, m0, statusFor, selected, today, onSelect }) => {
  const p = useTheme();
  const colors = STATUS_COLOR(p);
  return (
    <View style={styles.cal}>
      <View style={styles.week}>{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <Text key={i} style={[styles.dow, { color: p.textMuted }]}>{d}</Text>)}</View>
      {monthGrid(y, m0).map((w, i) => (
        <View key={i} style={styles.week}>
          {w.map((k, j) => {
            if (!k) return <View key={j} style={styles.cell} />;
            const st = statusFor(k);
            const filled = st === 'done' || st === 'rest' || st === 'missed' || st === 'ready';
            return (
              <AnimatedPressable key={j} onPress={() => onSelect(k)} haptic={false} accessibilityLabel={`${k}, ${st}`} style={styles.cell}>
                <View style={[styles.dot, filled && { backgroundColor: colors[st] }, k === today && { borderColor: p.accent, borderWidth: 2 }, k === selected && { borderColor: p.textPrimary, borderWidth: 2 }]}>
                  <Text style={[styles.dayNum, { color: filled ? '#FFFFFF' : p.textPrimary }]}>{+k.slice(8)}</Text>
                </View>
              </AnimatedPressable>
            );
          })}
        </View>
      ))}
      <View style={styles.legend}>
        {([['done', 'Trained'], ['rest', 'Rest'], ['missed', 'Missed']] as const).map(([k, l]) => (
          <View key={k} style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: colors[k] }]} /><Text style={[styles.legendText, { color: p.textSecondary }]}>{l}</Text></View>
        ))}
      </View>
    </View>
  );
};
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { width: 42, height: 42, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 17, fontWeight: '800' },
  cal: { gap: 4 },
  week: { flexDirection: 'row' },
  dow: { flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '800' },
  cell: { flex: 1, aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  dot: { width: '86%', aspectRatio: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  dayNum: { fontSize: 13, fontWeight: '700' },
  legend: { flexDirection: 'row', gap: 16, justifyContent: 'center', marginTop: 6 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { fontSize: 12, fontWeight: '700' },
});
