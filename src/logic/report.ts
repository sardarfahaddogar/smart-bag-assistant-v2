import { AiAnalysis, BodyCheckin, DailyLogState, DateKey, FitnessState, GymLogEntry, ManualPR, PhotoEntry, Profile, TaskLogEntry } from '../types';
import { extractJsonObject } from './ai';
import { compareKey, friendlyDate, keysInMonth, monthGrid, monthLabel, monthEndKey } from './dates';
import { DayStatus, fitnessMonthSummary, FitnessMonthSummary, gymStatusFor } from './fitness';
import { checkinMonthSummary, CheckinMonthSummary, logMonthSummary, LogMonthSummary, taskMonthSummary, TaskMonthSummary, weightSeries } from './health';
import { monthPairs, PosePair } from './photos';
import { sanitizeAnalysis } from './validate';

export interface MonthReportInput {
  y: number; m0: number; today: DateKey; profile: Profile; fitness: FitnessState; gymLog: GymLogEntry[];
  manualPRs: ManualPR[]; checkins: BodyCheckin[]; taskLog: TaskLogEntry[]; dailyLog: DailyLogState; photos: PhotoEntry[];
}
export interface MonthReportData {
  y: number; m0: number; monthLabel: string; name: string; partial: boolean; generatedOn: string;
  fitness: FitnessMonthSummary; calendar: Array<{ date: DateKey; status: DayStatus }>;
  checkin: CheckinMonthSummary; weights: Array<{ date: DateKey; value: number }>; goalWeightKg: number | null;
  tasks: TaskMonthSummary; log: LogMonthSummary; pairs: PosePair[];
}

export function buildMonthReport(i: MonthReportInput): MonthReportData {
  const fit = fitnessMonthSummary(i.gymLog, i.manualPRs, i.y, i.m0, i.today, i.fitness.planStartDate);
  const s = `${i.y}-${String(i.m0 + 1).padStart(2, '0')}`;
  return {
    y: i.y, m0: i.m0, monthLabel: monthLabel(i.y, i.m0), name: i.profile.name, generatedOn: friendlyDate(i.today),
    partial: compareKey(i.today, monthEndKey(i.y, i.m0)) < 0 && i.today.startsWith(s),
    fitness: fit,
    calendar: keysInMonth(i.y, i.m0).map((date) => ({ date, status: gymStatusFor(date, i.today, i.gymLog, i.fitness.planStartDate) })),
    checkin: checkinMonthSummary(i.checkins, i.y, i.m0),
    weights: weightSeries(i.checkins).filter((w) => w.date.startsWith(s)),
    goalWeightKg: i.profile.goalWeightKg,
    tasks: taskMonthSummary(i.taskLog, i.y, i.m0),
    log: logMonthSummary(i.dailyLog, i.y, i.m0),
    pairs: monthPairs(i.photos, i.y, i.m0),
  };
}

export function buildAnalysisPrompt(d: MonthReportData, imageLabels: string[]): string {
  const f = d.fitness;
  const lines = [
    `Month: ${d.monthLabel}${d.partial ? ' (month still in progress)' : ''}`,
    `Gym: ${f.done} sessions done, ${f.rest} rest days, ${f.missed} missed. Attendance ${f.attendancePct === null ? 'n/a' : f.attendancePct + '%'} (rest days excluded). Sets: ${f.totalSets}. Volume: ${f.volumeKg} kg.`,
    `Sessions by day type: ${f.byTitle.map((b) => `${b.title} x${b.count}`).join(', ') || 'none'}.`,
    `New personal records: ${f.newPRs.map((p) => `${p.exercise} ${p.weight}kg x${p.reps}`).join('; ') || 'none'}.`,
    `Body measurements: ${d.checkin.rows.filter((r) => r.first !== null).map((r) => `${r.label} ${r.first}→${r.last} ${r.unit} (${(r.change ?? 0) >= 0 ? '+' : ''}${r.change})`).join('; ') || 'none recorded'}. Goal weight: ${d.goalWeightKg ?? 'not set'} kg.`,
    `Daily routine tasks: ${d.tasks.done} done, ${d.tasks.skipped} skipped (${d.tasks.completionPct ?? 'n/a'}% completion).`,
    `Diet log (${d.log.daysLogged} days logged): ${d.log.numeric.map((n) => `${n.label} avg ${n.perDay}${n.unit ? ' ' + n.unit : ''}/day`).join('; ') || 'none'}. ${d.log.yesno.map((y) => `${y.label} yes on ${y.yes} days${y.details.length ? ' (' + y.details.map((x) => x.detail).join(', ') + ')' : ''}`).join('; ')}`,
  ];
  return `You are a supportive strength-training coach reviewing one person's month. Use ONLY the data below${imageLabels.length ? ' and the attached photos' : ''}.
${lines.join('\n')}
${imageLabels.length ? `Attached images, in order: ${imageLabels.join(' | ')}. Each pose appears as BEFORE then AFTER.` : 'No photos are attached.'}

Return ONLY a JSON object with exactly these keys:
{"summary": string (3-4 sentences, cite real numbers),
 "wins": string[] (what went well),
 "improvements": string[] (what needs work, concrete),
 "photoNotes": string[] (${imageLabels.length ? 'cautious visible changes per pose; lighting/pose differences can mislead, say so when unsure; never judge body image negatively' : 'empty array'}),
 "nextFocus": string[] (3-5 actionable priorities for next month)}
This is general fitness feedback, not medical advice. Write in English.`;
}

export function parseAnalysis(text: unknown): AiAnalysis | null {
  const o = extractJsonObject(text);
  return o ? sanitizeAnalysis(o) : null;
}

// ======================= HTML (PDF) =======================
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
const COLORS: Record<string, string> = { done: '#16a34a', rest: '#3b82f6', missed: '#dc2626', ready: '#f59e0b', pending: '#9ca3af', upcoming: '#e5e7eb', none: '#f3f4f6' };
const li = (xs: string[]) => (xs.length ? `<ul>${xs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="muted">—</p>');

export function renderReportHtml(d: MonthReportData, analysis: AiAnalysis | null, images: Record<string, string>): string {
  const f = d.fitness;
  const stat = (v: string | number, l: string) => `<div class="stat"><div class="v">${esc(v)}</div><div class="l">${esc(l)}</div></div>`;
  const status = new Map(d.calendar.map((c) => [c.date, c.status]));
  const grid = monthGrid(d.y, d.m0).map((w) => `<tr>${w.map((k) => k ? `<td style="background:${COLORS[status.get(k) ?? 'none']};color:${['upcoming', 'none', 'pending'].includes(status.get(k) ?? 'none') ? '#374151' : '#fff'}">${+k.slice(8)}</td>` : '<td class="empty"></td>').join('')}</tr>`).join('');
  const bar = (pct: number) => `<div class="bar"><div style="width:${Math.max(0, Math.min(100, pct))}%"></div></div>`;
  const img = (p?: { id: string; date: string }) => (p && images[p.id] ? `<img src="data:image/jpeg;base64,${images[p.id]}"/><div class="cap">${esc(friendlyDate(p.date))}</div>` : '<div class="noimg">no photo</div>');
  const maxW = d.weights.length ? Math.max(...d.weights.map((w) => w.value)) : 0, minW = d.weights.length ? Math.min(...d.weights.map((w) => w.value)) : 0;
  return `<!doctype html><html><head><meta charset="utf-8"/><style>
@page{margin:18mm 14mm}body{font-family:-apple-system,Helvetica,Arial,sans-serif;color:#111827;font-size:12px;line-height:1.45}
h1{font-size:26px;margin:0}h2{font-size:16px;margin:22px 0 8px;padding-bottom:4px;border-bottom:2px solid #0ea5e9;color:#0c4a6e}h3{font-size:13px;margin:12px 0 4px}
.head{border-left:6px solid #0ea5e9;padding-left:12px;margin-bottom:6px}.muted{color:#6b7280}.stats{display:flex;flex-wrap:wrap;gap:8px}
.stat{flex:1 1 90px;border:1px solid #e5e7eb;border-radius:8px;padding:8px;text-align:center}.stat .v{font-size:20px;font-weight:700;color:#0369a1}.stat .l{font-size:10px;color:#6b7280}
table{border-collapse:collapse;width:100%}th,td{border:1px solid #e5e7eb;padding:5px 7px;text-align:left}th{background:#f1f5f9}
.cal td{text-align:center;width:14%;height:26px;font-weight:600;border:2px solid #fff}.cal td.empty{background:#fff}.cal th{text-align:center}
.legend span{display:inline-block;margin-right:10px}.legend i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px;vertical-align:middle}
.bar{background:#e5e7eb;border-radius:4px;height:8px;width:100%}.bar div{background:#0ea5e9;height:8px;border-radius:4px}
.pose{page-break-inside:avoid;margin-bottom:12px}.pair{display:flex;gap:10px}.pair>div{flex:1;text-align:center}.pair img{max-width:100%;max-height:230px;border-radius:6px}.cap{font-size:10px;color:#6b7280}.noimg{border:1px dashed #d1d5db;padding:40px 0;color:#9ca3af}
.ai{background:#f0f9ff;border:1px solid #bae6fd;border-radius:8px;padding:10px 14px}.foot{margin-top:24px;font-size:10px;color:#9ca3af;text-align:center}
</style></head><body>
<div class="head"><h1>Monthly Progress Report</h1><div class="muted">${esc(d.monthLabel)}${d.name ? ' · ' + esc(d.name) : ''}${d.partial ? ' · month in progress' : ''}</div></div>

<h2>1. Training overview</h2>
<div class="stats">${stat(f.done, 'sessions done')}${stat(f.rest, 'rest days')}${stat(f.missed, 'missed')}${stat(f.attendancePct === null ? '—' : f.attendancePct + '%', 'attendance')}${stat(f.totalSets, 'total sets')}${stat(f.volumeKg.toLocaleString('en-US') + ' kg', 'volume')}</div>
<h3>Attendance calendar</h3>
<table class="cal"><tr>${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((x) => `<th>${x}</th>`).join('')}</tr>${grid}</table>
<p class="legend">${[['done', 'Trained'], ['rest', 'Rest'], ['missed', 'Missed']].map(([k, l]) => `<span><i style="background:${COLORS[k]}"></i>${l}</span>`).join('')}</p>
<h3>Sessions by day</h3>${f.byTitle.length ? `<table><tr><th>Day</th><th>Sessions</th></tr>${f.byTitle.map((b) => `<tr><td>${esc(b.title)}</td><td>${b.count}</td></tr>`).join('')}</table>` : '<p class="muted">No completed sessions.</p>'}
<h3>New personal records</h3>${f.newPRs.length ? `<table><tr><th>Exercise</th><th>Weight</th><th>Reps</th><th>Est. 1RM</th><th>Date</th></tr>${f.newPRs.map((p) => `<tr><td>${esc(p.exercise)}</td><td>${p.weight} kg</td><td>${p.reps}</td><td>${p.e1rm} kg</td><td>${esc(friendlyDate(p.date))}</td></tr>`).join('')}</table>` : '<p class="muted">No new records this month.</p>'}

<h2>2. Body measurements</h2>
${d.checkin.count ? `<table><tr><th>Metric</th><th>Start of month</th><th>Latest</th><th>Change</th></tr>${d.checkin.rows.filter((r) => r.first !== null).map((r) => `<tr><td>${esc(r.label)}</td><td>${r.first} ${r.unit}</td><td>${r.last} ${r.unit}</td><td><b>${(r.change ?? 0) > 0 ? '+' : ''}${r.change} ${r.unit}</b></td></tr>`).join('')}</table>` : '<p class="muted">No check-ins recorded this month.</p>'}
${d.weights.length > 1 ? `<h3>Weight entries</h3><table><tr><th>Date</th><th>Weight</th><th></th></tr>${d.weights.map((w) => `<tr><td>${esc(friendlyDate(w.date))}</td><td>${w.value} kg</td><td style="width:40%">${bar(maxW === minW ? 50 : 15 + ((w.value - minW) / (maxW - minW)) * 85)}</td></tr>`).join('')}</table>` : ''}
${d.goalWeightKg ? `<p class="muted">Goal weight: ${d.goalWeightKg} kg</p>` : ''}

<h2>3. Daily Focus</h2>
<div class="stats">${stat(d.tasks.done, 'tasks done')}${stat(d.tasks.skipped, 'tasks skipped')}${stat(d.tasks.completionPct === null ? '—' : d.tasks.completionPct + '%', 'completion')}${stat(d.log.daysLogged, 'diet days logged')}</div>
${d.tasks.perTask.length ? `<h3>By task</h3><table><tr><th>Task</th><th>Done</th><th>Skipped</th><th></th></tr>${d.tasks.perTask.map((t) => `<tr><td>${esc(t.title)}</td><td>${t.done}</td><td>${t.skipped}</td><td style="width:30%">${bar((t.done / Math.max(1, t.done + t.skipped)) * 100)}</td></tr>`).join('')}</table>` : ''}
${d.log.numeric.length ? `<h3>Diet averages</h3><table><tr><th>Item</th><th>Total</th><th>Per logged day</th><th>Highest day</th></tr>${d.log.numeric.map((n) => `<tr><td>${esc(n.label)}</td><td>${n.total} ${esc(n.unit)}</td><td>${n.perDay}</td><td>${n.max}</td></tr>`).join('')}</table>` : ''}
${d.log.yesno.map((y) => `<h3>${esc(y.label)}</h3><p>Yes on <b>${y.yes}</b> day(s).</p>${y.details.length ? `<ul>${y.details.map((x) => `<li>${esc(friendlyDate(x.date))}: ${esc(x.detail)}</li>`).join('')}</ul>` : ''}`).join('')}

${d.pairs.length ? `<h2>4. Progress photos</h2>${d.pairs.map((p) => `<div class="pose"><h3>${esc(p.pose)}</h3><div class="pair"><div>${img(p.before)}</div><div>${img(p.after)}</div></div></div>`).join('')}` : ''}

<h2>${d.pairs.length ? '5' : '4'}. Analysis</h2>
${analysis ? `<div class="ai"><p><b>${esc(analysis.summary)}</b></p><h3>What went well</h3>${li(analysis.wins)}<h3>What to improve</h3>${li(analysis.improvements)}${analysis.photoNotes.length ? `<h3>Photo observations</h3>${li(analysis.photoNotes)}` : ''}<h3>Focus for next month</h3>${li(analysis.nextFocus)}</div><p class="muted">AI-generated feedback (Gemini). General fitness guidance only — not medical advice; photo observations are approximate.</p>` : '<p class="muted">No AI analysis was generated for this report.</p>'}
<div class="foot">Smart Bag Assistant · generated ${esc(d.generatedOn)} · Developed by Fahad Mehmood Dogar</div>
</body></html>`;
}
