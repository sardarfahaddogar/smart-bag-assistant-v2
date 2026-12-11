import React, { useMemo, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { useApp, useTheme } from '../context/AppContext';
import { useHealth } from '../context/HealthContext';
import { useNav } from '../context/NavContext';
import { Collapsible } from '../components/Collapsible';
import { Button, InlineMessage } from '../components/FormBits';
import { LineChart } from '../components/LineChart';
import { MonthCalendar, MonthPicker } from '../components/MonthControls';
import { PageShell } from '../components/PageShell';
import { StatGrid, StatTile } from '../components/StatTile';
import { friendlyDate, todayKey } from '../logic/dates';
import { buildMonthReport } from '../logic/report';
import { exportPdf, runAnalysis } from '../services/reportService';
import { GeminiError } from '../services/gemini';
import { Muted, PhotoThumb } from './fitness/parts';

export const ReportPage: React.FC = () => {
  const p = useTheme();
  const h = useHealth();
  const { settings } = useApp();
  const { openPage } = useNav();
  const now = new Date();
  const [y, setY] = useState(now.getFullYear());
  const [m0, setM0] = useState(now.getMonth());
  const [withPhotos, setWithPhotos] = useState(true);
  const [busy, setBusy] = useState<'ai' | 'pdf' | null>(null);
  const [err, setErr] = useState<{ text: string; retry: boolean; key: boolean } | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const today = todayKey();
  const monthKey = `${y}-${String(m0 + 1).padStart(2, '0')}`;
  const data = useMemo(() => buildMonthReport({ y, m0, today, profile: h.profile, fitness: h.fitness, gymLog: h.gymLog, manualPRs: h.manualPRs, checkins: h.checkins, taskLog: h.taskLog, dailyLog: h.dailyLog, photos: h.photos }), [y, m0, today, h.profile, h.fitness, h.gymLog, h.manualPRs, h.checkins, h.taskLog, h.dailyLog, h.photos]);
  const cached = h.reports.find((r) => r.monthKey === monthKey)?.analysis ?? null;
  const f = data.fitness;

  const toErr = (e: unknown) => setErr(e instanceof GeminiError ? { text: e.message, retry: e.retryable, key: e.kind === 'no_key' || e.kind === 'auth' || e.kind === 'model' } : { text: e instanceof Error ? e.message : 'Something went wrong.', retry: false, key: false });
  const analyze = async () => { setBusy('ai'); setErr(null); setOk(null); try { h.saveAnalysis(monthKey, await runAnalysis(data, settings.geminiModel, withPhotos)); setOk('Analysis ready.'); } catch (e) { toErr(e); } finally { setBusy(null); } };
  const pdf = async () => { setBusy('pdf'); setErr(null); setOk(null); try { await exportPdf(data, cached); setOk('PDF created — choose where to save or send it.'); } catch (e) { toErr(e); } finally { setBusy(null); } };

  return (
    <PageShell title="Monthly report" subtitle="Training, body, Daily Focus, photos and AI analysis">
      <MonthPicker y={y} m0={m0} onChange={(ny, nm) => { setY(ny); setM0(nm); setErr(null); setOk(null); }} />
      {data.partial ? <InlineMessage tone="info">This month is still in progress — numbers are up to today.</InlineMessage> : null}

      <Collapsible title="Training" subtitle={`${f.done} sessions · ${f.attendancePct === null ? 'no attendance data' : f.attendancePct + '% attendance'}`} defaultOpen>
        <StatGrid>
          <StatTile value={f.done} label="Trained" tone="good" /><StatTile value={f.rest} label="Rest" /><StatTile value={f.missed} label="Missed" tone={f.missed ? 'bad' : 'default'} />
          <StatTile value={f.totalSets} label="Sets" /><StatTile value={`${f.volumeKg.toLocaleString('en-US')}`} label="Volume (kg)" /><StatTile value={f.newPRs.length} label="New records" tone={f.newPRs.length ? 'good' : 'default'} />
        </StatGrid>
        <MonthCalendar y={y} m0={m0} statusFor={(d) => data.calendar.find((c) => c.date === d)?.status ?? 'none'} selected={null} today={today} onSelect={() => undefined} />
        {f.byTitle.map((b) => <Text key={b.title} style={{ color: p.textPrimary, fontSize: 14 }}>{b.title}: <Text style={{ fontWeight: '800' }}>{b.count}</Text> session{b.count === 1 ? '' : 's'}</Text>)}
        {f.newPRs.map((r) => <Text key={r.exercise} style={{ color: p.success, fontWeight: '700', fontSize: 14 }}>🏆 {r.exercise}: {r.weight} kg × {r.reps} ({friendlyDate(r.date)})</Text>)}
      </Collapsible>

      <Collapsible title="Body" subtitle={data.checkin.count ? `${data.checkin.count} check-in${data.checkin.count === 1 ? '' : 's'}` : 'No check-ins this month'}>
        {data.checkin.rows.filter((r) => r.first !== null).map((r) => (
          <View key={r.label} style={styles.line}><Text style={{ color: p.textPrimary, fontWeight: '700' }}>{r.label}</Text><Text style={{ color: p.textSecondary }}>{r.first} → {r.last} {r.unit}  <Text style={{ color: (r.change ?? 0) === 0 ? p.textMuted : p.accent, fontWeight: '800' }}>{(r.change ?? 0) > 0 ? '+' : ''}{r.change}</Text></Text></View>
        ))}
        {data.weights.length ? <LineChart points={data.weights.map((w) => ({ label: w.date.slice(5), value: w.value }))} unit="kg" /> : <Muted>No weight entries this month.</Muted>}
        {data.goalWeightKg ? <Muted>Goal weight: {data.goalWeightKg} kg</Muted> : null}
      </Collapsible>

      <Collapsible title="Daily Focus" subtitle={data.tasks.completionPct === null ? 'No tasks marked' : `${data.tasks.completionPct}% task completion · ${data.log.daysLogged} diet days logged`}>
        <StatGrid><StatTile value={data.tasks.done} label="Done" tone="good" /><StatTile value={data.tasks.skipped} label="Skipped" tone={data.tasks.skipped ? 'bad' : 'default'} /><StatTile value={data.tasks.completionPct === null ? '—' : `${data.tasks.completionPct}%`} label="Completion" /></StatGrid>
        {data.tasks.perTask.map((t) => <View key={t.title} style={styles.line}><Text style={{ color: p.textPrimary, flex: 1 }} numberOfLines={1}>{t.title}</Text><Text style={{ color: p.textSecondary }}>{t.done} ✓  {t.skipped} ✕</Text></View>)}
        {data.log.numeric.map((n) => <View key={n.label} style={styles.line}><Text style={{ color: p.textPrimary }}>{n.label}</Text><Text style={{ color: p.textSecondary }}>{n.perDay}{n.unit ? ' ' + n.unit : ''}/day · total {n.total}</Text></View>)}
        {data.log.yesno.map((q) => (
          <View key={q.label}><Text style={{ color: p.textPrimary, fontWeight: '700' }}>{q.label} — yes on {q.yes} day(s)</Text>{q.details.map((d) => <Text key={d.date} style={{ color: p.textSecondary, fontSize: 13 }}>{friendlyDate(d.date)}: {d.detail}</Text>)}</View>
        ))}
        {data.tasks.perTask.length === 0 && data.log.daysLogged === 0 ? <Muted>Mark tasks Done/Skipped and fill the daily log to see this section.</Muted> : null}
      </Collapsible>

      <Collapsible title="Progress photos" subtitle={data.pairs.length ? `${data.pairs.length} pose${data.pairs.length === 1 ? '' : 's'} compared` : 'No photos this month'}>
        {data.pairs.length === 0 ? <Muted>Take photos in Fitness → Check-in. The report compares the first and last photo of each pose.</Muted> : data.pairs.map((pr) => (
          <View key={pr.pose} style={{ gap: 6 }}>
            <Text style={{ color: p.textPrimary, fontWeight: '800' }}>{pr.pose}</Text>
            <View style={styles.pair}>
              <View>{pr.before ? <PhotoThumb id={pr.before.id} width={120} height={160} /> : <Muted>no earlier photo</Muted>}<Text style={styles.cap}>{pr.before ? pr.before.date : ''}</Text></View>
              <View>{pr.after ? <PhotoThumb id={pr.after.id} width={120} height={160} /> : null}<Text style={styles.cap}>{pr.after?.date}</Text></View>
            </View>
          </View>
        ))}
      </Collapsible>

      <Collapsible title="AI analysis" subtitle={cached ? 'Generated — tap to read' : 'Gemini reviews your numbers and photos'} defaultOpen>
        {cached ? (
          <View style={{ gap: 8 }}>
            <Text style={{ color: p.textPrimary, fontSize: 15, fontWeight: '700', lineHeight: 22 }}>{cached.summary}</Text>
            {([['What went well', cached.wins], ['What to improve', cached.improvements], ['Photo observations', cached.photoNotes], ['Focus for next month', cached.nextFocus]] as const).filter(([, l]) => l.length).map(([t, l]) => (
              <View key={t} style={{ gap: 3 }}><Text style={{ color: p.accent, fontWeight: '800' }}>{t}</Text>{l.map((x, i) => <Text key={i} style={{ color: p.textPrimary, fontSize: 14, lineHeight: 20 }}>• {x}</Text>)}</View>
            ))}
            <Muted>AI-generated general fitness feedback — not medical advice. Photo observations are approximate.</Muted>
          </View>
        ) : <Muted>No analysis yet for this month.</Muted>}
        <View style={styles.line}><Text style={{ color: p.textPrimary, flex: 1 }}>Include progress photos (sent to Google Gemini)</Text><Switch trackColor={{ false: p.borderStrong, true: p.accent }} thumbColor="#FFFFFF" ios_backgroundColor={p.borderStrong} value={withPhotos} onValueChange={setWithPhotos} accessibilityLabel="Include photos in analysis" /></View>
        <Button label={cached ? 'Regenerate analysis' : 'Analyze with Gemini'} loading={busy === 'ai'} disabled={!!busy} onPress={analyze} />
      </Collapsible>

      {err ? (
        <View style={{ gap: 8 }}>
          <InlineMessage tone="error">{err.text}</InlineMessage>
          <View style={styles.row}>
            {err.retry ? <Button label="Retry" onPress={analyze} style={styles.flex} /> : null}
            {err.key ? <Button label="Gemini settings" onPress={() => openPage('settings')} style={styles.flex} /> : null}
          </View>
        </View>
      ) : null}
      {ok ? <InlineMessage tone="success">{ok}</InlineMessage> : null}
      <Button label="Export PDF report" loading={busy === 'pdf'} disabled={!!busy} onPress={pdf} />
    </PageShell>
  );
};
const styles = StyleSheet.create({ line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }, pair: { flexDirection: 'row', gap: 12 }, cap: { fontSize: 11, color: '#8a94a6', marginTop: 2 }, row: { flexDirection: 'row', gap: 10 }, flex: { flex: 1 } });
