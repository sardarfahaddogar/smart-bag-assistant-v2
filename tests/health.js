/* Tests for the fitness / daily-focus / backup / report / Google Drive / notification additions. */
module.exports = async function ({ test, section, src, assert, mocks, fs, path, ROOT, SRC, load, read, store }) {
  const D = src('logic/dates.ts'); const F = src('logic/fitness.ts'); const H = src('logic/health.ts'); const V = src('logic/validate.ts');
  const B = src('logic/backup.ts'); const PH = src('logic/photos.ts'); const RP = src('logic/report.ts'); const G = src('logic/google.ts');
  const NP = src('logic/notificationPlan.ts'); const { DEFAULT_SETTINGS } = src('types.ts');
  const now = new Date(2026, 11, 10, 12, 0, 0); // Thu 10 Dec 2026
  const TODAY = '2026-12-10';
  const mkSets = (w, r) => [{ id: 's1', weight: w, reps: r }, { id: 's2', weight: w, reps: r }];
  const mkPlan = () => [
    { id: 'd1', title: 'Chest', exercises: [{ id: 'e1', name: 'Bench press', sets: mkSets(60, 8) }] },
    { id: 'd2', title: 'Back', exercises: [{ id: 'e2', name: 'Barbell row', sets: mkSets(50, 10) }] },
    { id: 'd3', title: 'Legs', exercises: [{ id: 'e3', name: 'Squat', sets: mkSets(80, 5) }] },
  ];
  const fit0 = () => ({ ...F.defaultFitness(), plan: mkPlan(), planStartDate: '2026-12-01' });

  section('Dates / calendar');
  await test('Dec 2026 grid starts on Tuesday (Monday-first) and covers 31 days', () => { const g = D.monthGrid(2026, 11); assert.deepStrictEqual(g[0].slice(0, 3), [null, '2026-12-01', '2026-12-02']); assert.strictEqual(g.flat().filter(Boolean).length, 31); assert.ok(g.every((w) => w.length === 7)); });
  await test('addDays / shiftMonth cross month and year boundaries', () => { assert.strictEqual(D.addDays('2026-12-31', 1), '2027-01-01'); assert.deepStrictEqual(D.shiftMonth(2026, 11, 1), { y: 2027, m0: 0 }); assert.deepStrictEqual(D.shiftMonth(2026, 0, -1), { y: 2025, m0: 11 }); });
  await test('invalid date keys rejected', () => { assert.strictEqual(D.isDateKey('2026-02-30'), false); assert.strictEqual(D.isDateKey('2026-12-10'), true); });

  section('Gym: Ready / Rest / Done, history snapshots, future-only edits');
  await test('Ready snapshots today\'s plan day; the plan pointer does not move yet', () => {
    const r = F.gymReady(fit0(), [], TODAY, now);
    assert.strictEqual(r.log[0].status, 'ready'); assert.strictEqual(r.log[0].dayTitle, 'Chest'); assert.strictEqual(r.fitness.nextDayIndex, 0);
  });
  await test('Done advances to the next day (Day 1 -> Day 2) and keeps performed sets', () => {
    const r1 = F.gymReady(fit0(), [], TODAY, now);
    const performed = JSON.parse(JSON.stringify(r1.log[0].exercises)); performed[0].sets[0].weight = 62.5;
    const r2 = F.gymDone(r1.fitness, r1.log, TODAY, now, performed);
    assert.strictEqual(r2.log[0].status, 'done'); assert.strictEqual(r2.fitness.nextDayIndex, 1); assert.strictEqual(F.planDayAt(r2.fitness).title, 'Back'); assert.strictEqual(r2.log[0].exercises[0].sets[0].weight, 62.5);
  });
  await test('sequence wraps after the last day', () => { let f = fit0(), l = []; for (let i = 0; i < 3; i++) { const d = D.addDays('2026-12-01', i); const r = F.gymDone(f, l, d, now); f = r.fitness; l = r.log; } assert.strictEqual(f.nextDayIndex, 0); assert.deepStrictEqual(l.map((e) => e.dayTitle), ['Chest', 'Back', 'Legs']); });
  await test('Rest does NOT advance the plan, clears the exercise list and records "rest"', () => { const r = F.gymRest(fit0(), [], TODAY, now); assert.strictEqual(r.log[0].status, 'rest'); assert.deepStrictEqual(r.log[0].exercises, []); assert.strictEqual(r.fitness.nextDayIndex, 0); });
  await test('EDITING THE PLAN LATER NEVER CHANGES HISTORY (future only)', () => {
    let r = F.gymReady(fit0(), [], TODAY, now); r = F.gymDone(r.fitness, r.log, TODAY, now);
    const edited = { ...r.fitness, plan: r.fitness.plan.map((d) => ({ ...d, title: d.title + ' (new)', exercises: d.exercises.map((e) => ({ ...e, name: 'CHANGED', sets: mkSets(999, 1) })) })) };
    assert.strictEqual(r.log[0].dayTitle, 'Chest'); assert.strictEqual(r.log[0].exercises[0].name, 'Bench press'); assert.strictEqual(r.log[0].exercises[0].sets[0].weight, 60);
    assert.strictEqual(F.planDayAt(edited).exercises[0].name, 'CHANGED'); // the future uses the new plan
  });
  await test('plan edit AFTER "Ready" does not alter today\'s snapshot', () => { const r = F.gymReady(fit0(), [], TODAY, now); const e2 = { ...r.fitness, plan: [{ ...r.fitness.plan[0], exercises: [] }, ...r.fitness.plan.slice(1)] }; assert.strictEqual(F.entryOn(r.log, TODAY).exercises.length, 1); assert.strictEqual(F.planDayAt(e2).exercises.length, 0); });
  await test('undo: Done -> Ready/Rest restores the plan pointer', () => { let r = F.gymDone(fit0(), [], TODAY, now); assert.strictEqual(r.fitness.nextDayIndex, 1); r = F.gymRest(r.fitness, r.log, TODAY, now); assert.strictEqual(r.fitness.nextDayIndex, 0); r = F.gymDone(r.fitness, r.log, TODAY, now); r = F.gymReady(r.fitness, r.log, TODAY, now); assert.strictEqual(r.fitness.nextDayIndex, 0); assert.strictEqual(F.entryOn(r.log, TODAY).status, 'ready'); });
  await test('no plan -> Ready/Done do nothing (no crash)', () => { const f = F.defaultFitness(); assert.deepStrictEqual(F.gymReady(f, [], TODAY, now).log, []); assert.deepStrictEqual(F.gymDone(f, [], TODAY, now).log, []); });
  await test('day status: missed / pending / upcoming / none / ready-in-past = missed', () => {
    const log = [{ date: '2026-12-03', status: 'ready', dayIndex: 0, dayTitle: 'x', exercises: [], updatedAt: '' }, { date: '2026-12-02', status: 'rest', dayIndex: 0, dayTitle: 'x', exercises: [], updatedAt: '' }];
    const st = (d) => F.gymStatusFor(d, TODAY, log, '2026-12-01');
    assert.strictEqual(st('2026-12-01'), 'missed'); assert.strictEqual(st('2026-12-02'), 'rest'); assert.strictEqual(st('2026-12-03'), 'missed'); assert.strictEqual(st('2026-11-30'), 'none'); assert.strictEqual(st(TODAY), 'pending'); assert.strictEqual(st('2026-12-11'), 'upcoming');
  });
  await test('personal records: heaviest set wins, ties by reps, only DONE sessions count, manual merges', () => {
    const mk = (date, status, w, r) => ({ date, status, dayIndex: 0, dayTitle: 'Chest', updatedAt: '', exercises: [{ id: 'e', name: 'Bench Press', sets: [{ id: 'a', weight: w, reps: r }] }] });
    const log = [mk('2026-12-01', 'done', 60, 8), mk('2026-12-03', 'done', 65, 5), mk('2026-12-05', 'done', 65, 6), mk('2026-12-07', 'ready', 100, 1)];
    let pr = F.computePRs(log, []); assert.strictEqual(pr.length, 1); assert.deepStrictEqual([pr[0].weight, pr[0].reps, pr[0].date], [65, 6, '2026-12-05']);
    pr = F.computePRs(log, [{ id: 'm', exercise: 'bench press', weight: 70, reps: 3, date: '2026-12-08' }]); assert.strictEqual(pr[0].weight, 70); assert.strictEqual(pr[0].source, 'manual');
    assert.strictEqual(F.exerciseHistory(log, 'BENCH press').length, 3);
  });
  await test('month summary: counts, attendance (rest excluded), volume, new PRs', () => {
    const f = fit0(); let l = [];
    for (const [d, st] of [['2026-12-01', 'done'], ['2026-12-02', 'done'], ['2026-12-03', 'rest']]) { const r = st === 'done' ? F.gymDone(f, l, d, now) : F.gymRest(f, l, d, now); l = r.log; }
    const s = F.fitnessMonthSummary(l, [], 2026, 11, TODAY, '2026-12-01');
    assert.deepStrictEqual([s.done, s.rest], [2, 1]); assert.strictEqual(s.missed, 6); assert.strictEqual(s.pending, 1); assert.strictEqual(s.attendancePct, 25);
    assert.strictEqual(s.totalSets, 4); assert.ok(s.volumeKg > 0); assert.ok(s.newPRs.length >= 1);
  });
  await test('retro marking a past day does not move the pointer', () => { const f = fit0(); const l = F.gymSetPast(f, [], '2026-12-02', 'done', now, 'd2'); assert.strictEqual(l[0].dayTitle, 'Back'); assert.strictEqual(f.nextDayIndex, 0); assert.strictEqual(F.gymSetPast(f, l, '2026-12-03', 'rest', now)[1].status, 'rest'); });

  section('Gym notifications: start daily, end only after "Ready"');
  const base = { lectures: [], routineTasks: [], reminders: [], settings: { ...DEFAULT_SETTINGS, morningBagAlertEnabled: false, eveningPrepEnabled: false, lectureReminderEnabled: false } };
  const plan = (fitness, gymLog, extra = {}) => NP.planNotifications({ ...base, fitness, gymLog, ...extra }, now).planned;
  await test('gym start = DAILY at (start − lead): 18:00 − 15 min = 17:45', () => { const n = plan(fit0(), []).find((x) => x.id === 'gym-start'); assert.deepStrictEqual([n.trigger.type, n.trigger.hour, n.trigger.minute], ['daily', 17, 45]); assert.strictEqual(n.data.kind, 'gym_start'); });
  await test('lead time is editable and wraps past midnight (00:10 − 30 = 23:40)', () => { const f = fit0(); f.settings = { ...f.settings, gymStart: '00:10', notifyLeadMinutes: 30 }; const n = plan(f, []).find((x) => x.id === 'gym-start'); assert.deepStrictEqual([n.trigger.hour, n.trigger.minute], [23, 40]); });
  await test('NO end-of-gym alert until today is answered Ready', () => assert.ok(!plan(fit0(), []).some((x) => x.id.startsWith('gym-end'))));
  await test('Ready -> one DATE alert at gym end time today', () => { const r = F.gymReady(fit0(), [], TODAY, now); const n = plan(r.fitness, r.log).find((x) => x.id === `gym-end-${TODAY}`); assert.strictEqual(n.trigger.type, 'date'); const d = new Date(n.trigger.epochMs); assert.deepStrictEqual([d.getHours(), d.getMinutes(), d.getDate()], [19, 30, 10]); assert.strictEqual(n.data.kind, 'gym_end'); });
  await test('REST -> no end alert (and none after Done)', () => { const r = F.gymRest(fit0(), [], TODAY, now); assert.ok(!plan(r.fitness, r.log).some((x) => x.id.startsWith('gym-end'))); const r2 = F.gymDone(fit0(), [], TODAY, now); assert.ok(!plan(r2.fitness, r2.log).some((x) => x.id.startsWith('gym-end'))); });
  await test('end time already passed -> nothing scheduled', () => { const r = F.gymReady(fit0(), [], TODAY, new Date(2026, 11, 10, 20, 0)); assert.ok(!NP.planNotifications({ ...base, fitness: r.fitness, gymLog: r.log }, new Date(2026, 11, 10, 20, 0)).planned.some((x) => x.id.startsWith('gym-end'))); });
  await test('no plan -> no gym alerts; disabled -> none', () => { assert.ok(!plan(F.defaultFitness(), []).some((x) => x.id === 'gym-start')); const f = fit0(); f.settings = { ...f.settings, enabled: false }; assert.ok(!plan(f, []).some((x) => x.id === 'gym-start')); });
  await test('weekly check-in alert uses chosen weekday/time (Sunday 09:00 -> weekday 1)', () => { const n = plan(fit0(), []).find((x) => x.id === 'checkin-weekly'); assert.deepStrictEqual([n.trigger.type, n.trigger.weekday, n.trigger.hour], ['weekly', 1, 9]); });
  await test('monthly report alert: last day (Dec 31, 8 PM) and next month; configurable day', () => {
    const ids = plan(fit0(), []).filter((x) => x.id.startsWith('report-')); assert.deepStrictEqual(ids.map((x) => x.id), ['report-2026-12', 'report-2027-01']);
    const d = new Date(ids[0].trigger.epochMs); assert.deepStrictEqual([d.getDate(), d.getHours()], [31, 20]);
    const f = fit0(); f.settings = { ...f.settings, reportDay: 15 }; const ids15 = plan(f, []).filter((x) => x.id.startsWith('report-')); assert.deepStrictEqual(ids15.map((x) => x.id), ['report-2026-12', 'report-2027-01']); assert.strictEqual(new Date(ids15[0].trigger.epochMs).getDate(), 15);
  });
  await test('daily log alert is DAILY at the chosen time; routine alerts carry the task id', () => { const p = NP.planNotifications({ ...base, dailyLog: { notifyEnabled: true, notifyTime: '22:30' }, routineTasks: [{ id: 'rt1', title: 'Water', time: '09:00', enabled: true }] }, now).planned; const n = p.find((x) => x.id === 'daily-log'); assert.deepStrictEqual([n.trigger.type, n.trigger.hour, n.trigger.minute], ['daily', 22, 30]); assert.strictEqual(p.find((x) => x.id === 'routine-rt1').data.refId, 'rt1'); });
  await test('64-limit priority: fitness alerts survive, class reminders are dropped first', () => {
    const lectures = []; for (const d of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']) for (let i = 0; i < 12; i++) lectures.push({ id: `${d}${i}`, day: d, subject: 'S' + i, startTime: `${String(8 + (i % 10)).padStart(2, '0')}:00`, endTime: '23:00' });
    const r = NP.planNotifications({ ...base, lectures, settings: { ...DEFAULT_SETTINGS }, fitness: fit0(), dailyLog: { notifyEnabled: true, notifyTime: '22:00' } }, now);
    assert.ok(r.planned.length <= 60); assert.ok(r.planned.some((x) => x.id === 'gym-start') && r.planned.some((x) => x.id === 'daily-log') && r.planned.some((x) => x.id === 'checkin-weekly')); assert.ok(r.dropped.lecture > 0 && r.dropped.fitness === 0);
  });

  section('Daily Focus: done/skipped log and diet form');
  const tasks = [{ id: 't1', title: 'Water', time: '09:00', enabled: true }, { id: 't2', title: 'Walk', time: '18:00', enabled: true }, { id: 't3', title: 'Off', time: '20:00', enabled: false }];
  await test('mark done / skipped / clear; one entry per task per day', () => { let l = H.setTaskStatus([], TODAY, tasks[0], 'done'); l = H.setTaskStatus(l, TODAY, tasks[0], 'skipped'); assert.strictEqual(l.length, 1); assert.strictEqual(H.taskStatusOn(l, TODAY, 't1'), 'skipped'); l = H.setTaskStatus(l, TODAY, tasks[0], null); assert.strictEqual(l.length, 0); });
  await test('today progress ignores disabled tasks', () => { let l = H.setTaskStatus([], TODAY, tasks[0], 'done'); l = H.setTaskStatus(l, TODAY, tasks[1], 'skipped'); assert.deepStrictEqual(H.todayProgress(tasks, l, TODAY), { total: 2, done: 1, skipped: 1, pending: 0 }); });
  await test('month task summary: totals, completion %, per task', () => { let l = []; for (const [d, t, s] of [['2026-12-01', 0, 'done'], ['2026-12-02', 0, 'done'], ['2026-12-03', 0, 'skipped'], ['2026-12-01', 1, 'done'], ['2026-11-30', 0, 'done']]) l = H.setTaskStatus(l, d, tasks[t], s); const m = H.taskMonthSummary(l, 2026, 11); assert.deepStrictEqual([m.done, m.skipped, m.completionPct, m.daysWithMarks], [3, 1, 75, 3]); assert.strictEqual(m.perTask[0].title, 'Water'); });
  const dl0 = H.defaultDailyLog();
  await test('default diet questions cover roti, paratha, eggs, banana, chai, junk food (with details)', () => { const labels = dl0.questions.map((q) => q.label.toLowerCase()).join('|'); for (const k of ['roti', 'paratha', 'eggs', 'banana', 'tea', 'junk']) assert.ok(labels.includes(k), k); assert.ok(dl0.questions.some((q) => q.type === 'yesno' && q.detailLabel)); });
  await test('"today only" question lives in that day\'s entry; "permanent" is in the question list for every day', () => {
    const extra = [{ id: 'x1', label: 'Protein shake', type: 'number' }];
    let s = H.saveLogEntry(dl0, TODAY, { q_roti: { value: '3' }, x1: { value: '1' } }, extra);
    assert.ok(H.questionsFor(s, TODAY).some((q) => q.id === 'x1')); assert.ok(!H.questionsFor(s, '2026-12-11').some((q) => q.id === 'x1'));
    s = { ...s, questions: [...s.questions, { id: 'perm', label: 'Creatine', type: 'yesno' }] }; assert.ok(H.questionsFor(s, '2026-12-11').some((q) => q.id === 'perm'));
  });
  await test('empty answers are not stored; saving the same day replaces it', () => { let s = H.saveLogEntry(dl0, TODAY, { q_roti: { value: '  ' }, q_eggs: { value: '2' } }, []); assert.deepStrictEqual(Object.keys(s.entries[0].answers), ['q_eggs']); s = H.saveLogEntry(s, TODAY, { q_eggs: { value: '4' } }, []); assert.strictEqual(s.entries.length, 1); assert.strictEqual(s.entries[0].answers.q_eggs.value, '4'); });
  await test('month diet summary: totals, per-day averages, junk-food days with what was eaten', () => {
    let s = dl0;
    s = H.saveLogEntry(s, '2026-12-01', { q_roti: { value: '4' }, q_chai: { value: '3' }, q_junk: { value: 'yes', detail: 'Burger' } }, []);
    s = H.saveLogEntry(s, '2026-12-02', { q_roti: { value: '2' }, q_junk: { value: 'no' } }, []);
    s = H.saveLogEntry(s, '2026-11-30', { q_roti: { value: '100' } }, []);
    const m = H.logMonthSummary(s, 2026, 11); const roti = m.numeric.find((n) => /roti/i.test(n.label));
    assert.deepStrictEqual([m.daysLogged, roti.total, roti.perDay, roti.max], [2, 6, 3, 4]); const j = m.yesno.find((y) => /junk/i.test(y.label)); assert.strictEqual(j.yes, 1); assert.strictEqual(j.details[0].detail, 'Burger');
  });
  await test('number parsing accepts "62.5" and "62,5", rejects junk', () => { assert.strictEqual(H.parseNum('62,5'), 62.5); assert.strictEqual(H.parseNum('abc'), null); assert.strictEqual(H.parseNum(''), null); assert.strictEqual(H.parseNum('-3'), -3); });

  section('Body check-ins (weekly weight, waist, MUAC, chest, height)');
  const ck = (date, w, waist) => ({ id: date, date, weightKg: w, waistCm: waist, muacCm: 33, chestCm: 100, heightCm: 175 });
  await test('weight series sorted; month summary shows first -> last and change', () => { const c = [ck('2026-12-14', 74, 82), ck('2026-12-01', 75.5, 84), ck('2026-12-07', 75, 83)]; assert.deepStrictEqual(H.weightSeries(c).map((x) => x.value), [75.5, 75, 74]); const m = H.checkinMonthSummary(c, 2026, 11); const w = m.rows.find((r) => r.label === 'Weight'); assert.deepStrictEqual([w.first, w.last, w.change], [75.5, 74, -1.5]); assert.strictEqual(m.rows.find((r) => r.label === 'Waist').change, -2); });
  await test('weekly check-in due when nothing in the last 7 days', () => { assert.strictEqual(H.isCheckinDue([], TODAY), true); assert.strictEqual(H.isCheckinDue([ck('2026-12-05', 75, 80)], TODAY), false); assert.strictEqual(H.isCheckinDue([ck('2026-12-03', 75, 80)], TODAY), true); });

  section('Photos');
  const ph = (id, date, pose) => ({ id, date, pose, createdAt: date });
  const photos = [ph('a', '2026-11-20', 'Front relaxed'), ph('b', '2026-12-02', 'Front relaxed'), ph('c', '2026-12-28', 'Front relaxed'), ph('d', '2026-12-05', 'Back relaxed'), ph('e', '2026-12-09', 'My calves')];
  await test('ghost overlay = latest photo of that pose strictly before today', () => { assert.strictEqual(PH.latestForPose(photos, 'front relaxed', '2026-12-28').id, 'b'); assert.strictEqual(PH.latestForPose(photos, 'Side chest'), undefined); });
  await test('month pairs: first vs last in month; single photo falls back to the previous month; custom poses included', () => { const p = PH.monthPairs(photos, 2026, 11); const f = p.find((x) => x.pose === 'Front relaxed'); assert.deepStrictEqual([f.before.id, f.after.id], ['b', 'c']); const b = p.find((x) => x.pose === 'Back relaxed'); assert.strictEqual(b.after.id, 'd'); assert.strictEqual(b.before, undefined); assert.ok(p.some((x) => x.pose === 'My calves')); assert.ok(PH.DEFAULT_POSES.length >= 8); });

  section('Storage sanitizers for the new data');
  await test('garbage never crashes loading: fitness/gym log/check-ins/daily log', () => {
    assert.strictEqual(V.sanitizeFitness('x').plan.length, 0); assert.strictEqual(V.sanitizeFitness({ plan: [null, 3, { title: 'A', exercises: [{ name: 'B', sets: [{ weight: 'x', reps: 5 }] }] }] }).plan[0].exercises[0].sets[0].weight, null);
    const g = V.sanitizeGymLog([{ date: '2026-12-01', status: 'done' }, { date: '2026-12-01', status: 'rest' }, { date: 'bad', status: 'done' }, { date: '2026-12-02', status: 'nope' }, null]); assert.strictEqual(g.items.length, 1); assert.strictEqual(g.dropped, 4);
    assert.strictEqual(V.sanitizeCheckins([{ date: '2026-12-01', weightKg: '70' }, { date: 'x' }]).length, 1); assert.strictEqual(V.sanitizeDailyLog(null).questions.length, H.DEFAULT_QUESTIONS.length);
    assert.strictEqual(V.sanitizeFitness({ settings: { notifyLeadMinutes: 9999, gymStart: '99:99' } }).settings.notifyLeadMinutes, 180); assert.strictEqual(V.sanitizeFitness({ settings: { gymStart: '99:99' } }).settings.gymStart, '18:00');
  });
  await test('health data survives a save -> load round trip (mock AsyncStorage)', async () => {
    const S = src('services/storage.ts'); mocks['@react-native-async-storage/async-storage'].default.setItem; // ensure loaded
    await S.clearAllAppData();
    let r = F.gymDone(fit0(), [], TODAY, now);
    await S.saveFitness(r.fitness); await S.saveGymLog(r.log); await S.saveCheckins([ck('2026-12-07', 75, 80)]); await S.saveProfile({ name: 'Fahad', age: 25, heightCm: 175, goalWeightKg: 80, notes: '' }); await S.savePhotos([ph('p1', TODAY, 'Front relaxed')]);
    const d = await S.loadHealthData(); assert.strictEqual(d.gymLog[0].status, 'done'); assert.strictEqual(d.fitness.nextDayIndex, 1); assert.strictEqual(d.checkins.length, 1); assert.strictEqual(d.profile.name, 'Fahad'); assert.strictEqual(d.photos[0].id, 'p1');
  });
  await test('unreadable health storage THROWS (no default overwrite); corrupt JSON is backed up first', async () => {
    const S = src('services/storage.ts'); const am = mocks['@react-native-async-storage/async-storage'].default; const orig = am.multiGet;
    am.multiGet = async () => { throw new Error('disk error'); }; await assert.rejects(S.loadHealthData(), /disk error/); am.multiGet = orig;
    await S.clearAllAppData(); await am.setItem(S.HEALTH_KEYS.GYMLOG, '{oops'); const d = await S.loadHealthData(); assert.strictEqual(d.gymLog.length, 0); assert.ok(d.problems.length === 1);
  });
  await test('photo bytes are stored per photo and removed by a full reset', async () => { const S = src('services/storage.ts'); const P = src('services/photos.ts'); await P.savePhotoData('zz', 'QUJD'); assert.strictEqual(await P.loadPhotoData('zz'), 'QUJD'); await S.clearAllAppData(); assert.strictEqual(await P.loadPhotoData('zz'), null); });

  section('Backup file (JSON)');
  const snapshot = () => ({ lectures: [{ id: 'l1', day: 'Monday', subject: 'Math', startTime: '09:00', endTime: '10:00' }], routineTasks: [], reminders: [], settings: DEFAULT_SETTINGS, fitness: fit0(), gymLog: F.gymDone(fit0(), [], TODAY, now).log, manualPRs: [], checkins: [ck('2026-12-07', 75, 80)], taskLog: H.setTaskStatus([], TODAY, tasks[0], 'done'), dailyLog: dl0, profile: V.sanitizeProfile({ name: 'Fahad' }), photos: [ph('p1', TODAY, 'Front relaxed')], reports: [] });
  await test('export -> import round trip restores everything', () => { const out = B.buildBackup(snapshot(), now); const r = B.parseBackup(out); assert.ok(r.ok); assert.strictEqual(r.data.lectures[0].subject, 'Math'); assert.strictEqual(r.data.gymLog[0].dayTitle, 'Chest'); assert.strictEqual(r.data.fitness.plan.length, 3); assert.strictEqual(r.data.checkins[0].weightKg, 75); assert.strictEqual(r.data.profile.name, 'Fahad'); assert.strictEqual(r.data.photos[0].id, 'p1'); assert.strictEqual(r.data.taskLog.length, 1); });
  await test('bad input is rejected with a clear message', () => { assert.ok(/valid JSON/.test(B.parseBackup('nope').error)); assert.ok(/does not look like/.test(B.parseBackup('{"app":"x"}').error)); assert.ok(/newer version/.test(B.parseBackup('{"app":"smart-bag-assistant","version":99,"data":{}}').error)); assert.ok(B.parseBackup('{"app":"smart-bag-assistant","version":2}').ok); });
  await test('damaged entries inside a backup are skipped, not trusted', () => { const o = JSON.parse(B.buildBackup(snapshot(), now)); o.data.lectures.push({ day: 'Nope' }, null); o.data.gymLog.push({ date: 'bad' }); const r = B.parseBackup(JSON.stringify(o)); assert.ok(r.ok && r.data.lectures.length === 1 && r.warnings.length === 1); });

  section('Monthly report (data, HTML/PDF source, AI prompt)');
  const rin = () => { const s = snapshot(); return { y: 2026, m0: 11, today: TODAY, profile: V.sanitizeProfile({ name: 'Fahad <b>', goalWeightKg: 72 }), fitness: s.fitness, gymLog: s.gymLog, manualPRs: [], checkins: [ck('2026-12-01', 75.5, 84), ck('2026-12-08', 74, 82)], taskLog: s.taskLog, dailyLog: H.saveLogEntry(dl0, TODAY, { q_junk: { value: 'yes', detail: 'Pizza' }, q_roti: { value: '3' } }, []), photos: [ph('p1', '2026-12-01', 'Front relaxed'), ph('p2', '2026-12-09', 'Front relaxed')] }; };
  await test('report aggregates every section', () => { const d = RP.buildMonthReport(rin()); assert.strictEqual(d.monthLabel, 'December 2026'); assert.ok(d.partial); assert.strictEqual(d.fitness.done, 1); assert.strictEqual(d.checkin.rows[0].change, -1.5); assert.strictEqual(d.tasks.done, 1); assert.strictEqual(d.log.yesno[0].details[0].detail, 'Pizza'); assert.strictEqual(d.pairs[0].before.id, 'p1'); assert.strictEqual(d.pairs[0].after.id, 'p2'); });
  await test('PDF HTML has all sections, embeds photos, shows AI analysis, and ESCAPES user text', () => {
    const d = RP.buildMonthReport(rin()); const a = { summary: 'Solid month.', wins: ['Attendance'], improvements: ['Sleep'], photoNotes: ['Arms look fuller'], nextFocus: ['Add protein'] };
    const html = RP.renderReportHtml(d, a, { p1: 'AAAA', p2: 'BBBB' });
    for (const t of ['Monthly Progress Report', 'Training overview', 'Body measurements', 'Daily Focus', 'Progress photos', 'Analysis', 'Solid month.', 'Arms look fuller', 'Pizza', 'data:image/jpeg;base64,AAAA', 'data:image/jpeg;base64,BBBB', 'Developed by Fahad Mehmood Dogar']) assert.ok(html.includes(t), t);
    assert.ok(!html.includes('Fahad <b>') && html.includes('Fahad &lt;b&gt;'));
    assert.ok(RP.renderReportHtml(d, null, {}).includes('No AI analysis'));
  });
  await test('AI prompt carries real numbers and the photo labels; analysis parsing is strict', () => {
    const d = RP.buildMonthReport(rin()); const pr = RP.buildAnalysisPrompt(d, ['Front relaxed — BEFORE (2026-12-01)', 'Front relaxed — AFTER (2026-12-09)']);
    assert.ok(pr.includes('1 sessions done') && pr.includes('75.5→74') && pr.includes('Pizza') && pr.includes('BEFORE') && pr.includes('not medical advice'));
    assert.ok(RP.buildAnalysisPrompt(d, []).includes('No photos are attached'));
    assert.strictEqual(RP.parseAnalysis('```json\n{"summary":"ok","wins":["a"],"improvements":[],"photoNotes":[],"nextFocus":["b"]}\n```').nextFocus[0], 'b'); assert.strictEqual(RP.parseAnalysis('no json'), null); assert.strictEqual(RP.parseAnalysis('{"wins":[]}'), null);
  });

  section('Google sign-in + Drive backup (mocked network)');
  await test('PKCE / URL helpers', () => {
    assert.strictEqual(G.base64Url('ab+/cd=='), 'ab-_cd'); assert.ok(G.clientIdValid('123456-abc.apps.googleusercontent.com')); assert.ok(!G.clientIdValid('nope'));
    assert.strictEqual(G.redirectUriFor('123456-abc.apps.googleusercontent.com'), 'com.googleusercontent.apps.123456-abc:/oauthredirect'); assert.strictEqual(G.reversedScheme('123456-abc.apps.googleusercontent.com'), 'com.googleusercontent.apps.123456-abc');
    const u = G.buildAuthUrl({ clientId: '123456-abc.apps.googleusercontent.com', redirectUri: G.redirectUriFor('123456-abc.apps.googleusercontent.com'), challenge: 'CH', state: 'ST' });
    for (const t of ['code_challenge=CH', 'code_challenge_method=S256', 'state=ST', 'drive.appdata', 'access_type=offline', 'response_type=code']) assert.ok(u.includes(t), t); assert.ok(!/secret/i.test(u));
  });
  await test('auth redirect parsing: ok / state mismatch / denied / missing code', () => { assert.deepStrictEqual(G.parseAuthRedirect('x:/oauthredirect?code=C&state=S', 'S'), { code: 'C' }); assert.ok(G.parseAuthRedirect('x:/o?code=C&state=BAD', 'S').error); assert.ok(/cancelled/.test(G.parseAuthRedirect('x:/o?error=access_denied', 'S').error)); assert.ok(G.parseAuthRedirect('x:/o?state=S', 'S').error); });
  await test('multipart body + photo file names', () => { const m = G.buildMultipart('BND', { name: 'a' }, 'image/jpeg', 'QUJD', true); assert.ok(m.startsWith('--BND\r\n') && m.includes('Content-Transfer-Encoding: base64') && m.endsWith('--BND--\r\n')); assert.strictEqual(G.photoIdFromFileName(G.photoFileName('abc_1-2')), 'abc_1-2'); assert.strictEqual(G.photoIdFromFileName('backup.json'), null); });

  const nodeCrypto = require('crypto');
  const secureStore = new Map();
  mocks['expo-secure-store'] = { setItemAsync: async (k, v) => { secureStore.set(k, v); }, getItemAsync: async (k) => (secureStore.has(k) ? secureStore.get(k) : null), deleteItemAsync: async (k) => { secureStore.delete(k); } };
  let authUrlSeen = ''; let browserResult = null;
  mocks['expo-crypto'] = { CryptoDigestAlgorithm: { SHA256: 'SHA-256' }, CryptoEncoding: { BASE64: 'base64' }, getRandomBytes: (n) => new Uint8Array(nodeCrypto.randomBytes(n)), digestStringAsync: async (_a, d) => nodeCrypto.createHash('sha256').update(d).digest('base64') };
  mocks['expo-web-browser'] = { openAuthSessionAsync: async (url) => { authUrlSeen = url; return browserResult ? browserResult(url) : { type: 'cancel' }; } };
  const calls = []; let driveFiles = []; let tokenCount = 0;
  const realFetch = global.fetch;
  global.fetch = async (url, init = {}) => {
    const u = String(url); calls.push({ url: u, init });
    const json = (o, status = 200) => ({ ok: status < 400, status, json: async () => o, text: async () => JSON.stringify(o), blob: async () => ({}) });
    if (u.startsWith('https://oauth2.googleapis.com/token')) { tokenCount++; return json({ access_token: 'AT' + tokenCount, refresh_token: 'RT', expires_in: 3600 }); }
    if (u.includes('/userinfo')) return json({ email: 'me@gmail.com' });
    if (u.includes('oauth2.googleapis.com/revoke')) return json({});
    if (u.includes('/drive/v3/files?') && (init.method ?? 'GET') === 'GET') return json({ files: driveFiles });
    if (u.includes('/upload/drive/v3/files')) { const name = /"name":"([^"]+)"/.exec(String(init.body))?.[1]; if (init.method === 'POST' && name) driveFiles.push({ id: 'id_' + name, name }); return json({ id: 'x' }); }
    if (u.includes('alt=media')) return { ok: true, status: 200, text: async () => '{"app":"smart-bag-assistant","version":2,"data":{}}', json: async () => ({}), blob: async () => ({}) };
    return json({}, 404);
  };
  process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = '123456-abc.apps.googleusercontent.com';
  const GD = src('services/googleDrive.ts');
  await test('not configured -> clear config error (no crash)', async () => { const keep = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID; process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = ''; await assert.rejects(GD.signIn(), (e) => e.kind === 'config' && /not configured/.test(e.message)); process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = keep; });
  await test('user cancels the Google page -> "cancelled" (not an error state)', async () => { browserResult = () => ({ type: 'cancel' }); await assert.rejects(GD.signIn(), (e) => e.kind === 'cancelled'); });
  await test('sign-in: PKCE code exchange, refresh token goes to the Keychain only', async () => {
    browserResult = (url) => { const st = new URL(url).searchParams.get('state'); return { type: 'success', url: `com.googleusercontent.apps.123456-abc:/oauthredirect?code=CODE123&state=${encodeURIComponent(st)}` }; };
    const r = await GD.signIn(); assert.strictEqual(r.email, 'me@gmail.com');
    const tok = calls.find((c) => c.url.includes('/token')); assert.ok(/code=CODE123/.test(tok.init.body) && /code_verifier=/.test(tok.init.body) && /grant_type=authorization_code/.test(tok.init.body) && !/client_secret/.test(tok.init.body));
    assert.ok(new URL(authUrlSeen).searchParams.get('code_challenge')); assert.ok([...secureStore.values()].includes('RT')); assert.ok(![...store.values()].some((v) => String(v).includes('RT')));
    assert.strictEqual(await GD.signedInEmail(), 'me@gmail.com');
  });
  await test('backup uploads backup.json + only the photos that are missing; second run PATCHes and skips existing', async () => {
    driveFiles = []; calls.length = 0; const read = async () => 'QUJD';
    const r1 = await GD.backupToDrive('{"x":1}', [{ name: 'photo_a.jpg', read }, { name: 'photo_b.jpg', read }]); assert.strictEqual(r1.photosUploaded, 2);
    const ups = calls.filter((c) => c.url.includes('/upload/')); assert.strictEqual(ups.length, 3); assert.ok(ups.every((c) => c.init.headers.Authorization.startsWith('Bearer ')) && ups.every((c) => c.url.includes('uploadType=multipart')) && ups[0].init.body.includes('appDataFolder'));
    calls.length = 0; const r2 = await GD.backupToDrive('{"x":2}', [{ name: 'photo_a.jpg', read }, { name: 'photo_c.jpg', read }]); assert.strictEqual(r2.photosUploaded, 1);
    const ups2 = calls.filter((c) => c.url.includes('/upload/')); assert.strictEqual(ups2[0].init.method, 'PATCH'); assert.ok(ups2[0].url.includes('/files/id_backup.json'));
  });
  await test('restore reads backup.json from the app folder', async () => { driveFiles = [{ id: 'id_backup.json', name: 'backup.json' }, { id: 'id_photo_a.jpg', name: 'photo_a.jpg' }]; const d = await GD.downloadBackup(); assert.ok(d.json.includes('smart-bag-assistant')); assert.deepStrictEqual(d.photoFiles.map((f) => f.name), ['photo_a.jpg']); driveFiles = []; assert.strictEqual(await GD.downloadBackup(), null); });
  await test('expired sign-in (401) / offline / quota map to friendly errors', async () => {
    const f = global.fetch;
    global.fetch = async (u) => (String(u).includes('/token') ? { ok: true, status: 200, json: async () => ({ access_token: 'new', expires_in: 3600 }) } : { ok: false, status: 401, json: async () => ({}), text: async () => '' });
    await GD.signOut(); secureStore.set('smartbag.google.refresh.v1', 'RT'); await assert.rejects(GD.listFiles(), (e) => e.kind === 'auth');
    global.fetch = async (u) => { if (String(u).includes('/token')) return { ok: true, status: 200, json: async () => ({ access_token: 'n2', expires_in: 3600 }) }; throw new TypeError('Network request failed'); };
    await assert.rejects(GD.listFiles(), (e) => e.kind === 'network');
    global.fetch = async (u) => (String(u).includes('/token') ? { ok: true, status: 200, json: async () => ({ access_token: 'n3', expires_in: 3600 }) } : { ok: false, status: 429, json: async () => ({}), text: async () => '' });
    await assert.rejects(GD.listFiles(), (e) => e.kind === 'quota'); global.fetch = f;
  });
  await test('sign out removes the token and revokes it', async () => { secureStore.set('smartbag.google.refresh.v1', 'RT2'); calls.length = 0; await GD.signOut(); assert.strictEqual(await GD.signedInEmail(), null); assert.ok(calls.some((c) => c.url.includes('/revoke'))); });
  global.fetch = realFetch;
  await test('app.config.js registers the Google redirect scheme only when a valid client id exists', () => {
    const cfg = require(path.join(ROOT, 'app.config.js')); const baseCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8')).expo;
    const keep = { a: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID, b: process.env.GOOGLE_IOS_CLIENT_ID };
    process.env.GOOGLE_IOS_CLIENT_ID = '123456-abc.apps.googleusercontent.com'; process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = '';
    assert.deepStrictEqual(cfg({ config: baseCfg }).ios.infoPlist.CFBundleURLTypes, [{ CFBundleURLSchemes: ['com.googleusercontent.apps.123456-abc'] }]);
    process.env.GOOGLE_IOS_CLIENT_ID = 'garbage'; assert.ok(!cfg({ config: baseCfg }).ios.infoPlist.CFBundleURLTypes); assert.ok(cfg({ config: baseCfg }).ios.infoPlist.NSCameraUsageDescription);
    process.env.GOOGLE_IOS_CLIENT_ID = keep.b ?? ''; process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = keep.a ?? '';
  });

  section('UI structure / behaviour checks (static — real touch behaviour needs a device)');
  const has = (f, re) => assert.ok(re.test(read(f)), `${f} should match ${re}`);
  await test('3 bottom tabs (College, Daily Focus, Fitness); Settings moved into the sidebar', () => { has('src/components/FloatingTabBar.tsx', /label: 'College'[\s\S]*label: 'Daily Focus'[\s\S]*label: 'Fitness'/); assert.ok(!/label: 'Settings'/.test(read('src/components/FloatingTabBar.tsx'))); has('src/components/DrawerMenu.tsx', /label: 'Settings'[\s\S]*Profile|Profile[\s\S]*label: 'Settings'/); has('src/components/DrawerMenu.tsx', /'profile'[\s\S]*'report'[\s\S]*'backup'[\s\S]*'settings'/); });
  await test('sidebar is a Modal driven only by `visible` (no stuck overlay possible)', () => { const t = read('src/components/DrawerMenu.tsx'); assert.ok(/<Modal visible=\{drawerOpen\}/.test(t) && /onRequestClose=\{closeDrawer\}/.test(t) && !/runOnJS|setRendered/.test(t)); });
  await test('every tab screen has the ☰ menu; sub pages have ←', () => { for (const f of ['CollegeScreen', 'DailyFocusScreen', 'FitnessScreen']) has(`src/screens/${f}.tsx`, /<ScreenHeader menu/); has('src/components/PageShell.tsx', /onBack=\{closePage\}/); });
  await test('keyboard "Hide keyboard" button exists at the app root AND inside every modal', () => { has('src/components/KeyboardDismissButton.tsx', /Keyboard\.dismiss/); has('App.tsx', /<KeyboardDismissButton \/>/); has('src/components/GlassModal.tsx', /<KeyboardDismissButton \/>/); });
  await test('sections are expandable (Collapsible) in Daily Focus, Check-in; Fitness is a classified hub with sub pages', () => { has('src/screens/DailyFocusScreen.tsx', /<Collapsible/); has('src/screens/fitness/CheckinView.tsx', /<Collapsible/); has('src/screens/FitnessScreen.tsx', /plan[\s\S]*history[\s\S]*records[\s\S]*checkin[\s\S]*settings/); });
  await test('camera has: front/back switch, flash + torch, timer auto-capture, dashed outline guide, ghost of previous photo, review step, permission handling', () => {
    const c = read('src/components/PhotoCaptureModal.tsx');
    for (const re of [/facing/, /setFacing/, /enableTorch/, /flash=/, /TIMERS/, /setInterval/, /takePictureAsync/, /previousBase64/, /<PoseGuide/, /useCameraPermissions/, /Retake/, /Use photo/]) assert.ok(re.test(c), String(re));
    assert.ok(/strokeDasharray/.test(read('src/components/PoseGuide.tsx')));
    assert.ok(/clearInterval/.test(c) && /useEffect\(\(\) => stopCountdown/.test(c), 'timer must be cleaned up');
    assert.ok(!/poseDetect|MLKit|detectPose/i.test(c.replace(/\/\*[\s\S]*?\*\//g, '')), 'must not pretend to have pose detection');
  });
  await test('splash stays at least 3 seconds and still waits for data', () => { has('App.tsx', /SPLASH_MIN_MS = 3000/); has('App.tsx', /Math\.max\(0, SPLASH_MIN_MS - \(Date\.now\(\) - startedAt\)\)/); has('App.tsx', /if \(!ready && !failed\) return;/); });
  await test('notification taps route: check-in -> Fitness/check-in, daily log -> Daily Focus/log, report -> report card', () => { const n = read('src/context/NotificationCoordinator.tsx'); assert.ok(/weekly_checkin'\) \{ navigate\('fitness', 'checkin'\)/.test(n) && /daily_log'\) \{ navigate\('focus', 'log'\)/.test(n) && /monthly_report/.test(n)); });
  await test('gym/task cards act on live data via Health actions (Ready/Rest/Done/Skip)', () => { const t = read('src/components/SummaryCardModal.tsx'); for (const re of [/h\.gymReady\(today\)/, /h\.gymRest\(/, /h\.gymDone\(/, /h\.markTask\(today, task, 'done'\)/, /h\.markTask\(today, task, 'skipped'\)/]) assert.ok(re.test(t), String(re)); });
  await test('Google Drive: client id configurable, tokens only in Keychain, no client secret anywhere', () => { const all = ['src/services/googleDrive.ts', 'src/logic/google.ts', 'app.config.js', '.env.example', 'app.json'].map(read).join('\n'); assert.ok(!/client_secret|clientSecret/i.test(all)); assert.ok(/SecureStore\.setItemAsync\(REFRESH_KEY/.test(read('src/services/googleDrive.ts'))); });
  await test('PDF export uses expo-print + the share sheet; report cache stores the AI text per month', () => { const t = read('src/services/reportService.ts'); assert.ok(/printToFileAsync/.test(t) && /Share\.share\(\{ url: uri/.test(t)); assert.ok(/saveAnalysis\(monthKey/.test(read('src/screens/ReportPage.tsx'))); });
  await test('Daily Focus: Done/Skip buttons, nightly log, monthly report entry points', () => { has('src/screens/DailyFocusScreen.tsx', /markTask\(today, t, st === 'done' \? null : 'done'\)/); has('src/screens/DailyFocusScreen.tsx', /markTask\(today, t, st === 'skipped' \? null : 'skipped'\)/); has('src/screens/DailyFocusScreen.tsx', /openPage\('report'\)/); has('src/screens/DailyLogView.tsx', /Today only[\s\S]*Save for future/); });
  await test('units are kg/cm only; PDF/report text is English', () => { const all = ['src/screens/fitness/PlanView.tsx', 'src/screens/fitness/CheckinView.tsx', 'src/logic/report.ts'].map(read).join('\n'); assert.ok(!/\blbs?\b/i.test(all) && /kg/.test(all)); });
};
