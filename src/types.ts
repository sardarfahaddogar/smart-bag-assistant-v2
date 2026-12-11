export type DayOfWeek =
  | 'Monday'
  | 'Tuesday'
  | 'Wednesday'
  | 'Thursday'
  | 'Friday'
  | 'Saturday'
  | 'Sunday';

export const DAYS_OF_WEEK: readonly DayOfWeek[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

export const DAY_SHORT: Record<DayOfWeek, string> = {
  Monday: 'Mon',
  Tuesday: 'Tue',
  Wednesday: 'Wed',
  Thursday: 'Thu',
  Friday: 'Fri',
  Saturday: 'Sat',
  Sunday: 'Sun',
};

export type ThemeMode = 'light' | 'dark' | 'system';
export type SurfaceAppearance = 'glass' | 'solid';
export type ActiveTab = 'college' | 'focus' | 'fitness';
export type OverlayPage = 'settings' | 'profile' | 'backup' | 'report';

export interface Lecture {
  id: string;
  day: DayOfWeek;
  subject: string;
  startTime: string; // HH:MM (24h)
  endTime: string; // HH:MM (24h)
  room?: string;
  instructor?: string;
  notes?: string;
}

export type RoutineCategory = 'study' | 'health' | 'personal' | 'bag';
export const ROUTINE_CATEGORIES: readonly RoutineCategory[] = ['bag', 'study', 'health', 'personal'];

export interface RoutineTask {
  id: string;
  title: string;
  time: string; // HH:MM (24h)
  enabled: boolean;
  category?: RoutineCategory;
  notes?: string;
}

export interface CustomReminder {
  id: string;
  title: string;
  dateISO: string;
  enabled: boolean;
  notes?: string;
}

export interface AppSettings {
  theme: ThemeMode;
  surfaceAppearance: SurfaceAppearance;
  morningBagAlertEnabled: boolean;
  morningBagTime: string;
  eveningPrepEnabled: boolean;
  eveningPrepTime: string;
  lectureReminderEnabled: boolean;
  lectureReminderMinutesBefore: number;
  /** Optional Gemini model override. Empty string = use default. (The API key is NOT stored here.) */
  geminiModel: string;
}

export type NotificationKind =
  | 'morning_bag' | 'evening_prep' | 'lecture' | 'routine' | 'custom'
  | 'gym_start' | 'gym_end' | 'weekly_checkin' | 'daily_log' | 'monthly_report';

export interface NotificationSummaryPayload {
  kind: NotificationKind;
  title: string;
  subtitle: string;
  items: string[];
  targetTab: ActiveTab;
  /** e.g. the routine task id for a "Done / Skip" card */
  refId?: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  surfaceAppearance: 'glass',
  morningBagAlertEnabled: true,
  morningBagTime: '07:00',
  eveningPrepEnabled: true,
  eveningPrepTime: '21:00',
  lectureReminderEnabled: true,
  lectureReminderMinutesBefore: 10,
  geminiModel: '',
};

// ======================= Fitness / health data =======================
export type DateKey = string; // 'YYYY-MM-DD' (local calendar day)

export interface SetPlan { id: string; weight: number | null; reps: number | null }
export interface PlanExercise { id: string; name: string; sets: SetPlan[]; note?: string }
export interface PlanDay { id: string; title: string; exercises: PlanExercise[] }

export interface FitnessSettings {
  enabled: boolean;
  gymStart: string;
  gymEnd: string;
  notifyLeadMinutes: number;
  checkinEnabled: boolean;
  checkinWeekday: DayOfWeek;
  checkinTime: string;
  /** day of month for the monthly report alert; 0 = last day */
  reportDay: number;
  reportEnabled: boolean;
}
export interface FitnessState {
  plan: PlanDay[];
  settings: FitnessSettings;
  /** index of the plan day that is "next" (advances only when a session is marked Done) */
  nextDayIndex: number;
  planStartDate: DateKey | null;
}

export type GymStatus = 'ready' | 'done' | 'rest';
/** History entry. `exercises` is a COPY taken when the day was marked — later plan edits never touch it. */
export interface GymLogEntry {
  date: DateKey;
  status: GymStatus;
  dayIndex: number;
  dayTitle: string;
  exercises: PlanExercise[];
  updatedAt: string;
}
export interface ManualPR { id: string; exercise: string; weight: number; reps: number; date: DateKey }

export interface BodyCheckin {
  id: string;
  date: DateKey;
  weightKg: number | null;
  waistCm: number | null;
  muacCm: number | null;
  chestCm: number | null;
  heightCm: number | null;
  note?: string;
}

export type TaskStatus = 'done' | 'skipped';
export interface TaskLogEntry { date: DateKey; taskId: string; title: string; status: TaskStatus }

export type QuestionType = 'number' | 'text' | 'yesno';
export interface LogQuestion { id: string; label: string; type: QuestionType; unit?: string; detailLabel?: string }
export interface LogAnswer { value: string; detail?: string }
export interface DailyLogEntry {
  date: DateKey;
  answers: Record<string, LogAnswer>;
  /** questions added "for today only" live inside the entry */
  extraQuestions: LogQuestion[];
}
export interface DailyLogState {
  questions: LogQuestion[];
  entries: DailyLogEntry[];
  notifyEnabled: boolean;
  notifyTime: string;
}

export interface Profile {
  name: string;
  age: number | null;
  heightCm: number | null;
  goalWeightKg: number | null;
  notes: string;
}

export interface PhotoEntry { id: string; date: DateKey; pose: string; createdAt: string }
export interface AiAnalysis { summary: string; wins: string[]; improvements: string[]; photoNotes: string[]; nextFocus: string[] }
export interface ReportCacheEntry { monthKey: string; generatedAt: string; analysis: AiAnalysis }
