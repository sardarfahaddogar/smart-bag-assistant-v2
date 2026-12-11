import React, { useEffect, useMemo, useState } from 'react';
import { Alert, StyleSheet, Switch, Text, View } from 'react-native';
import { Trash2 } from 'lucide-react-native';
import { useTheme } from '../context/AppContext';
import { useHealth } from '../context/HealthContext';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { Collapsible } from '../components/Collapsible';
import { Button, ChipRow, Field, InlineMessage, Label } from '../components/FormBits';
import { NumberBox } from '../components/NumberBox';
import { TimeField } from '../components/TimeControls';
import { addDays, friendlyDate, todayKey } from '../logic/dates';
import { fmtNum, logEntryOn, questionsFor } from '../logic/health';
import { makeId } from '../logic/validate';
import { LogAnswer, LogQuestion, QuestionType } from '../types';

const TYPES: Array<{ value: QuestionType; label: string }> = [{ value: 'number', label: 'Number' }, { value: 'text', label: 'Text' }, { value: 'yesno', label: 'Yes / No' }];

/** The nightly form: diet / habits for one day, with "today only" or "save for future" custom questions. */
export const DailyLogView: React.FC = () => {
  const p = useTheme();
  const h = useHealth();
  const today = todayKey();
  const [date, setDate] = useState(today);
  const entry = logEntryOn(h.dailyLog, date);
  const [answers, setAnswers] = useState<Record<string, LogAnswer>>({});
  const [extra, setExtra] = useState<LogQuestion[]>([]);
  const [saved, setSaved] = useState(false);
  const [qLabel, setQLabel] = useState(''); const [qType, setQType] = useState<QuestionType>('number'); const [qUnit, setQUnit] = useState('');

  useEffect(() => { setAnswers(entry?.answers ?? {}); setExtra(entry?.extraQuestions ?? []); setSaved(false); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [date, entry?.date]);
  const questions = useMemo(() => [...h.dailyLog.questions, ...extra], [h.dailyLog.questions, extra]);
  const set = (id: string, a: Partial<LogAnswer>) => { setSaved(false); setAnswers((cur) => { const prev: LogAnswer = cur[id] ?? { value: '' }; return { ...cur, [id]: { ...prev, ...a } }; }); };

  const addQuestion = (permanent: boolean) => {
    const label = qLabel.trim(); if (!label) return;
    const base = { label, type: qType, unit: qType === 'number' ? qUnit.trim() || undefined : undefined, detailLabel: qType === 'yesno' ? 'Details' : undefined };
    if (permanent) h.addPermanentQuestion(base); else setExtra((e) => [...e, { ...base, id: makeId() }]);
    setQLabel(''); setQUnit('');
  };
  const save = () => { h.saveDailyEntry(date, answers, extra); setSaved(true); };

  return (
    <View style={styles.gap}>
      <View style={styles.dateRow}>
        <Button label="‹" variant="secondary" onPress={() => setDate(addDays(date, -1))} style={styles.arrow} />
        <Text style={[styles.date, { color: p.textPrimary }]}>{date === today ? 'Today · ' : ''}{friendlyDate(date)}</Text>
        <Button label="›" variant="secondary" disabled={date >= today} onPress={() => setDate(addDays(date, 1))} style={styles.arrow} />
      </View>

      {questions.map((q) => {
        const a = answers[q.id];
        return (
          <View key={q.id} style={[styles.q, { backgroundColor: p.surface, borderColor: p.border }]}>
            <Text style={[styles.ql, { color: p.textPrimary }]}>{q.label}{extra.some((e) => e.id === q.id) ? '  (today only)' : ''}</Text>
            {q.type === 'number' ? <NumberBox value={a?.value ? Number(a.value.replace(',', '.')) || null : null} suffix={q.unit} placeholder="0" onChange={(n) => set(q.id, { value: fmtNum(n) })} />
              : q.type === 'text' ? <Field value={a?.value ?? ''} onChangeText={(t) => set(q.id, { value: t })} placeholder="Type here" multiline />
              : (
                <>
                  <ChipRow options={[{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }]} value={(a?.value as 'yes' | 'no') || null} onChange={(v) => set(q.id, { value: v })} />
                  {a?.value === 'yes' ? <Field value={a.detail ?? ''} onChangeText={(t) => set(q.id, { detail: t })} placeholder={q.detailLabel ?? 'Details'} /> : null}
                </>
              )}
          </View>
        );
      })}

      {saved ? <InlineMessage tone="success">Saved for {friendlyDate(date)}.</InlineMessage> : null}
      <Button label={entry ? 'Update this day’s log' : 'Save today’s log'} onPress={save} />

      <Collapsible title="Add a question" subtitle="For today only, or kept for every day">
        <Field label="QUESTION" value={qLabel} onChangeText={setQLabel} placeholder="e.g. Protein shakes" autoCapitalize="sentences" />
        <Label>ANSWER TYPE</Label>
        <ChipRow options={TYPES} value={qType} onChange={setQType} />
        {qType === 'number' ? <Field label="UNIT (optional)" value={qUnit} onChangeText={setQUnit} placeholder="scoops, cups…" /> : null}
        <View style={styles.row}>
          <Button label="Today only" variant="secondary" disabled={!qLabel.trim()} onPress={() => addQuestion(false)} style={styles.flex} />
          <Button label="Save for future" disabled={!qLabel.trim()} onPress={() => addQuestion(true)} style={styles.flex} />
        </View>
      </Collapsible>

      <Collapsible title="Saved questions" subtitle={`${h.dailyLog.questions.length} questions asked every day`}>
        {h.dailyLog.questions.map((q) => (
          <View key={q.id} style={styles.row}>
            <Text style={[styles.flex, { color: p.textPrimary, fontSize: 14 }]}>{q.label} <Text style={{ color: p.textMuted }}>· {q.type}</Text></Text>
            <AnimatedPressable onPress={() => Alert.alert('Remove question?', `${q.label}\nPast answers are kept.`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => h.removeQuestion(q.id) }])} accessibilityLabel={`Remove ${q.label}`} style={styles.del}><Trash2 size={16} color={p.danger} /></AnimatedPressable>
          </View>
        ))}
      </Collapsible>

      <Collapsible title="Nightly reminder" subtitle={h.dailyLog.notifyEnabled ? `Every day at ${h.dailyLog.notifyTime}` : 'Off'}>
        <View style={styles.row}>
          <Text style={[styles.flex, { color: p.textPrimary, fontWeight: '700' }]}>Remind me to fill this log</Text>
          <Switch trackColor={{ false: p.borderStrong, true: p.accent }} thumbColor="#FFFFFF" ios_backgroundColor={p.borderStrong} value={h.dailyLog.notifyEnabled} onValueChange={(v) => h.updateDailyLogSettings({ notifyEnabled: v })} accessibilityLabel="Nightly reminder" />
        </View>
        <TimeField label="TIME" value={h.dailyLog.notifyTime} onChange={(t) => h.updateDailyLogSettings({ notifyTime: t })} />
      </Collapsible>
    </View>
  );
};
const styles = StyleSheet.create({
  gap: { gap: 12 }, flex: { flex: 1 }, row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 10 }, date: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '800' }, arrow: { width: 48, paddingHorizontal: 0 },
  q: { borderWidth: 1, borderRadius: 16, padding: 12, gap: 8 }, ql: { fontSize: 15, fontWeight: '800' }, del: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
});
