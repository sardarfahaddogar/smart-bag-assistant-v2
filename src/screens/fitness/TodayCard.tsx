import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../context/AppContext';
import { useHealth } from '../../context/HealthContext';
import { Button, InlineMessage } from '../../components/FormBits';
import { GlassCard } from '../../components/GlassCard';
import { NumberBox } from '../../components/NumberBox';
import { friendlyDate, todayKey } from '../../logic/dates';
import { clone, entryOn, planDayAt } from '../../logic/fitness';
import { PlanExercise } from '../../types';
import { to12Hour } from '../../logic/time';
import { Muted } from './parts';

/** Today's workout: Ready / Rest → log what you actually lifted → Done. */
export const TodayCard: React.FC<{ onOpenPlan: () => void }> = ({ onOpenPlan }) => {
  const p = useTheme();
  const h = useHealth();
  const today = todayKey();
  const entry = entryOn(h.gymLog, today);
  const day = planDayAt(h.fitness);
  const [perf, setPerf] = useState<PlanExercise[] | null>(null);
  const performed = useMemo(() => perf ?? clone(entry?.exercises ?? []), [perf, entry?.updatedAt, entry?.exercises]); // eslint-disable-line react-hooks/exhaustive-deps
  const setSet = (exId: string, setId: string, key: 'weight' | 'reps', v: number | null) =>
    setPerf(performed.map((e) => (e.id === exId ? { ...e, sets: e.sets.map((s) => (s.id === setId ? { ...s, [key]: v } : s)) } : e)));

  return (
    <GlassCard style={styles.gap}>
      <Text style={[styles.kicker, { color: p.textMuted }]}>TODAY · {friendlyDate(today).toUpperCase()}</Text>
      {!day && !entry ? (
        <>
          <Text style={[styles.title, { color: p.textPrimary }]}>No workout plan yet</Text>
          <Muted>Create Day 1, Day 2… with exercises, sets and weights.</Muted>
          <Button label="Create plan" onPress={onOpenPlan} />
        </>
      ) : !entry ? (
        <>
          <Text style={[styles.title, { color: p.textPrimary }]}>Next: {day?.title}</Text>
          <Muted>Gym at {to12Hour(h.fitness.settings.gymStart)}–{to12Hour(h.fitness.settings.gymEnd)} · {day?.exercises.length ?? 0} exercises</Muted>
          <View style={styles.row}>
            <Button label="Rest today" variant="secondary" onPress={() => h.gymRest(today)} style={styles.flex} />
            <Button label="Ready" onPress={() => h.gymReady(today)} style={styles.flex} />
          </View>
        </>
      ) : entry.status === 'ready' ? (
        <>
          <Text style={[styles.title, { color: p.textPrimary }]}>{entry.dayTitle} · in progress</Text>
          <Muted>Adjust the weights and reps you actually did, then tap Done. You’ll also get a reminder at {to12Hour(h.fitness.settings.gymEnd)}.</Muted>
          {performed.map((ex) => (
            <View key={ex.id} style={styles.gap}>
              <Text style={[styles.exName, { color: p.textPrimary }]}>{ex.name || 'Exercise'}</Text>
              {ex.sets.map((s, i) => (
                <View key={s.id} style={styles.row}>
                  <Text style={[styles.setNo, { color: p.textMuted }]}>{i + 1}</Text>
                  <NumberBox style={styles.flex} value={s.weight} suffix="kg" onChange={(n) => setSet(ex.id, s.id, 'weight', n)} />
                  <NumberBox style={styles.flex} value={s.reps} suffix="reps" onChange={(n) => setSet(ex.id, s.id, 'reps', n)} />
                </View>
              ))}
            </View>
          ))}
          <View style={styles.row}>
            <Button label="Rest / skipped" variant="secondary" onPress={() => { setPerf(null); h.gymRest(today); }} style={styles.flex} />
            <Button label="Done" onPress={() => { h.gymDone(today, performed); setPerf(null); }} style={styles.flex} />
          </View>
        </>
      ) : entry.status === 'done' ? (
        <>
          <InlineMessage tone="success">Done ✓ — {entry.dayTitle} is in your history.</InlineMessage>
          {day ? <Muted>Next up: {day.title}</Muted> : null}
          <Button label="Undo (mark as Ready again)" variant="secondary" onPress={() => h.gymReady(today)} />
        </>
      ) : (
        <>
          <InlineMessage tone="info">Rest day — no end-of-gym reminder today.</InlineMessage>
          {day ? <Button label={`Actually training — ready for ${day.title}`} variant="secondary" onPress={() => h.gymReady(today)} /> : null}
        </>
      )}
    </GlassCard>
  );
};
const styles = StyleSheet.create({
  gap: { gap: 10 }, flex: { flex: 1 }, row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2 }, title: { fontSize: 20, fontWeight: '800' },
  exName: { fontSize: 15, fontWeight: '800' }, setNo: { width: 22, textAlign: 'center', fontWeight: '800' },
});
