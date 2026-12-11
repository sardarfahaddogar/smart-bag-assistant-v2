import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Bell, BookOpen, Dumbbell } from 'lucide-react-native';
import { useApp, useTheme } from '../context/AppContext';
import { useHealth } from '../context/HealthContext';
import { useNav } from '../context/NavContext';
import { friendlyDate, todayKey } from '../logic/dates';
import { entryOn, planDayAt } from '../logic/fitness';
import { RADII } from '../theme';
import { Button, InlineMessage } from './FormBits';
import { GlassModal } from './GlassModal';

/** The card that opens when you tap a notification. Gym / task cards act on live data (they never trust stale text). */
export const SummaryCardModal: React.FC = () => {
  const p = useTheme();
  const { card, setCard, openPage } = useNav();
  const { routineTasks } = useApp();
  const h = useHealth();
  const close = () => setCard(null);
  const today = todayKey();
  if (!card) return <GlassModal visible={false} onClose={close} title="" />;

  let footer: React.ReactNode = <Button label="Got it" onPress={close} style={styles.flex} />;
  let content: React.ReactNode = null;

  if (card.kind === 'gym_start') {
    const day = planDayAt(h.fitness);
    const e = entryOn(h.gymLog, today);
    content = (
      <>
        {e ? <InlineMessage tone={e.status === 'rest' ? 'info' : 'success'}>Today is already marked: {e.status.toUpperCase()}. You can change it below.</InlineMessage> : null}
        {day ? (
          <>
            <Text style={[styles.big, { color: p.textPrimary }]}>{day.title}</Text>
            {day.exercises.map((ex) => (
              <View key={ex.id} style={[styles.item, { backgroundColor: p.surfaceElevated, borderColor: p.border }]}>
                <Text style={[styles.itemText, { color: p.textPrimary }]}>{ex.name || 'Exercise'}</Text>
                <Text style={[styles.itemSub, { color: p.textSecondary }]}>{ex.sets.map((s) => `${s.weight ?? '–'}kg×${s.reps ?? '–'}`).join('  ·  ') || 'no sets'}</Text>
              </View>
            ))}
          </>
        ) : <InlineMessage tone="warning">No plan yet — add your workout days in Fitness → Workout plan.</InlineMessage>}
      </>
    );
    footer = day ? (
      <>
        <Button label="Rest today" variant="secondary" onPress={() => { h.gymRest(today); close(); }} style={styles.flex} />
        <Button label="Ready" onPress={() => { h.gymReady(today); close(); }} style={styles.flex} />
      </>
    ) : <Button label="Close" onPress={close} style={styles.flex} />;
  } else if (card.kind === 'gym_end') {
    const date = card.refId ?? today;
    const e = entryOn(h.gymLog, date);
    content = (
      <>
        <Text style={[styles.big, { color: p.textPrimary }]}>{e?.dayTitle ?? card.subtitle}</Text>
        <Text style={[styles.itemSub, { color: p.textSecondary }]}>{friendlyDate(date)}</Text>
        <InlineMessage tone="info">“Done” adds this session to your history. “Rest” clears it (no session recorded).</InlineMessage>
      </>
    );
    footer = (
      <>
        <Button label="Rest / skipped" variant="secondary" onPress={() => { h.gymRest(date); close(); }} style={styles.flex} />
        <Button label="Done" onPress={() => { h.gymDone(date); close(); }} style={styles.flex} />
      </>
    );
  } else if (card.kind === 'routine' && card.refId) {
    const task = routineTasks.find((t) => t.id === card.refId);
    content = <Text style={[styles.big, { color: p.textPrimary }]}>{card.title}</Text>;
    if (task) footer = (
      <>
        <Button label="Skipped" variant="secondary" onPress={() => { h.markTask(today, task, 'skipped'); close(); }} style={styles.flex} />
        <Button label="Done" onPress={() => { h.markTask(today, task, 'done'); close(); }} style={styles.flex} />
      </>
    );
  } else if (card.kind === 'monthly_report') {
    content = <Text style={[styles.itemSub, { color: p.textSecondary }]}>Your monthly report is ready: attendance, records, measurements, diet, tasks and an AI analysis.</Text>;
    footer = (<><Button label="Later" variant="secondary" onPress={close} style={styles.flex} /><Button label="Open report" onPress={() => { close(); openPage('report'); }} style={styles.flex} /></>);
  } else {
    content = (
      <>
        <View style={[styles.badge, { backgroundColor: p.accentSoft, borderColor: p.border }]}>
          {card.targetTab === 'college' ? <BookOpen size={18} color={p.accent} /> : card.targetTab === 'fitness' ? <Dumbbell size={18} color={p.accent} /> : <Bell size={18} color={p.accent} />}
          <Text style={[styles.badgeText, { color: p.accent }]}>Smart Bag Assistant alert</Text>
        </View>
        {card.items.map((item, i) => (
          <View key={`${i}_${item}`} style={[styles.item, { backgroundColor: p.surfaceElevated, borderColor: p.border }]}>
            <Text style={[styles.itemText, { color: p.textPrimary }]}>{item}</Text>
          </View>
        ))}
      </>
    );
  }

  return <GlassModal visible onClose={close} title={card.title} subtitle={card.subtitle} footer={footer}>{content}</GlassModal>;
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  big: { fontSize: 22, fontWeight: '800' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: RADII.md, borderWidth: 1 },
  badgeText: { fontSize: 13, fontWeight: '800' },
  item: { padding: 12, borderRadius: RADII.md, borderWidth: 1, gap: 3 },
  itemText: { fontSize: 15, fontWeight: '700', lineHeight: 20 },
  itemSub: { fontSize: 13, lineHeight: 19 },
});
