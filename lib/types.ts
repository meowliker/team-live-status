export type JibblePerson = { id: string; name: string; email: string | null };
export type JibbleEntry = {
  personId: string;
  type: 'In' | 'StartBreak' | 'Out';
  time: string;
  belongsToDate: string;
  activity?: { name: string } | null;
  project?: { name: string } | null;
};
export type Shot = { id: string; personId: string; time: string; blank: boolean; sig?: string };

export type ClickupMember = { id: number; email: string | null; username: string | null };
export type Timer = { task: string; url: string | null; status: string | null; startedAt: string };
export type TaskTime = { name: string; url: string | null; minutes: number; running: boolean };
/** One stretch of ClickUp timer time (ms since epoch) */
export type ClickupSpan = { from: number; to: number; task: string; url: string | null };
/** ClickUp timer time that ran while off the clock in Jibble: on a break or after clock-out (removed from ClickUp hours) */
export type OffClockSpan = { task: string; from: string; to: string; minutes: number; reason: 'break' | 'out' };
export type TimerInfo = { running: Timer | null; trackedTodayMin: number; tasks?: TaskTime[]; entries?: ClickupSpan[] };

export type Segment = { kind: 'work' | 'break'; from: string; to: string; activity?: string | null; project?: string | null };
/** Time on one Jibble activity + project today */
export type ActivityTime = { activity: string | null; project: string | null; minutes: number; current: boolean };
export type Overlay = { kind: 'away' | 'frozen' | 'nodata'; from: string; to: string; shots?: number; ongoing?: boolean };
export type DayReport = {
  firstIn: string | null;
  lastOut: string | null;
  worked: number;
  breakLogged: number;
  missed: number;
  untracked: number;
  frozen: number;
  realWorked: number;
  totalBreak: number;
  overBreak: number;
  segments: Segment[];
  overlays: Overlay[];
  activities: ActivityTime[];
};

export type PersonRow = {
  id: string;
  name: string;
  department: string;
  jibbleName: string;
  state: 'working' | 'break' | 'out';
  since: string | null;
  inToday: boolean;
  mode: 'auto' | 'free' | 'busy';
  pick: { by: string; at: string } | null;
  inPool: boolean;
  poolVia: 'hand' | 'clickup' | 'auto' | null; // added by someone, ClickUp timer on a "pool" task, or AUTO_POOL
  poolSince: string | null;
  clickupLinked: boolean;
  jibbleOnly: boolean;
  timer: Timer | null;
  trackedTodayMin: number | null;
  clickupTasks: TaskTime[] | null;
  clickupOffClock: { minutes: number; spans: OffClockSpan[] } | null;
  timerWhileOff: boolean;
  /** ClickUp task (shoot, meeting, …) that's pausing their screen checks right now, if any */
  quiet: string | null;
  away: { since: string; minutes: number } | null;
  frozen: { since: string; minutes: number; shots: number } | null;
  noScreenshots: number | null;
  noShotsSince: string | null; // when the screenshots stopped (last screenshot, or the clock-in)
  blankStreak: number;
  day: DayReport | null;
};

export type BoardEvent = { time: string; name: string; text: string; kind: string };

export type BoardState = {
  updatedAt: string | null;
  errors: string[];
  notices: string[];
  mock: boolean;
  clickup: boolean;
  screenshots: boolean;
  timezone: string;
  autoPool: boolean;
  settings: { awayMin: number; frozenMin: number; breakAllowanceMin: number; workTargetMin: number; longBreakMin: number; poolIdleAlertMin: number };
  departments: string[];
  people: PersonRow[];
  events: BoardEvent[];
};

/** Manual links set on the Settings page, keyed by roster name. Missing = match automatically. */
export type Mapping = Record<string, { jibble?: string; clickup?: number | 'none' }>;

export type SettingsState = {
  mock: boolean;
  clickup: boolean;
  updatedAt: string | null;
  errors: string[];
  storage: { dir: string; persistent: boolean | null };
  roster: {
    name: string;
    department: string;
    jibble: { id: string | null; name: string | null; manual: boolean };
    clickup: { id: number | null; name: string | null; manual: boolean; none: boolean; locked: boolean };
  }[];
  jibblePeople: JibblePerson[];
  clickupMembers: ClickupMember[];
};

/** One person's day inside the weekly report. Times of day are minutes after midnight (team timezone). */
export type WeekDay = {
  date: string;
  firstIn: number | null;
  lastOut: number | null;
  worked: number;
  breaks: number;
  clickup: number | null; // ClickUp time, minus anything that ran during a break
  clickupOffClock: number | null; // ClickUp time removed because it ran during a break
  offClock: OffClockSpan[];
  segments: Segment[];
  activities: { activity: string | null; project: string | null; minutes: number }[];
  tasks: { name: string; url: string | null; minutes: number }[];
  manual: ManualEntry[]; // ClickUp time added by hand that day
};

/** A ClickUp time entry that was added by hand (saved well after it ended) rather than recorded with the timer */
export type ManualEntry = { id: string; task: string; url: string | null; from: string; to: string; minutes: number; addedAt: string };

/** A ClickUp set (task named with a number) in review/done, counted on the last day the person tracked time on it */
export type SetTask = { name: string; url: string | null; status: string };

/** One person's row in the sets sheet for one day, as typed (free text, like the old Google Sheet) */
export type SetRow = {
  assigned?: string; // "Task assigned": 2, "5 + shoot", "pool", "reworks + 1"
  made?: string; // "No. of sets" typed by hand; empty = ClickUp count
  middle?: string; // "Middle OTD set": sets assigned in the middle of the day (added to the target)
  carry?: string; // "No. of carry forward sets": left over, to be made the next day
  video?: string; // Ai / Non Ai / 50-50
  status?: string; // Done / Not done
  hit?: string; // "yes" / "no" overrides the automatic target check
  reason?: string; // why the target was missed
};

/** A day in the sets sheet, with the numbers worked out */
export type SetDay = SetRow & {
  date: string;
  clickup: SetTask[] | null; // sets found in ClickUp (null = not on ClickUp)
  madeNum: number | null; // typed number, or the ClickUp count
  target: number | null; // assigned + middle OTD (null = no number assigned, e.g. "pool")
  carryNum: number | null;
  autoHit: boolean | null; // made ≥ target (or "Not done")
  isHit: boolean | null; // after the Yes/No override
  carriedIn: number | null; // carry forward from the previous day
  autoReason?: string; // reason worked out from Jibble/ClickUp, used when none is typed (only when missed)
};

export type SetsSummary = {
  total: number; // sets made this week
  days: number; // days with sets recorded
  avg: number | null; // sets per day
  targetDays: number; // days with a number assigned
  hitDays: number;
  carry: number;
  video: Record<string, number>;
};

export type PersonWeek = {
  name: string;
  department: string;
  jibbleName: string;
  days: (WeekDay | null)[]; // one per date in the week, null = not in
  daysPresent: number;
  avgIn: number | null;
  avgOut: number | null;
  totalWorked: number;
  avgWorked: number;
  daysOnTarget: number;
  totalBreak: number;
  avgBreak: number;
  daysOverBreak: number;
  totalClickup: number | null;
  avgClickup: number | null;
  totalClickupOffClock: number | null;
  activities: { activity: string | null; project: string | null; minutes: number }[];
  tasks: { name: string; url: string | null; minutes: number }[];
  /** ClickUp sets per date (only for people on ClickUp) */
  cuSets: Record<string, SetTask[]> | null;
  /** The sets sheet, one per date (added when the report is sent, so edits show straight away) */
  sets?: SetDay[];
  setsSummary?: SetsSummary;
};

export type WeekReport = {
  weekStart: string;
  dates: string[];
  generatedAt: string;
  timezone: string;
  clickup: boolean;
  mock: boolean;
  settings: { workTargetMin: number; breakAllowanceMin: number };
  departments: string[];
  people: PersonWeek[];
  notFound: string[];
  errors: string[];
  /** The 7 PM Slack post about missed set targets: when, where, and the dates it was already posted */
  setsReport?: { time: string; channel: string; on: boolean; sent: Record<string, string> };
};

/** One week's slice of a month (only the days inside that month) */
export type MonthWeek = {
  from: string;
  to: string;
  daysPresent: number;
  totalWorked: number;
  avgWorked: number;
  avgBreak: number;
  totalClickup: number | null;
  sets: number | null; // sets made (null = not on the sets sheet, or nothing recorded)
  targetDays: number;
  hitDays: number;
};

export type PersonMonth = Omit<PersonWeek, 'cuSets' | 'sets'> & {
  weeks: MonthWeek[];
  points: PointsPerson | null;
};

export type MonthReport = {
  month: string; // YYYY-MM
  dates: string[]; // every date of the month up to today
  generatedAt: string;
  timezone: string;
  clickup: boolean;
  settings: { workTargetMin: number; breakAllowanceMin: number };
  departments: string[];
  pointsStart: number;
  people: PersonMonth[];
  notFound: string[];
  errors: string[];
};

/** Points: why a point was taken */
export type PointsRule = 'frozen' | 'noshots' | 'behind' | 'manual' | 'other';

/** One point taken from someone. `restored` = a manager decided it was genuine and gave the point back. */
export type Deduction = {
  id: string;
  key: string; // what it was for, so the same problem is never counted twice (also after a restart)
  name: string; // team list name
  date: string; // YYYY-MM-DD (team timezone) the problem happened
  at: string; // when the point was taken
  rule: PointsRule;
  detail: string; // what the app saw, e.g. "Screen didn't change for 32 min (4 identical screenshots) from 14:10"
  note?: string; // the manager's note
  addedBy?: string; // for points taken by hand
  restored?: { by: string; at: string };
};

export type PointsPerson = {
  name: string;
  department: string;
  score: number; // start − points taken (not counting restored ones)
  taken: number;
  restored: number;
  byRule: Partial<Record<PointsRule, number>>;
  deductions: Deduction[]; // newest first
};

export type PointsState = {
  month: string; // YYYY-MM
  start: number;
  rules: string[]; // which automatic rules are on
  settings: { frozenMin: number; noShotMin: number; clickupGapMin: number; manualLagMin: number; checkTime: string; notify: string[] };
  lastDailyCheck: string | null; // the last day checked for ClickUp problems
  departments: string[];
  people: PointsPerson[];
};

// ───────────────────────── Performance (editor KPI scoreboard) ─────────────────────────
export type PerfManual = {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD
  at: string; // ISO when added
  points: number; // + adds, − deducts
  label: string;
  note: string;
  by: string;
  excused?: { by: string; at: string; reason: string };
};

export type PerfRoi = { salaryInr: number; aiUsd: number; by: string; at: string };

export type PerfAds = {
  running: number;
  purchases: number;
  roas: number;
  cpc: number;
  ctr: number;
  wins: number;
  currency: string; // kept native, e.g. "INR" or "USD"
  shopifyRoas: number | null;
};

export type PerfPerson = {
  name: string;
  department: string;
  active: boolean;
  rank?: number | null;
  hours: number;
  sets: number;
  daysPresent: number;
  target: number;
  delta: number;
  setPts: number;
  hoursPts: number;
  manualPts: number;
  winnerPts: number;
  overduePts: number;
  total: number;
  avgHours: number;
  perDaySets: number;
  // Winners and overdue counts (from ClickUp), and the set tag breakdown.
  winners: number; // full winners (+kpiWinnerPoints each)
  mildWinners: number; // mild winners (+kpiMildWinnerPoints each)
  overdue: number; // total overdue: ClickUp (still Assigned/In progress past due) + Sets-sheet "Not done" days (−kpiOverduePoints each)
  overdueClickup: number; // overdue from ClickUp status alone
  notDone: { date: string; reason: string }[]; // days marked "Not done" on the Sets sheet, with the typed reason
  newConcept: number;
  aiVideo: number;
  winnerVar: number;
  normalSets: number;
  manual: PerfManual[];
  roi: PerfRoi | null;
  ads: PerfAds | null;
};

export type PerfState = {
  month: string;
  generatedAt: string;
  timezone: string;
  hoursPerDay: number;
  workingDays: number;
  target: number;
  setPoints: number;
  winnerPoints: number;
  mildWinnerPoints: number;
  overduePoints: number;
  admins: string[];
  adsConnected: boolean;
  clickupOk: boolean; // whether winners/overdue/sets were read live from ClickUp (false = estimated from tracked time)
  departments: string[];
  people: PerfPerson[];
  upTo: string;
};

export type PerfFile = { manual: PerfManual[]; roi: Record<string, PerfRoi> };

export type PerfEdit = {
  action: 'add' | 'excuse' | 'unexcuse' | 'delete' | 'roi';
  id?: string;
  name?: string;
  points?: number | string;
  label?: string;
  note?: string;
  date?: string;
  salary?: number | string;
  ai?: number | string;
  by?: string;
};
