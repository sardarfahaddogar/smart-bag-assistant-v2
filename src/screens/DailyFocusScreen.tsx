import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, Plus, Sparkles, X } from 'lucide-react-native';
import { useApp, useTheme } from '../context/AppContext';
import { useHealth } from '../context/HealthContext';
import { useNav } from '../context/NavContext';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { Collapsible } from '../components/Collapsible';
import { CustomReminderModal } from '../components/CustomReminderModal';
import { Button, InlineMessage } from '../components/FormBits';
import { GlassCard } from '../components/GlassCard';
import { RoutineTaskModal } from '../components/RoutineTaskModal';
import { ScreenHeader } from '../components/ScreenHeader';
import { SwipeToDeleteRow } from '../components/SwipeToDeleteRow';
import { TAB_BAR_SPACE } from '../components/FloatingTabBar';
import { CustomReminder, RoutineTask } from '../types';
import { todayKey } from '../logic/dates';
import { logEntryOn, taskStatusOn, todayProgress } from '../logic/health';
import { describeSkipped, normalizeAiRoutine, parseRoutineLocally, RoutineParseResult } from '../logic/routine';
import { isExpired } from '../logic/reminders';
import { timeToMinutes, to12Hour } from '../logic/time';
import { RADII } from '../theme';
import { GeminiError, parseRoutineText } from '../services/gemini';
import { DailyLogView } from './DailyLogView';

interface SmartError { message: string; canRetry: boolean; needsKey: boolean }
const groupOf = (t: RoutineTask) => { const m = timeToMinutes(t.time); return m < 12 * 60 ? 'Morning' : m < 17 * 60 ? 'Afternoon' : 'Evening & night'; };

export const DailyFocusScreen: React.FC = () => {
  const p = useTheme();
  const insets = useSafeAreaInsets();
  const { routes, setRoute, openPage } = useNav();
  const { routineTasks, reminders, settings, keyStatus, addRoutineTask, addRoutineBatch, updateRoutineTask, deleteRoutineTask, toggleRoutineTask, addReminder, updateReminder, deleteReminder, toggleReminder } = useApp();
  const health = useHealth();
  const today = todayKey();

  const [smartText, setSmartText] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [smartError, setSmartError] = useState<SmartError | null>(null);
  const [taskOpen, setTaskOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<RoutineTask | null>(null);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState<CustomReminder | null>(null);

  const hasKey = keyStatus !== 'none';
  const sorted = useMemo(() => [...routineTasks].sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time)), [routineTasks]);
  const sortedReminders = useMemo(() => [...reminders].sort((a, b) => new Date(a.dateISO).getTime() - new Date(b.dateISO).getTime()), [reminders]);
  const prog = todayProgress(routineTasks, health.taskLog, today);
  const loggedToday = !!logEntryOn(health.dailyLog, today);
  const switchProps = { trackColor: { false: p.borderStrong, true: p.accent }, thumbColor: '#FFFFFF', ios_backgroundColor: p.borderStrong } as const;

  if (routes.focus === 'log') {
    return (
      <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: TAB_BAR_SPACE + insets.bottom + 24 }]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          <ScreenHeader title="Daily log" subtitle="Diet & habits form" onBack={() => setRoute('focus', null)} />
          <DailyLogView />
        </ScrollView>
      </View>
    );
  }

  const applyParsed = (parsed: RoutineParseResult, via: string) => {
    const added = addRoutineBatch(parsed.tasks.map((t) => ({ title: t.title, time: t.time, category: t.category, enabled: true })));
    const dupes = parsed.tasks.length - added;
    const parts = [`${added} task${added === 1 ? '' : 's'} added (${via}).`];
    if (dupes > 0) parts.push(`${dupes} already existed.`);
    const sk = describeSkipped(parsed.skipped);
    if (sk) parts.push(sk);
    setResult(parts.join(' '));
    setSmartText(parsed.skipped.map((s) => s.line).join('\n'));
  };
  const run = async (useAi: boolean) => {
    const text = smartText.trim();
    if (!text || busy) return;
    setBusy(true); setSmartError(null); setResult(null);
    try {
      if (useAi) applyParsed(normalizeAiRoutine(await parseRoutineText(text, settings.geminiModel)), 'Gemini');
      else applyParsed(parseRoutineLocally(text), 'basic parser');
    } catch (e) {
      setSmartError(e instanceof GeminiError ? { message: e.message, canRetry: e.retryable, needsKey: e.kind === 'no_key' || e.kind === 'auth' || e.kind === 'model' } : { message: 'Something went wrong while adding those tasks.', canRetry: false, needsKey: false });
    } finally { setBusy(false); }
  };

  const groups = ['Morning', 'Afternoon', 'Evening & night'].map((g) => ({ g, items: sorted.filter((t) => groupOf(t) === g) })).filter((x) => x.items.length);

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: TAB_BAR_SPACE + insets.bottom + 24 }]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <ScreenHeader menu title="Daily Focus" subtitle={prog.total ? `${prog.done}/${prog.total} done today${prog.skipped ? ` · ${prog.skipped} skipped` : ''}` : 'Routine, diet log and reminders'} />

        <Collapsible title="Today’s checklist" subtitle={prog.total ? `${prog.pending} still to do` : 'Add routine tasks below'} badge={prog.total ? `${Math.round((prog.done / prog.total) * 100)}%` : undefined} defaultOpen>
          {sorted.filter((t) => t.enabled).length === 0 ? <Text style={{ color: p.textSecondary }}>No active tasks.</Text> : sorted.filter((t) => t.enabled).map((t) => {
            const st = taskStatusOn(health.taskLog, today, t.id);
            return (
              <View key={t.id} style={[styles.checkRow, { borderColor: p.border }]}>
                <View style={styles.flex}>
                  <Text style={[styles.taskTitle, { color: st ? p.textMuted : p.textPrimary }, st === 'done' && styles.struck]} numberOfLines={2}>{t.title}</Text>
                  <Text style={{ color: p.textSecondary, fontSize: 12 }}>{to12Hour(t.time)}</Text>
                </View>
                <AnimatedPressable onPress={() => health.markTask(today, t, st === 'skipped' ? null : 'skipped')} accessibilityLabel={`Skip ${t.title}`} accessibilityState={{ selected: st === 'skipped' }} style={[styles.mark, { borderColor: p.danger, backgroundColor: st === 'skipped' ? p.danger : 'transparent' }]}><X size={18} color={st === 'skipped' ? '#fff' : p.danger} /></AnimatedPressable>
                <AnimatedPressable onPress={() => health.markTask(today, t, st === 'done' ? null : 'done')} accessibilityLabel={`Done ${t.title}`} accessibilityState={{ selected: st === 'done' }} style={[styles.mark, { borderColor: p.success, backgroundColor: st === 'done' ? p.success : 'transparent' }]}><Check size={18} color={st === 'done' ? '#fff' : p.success} /></AnimatedPressable>
              </View>
            );
          })}
        </Collapsible>

        <GlassCard style={styles.logCard} padding={14}>
          <View style={styles.flex}>
            <Text style={[styles.cardTitle, { color: p.textPrimary }]}>Daily log</Text>
            <Text style={{ color: loggedToday ? p.success : p.textSecondary, fontSize: 13, fontWeight: '700' }}>{loggedToday ? 'Filled in for today ✓' : 'Diet, chai, junk food… not filled yet'}</Text>
          </View>
          <Button label={loggedToday ? 'Edit' : 'Fill in'} onPress={() => setRoute('focus', 'log')} style={styles.smallBtn} />
        </GlassCard>

        <Collapsible title="Quick add tasks" subtitle="Type tasks with times; Gemini or basic parser">
          <Text style={[styles.cardText, { color: p.textSecondary }]}>One task per line with a time, e.g. “Pack lab manual 7:30 am” or “Study chemistry at 6pm”.</Text>
          <TextInput value={smartText} onChangeText={setSmartText} multiline placeholder={'Pack laptop and charger 07:30\n10 pushups at 6pm'} placeholderTextColor={p.placeholder} selectionColor={p.accent} keyboardAppearance={p.isDark ? 'dark' : 'light'} style={[styles.input, { backgroundColor: p.inputBackground, color: p.textPrimary, borderColor: p.border }]} />
          <View style={styles.row}>
            <Button label={hasKey ? 'Add (Gemini)' : 'Add tasks'} icon={hasKey ? <Sparkles size={16} color={p.accentText} /> : undefined} loading={busy} disabled={!smartText.trim()} onPress={() => run(hasKey)} style={styles.flex} />
            {hasKey ? <Button label="Basic parser" variant="secondary" disabled={busy || !smartText.trim()} onPress={() => run(false)} style={styles.flex} /> : null}
          </View>
          {!hasKey ? <Text style={[styles.hint, { color: p.textMuted }]}>Using the built-in parser. Add a Gemini key in Settings for smarter parsing.</Text> : null}
          {smartError ? (
            <View style={styles.gap}>
              <InlineMessage tone="error">{smartError.message}</InlineMessage>
              <View style={styles.row}>
                {smartError.canRetry ? <Button label="Retry" onPress={() => run(true)} style={styles.flex} /> : null}
                {smartError.needsKey ? <Button label="Gemini settings" onPress={() => openPage('settings')} style={styles.flex} /> : null}
                <Button label="Use basic parser" variant="secondary" onPress={() => run(false)} style={styles.flex} />
              </View>
            </View>
          ) : null}
          {result ? <InlineMessage tone="success">{result}</InlineMessage> : null}
        </Collapsible>

        <Collapsible title="Manage routine" subtitle={`${routineTasks.length} tasks · swipe left to delete`}>
          <Button label="Add task" variant="secondary" icon={<Plus size={16} color={p.textPrimary} />} onPress={() => { setEditingTask(null); setTaskOpen(true); }} />
          {groups.length === 0 ? <Text style={{ color: p.textSecondary }}>No routine tasks yet.</Text> : groups.map(({ g, items }) => (
            <View key={g} style={styles.gap}>
              <Text style={[styles.groupTitle, { color: p.textMuted }]}>{g.toUpperCase()}</Text>
              {items.map((t) => (
                <SwipeToDeleteRow key={t.id} itemName={t.title} onDelete={() => deleteRoutineTask(t.id)}>
                  <AnimatedPressable onPress={() => { setEditingTask(t); setTaskOpen(true); }} haptic={false} accessibilityLabel={`${t.title} at ${to12Hour(t.time)}. Tap to edit`}>
                    <GlassCard style={styles.itemCard} padding={10}>
                      <View style={styles.flex}>
                        <Text style={[styles.itemTitle, { color: t.enabled ? p.textPrimary : p.textMuted }]} numberOfLines={2}>{t.title}</Text>
                        <Text style={{ color: p.textSecondary, fontSize: 12 }}>{to12Hour(t.time)} · {t.category ?? 'personal'}</Text>
                      </View>
                      <Switch {...switchProps} value={t.enabled} onValueChange={() => toggleRoutineTask(t.id)} accessibilityLabel={`${t.title} enabled`} />
                    </GlassCard>
                  </AnimatedPressable>
                </SwipeToDeleteRow>
              ))}
            </View>
          ))}
        </Collapsible>

        <Collapsible title="Reminders" subtitle={`${reminders.filter((r) => r.enabled).length} active`}>
          <Button label="New reminder" variant="secondary" icon={<Plus size={16} color={p.textPrimary} />} onPress={() => { setEditingReminder(null); setReminderOpen(true); }} />
          {sortedReminders.length === 0 ? <Text style={{ color: p.textSecondary }}>No reminders yet.</Text> : sortedReminders.map((r) => {
            const expired = isExpired(r, new Date());
            return (
              <SwipeToDeleteRow key={r.id} itemName={r.title} onDelete={() => deleteReminder(r.id)}>
                <AnimatedPressable onPress={() => { setEditingReminder(r); setReminderOpen(true); }} haptic={false} accessibilityLabel={`${r.title}. Tap to edit`}>
                  <GlassCard style={styles.itemCard} padding={10}>
                    <View style={styles.flex}>
                      <Text style={[styles.itemTitle, { color: r.enabled ? p.textPrimary : p.textMuted }]} numberOfLines={2}>{r.title}</Text>
                      <Text style={{ color: p.textSecondary, fontSize: 12 }}>{new Date(r.dateISO).toLocaleString()}</Text>
                      {expired ? <Text style={{ color: p.warning, fontSize: 11, fontWeight: '800', marginTop: 3 }}>Expired · tap to set a new time</Text> : null}
                    </View>
                    <Switch {...switchProps} value={r.enabled} onValueChange={() => { if (!toggleReminder(r.id)) { setEditingReminder(r); setReminderOpen(true); } }} accessibilityLabel={`${r.title} enabled`} />
                  </GlassCard>
                </AnimatedPressable>
              </SwipeToDeleteRow>
            );
          })}
        </Collapsible>

        <Button label="Open monthly report" variant="secondary" onPress={() => openPage('report')} />
      </ScrollView>

      <RoutineTaskModal visible={taskOpen} onClose={() => setTaskOpen(false)} task={editingTask} onSave={(t, id) => (id ? updateRoutineTask({ ...t, id }) : addRoutineTask(t))} />
      <CustomReminderModal visible={reminderOpen} onClose={() => setReminderOpen(false)} reminder={editingReminder} onSave={(r, id) => (id ? updateReminder({ ...r, id }) : addReminder(r))} />
    </View>
  );
};
const styles = StyleSheet.create({
  screen: { flex: 1 }, content: { paddingHorizontal: 18, gap: 12 }, flex: { flex: 1 }, gap: { gap: 8 }, row: { flexDirection: 'row', gap: 10 },
  cardTitle: { fontSize: 17, fontWeight: '800' }, cardText: { fontSize: 13, lineHeight: 19 }, hint: { fontSize: 12, lineHeight: 17 },
  input: { borderWidth: 1, borderRadius: RADII.md, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, minHeight: 84, textAlignVertical: 'top' },
  logCard: { flexDirection: 'row', alignItems: 'center', gap: 12 }, smallBtn: { minHeight: 40, paddingHorizontal: 18 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  taskTitle: { fontSize: 15, fontWeight: '700' }, struck: { textDecorationLine: 'line-through' },
  mark: { width: 40, height: 40, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  groupTitle: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2, marginTop: 4 },
  itemCard: { flexDirection: 'row', alignItems: 'center', gap: 10 }, itemTitle: { fontSize: 14, fontWeight: '800' },
});
