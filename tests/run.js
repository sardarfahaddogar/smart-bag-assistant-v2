/* Logic test-suite for Smart Bag Assistant. Run:  npm test
 * Loads the real TypeScript sources and mocks only platform modules (AsyncStorage, Keychain, Gemini SDK, expo-notifications).
 * UI rendering / touch behaviour cannot be exercised here — see README "What still needs a real iPhone". */
const ts = require('typescript');
const fs = require('fs');
const path = require('path');
const Module = require('module');
const assert = require('assert');

const SRC = path.join(__dirname, '..', 'src');
const ROOT = path.join(__dirname, '..');
const cache = new Map();
let mocks = {};

function resolveRel(from, id) {
  const base = path.resolve(path.dirname(from), id);
  for (const c of [base + '.ts', base + '.tsx', path.join(base, 'index.ts')]) if (fs.existsSync(c)) return c;
  throw new Error('cannot resolve ' + id + ' from ' + from);
}
function load(file) {
  if (cache.has(file)) return cache.get(file).exports;
  const out = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const m = new Module(file);
  m.filename = file;
  m.paths = [];
  cache.set(file, m);
  m.require = (id) => {
    if (id in mocks) return mocks[id];
    if (id.startsWith('.')) return load(resolveRel(file, id));
    throw new Error('unmocked module: ' + id);
  };
  m._compile(out, file);
  return m.exports;
}
const src = (p) => load(path.join(SRC, p));

let passed = 0, failed = 0;
const failures = [];
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ✓ ' + name); }
  catch (e) { failed++; failures.push(name); console.log('  ✗ ' + name + '\n      ' + (e && e.message ? e.message.split('\n').slice(0, 5).join(' | ') : e)); }
}
const section = (s) => console.log('\n' + s);

// ---------- shared mocks ----------
const store = new Map();
let asyncFail = false;
mocks['@react-native-async-storage/async-storage'] = { __esModule: true, default: {
  multiGet: async (keys) => { if (asyncFail) throw new Error('disk error'); return keys.map((k) => [k, store.has(k) ? store.get(k) : null]); },
  setItem: async (k, v) => { store.set(k, v); },
  multiRemove: async (keys) => keys.forEach((k) => store.delete(k)),
  getAllKeys: async () => [...store.keys()],
  getItem: async (k) => (store.has(k) ? store.get(k) : null),
  removeItem: async (k) => { store.delete(k); },
} };
const secure = new Map();
mocks['expo-secure-store'] = {
  setItemAsync: async (k, v) => { secure.set(k, v); },
  getItemAsync: async (k) => (secure.has(k) ? secure.get(k) : null),
  deleteItemAsync: async (k) => { secure.delete(k); },
};
let genBehaviour = async () => ({ text: '[]' });
let genCalls = [];
mocks['@google/genai'] = {
  ThinkingLevel: { LOW: 'LOW' },
  GoogleGenAI: class { constructor(o) { this.models = { generateContent: async (args) => { genCalls.push({ apiKey: o.apiKey, args }); return genBehaviour(args, o.apiKey); } }; } },
};
mocks['react-native'] = { Platform: { OS: 'ios' }, Linking: { openSettings: async () => {} } };

(async () => {
  const T = src('logic/time.ts');
  const D = src('logic/days.ts');
  const TT = src('logic/timetable.ts');
  const R = src('logic/routine.ts');
  const REM = src('logic/reminders.ts');
  const AI = src('logic/ai.ts');
  const IMG = src('logic/image.ts');
  const NP = src('logic/notificationPlan.ts');
  const V = src('logic/validate.ts');
  const { DAYS_OF_WEEK, DEFAULT_SETTINGS } = src('types.ts');

  section('AM/PM + time parsing');
  const times = [['5 PM', '17:00'], ['5:30 PM', '17:30'], ['9 AM', '09:00'], ['09:15', '09:15'], ['17:00', '17:00'], ['12:42', '12:42'],
    ['12 AM', '00:00'], ['12 PM', '12:00'], ['12:30 am', '00:30'], ['5pm', '17:00'], ['5 p.m.', '17:00'], ['9.30 AM', '09:30'], ['17h30', '17:30'], ['1730', '17:30'], ['noon', '12:00']];
  for (const [i, o] of times) await test(`"${i}" -> ${o}`, () => assert.strictEqual(T.parseTimeText(i), o));
  for (const bad of ['nine thirty', '??', '', '5', '25:00', '13 PM', '0 AM', '12:61', '24:00']) await test(`"${bad}" -> null (never defaults to 09:00)`, () => assert.strictEqual(T.parseTimeText(bad), null));
  await test('findTimeInText: "Study at 7pm"', () => assert.deepStrictEqual(T.findTimeInText('Study at 7pm').time, '19:00'));
  await test('findTimeInText: "10 pushups at 18:00" ignores the quantity', () => assert.strictEqual(T.findTimeInText('10 pushups at 18:00').time, '18:00'));

  section('Day normalisation');
  const dayCases = [['Thursday', ['Thursday']], ['Th', ['Thursday']], ['Tu', ['Tuesday']], ['Tues', ['Tuesday']], ['W', ['Wednesday']], ['Wed', ['Wednesday']], ['F', ['Friday']], ['Fri', ['Friday']],
    ['Sat', ['Saturday']], ['Sun', ['Sunday']], ['Mon-Wed', ['Monday', 'Tuesday', 'Wednesday']], ['Tue/Thu', ['Tuesday', 'Thursday']], ['Mon, Wed & Fri', ['Monday', 'Wednesday', 'Friday']], ['Fri-Mon', ['Friday', 'Saturday', 'Sunday', 'Monday']]];
  for (const [i, o] of dayCases) await test(`"${i}"`, () => assert.deepStrictEqual(D.expandDays(i).days, o));
  for (const bad of ['T', 'S', 'Funday', '', 'Mon-Foo']) await test(`"${bad}" is rejected, NOT turned into Monday`, () => assert.strictEqual(D.expandDays(bad).ok, false));
  await test('all seven weekdays recognised', () => assert.strictEqual(DAYS_OF_WEEK.every((d) => D.normalizeDayToken(d) === d), true));
  await test('expo weekday numbers (Sun=1 ... Sat=7)', () => assert.deepStrictEqual(DAYS_OF_WEEK.map(D.expoWeekday), [2, 3, 4, 5, 6, 7, 1]));

  section('OCR response parsing');
  await test('plain array', () => assert.strictEqual(AI.extractJsonArray('[{"a":1}]').length, 1));
  await test('```json fenced', () => assert.strictEqual(AI.extractJsonArray('```json\n[{"a":1},{"a":2}]\n```').length, 2));
  await test('object wrapper {"classes":[...]}', () => assert.strictEqual(AI.extractJsonArray('{"classes":[{"a":1}]}').length, 1));
  await test('chatter around array', () => assert.strictEqual(AI.extractJsonArray('Here you go: [{"a":1}] hope it helps').length, 1));
  await test('empty array is valid (distinct from garbage)', () => assert.deepStrictEqual(AI.extractJsonArray('[]'), []));
  await test('garbage -> null', () => assert.strictEqual(AI.extractJsonArray('sorry, cannot'), null));

  section('Timetable drafts / validation / duplicates');
  const rows = [
    { day: 'Th', subject: 'Physics', startTime: '09:00', endTime: '10:00' },
    { day: 'Tu', subject: 'Chem', startTime: '5 PM', endTime: '6:30 PM' },
    { day: 'Mon-Wed', subject: 'Lab', startTime: '09:15', endTime: '17:00' },
    { day: 'Friday', subject: 'Art', startTime: 'nine thirty', endTime: '??' },
    { day: 'T', subject: 'Mystery', startTime: '10:00', endTime: '11:00' },
    { day: 'Sat', subject: 'Odd', startTime: '12:42', endTime: '12:30' },
  ];
  const drafts = TT.buildDrafts(rows, []);
  const by = (s) => drafts.filter((d) => d.subject === s);
  await test('Th->Thursday, Tu->Tuesday (never Monday)', () => { assert.strictEqual(by('Physics')[0].day, 'Thursday'); assert.strictEqual(by('Chem')[0].day, 'Tuesday'); });
  await test('"Mon-Wed" expands to 3 drafts', () => assert.deepStrictEqual(by('Lab').map((d) => d.day), ['Monday', 'Tuesday', 'Wednesday']));
  await test('5 PM / 6:30 PM become 17:00 / 18:30', () => { assert.strictEqual(by('Chem')[0].startText, '17:00'); assert.strictEqual(by('Chem')[0].endText, '18:30'); });
  await test('unreadable times are kept as typed + flagged (no silent 09:00)', () => { const d = by('Art')[0]; assert.strictEqual(d.startText, 'nine thirty'); assert.ok(TT.draftProblems(d).some((x) => x.startsWith('Start'))); assert.ok(TT.draftProblems(d).some((x) => x.startsWith('End'))); });
  await test('ambiguous day "T" -> day null + flagged', () => { const d = by('Mystery')[0]; assert.strictEqual(d.day, null); assert.ok(TT.draftProblems(d).includes('Choose the day')); });
  await test('end before start is flagged', () => assert.ok(TT.draftProblems(by('Odd')[0]).includes('End time must be after start time')));
  await test('draftsToLectures excludes invalid rows and reports them', () => { const r = TT.draftsToLectures(drafts); assert.ok(r.blocked >= 3); assert.ok(r.lectures.every((l) => /^\d\d:\d\d$/.test(l.startTime) && /^\d\d:\d\d$/.test(l.endTime))); });
  const existing = [{ id: 'x', day: 'Thursday', subject: 'physics', startTime: '09:00', endTime: '10:00' }];
  const again = TT.buildDrafts(rows, existing);
  await test('re-scanning the same timetable marks saved classes as duplicates and deselects them', () => { const p = again.find((d) => d.subject === 'Physics'); assert.strictEqual(p.duplicate, true); assert.strictEqual(p.selected, false); });
  await test('duplicates are never emitted for saving', () => assert.ok(!TT.draftsToLectures(again).lectures.some((l) => l.subject === 'Physics')));
  await test('duplicate inside one scan is caught', () => { const d = TT.buildDrafts([rows[0], rows[0]], []); assert.strictEqual(d[1].duplicate, true); });
  await test('user edit fixes a flagged row', () => { const d = by('Art')[0]; const fixed = { ...d, startText: '9:30 AM', endText: '10:30 AM' }; assert.deepStrictEqual(TT.draftProblems(fixed), []); });

  section('Image pipeline (URI/base64/MIME)');
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40, 1)]).toString('base64');
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 2)]).toString('base64');
  await test('JPEG detected from signature', () => assert.strictEqual(IMG.prepareBase64Image(jpeg).mimeType, 'image/jpeg'));
  await test('PNG detected from signature', () => assert.strictEqual(IMG.prepareBase64Image(png).mimeType, 'image/png'));
  await test('data-URI prefix stripped, wrong hint overridden by real signature', () => { const r = IMG.prepareBase64Image('data:image/png;base64,' + jpeg, 'image/png'); assert.strictEqual(r.data, jpeg); assert.strictEqual(r.mimeType, 'image/jpeg'); });
  await test('whitespace/newlines removed', () => assert.strictEqual(IMG.prepareBase64Image(jpeg.slice(0, 20) + '\n ' + jpeg.slice(20)).data, jpeg));
  await test('empty rejected', () => assert.throws(() => IMG.prepareBase64Image('  '), /empty/));
  await test('non-base64 rejected', () => assert.throws(() => IMG.prepareBase64Image('hello world!!'), (e) => e.code === 'invalid'));
  await test('unknown format rejected', () => assert.throws(() => IMG.prepareBase64Image(Buffer.alloc(40, 7).toString('base64')), (e) => e.code === 'unsupported'));
  await test('oversized image rejected', () => assert.throws(() => IMG.prepareBase64Image(jpeg.slice(0, 8) + 'A'.repeat(IMG.MAX_BASE64_CHARS + 10)), (e) => e.code === 'too_large'));

  section('Gemini service (mocked SDK)');
  const G = src('services/gemini.ts');
  const SK = src('services/secureKey.ts');
  const prep = IMG.prepareBase64Image(jpeg);
  await test('no key -> no_key error, no request sent', async () => { genCalls = []; await assert.rejects(G.parseTimetableImage(prep), (e) => e.kind === 'no_key'); assert.strictEqual(genCalls.length, 0); });
  await SK.saveApiKey('TESTKEY-not-AIza-prefixed-0123456789');
  await test('keys without an "AIza" prefix are accepted by validation', () => assert.strictEqual(SK.validateKeyFormat('TESTKEY-not-AIza-prefixed-0123456789').ok, true));
  await test('keys with spaces / empty rejected', () => { assert.strictEqual(SK.validateKeyFormat('abc def ghijklmnop').ok, false); assert.strictEqual(SK.validateKeyFormat('   ').ok, false); });
  await test('key is stored in the Keychain mock, nothing written to AsyncStorage', () => { assert.ok([...secure.values()].includes('TESTKEY-not-AIza-prefixed-0123456789')); assert.ok(![...store.values()].some((v) => v.includes('TESTKEY'))); });
  await test('request carries inline image + prompt, default model gemini-4-hydrogen', async () => {
    genCalls = []; genBehaviour = async () => ({ text: '```json\n[{"day":"Monday","subject":"Math","startTime":"09:00","endTime":"10:00"}]\n```' });
    const r = await G.parseTimetableImage(prep);
    assert.strictEqual(r.length, 1);
    const a = genCalls[0].args;
    assert.strictEqual(a.model, 'gemini-4-hydrogen');
    assert.strictEqual(a.contents[0].parts[0].inlineData.mimeType, 'image/jpeg');
    assert.strictEqual(a.contents[0].parts[0].inlineData.data, jpeg);
    assert.strictEqual(typeof a.contents[0].parts[1].text, 'string');
  });
  await test('model is configurable (settings override)', async () => { genCalls = []; await G.parseTimetableImage(prep, 'gemini-custom-x'); assert.strictEqual(genCalls[0].args.model, 'gemini-custom-x'); });
  await test('temporary 503 is retried and then succeeds', async () => {
    let n = 0; genBehaviour = async () => { n++; if (n < 3) throw Object.assign(new Error('overloaded'), { status: 503 }); return { text: '[]' }; };
    const r = await G.parseTimetableImage(prep); assert.deepStrictEqual(r, []); assert.strictEqual(n, 3);
  });
  await test('persistent 503 -> retryable "server" error after limited retries (not "invalid image")', async () => {
    let n = 0; genBehaviour = async () => { n++; throw Object.assign(new Error('overloaded'), { status: 503 }); };
    await assert.rejects(G.parseTimetableImage(prep), (e) => e.kind === 'server' && e.retryable === true && /not a problem|Your image is fine/.test(e.message) && !/invalid/i.test(e.message));
    assert.strictEqual(n, 3);
  });
  await test('401 -> auth error, NOT retried, key never echoed', async () => {
    let n = 0; genBehaviour = async () => { n++; throw Object.assign(new Error('API key not valid: TESTKEY-not-AIza-prefixed-0123456789'), { status: 400 }); };
    await assert.rejects(G.parseTimetableImage(prep), (e) => e.kind === 'auth' && !e.retryable && !e.message.includes('TESTKEY'));
    assert.strictEqual(n, 1);
  });
  for (const [status, kind] of [[401, 'auth'], [403, 'permission'], [404, 'model'], [429, 'quota']]) {
    await test(`HTTP ${status} -> ${kind}`, () => { const f = AI.classifyFailure(Object.assign(new Error('x'), { status }), 'm1'); assert.strictEqual(f.kind, kind); });
  }
  await test('404 message names the model', () => assert.ok(AI.classifyFailure({ status: 404, message: '' }, 'my-model').message.includes('my-model')));
  await test('network failure -> retryable network error', () => { const f = AI.classifyFailure(new TypeError('Network request failed'), 'm'); assert.strictEqual(f.kind, 'network'); assert.strictEqual(f.retryable, true); });
  await test('non-JSON answer -> parse error (retryable), UI never left loading', async () => { genBehaviour = async () => ({ text: 'I cannot read this' }); await assert.rejects(G.parseTimetableImage(prep), (e) => e.kind === 'parse' && e.retryable); });
  await test('empty text answer -> retried then "empty" error', async () => { genBehaviour = async () => ({ text: '' }); await assert.rejects(G.parseTimetableImage(prep), (e) => e.kind === 'empty'); });
  await test('env fallback key used only when nothing saved', async () => { await SK.clearApiKey(); assert.strictEqual((await SK.getApiKey()).source, 'none'); process.env.EXPO_PUBLIC_GEMINI_API_KEY = 'ENV-KEY-0123456789abc'; const k = await SK.getApiKey(); assert.strictEqual(k.source, 'env'); delete process.env.EXPO_PUBLIC_GEMINI_API_KEY; });

  section('Routine parser');
  const rp = (s) => R.parseRoutineLocally(s);
  await test('keeps leading quantities: "10 pushups at 18:00"', () => assert.strictEqual(rp('10 pushups at 18:00').tasks[0].title, '10 pushups'));
  await test('"30 min walk 06:30" keeps "30 min walk"', () => assert.strictEqual(rp('30 min walk 06:30').tasks[0].title, '30 min walk'));
  await test('"Study at 7pm" -> 19:00 and title "Study"', () => { const t = rp('Study at 7pm').tasks[0]; assert.strictEqual(t.time, '19:00'); assert.strictEqual(t.title, 'Study'); });
  await test('"5:30 PM Gym" -> 17:30', () => assert.strictEqual(rp('5:30 PM Gym').tasks[0].time, '17:30'));
  await test('list markers removed: "1. Pack bag 07:30"', () => assert.strictEqual(rp('1. Pack bag 07:30').tasks[0].title, 'Pack bag'));
  await test('no time -> skipped & reported, NOT defaulted to 08:00', () => { const r = rp('Pack bag'); assert.strictEqual(r.tasks.length, 0); assert.strictEqual(r.skipped[0].reason, 'no_time'); });
  await test('mixed lines: valid ones kept, bad one reported', () => { const r = rp('Pack bag 07:30\nCall mom\nRead 9 pm'); assert.strictEqual(r.tasks.length, 2); assert.strictEqual(r.skipped.length, 1); });
  await test('category: "Read a book" -> study (not bag)', () => assert.strictEqual(R.classifyCategory('Read a book'), 'study'));
  await test('category: "Watch media lecture" -> study (not health)', () => assert.strictEqual(R.classifyCategory('Watch media lecture'), 'study'));
  await test('category: "Pack books" -> bag; "Take meds" -> health; "Call mom" -> personal', () => { assert.strictEqual(R.classifyCategory('Pack books'), 'bag'); assert.strictEqual(R.classifyCategory('Take meds'), 'health'); assert.strictEqual(R.classifyCategory('Call mom'), 'personal'); });
  await test('AI rows without a valid time are reported, not defaulted', () => { const r = R.normalizeAiRoutine([{ title: 'A', time: '07:00' }, { title: 'B', time: '' }, { title: 'C', time: '7pm' }]); assert.strictEqual(r.tasks.length, 2); assert.strictEqual(r.tasks[1].time, '19:00'); assert.strictEqual(r.skipped.length, 1); });
  await test('AI failure is NOT silently replaced by the local parser (UI offers a choice) — enforced in screen', () => {
    const s = fs.readFileSync(path.join(SRC, 'screens/DailyFocusScreen.tsx'), 'utf8');
    assert.ok(/Use basic parser/.test(s) && /catch \(e\)/.test(s));
    assert.ok(!/catch[^}]*parseRoutineLocally/.test(s.replace(/\s+/g, ' ')));
  });

  section('Reminder date validation');
  const now = new Date(2026, 11, 5, 12, 0, 0);
  const val = (d, t, o = {}) => REM.validateReminderForm({ title: 'x', dateText: d, timeText: t }, now, { editingExisting: false, ...o });
  await test('2027-02-31 rejected (no rollover)', () => assert.ok(val('2027-02-31', '09:00').error));
  await test('2027-13-05 rejected', () => assert.ok(val('2027-13-05', '09:00').error));
  await test('2028-02-29 (leap day) accepted', () => assert.ok(val('2028-02-29', '09:00').date));
  await test('2027-02-29 (not leap) rejected', () => assert.ok(val('2027-02-29', '09:00').error));
  await test('past date rejected for new reminders', () => assert.ok(val('2026-12-04', '09:00').error));
  await test('valid future accepted', () => assert.ok(val('2026-12-06', '09:00').date));
  await test('editing an expired reminder without changing its time is allowed (saved as expired/disabled)', () => {
    const iso = new Date(2026, 11, 1, 9, 0).toISOString();
    const r = val('2026-12-01', '09:00', { editingExisting: true, originalISO: iso }); assert.strictEqual(r.expired, true); assert.ok(!r.error);
  });
  await test('editing an expired reminder to another PAST time is rejected', () => assert.ok(val('2026-12-02', '09:00', { editingExisting: true, originalISO: new Date(2026, 11, 1, 9, 0).toISOString() }).error));
  await test('expireReminders disables passed reminders but keeps them', () => {
    const list = [{ id: 'a', title: 'a', dateISO: new Date(2026, 11, 1).toISOString(), enabled: true }, { id: 'b', title: 'b', dateISO: new Date(2026, 11, 20).toISOString(), enabled: true }];
    const r = REM.expireReminders(list, now); assert.strictEqual(r.list.length, 2); assert.strictEqual(r.list[0].enabled, false); assert.strictEqual(r.list[1].enabled, true); assert.strictEqual(r.changed, true);
  });

  section('Storage: hydration, persistence, migration, no-overwrite');
  const S = src('services/storage.ts');
  const K = S.STORAGE_KEYS;
  await test('empty storage -> defaults, no problems', async () => { store.clear(); const d = await S.loadAppData(); assert.strictEqual(d.lectures.length, 0); assert.deepStrictEqual(d.settings, DEFAULT_SETTINGS); assert.deepStrictEqual(d.problems, []); });
  await test('persistence round-trip across a simulated restart', async () => {
    store.clear();
    const lecs = [{ id: 'l1', day: 'Saturday', subject: 'Weekend Lab', startTime: '10:00', endTime: '12:00' }];
    await S.saveLectures(lecs); await S.saveSettings({ ...DEFAULT_SETTINGS, theme: 'light', surfaceAppearance: 'solid' });
    const d = await S.loadAppData();
    assert.strictEqual(d.lectures[0].subject, 'Weekend Lab'); assert.strictEqual(d.settings.theme, 'light'); assert.strictEqual(d.settings.surfaceAppearance, 'solid');
  });
  await test('weekend (Saturday/Sunday) lectures load — nothing is hidden', async () => { store.clear(); store.set(K.LECTURES, JSON.stringify([{ id: '1', day: 'Sunday', subject: 'S', startTime: '09:00', endTime: '10:00' }])); assert.strictEqual((await S.loadAppData()).lectures[0].day, 'Sunday'); });
  await test('unreadable storage THROWS (provider then never writes defaults over your data)', async () => { asyncFail = true; await assert.rejects(S.loadAppData(), /disk error/); asyncFail = false; });
  await test('corrupt JSON -> raw copy preserved under a .backup key, defaults used', async () => {
    store.clear(); store.set(K.LECTURES, '{broken json'); const d = await S.loadAppData();
    assert.strictEqual(d.lectures.length, 0); assert.ok(d.problems.length === 1);
    assert.ok([...store.entries()].some(([k, v]) => k.startsWith(K.LECTURES + '.backup.') && v === '{broken json'));
  });
  await test('invalid entries are dropped but a backup of the original is kept', async () => {
    store.clear(); const raw = JSON.stringify([{ id: 'a', day: 'Monday', subject: 'OK', startTime: '09:00', endTime: '10:00' }, null, { day: 'Nope' }, { id: 'c', day: 'Tuesday', subject: 'Bad time', startTime: 'xx', endTime: '10:00' }]);
    store.set(K.LECTURES, raw); const d = await S.loadAppData();
    assert.strictEqual(d.lectures.length, 1); assert.ok(d.problems[0].includes('3 invalid'));
    assert.ok([...store.entries()].some(([k, v]) => k.startsWith(K.LECTURES + '.backup.') && v === raw));
  });
  await test('old stored times in other formats are migrated ("5 PM" -> 17:00)', async () => { store.clear(); store.set(K.LECTURES, JSON.stringify([{ id: 'a', day: 'Mon', subject: 'X', startTime: '5 PM', endTime: '6:30 PM' }])); const d = await S.loadAppData(); assert.strictEqual(d.lectures[0].day, 'Monday'); assert.strictEqual(d.lectures[0].startTime, '17:00'); });
  await test('legacy plaintext API key is surfaced for migration and never kept in settings', async () => {
    store.clear(); store.set(K.SETTINGS, JSON.stringify({ ...DEFAULT_SETTINGS, geminiApiKey: 'OLD-PLAINTEXT-KEY-123456', timetableDaysPerWeek: 5 }));
    const d = await S.loadAppData(); assert.strictEqual(d.legacyApiKey, 'OLD-PLAINTEXT-KEY-123456'); assert.ok(!('geminiApiKey' in d.settings)); assert.ok(!('timetableDaysPerWeek' in d.settings));
    await S.saveSettings(d.settings); assert.ok(!store.get(K.SETTINGS).includes('OLD-PLAINTEXT'));
  });
  await test('settings are validated (bad theme/time/minutes fall back safely)', () => { const n = V.normalizeSettings({ theme: 'neon', morningBagTime: '99:99', lectureReminderMinutesBefore: 5000, surfaceAppearance: 'solid' }).settings; assert.strictEqual(n.theme, 'dark'); assert.strictEqual(n.morningBagTime, '07:00'); assert.strictEqual(n.lectureReminderMinutesBefore, 180); assert.strictEqual(n.surfaceAppearance, 'solid'); });
  await test('writes are serialized in order (last write wins)', async () => { store.clear(); await Promise.all([S.saveRoutine([{ id: '1', title: 'a', time: '07:00', enabled: true }]), S.saveRoutine([{ id: '2', title: 'b', time: '08:00', enabled: true }])]); assert.strictEqual(JSON.parse(store.get(K.ROUTINE))[0].id, '2'); });
  await test('write failures are reported, not thrown into the UI', async () => { let seen = 0; S.setWriteErrorHandler(() => seen++); const orig = mocks['@react-native-async-storage/async-storage'].default.setItem; mocks['@react-native-async-storage/async-storage'].default.setItem = async () => { throw new Error('full'); }; await S.saveRoutine([]); mocks['@react-native-async-storage/async-storage'].default.setItem = orig; assert.strictEqual(seen, 1); });
  await test('resetAll clears every key', async () => { store.set(K.LECTURES, '[]'); await S.clearAllAppData(); assert.ok(!store.has(K.LECTURES)); });

  section('Notification planning (weekday-specific, 64 cap, no stale text)');
  const lec = (id, day, subject, s, e, room) => ({ id, day, subject, startTime: s, endTime: e, room });
  const base = { lectures: [lec('1', 'Monday', 'Physics', '09:00', '10:00', 'B1'), lec('2', 'Tuesday', 'Chemistry', '09:00', '10:00'), lec('3', 'Monday', 'Math', '11:00', '12:00')], routineTasks: [], reminders: [], settings: { ...DEFAULT_SETTINGS, lectureReminderEnabled: false } };
  const planOf = (inp, n = now) => NP.planNotifications(inp, n);
  const mon = planOf(base).planned.find((n) => n.id === 'morning-Monday');
  const tue = planOf(base).planned.find((n) => n.id === 'morning-Tuesday');
  await test('Monday morning text lists Monday classes only', () => { assert.ok(mon.body.includes('Physics') && mon.body.includes('Math') && !mon.body.includes('Chemistry')); });
  await test('Tuesday morning text is different from Monday (no stale weekday text)', () => { assert.ok(tue.body.includes('Chemistry') && !tue.body.includes('Physics')); assert.notStrictEqual(mon.body, tue.body); });
  await test('every summary is a WEEKLY trigger with the correct weekday (Mon=2, Tue=3)', () => { assert.deepStrictEqual([mon.trigger.type, mon.trigger.weekday], ['weekly', 2]); assert.strictEqual(tue.trigger.weekday, 3); });
  await test('Sunday evening prep announces MONDAY\'s classes; Monday evening announces Tuesday\'s', () => { const p = planOf(base).planned; assert.ok(p.find((n) => n.id === 'evening-Sunday').body.includes('Physics')); assert.ok(p.find((n) => n.id === 'evening-Monday').body.includes('Chemistry')); });
  await test('days without classes get no empty alerts', () => assert.ok(!planOf(base).planned.some((n) => n.id === 'morning-Wednesday')));
  await test('Saturday/Sunday classes are scheduled too', () => { const p = planOf({ ...base, lectures: [lec('9', 'Sunday', 'Sun class', '10:00', '11:00')] }).planned; assert.ok(p.find((n) => n.id === 'morning-Sunday').trigger.weekday === 1); });
  await test('lecture reminder fires N minutes before', () => { const p = planOf({ ...base, settings: { ...DEFAULT_SETTINGS, lectureReminderEnabled: true, lectureReminderMinutesBefore: 10, morningBagAlertEnabled: false, eveningPrepEnabled: false } }).planned.find((n) => n.id === 'lecture-1'); assert.deepStrictEqual([p.trigger.hour, p.trigger.minute, p.trigger.weekday], [8, 50, 2]); });
  await test('lecture reminder crossing midnight moves to the previous weekday', () => { const p = planOf({ ...base, lectures: [lec('z', 'Monday', 'Early', '00:05', '01:00')], settings: { ...DEFAULT_SETTINGS, lectureReminderMinutesBefore: 10, morningBagAlertEnabled: false, eveningPrepEnabled: false } }).planned[0]; assert.deepStrictEqual([p.trigger.weekday, p.trigger.hour, p.trigger.minute], [1, 23, 55]); });
  await test('past / disabled reminders are not scheduled; future ones use a DATE trigger', () => {
    const rem = [{ id: 'p', title: 'past', dateISO: new Date(2026, 11, 1).toISOString(), enabled: true }, { id: 'd', title: 'dis', dateISO: new Date(2026, 11, 20).toISOString(), enabled: false }, { id: 'f', title: 'fut', dateISO: new Date(2026, 11, 20).toISOString(), enabled: true }];
    const p = planOf({ ...base, reminders: rem }).planned.filter((n) => n.group === 'reminder'); assert.strictEqual(p.length, 1); assert.strictEqual(p[0].trigger.type, 'date');
  });
  await test('routine tasks are DAILY triggers; disabled ones skipped', () => { const p = planOf({ ...base, routineTasks: [{ id: 'r', title: 'Pack', time: '07:30', enabled: true }, { id: 's', title: 'Off', time: '08:00', enabled: false }] }).planned.filter((n) => n.group === 'routine'); assert.strictEqual(p.length, 1); assert.deepStrictEqual([p[0].trigger.type, p[0].trigger.hour, p[0].trigger.minute], ['daily', 7, 30]); });
  const many = []; DAYS_OF_WEEK.forEach((d, di) => { for (let i = 0; i < 12; i++) many.push(lec(`${di}-${i}`, d, `Subj ${di}-${i}`, `${String(8 + (i % 10)).padStart(2, '0')}:${i < 10 ? '00' : '30'}`, '23:00')); });
  const big = planOf({ lectures: many, routineTasks: Array.from({ length: 15 }, (_, i) => ({ id: 'rt' + i, title: 'T' + i, time: '07:00', enabled: true })), reminders: Array.from({ length: 5 }, (_, i) => ({ id: 'rm' + i, title: 'R' + i, dateISO: new Date(2026, 11, 10 + i).toISOString(), enabled: true })), settings: { ...DEFAULT_SETTINGS, lectureReminderEnabled: true } });
  await test(`respects the iOS 64 limit (${NP.MAX_NOTIFICATIONS} max scheduled, ${big.totalWanted} wanted)`, () => { assert.ok(big.planned.length <= NP.MAX_NOTIFICATIONS && NP.MAX_NOTIFICATIONS <= 64); assert.ok(big.droppedTotal > 0); assert.strictEqual(big.planned.length + big.droppedTotal, big.totalWanted); });
  await test('overflow drops class reminders first; one-time reminders and summaries are kept', () => { assert.strictEqual(big.dropped.reminder, 0); assert.strictEqual(big.dropped.summary, 0); assert.ok(big.dropped.lecture > 0); });
  await test('notification ids are unique (no duplicates)', () => { const ids = big.planned.map((n) => n.id); assert.strictEqual(new Set(ids).size, ids.length); });
  await test('payload for tap handling carries items + target tab', () => { assert.ok(mon.data.items.length === 2 && mon.data.targetTab === 'college'); });

  section('Notification scheduling service (mocked expo-notifications)');
  const sched = []; let cancelled = 0; let perm = { granted: true, status: 'granted', canAskAgain: true };
  mocks['expo-notifications'] = {
    setNotificationHandler() {}, AndroidImportance: { HIGH: 4 }, IosAuthorizationStatus: { PROVISIONAL: 3 },
    SchedulableTriggerInputTypes: { WEEKLY: 'weekly', DAILY: 'daily', DATE: 'date', TIME_INTERVAL: 'timeInterval' },
    getPermissionsAsync: async () => perm, requestPermissionsAsync: async () => { perm = { granted: true, status: 'granted', canAskAgain: true }; return perm; },
    cancelAllScheduledNotificationsAsync: async () => { cancelled++; sched.length = 0; }, scheduleNotificationAsync: async (r) => { await new Promise((x) => setTimeout(x, 1)); sched.push(r); },
    setNotificationChannelAsync: async () => {},
  };
  const N = src('services/notifications.ts');
  await test('permission denied -> nothing scheduled, old alerts cancelled', async () => { sched.length = 0; const r = await N.syncAllNotifications(base, 'denied', now); assert.strictEqual(r.skipped, 'no_permission'); assert.strictEqual(sched.length, 0); });
  await test('permission granted later -> scheduling proceeds (sync is re-run by provider when permission changes)', async () => { const r = await N.syncAllNotifications(base, 'granted', now); assert.ok(r.scheduled > 0 && sched.length === r.scheduled); });
  await test('identifiers are deterministic and unique in the OS queue', () => assert.strictEqual(new Set(sched.map((s) => s.identifier)).size, sched.length));
  await test('rapid edits: older sync is superseded, only the latest plan remains (no duplicates)', async () => {
    const p1 = N.syncAllNotifications(base, 'granted', now);
    const p2 = N.syncAllNotifications({ ...base, lectures: [lec('only', 'Friday', 'Only', '09:00', '10:00')] }, 'granted', now);
    await Promise.all([p1, p2]);
    const expected = new Set(NP.planNotifications({ ...base, lectures: [lec('only', 'Friday', 'Only', '09:00', '10:00')] }, now).planned.map((n) => n.id));
    assert.deepStrictEqual(new Set(sched.map((s) => s.identifier)), expected);
    assert.ok(!sched.some((s) => /Monday|Tuesday/.test(s.identifier)), 'leftovers from the older plan');
  });
  await test('requestPermission: already-denied (cannot ask again) returns denied without prompting', async () => { perm = { granted: false, status: 'denied', canAskAgain: false }; assert.strictEqual(await N.requestPermission(), 'denied'); perm = { granted: true, status: 'granted', canAskAgain: true }; });
  await test('tap dedupe key differs for the same repeating notification delivered on different days', () => {
    const mk = (date) => ({ actionIdentifier: 'x', notification: { date, request: { identifier: 'morning-Monday' } } });
    assert.notStrictEqual(N.responseKey(mk(1000)), N.responseKey(mk(1000 + 7 * 86400000))); assert.strictEqual(N.responseKey(mk(1000)), N.responseKey(mk(1000)));
  });
  await test('payload parser rejects junk and accepts valid data', () => { assert.strictEqual(N.parsePayload(null), null); assert.strictEqual(N.parsePayload({ title: 1 }), null); assert.strictEqual(N.parsePayload(mon.data).targetTab, 'college'); });
  mocks['react-native'].Platform.OS = 'android';
  await test('Android: every trigger carries the configured channel id', async () => { sched.length = 0; await N.syncAllNotifications(base, 'granted', now); assert.ok(sched.length > 0 && sched.every((s) => s.trigger.channelId === 'default')); });
  mocks['react-native'].Platform.OS = 'ios';

  section('Themes: all four combinations');
  const TH = src('theme.ts');
  const hex = (c) => { const m = /^#([0-9a-f]{6})$/i.exec(c); if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)).concat(1); const r = /rgba?\(([^)]+)\)/.exec(c).slice(1)[0].split(',').map(Number); return [r[0], r[1], r[2], r[3] === undefined ? 1 : r[3]]; };
  const blend = (fg, bg) => { const f = hex(fg), b = hex(bg); return '#' + [0, 1, 2].map((i) => Math.round(f[i] * f[3] + b[i] * (1 - f[3])).toString(16).padStart(2, '0')).join(''); };
  const lum = (c) => { const v = hex(c).slice(0, 3).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const combos = [['light', 'glass'], ['dark', 'glass'], ['light', 'solid'], ['dark', 'solid']];
  for (const [mode, surf] of combos) {
    const p = TH.getThemePalette(mode, surf, 'light');
    await test(`${mode}/${surf}: mode + surface resolved independently`, () => { assert.strictEqual(p.isDark, mode === 'dark'); assert.strictEqual(p.isGlass, surf === 'glass'); assert.strictEqual(p.statusBarStyle, mode === 'dark' ? 'light-content' : 'dark-content'); });
    await test(`${mode}/${surf}: root background is ${mode === 'dark' ? 'near-black (no white in dark mode)' : 'light'}`, () => { if (mode === 'dark') assert.ok(lum(p.background) < 0.006 && lum(p.backgroundSecondary) < 0.012, p.background); else assert.ok(lum(p.background) > 0.85); });
    await test(`${mode}/${surf}: contrast ≥ 4.5:1 for all text / control pairs`, () => {
      const surface = blend(p.surface, p.background), input = blend(p.inputBackground, p.background), modal = blend(p.modalBackground, p.background), tab = blend(p.tabBackground, p.background);
      const pairs = { 'textPrimary/surface': [p.textPrimary, surface], 'textSecondary/surface': [p.textSecondary, surface], 'textMuted/surface': [p.textMuted, surface], 'textMuted/background': [p.textMuted, p.background],
        'placeholder/input': [p.placeholder, input], 'textPrimary/input': [p.textPrimary, input], 'accent/background': [p.accent, p.background], 'accent/surface': [p.accent, surface], 'accentText/accent': [p.accentText, p.accent],
        'danger/surface': [p.danger, surface], 'success/surface': [p.success, surface], 'warning/surface': [p.warning, surface], 'textPrimary/modal': [p.textPrimary, modal], 'textSecondary/modal': [p.textSecondary, modal], 'textMuted/tab': [p.textMuted, tab], 'accent/tab': [p.accent, tab],
        'danger/dangerSoft': [p.danger, blend(p.dangerSoft, surface)], 'accent/accentSoft': [p.accent, blend(p.accentSoft, surface)] };
      const bad = Object.entries(pairs).filter(([, [a, b]]) => cr(a, b) < 4.5).map(([k, [a, b]]) => `${k}=${cr(a, b).toFixed(2)}`);
      assert.deepStrictEqual(bad, []);
    });
    await test(`${mode}/${surf}: heading text never equals its surface colour`, () => { assert.notStrictEqual(p.textPrimary.toLowerCase(), p.background.toLowerCase()); assert.ok(cr(p.textPrimary, blend(p.surface, p.background)) > 7); });
  }
  await test('"system" follows the device scheme', () => { assert.strictEqual(TH.getThemePalette('system', 'glass', 'dark').isDark, true); assert.strictEqual(TH.getThemePalette('system', 'solid', 'light').isDark, false); });
  await test('theme + surface are persisted settings (survive restart)', () => { const n = V.normalizeSettings(JSON.parse(JSON.stringify({ ...DEFAULT_SETTINGS, theme: 'light', surfaceAppearance: 'solid' }))).settings; assert.deepStrictEqual([n.theme, n.surfaceAppearance], ['light', 'solid']); });

  section('Static code checks for the freeze / layout / secrets fixes');
  const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
  const allSrc = []; (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : allSrc.push(p); } })(SRC);
  const all = allSrc.map((p) => fs.readFileSync(p, 'utf8')).join('\n') + read('App.tsx');
  await test('GlassModal visibility is a pure prop (no animation-callback unmount state, no runOnJS)', () => { const g = read('src/components/GlassModal.tsx'); assert.ok(!/runOnJS|setRendered|useState/.test(g)); assert.ok(/visible=\{visible\}/.test(g) && /onRequestClose=\{onClose\}/.test(g)); });
  await test('no Modal is rendered inside another Modal (time picker is inline)', () => { for (const f of ['LectureEditModal', 'RoutineTaskModal', 'CustomReminderModal', 'ScanPreviewModal']) assert.ok(!/TimePickerModal/.test(read(`src/components/${f}.tsx`)), f); });
  await test('only GlassModal, DrawerMenu and the camera import RN <Modal> (all visible-prop only)', () => { const users = allSrc.filter((p) => /\bModal\b[^'"]*\}? from 'react-native'|import \{[^}]*\bModal\b[^}]*\} from 'react-native'/.test(fs.readFileSync(p, 'utf8'))); assert.deepStrictEqual(users.map((p) => path.basename(p)).sort(), ['DrawerMenu.tsx', 'GlassModal.tsx', 'PhotoCaptureModal.tsx']); });
  await test('AnimatedPressable: layout style applied to the pressable itself (single element)', () => { const a = read('src/components/AnimatedPressable.tsx'); assert.ok(/createAnimatedComponent\(Pressable\)/.test(a) && /style=\{\[style,/.test(a) && !/<Animated\.View/.test(a)); });
  await test('no deprecated RN SafeAreaView; safe-area-context used', () => { assert.ok(!/SafeAreaView/.test(all)); assert.ok(/useSafeAreaInsets/.test(all) && /SafeAreaProvider/.test(all)); });
  await test('no hard-coded API key / AIza prefix assumption anywhere', () => { assert.ok(!/AIza/.test(all)); assert.ok(!/AIza/.test(read('README.md'))); });
  await test('API key is never written via AsyncStorage / settings (only legacy read for migration)', () => { const s = all.replace(/\/\/.*$/gm, ''); assert.ok(!/geminiApiKey/.test(s.replace(/legacyApiKey[^;]*;/g, '').replace(/o\.geminiApiKey/g, ''))); assert.ok(/expo-secure-store/.test(read('src/services/secureKey.ts'))); });
  await test('only ONE Gemini SDK is used (@google/genai), not @google/generative-ai', () => { assert.ok(!/generative-ai/.test(all) && !/generative-ai/.test(read('package.json'))); assert.ok(/"@google\/genai"/.test(read('package.json'))); });
  await test('no console logging of keys / raw errors', () => assert.ok(!/console\.(log|warn|error)/.test(all)));
  await test('native splash is held (preventAutoHide) and hidden only after hydration + minimum time', () => { const a = read('App.tsx'); assert.ok(/preventAutoHideAsync/.test(a) && /hideAsync/.test(a) && /if \(!ready && !failed\) return;/.test(a)); });
  await test('hydration is not blocked by the permission prompt (permission lives in NotificationCoordinator, after both providers are ready)', () => { const c = read('src/context/AppContext.tsx'); assert.ok(!/requestPermission|getPermissionState/.test(c)); const n = read('src/context/NotificationCoordinator.tsx'); assert.ok(/if \(!ready\) return;/.test(n) && /requestPermission\(\)/.test(n)); });
  await test('writes are gated until a successful load, in BOTH providers (no default overwrite)', () => { const c = read('src/context/AppContext.tsx'); const hc = read('src/context/HealthContext.tsx'); assert.ok((c.match(/writesEnabled\.current/g) || []).length >= 6); assert.ok((hc.match(/writes\.current/g) || []).length >= 11); assert.ok(/writes\.current = false; setLoadError/.test(hc)); });
  await test('every async UI flow resets its loading state in finally/cancel', () => { assert.ok(/finally \{\s*setBusy\(false\)/.test(read('src/screens/DailyFocusScreen.tsx'))); assert.ok(/finally \{\s*if \(token === tokenRef\.current\) setPhase\('idle'\)/.test(read('src/screens/CollegeScreen.tsx'))); assert.ok(/finally \{\s*setKeyBusy\(false\)/.test(read('src/screens/SettingsScreen.tsx'))); assert.ok(/cancelScan/.test(read('src/screens/CollegeScreen.tsx'))); });
  await test('no useless full-screen overlays: background + inactive panes are pointerEvents-safe', () => { assert.ok(/pointerEvents="none"/.test(read('src/components/NeonBackground.tsx'))); assert.ok(/pointerEvents=\{active \? 'auto' : 'none'\}/.test(read('App.tsx'))); });
  await test('tab content is not remounted on tab switch (visited panes stay mounted; background mounted once)', () => { const a = read('App.tsx'); assert.ok(/visited/.test(a)); assert.ok((a.match(/<NeonBackground/g) || []).length === 1); });
  await test('credit text is exact in app + splash generator', () => { assert.ok(read('src/screens/SettingsScreen.tsx').includes('Developed by Fahad Mehmood Dogar')); const g = read('scripts/generate-assets.py'); assert.ok(g.includes("'SMART BAG ASSISTANT'") && g.includes("'Fahad Mehmood Dogar'") && g.includes("'Developed by'")); });
  await test('app.json: native splash (light+dark), bundle id, icon, permissions', () => {
    const j = JSON.parse(read('app.json')).expo; const sp = j.plugins.find((p) => p[0] === 'expo-splash-screen')[1];
    assert.ok(sp.image && sp.dark.image && sp.backgroundColor && sp.dark.backgroundColor); assert.ok(j.ios.bundleIdentifier); assert.ok(j.icon);
    for (const f of [sp.image, sp.dark.image, j.icon]) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
    assert.ok(j.ios.infoPlist.NSCameraUsageDescription && j.ios.infoPlist.NSPhotoLibraryUsageDescription);
  });
  await test('babel config does not list the worklets/reanimated plugin twice', () => assert.ok(!/reanimated\/plugin|worklets\/plugin/.test(read('babel.config.js').replace(/\/\/.*$/gm, ''))));

  await require('./health')({ test, section, src, assert, mocks, fs, path, ROOT, SRC, load, read, TH, hex, blend, lum, cr, store });

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) { console.log('FAILED:\n - ' + failures.join('\n - ')); process.exit(1); }
})().catch((e) => { console.error(e); process.exit(1); });
