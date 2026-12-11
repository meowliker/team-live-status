const num = (v: string | undefined, d: number) => (v && !Number.isNaN(Number(v)) ? Number(v) : d);
const on = (v: string | undefined, d: boolean) => (v === undefined || v === '' ? d : !['0', 'false', 'off', 'no'].includes(v.toLowerCase()));

export const CONFIG = {
  mock: on(process.env.MOCK, false),
  timezone: process.env.TIMEZONE || 'Asia/Kolkata',
  pollMs: num(process.env.POLL_SECONDS, 60) * 1000,
  // On Railway with a volume attached, save to the volume by default so data survives redeploys
  dataDir: process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || '.data',

  jibbleId: process.env.JIBBLE_CLIENT_ID || '',
  jibbleSecret: process.env.JIBBLE_CLIENT_SECRET || '',

  clickupToken: process.env.CLICKUP_TOKEN || '',
  clickupTeamId: process.env.CLICKUP_TEAM_ID || '',

  screenshotChecks: on(process.env.SCREENSHOT_CHECKS, true),
  awayMin: num(process.env.AWAY_MINUTES, 20),
  noShotMin: num(process.env.NO_SCREENSHOT_MINUTES, 30),
  frozenMin: num(process.env.FROZEN_MINUTES, 30),
  // Extra minutes before "no screenshots" when nothing has arrived yet since clock-in / back from break: Jibble's first
  // screenshot can take a while to be taken and uploaded, so 30 min of silence right after clocking in isn't proof
  firstShotGraceMin: num(process.env.FIRST_SHOT_GRACE_MINUTES, 30),

  breakAllowanceMin: num(process.env.BREAK_ALLOWANCE_MINUTES, 90),
  longBreakMin: num(process.env.LONG_BREAK_MINUTES, 45),
  workTargetMin: num(process.env.WORK_TARGET_MINUTES, 420),
  poolIdleAlertMin: num(process.env.POOL_IDLE_ALERT_MINUTES, 15),
  // Wait this long after someone goes on break / clocks out / starts a timer before flagging a ClickUp timer
  // running off the clock, so stopping one a few seconds after the other doesn't trigger an alert
  attentionGraceSec: num(process.env.ATTENTION_GRACE_SECONDS, 60),
  // off = people join the pool only when someone adds them; on = anyone clocked in without a ClickUp timer
  autoPool: on(process.env.AUTO_POOL, false),
  // A running ClickUp timer on a task whose name contains this word puts the person in the pool (empty = off)
  poolTaskWord: (process.env.POOL_TASK_WORD ?? 'pool').trim(),
  // A running ClickUp timer on a task whose name contains one of these (comma separated, any case) pauses the
  // screen checks (blank, frozen, no screenshots): shoots, meetings, explaining a task to someone. Empty = off
  quietTaskWords: (process.env.QUIET_TASK_WORDS ?? 'shoot,meeting,explaining task').split(',').map((w) => w.trim()).filter(Boolean),

  // Slack messages for "Needs attention" (off until a bot token is set)
  slackToken: process.env.SLACK_BOT_TOKEN || '',
  slackRemindMin: num(process.env.SLACK_REMIND_MINUTES, 10),
  // Where to post when someone joins the pool (channel name or id; the bot must be in it). Empty = off
  slackPoolChannel: (process.env.SLACK_POOL_CHANNEL ?? '#creatives').trim(),
  // Who a pool post notifies: "here" = @here (everyone active in the channel), "channel" = @channel (everyone in it)
  slackPoolMention: (process.env.SLACK_POOL_MENTION || 'here').trim().toLowerCase() === 'channel' ? '<!channel>' : '<!here>',
  // Sets: a ClickUp task whose name starts with a number (e.g. "14588", "14589/14410/1") is one set. It counts
  // for the day the person last tracked time on it, once its status contains one of SET_DONE_STATUSES
  setTaskPattern: process.env.SET_TASK_PATTERN || '^\\s*\\d',
  setDoneStatuses: (process.env.SET_DONE_STATUSES ?? 'review,done,complete,closed,approved').split(',').map((w) => w.trim().toLowerCase()).filter(Boolean),
  // Evening Slack post listing who missed their set target (team timezone, HH:MM). Empty = off
  setsReportTime: (process.env.SETS_REPORT_TIME ?? '19:00').trim(),
  setsReportChannel: (process.env.SETS_REPORT_CHANNEL ?? process.env.SLACK_POOL_CHANNEL ?? '#creatives').trim(),
  // Points: everyone starts each month on POINTS_START and loses 1 point per problem (see lib/points.ts)
  pointsStart: num(process.env.POINTS_START, 100),
  // When yesterday's ClickUp rules (behind / added by hand) are checked, team time HH:MM
  pointsCheckTime: (process.env.POINTS_CHECK_TIME || '09:00').trim(),
  // Link to the app in Slack messages
  appUrl: (process.env.APP_URL || 'https://team-live-status-production.up.railway.app').trim().replace(/\/$/, ''),
  pointsRules: (process.env.POINTS_RULES ?? 'frozen,noshots,behind,manual').split(',').map((w) => w.trim().toLowerCase()).filter(Boolean),
  // "behind on ClickUp": at the end of the day, Jibble work time minus ClickUp time is at least this many minutes
  clickupGapMin: num(process.env.CLICKUP_GAP_MINUTES, 60),
  // "time added by hand": a ClickUp entry saved at least this long after it ended, and at least this long itself
  manualEntryLagMin: num(process.env.MANUAL_ENTRY_LAG_MINUTES, 15),
  manualEntryMinMin: num(process.env.MANUAL_ENTRY_MIN_MINUTES, 10),
  // Log the messages instead of sending them (always on in demo mode)
  slackDryRun: on(process.env.SLACK_DRY_RUN, false) || on(process.env.MOCK, false),

  // ── Performance tab (editor KPI scoreboard) ──
  // Only these "I am" names may edit the performance board (manual points, excuses, ROI inputs). Comma separated.
  perfAdmins: (process.env.PERF_ADMINS ?? 'Apurwa').split(',').map((w) => w.trim()).filter(Boolean),
  // Hours target per working day (Mon–Sat), and points per video set.
  kpiHoursPerDay: num(process.env.KPI_HOURS_PER_DAY, 7),
  kpiSetPoints: num(process.env.KPI_SET_POINTS, 1),
  // Winners (a ClickUp status). A creative the ads prove out: full winner and "mild winner". Counted for the
  // assignee, in the month the task was last updated (ClickUp doesn't record when the status changed).
  kpiWinnerStatuses: (process.env.KPI_WINNER_STATUSES ?? 'winner,mild winner').split(',').map((w) => w.trim().toLowerCase()).filter(Boolean),
  kpiWinnerPoints: num(process.env.KPI_WINNER_POINTS, 10),
  kpiMildWinnerPoints: num(process.env.KPI_MILD_WINNER_POINTS, 5),
  // Overdue: a set still in one of these ClickUp statuses after its due date (the editor still holds it). Once it
  // reaches In Review or later it's never counted against them — a late review is the strategist's delay.
  kpiOverdueStatuses: (process.env.KPI_OVERDUE_STATUSES ?? 'assigned,in progress').split(',').map((w) => w.trim().toLowerCase()).filter(Boolean),
  kpiOverduePoints: num(process.env.KPI_OVERDUE_POINTS, -2),
  // The board recomputes once a day after this time (team timezone, HH:MM) so it's fresh each morning.
  perfRefreshTime: (process.env.KPI_REFRESH_TIME ?? '11:30').trim(),
  // Ads/ROAS section. Off until a Meta/Facebook integration is added (then the UI shows ad numbers).
  perfAdsOn: on(process.env.KPI_ADS, false),
};

export const clickupOn = () => CONFIG.mock || !!(CONFIG.clickupToken && CONFIG.clickupTeamId);
export const jibbleOn = () => CONFIG.mock || !!(CONFIG.jibbleId && CONFIG.jibbleSecret);
