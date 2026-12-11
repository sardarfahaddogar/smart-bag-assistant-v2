import React, { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react-native';
import { useTheme } from '../../context/AppContext';
import { useHealth } from '../../context/HealthContext';
import { AnimatedPressable } from '../../components/AnimatedPressable';
import { Button, Field, InlineMessage, Label } from '../../components/FormBits';
import { GlassCard } from '../../components/GlassCard';
import { NumberBox } from '../../components/NumberBox';
import { PlanDay, PlanExercise, SetPlan } from '../../types';
import { planIndex } from '../../logic/fitness';
import { makeId } from '../../logic/validate';
import { RADII } from '../../theme';
import { Muted } from './parts';

const newSet = (from?: SetPlan): SetPlan => ({ id: makeId(), weight: from?.weight ?? null, reps: from?.reps ?? null });
const newExercise = (): PlanExercise => ({ id: makeId(), name: '', sets: [newSet()] });

export const PlanView: React.FC = () => {
  const p = useTheme();
  const { fitness, setPlan } = useHealth();
  const [openId, setOpenId] = useState<string | null>(null);
  const plan = fitness.plan;
  const open = plan.find((d) => d.id === openId) ?? null;
  const patchDay = (id: string, f: (d: PlanDay) => PlanDay) => setPlan(plan.map((d) => (d.id === id ? f(d) : d)));
  const move = (i: number, dir: -1 | 1) => { const j = i + dir; if (j < 0 || j >= plan.length) return; const c = [...plan]; [c[i], c[j]] = [c[j], c[i]]; setPlan(c); };
  const addDay = () => { const d: PlanDay = { id: makeId(), title: `Day ${plan.length + 1}`, exercises: [] }; setPlan([...plan, d]); setOpenId(d.id); };
  const delDay = (d: PlanDay) => Alert.alert(`Delete “${d.title}”?`, 'Past history keeps its own copy and is not affected.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => setPlan(plan.filter((x) => x.id !== d.id)) }]);

  if (open) {
    const upd = (id: string, f: (e: PlanExercise) => PlanExercise) => patchDay(open.id, (d) => ({ ...d, exercises: d.exercises.map((e) => (e.id === id ? f(e) : e)) }));
    return (
      <View style={styles.gap}>
        <Button label="← All days" variant="secondary" onPress={() => setOpenId(null)} />
        <InlineMessage tone="info">Edits apply to FUTURE sessions only. Sessions already in your history keep the sets and weights they had.</InlineMessage>
        <Field label="DAY TITLE (e.g. Chest, Back & Biceps)" value={open.title} onChangeText={(t) => patchDay(open.id, (d) => ({ ...d, title: t }))} placeholder="Chest" />
        {open.exercises.map((ex, ei) => (
          <GlassCard key={ex.id} padding={12} style={styles.gap}>
            <View style={styles.row}>
              <Field style={styles.flex} value={ex.name} onChangeText={(t) => upd(ex.id, (e) => ({ ...e, name: t }))} placeholder={`Exercise ${ei + 1} (any language)`} />
              <AnimatedPressable onPress={() => patchDay(open.id, (d) => ({ ...d, exercises: d.exercises.filter((x) => x.id !== ex.id) }))} accessibilityLabel="Delete exercise" style={[styles.iconBtn, { borderColor: p.border }]}><Trash2 size={18} color={p.danger} /></AnimatedPressable>
            </View>
            <View style={styles.row}><Text style={[styles.colH, { color: p.textMuted, width: 44 }]}>SET</Text><Text style={[styles.colH, styles.flex, { color: p.textMuted }]}>WEIGHT</Text><Text style={[styles.colH, styles.flex, { color: p.textMuted }]}>REPS</Text><View style={{ width: 40 }} /></View>
            {ex.sets.map((s, si) => (
              <View key={s.id} style={styles.row}>
                <Text style={[styles.setNo, { color: p.textPrimary }]}>{si + 1}</Text>
                <NumberBox style={styles.flex} value={s.weight} suffix="kg" placeholder="0" onChange={(n) => upd(ex.id, (e) => ({ ...e, sets: e.sets.map((x) => (x.id === s.id ? { ...x, weight: n } : x)) }))} accessibilityLabel={`Set ${si + 1} weight`} />
                <NumberBox style={styles.flex} value={s.reps} suffix="reps" placeholder="0" onChange={(n) => upd(ex.id, (e) => ({ ...e, sets: e.sets.map((x) => (x.id === s.id ? { ...x, reps: n } : x)) }))} accessibilityLabel={`Set ${si + 1} reps`} />
                <AnimatedPressable onPress={() => upd(ex.id, (e) => ({ ...e, sets: e.sets.filter((x) => x.id !== s.id) }))} accessibilityLabel="Remove set" style={styles.iconBtn}><Trash2 size={16} color={p.textMuted} /></AnimatedPressable>
              </View>
            ))}
            <Button label="Add set" variant="secondary" icon={<Plus size={16} color={p.textPrimary} />} onPress={() => upd(ex.id, (e) => ({ ...e, sets: [...e.sets, newSet(e.sets[e.sets.length - 1])] }))} />
            <Field value={ex.note ?? ''} onChangeText={(t) => upd(ex.id, (e) => ({ ...e, note: t || undefined }))} placeholder="Note (tempo, machine, drop-set…)" />
          </GlassCard>
        ))}
        <Button label="Add exercise" icon={<Plus size={18} color={p.accentText} />} onPress={() => patchDay(open.id, (d) => ({ ...d, exercises: [...d.exercises, newExercise()] }))} />
      </View>
    );
  }

  return (
    <View style={styles.gap}>
      <Muted>Your split runs in order — Day 1, Day 2, … — and moves to the next day only when you mark a session Done. Rest days don’t advance it.</Muted>
      {plan.length === 0 ? <GlassCard><Text style={{ color: p.textSecondary }}>No days yet. Add Day 1 (e.g. Chest) to start.</Text></GlassCard> : null}
      {plan.map((d, i) => (
        <AnimatedPressable key={d.id} onPress={() => setOpenId(d.id)} haptic={false} accessibilityLabel={`Edit ${d.title}`}>
          <GlassCard padding={12} style={styles.row}>
            <View style={styles.flex}>
              <Text style={[styles.dayTitle, { color: p.textPrimary }]} numberOfLines={1}>Day {i + 1} · {d.title || 'Untitled'}</Text>
              <Text style={{ color: p.textSecondary, fontSize: 12 }}>{d.exercises.length} exercise{d.exercises.length === 1 ? '' : 's'}{i === planIndex(fitness) ? '  ·  NEXT' : ''}</Text>
            </View>
            <AnimatedPressable onPress={() => move(i, -1)} accessibilityLabel="Move up" style={styles.iconBtn}><ArrowUp size={18} color={p.icon} /></AnimatedPressable>
            <AnimatedPressable onPress={() => move(i, 1)} accessibilityLabel="Move down" style={styles.iconBtn}><ArrowDown size={18} color={p.icon} /></AnimatedPressable>
            <AnimatedPressable onPress={() => delDay(d)} accessibilityLabel="Delete day" style={styles.iconBtn}><Trash2 size={18} color={p.danger} /></AnimatedPressable>
          </GlassCard>
        </AnimatedPressable>
      ))}
      <Button label="Add day" icon={<Plus size={18} color={p.accentText} />} onPress={addDay} />
      <Label>TIP</Label><Muted>Open a day to add exercises. Each set has its own weight and reps boxes.</Muted>
    </View>
  );
};
const styles = StyleSheet.create({
  gap: { gap: 12 }, flex: { flex: 1 }, row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: { width: 40, height: 40, borderRadius: RADII.sm, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: 'transparent' },
  colH: { fontSize: 10, fontWeight: '800', letterSpacing: 1 }, setNo: { width: 44, fontSize: 15, fontWeight: '800', textAlign: 'center' },
  dayTitle: { fontSize: 16, fontWeight: '800' },
});
