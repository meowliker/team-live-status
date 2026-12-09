# Team Live: Project Memory

Read this first. It explains what the app does, how it's built, where data lives, how to change it, and why things are the way they are.

## What it is

A single web page that shows a team **live**: who is working, on break, free to assign, or offline, plus daily and weekly reports. It combines two tools the team already uses:

- **Jibble** (time clock): clock-in / break / clock-out, the activity and project picked at clock-in, and periodic screenshots.
- **ClickUp** (task tracker): which task each person's ClickUp timer is running on, and time tracked per task.

**Live URL:** https://team-live-status-production.up.railway.app (hosted on Railway, auto-deploys from `main`)
**Repo:** https://github.com/meowliker/team-live-status

## What users see

| Area | What it shows |
|---|---|
| **Live board** (`/`) | Tiles (Working / In pool / On break / Needs attention / Offline), department filter chips, and panels: **Pool** (people added by hand with **＋ Add to pool**, split by department, with **Assign** and **Remove from pool**), **Needs attention**, **On break**, **Assigned from pool**, **Working now** (with the running ClickUp task), **Offline**, and a **Live feed** of changes. Browser notifications are optional. |
| **Daily** tab | Any date (Today / Yesterday / ‹ › / date picker). Today is the live report: clock-in/out, worked vs target, ClickUp tracked, breaks vs allowance, missed-break and frozen-screen flags, colour timeline. Past days are rebuilt from Jibble + ClickUp history (no screenshot flags) and each row expands to that day's Jibble activities and ClickUp tasks. **Download CSV** per day. |
| **Sets** tab | The daily sets sheet (replaces the Google Sheet) for the people in `SETS_TEAM` (`team.config.ts`): per person Task assigned, No. of sets, Middle OTD, Carry forward, Video (Ai / Non Ai / 50-50), Status, Target hit (auto, with Yes/No override) and Reason. Everyone can edit; saved per cell. Empty "No. of sets" = ClickUp count. Tiles, Slack-message preview, **Import sheet** (CSV), **CSV** per day. Full width (no live feed). |
| **Weekly** tab | Pick a week (This week / Last week / ‹ ›). Team averages, then per person: days in, avg clock-in/out, avg worked per day and days on target, avg break and days over allowance, ClickUp per day and coverage, and a bar per day. Click a row for day-by-day numbers, Jibble activities and top ClickUp tasks. **Download CSV** and **Print**. |
| **Monthly** tab | Pick a month (This month / Last month / ‹ ›), up to today. Team tiles (avg worked, clock-in, break, ClickUp coverage, sets and targets hit, points lost), highlights (most sets, most hours, below the hours target, most points lost), then per person: days, avg in/out, avg and total worked, break, ClickUp, sets, points score and a bar per day. Click a row for week-by-week numbers, points taken, Jibble activities and top ClickUp tasks. **Download CSV** and **Print**. Full width (no live feed). |
| **Points** tab | KPI points per month for everyone: start on `POINTS_START` (100), −1 per problem (frozen screen, no screenshots, behind on ClickUp, ClickUp time added by hand). Each point keeps a note of what was seen; managers add a note, **restore** it when genuine, or take a point by hand with a reason. Worst score first. |
| **Person panel** | Click any name or avatar: their day, timeline, time per Jibble activity + project, and time per ClickUp task. |
| **Slack** (optional) | DMs for *Needs attention* (reminder + managers after `SLACK_REMIND_MINUTES`, "✅ Sorted" when fixed) and pool posts in `SLACK_POOL_CHANNEL` with @here, with "✅ Assigned by …" in the thread. |
| **Slack 7 PM report** | At `SETS_REPORT_TIME` (19:00) one post in `SETS_REPORT_CHANNEL` (#creatives) listing who missed their set target and why; nothing when everyone hit it. |
| **Settings** (`/settings`) | Link each team member to a Jibble person and a ClickUp member by hand (overrides auto matching), or mark them "Not on ClickUp". Lists unlinked Jibble/ClickUp accounts. Warns if data would be wiped on redeploy. |

## Tech stack

- **Next.js 16** (App Router) + **React 19** + **TypeScript 5**. No UI library and no database.
- **sharp** analyses Jibble screenshots (blank and frozen screen detection).
- Plain CSS in `app/globals.css` using CSS variables ("aurora glass" theme: dark by default, light when the device asks for it). Font: Plus Jakarta Sans from Google Fonts (`app/layout.tsx`).
- Node 20+. Runs as a **long-lived server** (`next start`) because a background poller runs inside it. **Do not deploy to serverless** (e.g. Vercel free): the poller and in-memory state need a process that stays on.

## Project structure

```
team.config.ts          ← THE TEAM LIST (names, departments, aliases, clickup:false)
proxy.ts                ← Optional password (HTTP Basic auth) for every page and API
instrumentation.ts      ← Starts the background poller when the server boots
lib/
  config.ts             ← All env vars and their defaults
  engine.ts             ← The core: polls Jibble + ClickUp, matches people, computes states,
                          pool, alerts, day reports, live feed; persists small JSON files
  jibble.ts             ← Jibble API client (OAuth client-credentials), entries, screenshots, image analysis
  clickup.ts            ← ClickUp API client: members, today's timers (+ running timer per person), ranges
  week.ts               ← Week/day history builder (a week of Jibble + ClickUp history) + weekly and daily CSV
  month.ts              ← Monthly report: the weeks touching the month cut to its days, plus sets and points; monthly CSV
  overlap.ts            ← Removes ClickUp time that ran off the clock (Jibble breaks, after clock-out)
  points.ts             ← Points (KPI): rules that take a point, points.json storage, monthly scores, restore/notes
  sets.ts               ← Sets sheet: sets.json storage, target maths, weekly totals, CSV import/export, 7 PM Slack report
  store.ts              ← readJson / writeJson for the small JSON files in DATA_DIR
  alerts.ts             ← Slack rules: Needs-attention DMs, reminders, manager messages, pool channel posts
  slack.ts              ← Slack Web API client (bot token): find users by email, DM, post, thread replies
  time.ts               ← Timezone-aware date helpers (team timezone, not server/browser timezone)
  types.ts              ← Shared types (BoardState, PersonRow, DayReport, WeekReport, …)
  mock.ts               ← Fake data for demo mode (MOCK=1), including past days for the weekly report
app/
  page.tsx → Board.tsx  ← Live board, today's live report (used by Daily) and tabs (client component, polls /api/state every 15s)
  PersonPanel.tsx       ← Side panel opened by clicking a name
  WeekReport.tsx        ← Weekly tab UI
  DailyReport.tsx       ← Daily tab: date navigation; today = live report, past days from /api/week
  MonthReport.tsx       ← Monthly tab UI (reads /api/month)
  PointsBoard.tsx       ← Points tab: score per person, points taken with notes, restore / take by hand
  SetsSheet.tsx         ← Sets tab: the editable daily sheet (reads /api/week, saves to /api/sets)
  format.ts             ← Display helpers (durations, times, initials, avatar gradients)
  settings/             ← Settings page (Jibble/ClickUp linking)
  api/state             ← GET: full board state
  api/action            ← POST: refresh | pick | release | mode (free/busy/auto)
  api/settings          ← GET/POST: manual Jibble/ClickUp links
  api/week              ← GET ?start=YYYY-MM-DD [&format=csv [&day=YYYY-MM-DD]] [&fresh=1]: weekly report, or one day's CSV (sets sheet attached per person)
  api/month             ← GET ?month=YYYY-MM [&format=csv] [&fresh=1]: monthly report or its CSV
  api/sets              ← POST {date,name,field,value}: save one cell · GET ?date=&format=csv: day sheet CSV · GET ?date=&preview=1: Slack text
  api/sets/import       ← POST CSV text: import the old Google Sheet
  api/points            ← GET ?month=YYYY-MM: scores and points taken · POST {action: restore|unrestore|note|take|delete, id?, name?, note?, by?}
```

## How it works

1. **Boot:** `instrumentation.ts` creates the singleton `Engine` (`lib/engine.ts`, stored on `globalThis`) and starts polling every `POLL_SECONDS` (default 60s; 10s in demo mode).
2. **Each poll** (`Engine.doPoll`):
   - Jibble: people (`status eq 'Joined'`), time entries from the last 36h, and new screenshots since the last fetch (each downloaded once and analysed with sharp: *blank* = near-flat image, *signature* = tiny greyscale thumbnail for frozen detection).
   - ClickUp: workspace members (cached 10 min), today's time entries in **one** call, plus **one call per linked person** to `/time_entries/current`. The date-range list doesn't reliably include running timers, so the current-timer endpoint is the source of truth for "is a timer running".
   - Match team members to Jibble people, then to ClickUp members (see *Matching* below).
   - Build a `PersonRow` per person: state (`working` / `break` / `out` from the latest Jibble entry), running timer, pool status, alerts, and the day report (segments, overlays, activities, ClickUp tasks).
   - Compare with the previous poll to push **live feed events**.
   - Run the **Slack** rules (`lib/alerts.ts`) on the new rows, if `SLACK_BOT_TOKEN` is set.
3. **Browser:** `Board.tsx` fetches `/api/state` every 15s and renders it. Buttons POST to `/api/action`.

### Key rules

- **Pool** = clocked in (working **or on a break**) **and** not assigned **and** either added by hand (`mode: free` in `pool.json`) **or** they started a ClickUp timer on a task whose name *starts with* `POOL_TASK_WORD` (default "pool", any case, so "Pool" or "POOL - waiting" but not "Swimming pool ad"). Pool membership is sticky: a break or a paused/stopped timer doesn't take anyone out. People who joined via a Pool timer (`pool.viaTimer`) leave when they start a timer on another task; anyone leaves when assigned, removed by hand, or clocked out. On-break pool members show in the Pool panel (marked "on break"), not the On break panel. `AUTO_POOL=on` also restores the old rule (*Auto* + no ClickUp timer running). Releasing an assigned person puts them back in the pool; clocking out clears it. `PersonRow.poolVia` says why someone is in the pool.
- **ClickUp time off the clock** (during a logged Jibble break, or after a clock-out until the next clock-in or end of day) is removed from ClickUp hours (live board, Daily, Weekly, CSV) and listed with task, times and reason (`lib/overlap.ts`). Not removed: missed (blank-screen) breaks, and time before the day's first clock-in. A live-feed alert fires when someone goes on break or clocks out with a timer running.
- **No screenshots** only fires on evidence: 30 min (`NO_SCREENSHOT_MINUTES`) without one, but if none has arrived at all since clock-in or since they came back from a break, `FIRST_SHOT_GRACE_MINUTES` (30) more, because the first screenshot can be late (Kirti was flagged exactly 30 min after clocking in). With 3+ screenshots the limit is also at least 3x their usual gap. The Points rule uses the same limit.
- **Needs attention** = working and (blank screen ≥ `AWAY_MINUTES` without a break, **or** screen frozen ≥ `FROZEN_MINUTES`, **or** no screenshots ≥ `NO_SCREENSHOT_MINUTES`), **or** a ClickUp timer still running while on break or clocked out, once both the break/clock-out and the timer are older than `ATTENTION_GRACE_SECONDS` (60), so stopping one a few seconds after the other isn't flagged.
- **Screen checks paused** while a ClickUp timer runs on a task whose name contains one of `QUIET_TASK_WORDS` (default `shoot,meeting,explaining task`, any case): no blank/frozen/no-screenshot alert, no Slack message, and that time isn't counted as a missed break or frozen screen. The card shows "🎬 Screen checks paused" (`PersonRow.quiet`). When the timer stops, watching restarts from that moment, so screenshots taken during the shoot don't trigger an alert on return.
- **Frozen screen** = 3+ screenshots in a row that show the same screen, spanning `FROZEN_MINUTES` from the first to the last of them (`jibble.sameScreen`). Each screenshot is reduced to a 96×54 greyscale grid; two screenshots are "the same" when 5 or fewer grid cells changed by 3+ grey levels. Typing a line, editing a few words or a moving timeline playhead changes 10+ cells (also on blurred screenshots); a screen where only the taskbar clock moved changes ≤3. Waiting for the next screenshot never counts towards it, because Jibble sometimes uploads screenshots late. (Until Nov 2026 this averaged a 48×27 thumbnail, which called normal work "frozen".)
- **Blank screen (away)** needs 2+ blank screenshots in a row. A single blank one followed by nothing falls under "no screenshots" instead.
- **Missed break** = a run of blank screenshots during work time ≥ `AWAY_MINUTES`. This is an estimate, because Jibble takes a screenshot roughly every 10 minutes.
- **Worked** = Jibble work time minus missed-break time. **Total break** = logged breaks + missed breaks.
- When someone clocks out, their Free/Busy choice and pool assignment are cleared.
- **Jibble "tasks"** = the activity and project picked at clock-in. Each `In` entry starts a work segment carrying that activity/project.
- **Slack, Needs attention:** one DM per problem (blank screen, frozen screen, no screenshots, ClickUp timer on break, ClickUp timer after clock-out). If still there `SLACK_REMIND_MINUTES` (10) after the DM: a reminder in the thread, and a DM to each name in `SLACK_MANAGERS` (`team.config.ts`; currently Apurwa), never about their own alert. When it clears: "✅ Sorted" in the threads, and no new message about the same thing for 15 min.
- **Slack, pool:** when someone joins the pool, a post in `SLACK_POOL_CHANNEL` (default `#creatives`) with `@here` (or `@channel` if `SLACK_POOL_MENTION=channel`), not individual tags. If they're still in the pool after `POOL_IDLE_ALERT_MINUTES` (15), one reminder in the thread with the same mention. When they leave the pool, a thread reply says why (assigned by X, clocked out, or removed).
- **Sets:** a ClickUp task whose name starts with a number (`SET_TASK_PATTERN`, e.g. "14588", "14589/14410/1") is one set. It counts once its status contains one of `SET_DONE_STATUSES` (review, done, complete, closed, approved), on the **last day the person tracked time on it** (ClickUp is read up to a week past the report week, so a set finished next week isn't counted twice). The status is the task's current status. A typed "No. of sets" always wins over the ClickUp count.
- **Sets targets:** cells are free text like the old sheet; the number is the sum of the numbers outside brackets ("5 + shoot" = 5, "1 + 1 ai automation" = 2, "reworks + 1 (4 sets in 1)" = 1, "pool" = none). **Target = Task assigned + Middle OTD.** Target hit = sets made ≥ target, or No when Status is "Not done"; the Target hit dropdown overrides it. Carry forward is typed (the placeholder suggests target − made); the next day shows "+N carried from last day".
- **Slack, sets report:** once a day after `SETS_REPORT_TIME` (team timezone) a single post in `SETS_REPORT_CHANNEL` lists each person whose target hit is No: "completed X of Y sets; N carried forward", and the typed Reason, or one worked out from Jibble/ClickUp (mid-day sets, shoot/meeting time, pool time, research, short hours, long breaks). Nothing is posted if everyone hit it. The day is marked in `sets.json` (`reported`) so it's never posted twice, even after a restart; edits after the post don't re-post.
- **Points (KPI):** everyone starts each month on `POINTS_START` (100) and loses 1 point per problem (`POINTS_RULES`):
  - `frozen`: the same Jibble screenshot for `FROZEN_MINUTES`+ while working (faked or stagnant screen). One point per frozen stretch.
  - `noshots`: no Jibble screenshots for `NO_SCREENSHOT_MINUTES`+ while clocked in (tracker closed). One point per stretch.
  - `behind`: checked the next morning (after `POINTS_CHECK_TIME`, 09:00 team time) for yesterday: Jibble work time minus ClickUp time ≥ `CLICKUP_GAP_MINUTES` (60). One point per day.
  - `manual`: checked the next morning: a ClickUp entry of `MANUAL_ENTRY_MIN_MINUTES`+ (10) saved `MANUAL_ENTRY_LAG_MINUTES`+ (15) after it ended, i.e. typed in afterwards instead of using the timer. ClickUp's API has no documented timer-vs-manual field, so this uses the entry's `at` (saved) time against its `end`; an entry edited later also counts. One point per entry.
  - Shoot/meeting timers (`QUIET_TASK_WORDS`) pause the screen checks, so they don't cost points. Jibble-only people only get the screen rules.
  - Each point has a stable `key`, so the same problem is never counted twice, even after a restart. Only yesterday is checked, never older days (no back-dated points on first deploy).
  - **Slack:** every point taken is sent as a DM to the people in `POINTS_NOTIFY` (`team.config.ts`, currently Apurwa), with what was seen, the person's score and a link to the Points tab (`APP_URL`). Points taken together (e.g. the 09:00 ClickUp check) come as one message; a point taken by hand is sent straight away.
  - Every point stores what was seen (`detail`). A manager can add a note, **restore** it (genuine: it stays listed, struck through, worth 0), undo that, or take a point by hand with a reason (`other`). The "I am" name on the board is saved as who did it.
- **Monthly report:** not stored. Built from the same weekly data (one week at a time, using the week cache), keeping only dates inside the month, so month and week numbers agree. Averages are per day clocked in. The first load of a month reads 5–6 weeks of history, so it is slower. Points come from `points.json` (nothing before the Points tab existed).
- Module state that both the API routes and the 7 PM timer use (`sets.json` contents, the week cache) lives on `globalThis`, because Next loads modules separately for `instrumentation.ts` and the routes.
- People are found in Slack by trying, in order, the `slack` email on their `team.config.ts` line, their Jibble email, then every email in their `aliases`. Someone not found is re-checked every 30 minutes, and named in a yellow banner on the board. Slack state (open alerts, pool posts) is saved to `alerts.json` so a restart doesn't send duplicates.

### Matching people (Jibble ↔ roster ↔ ClickUp)

1. **Settings-page links win** (`mapping.json`).
2. Otherwise Jibble is matched by exact name, alias, or email; then by "Jibble name starts with roster name + space" if that's unique (so "Nitin" matches "Nitin Sharma").
3. ClickUp is matched by Jibble email, then username/email vs name and aliases, then a unique prefix match.
4. `clickup: false` in `team.config.ts`, or "Not on ClickUp" in Settings, means Jibble only: no ClickUp checks and no warning.

The board shows banners for "Not found in Jibble" and "Not linked to ClickUp". Fix these on the Settings page or with an alias in `team.config.ts`.

## Where data lives

There is **no database**. Everything comes live from Jibble and ClickUp and is held in memory. A few small JSON files are written to `DATA_DIR`:

| File | Contents |
|---|---|
| `mapping.json` | Manual links from the Settings page |
| `alerts.json` | Open Slack alerts and pool posts (so a restart doesn't re-send) |
| `pool.json` | Free/Busy modes and who assigned whom from the pool |
| `shots.json` | Today's analysed screenshots, so a restart doesn't re-download them |
| `points.json` | Every point taken (with what was seen, notes, restores) and the days already checked for ClickUp problems |
| `sets.json` | The sets sheet (per date, per roster name) and the dates the 7 PM Slack report was posted |

- `DATA_DIR` defaults to the Railway volume (`RAILWAY_VOLUME_MOUNT_PATH`) when one is attached, otherwise `.data/`.
- **On Railway, attach a Volume** or these files are wiped on every deploy. The Settings page shows a red warning if they aren't on a volume.
- The **live feed** is memory only and starts empty after a restart.
- The **weekly report** isn't stored. It's rebuilt from Jibble and ClickUp history when requested and cached in memory (5 min for the current week, 1 hour for past weeks).

## Configuration (environment variables)

See `.env.example`. **Never commit real keys.** `.env` is gitignored, and on Railway the keys are set in the service's **Variables** tab.

| Variable | Purpose |
|---|---|
| `JIBBLE_CLIENT_ID`, `JIBBLE_CLIENT_SECRET` | Jibble API credentials (Settings → Integrations → API Credentials). Create them from an **Owner/Admin** account so everyone is visible. |
| `CLICKUP_TOKEN` | ClickUp personal token (`pk_…`). **Must belong to a Workspace Owner/Admin**, otherwise other people's timers return `403 TIMEENTRY_059`. |
| `CLICKUP_TEAM_ID` | Number in the ClickUp URL: `app.clickup.com/<this>/…` |
| `DASHBOARD_USER`, `DASHBOARD_PASSWORD` | Login for the whole app (Basic auth in `proxy.ts`). If no password is set, the app is public. |
| `TIMEZONE` | Team timezone for "today", day boundaries and weeks (default `Asia/Kolkata`) |
| `POLL_SECONDS` | Poll interval (default 60) |
| `SCREENSHOT_CHECKS` | `off` disables blank/frozen screenshot checks |
| `AWAY_MINUTES`, `NO_SCREENSHOT_MINUTES`, `FROZEN_MINUTES` | Alert thresholds |
| `FIRST_SHOT_GRACE_MINUTES` | Extra wait before "no screenshots" when none has arrived yet since clock-in / back from break (default 30) |
| `BREAK_ALLOWANCE_MINUTES` (90), `LONG_BREAK_MINUTES` (45), `WORK_TARGET_MINUTES` (420), `POOL_IDLE_ALERT_MINUTES` (15) | Report and alert thresholds |
| `DATA_DIR` | Where JSON files are saved (see above) |
| `AUTO_POOL` | `off` (default): the pool is filled by hand (and by Pool timers). `on`: anyone clocked in with no ClickUp timer joins automatically |
| `ATTENTION_GRACE_SECONDS` | Grace before a ClickUp timer running on break / after clock-out is flagged (default 60) |
| `QUIET_TASK_WORDS` | Comma-separated words; a running ClickUp timer on a task containing one pauses the screen checks (default `shoot,meeting,explaining task`; empty turns it off) |
| `POOL_TASK_WORD` | A running ClickUp timer on a task whose name starts with this word puts the person in the pool (default `pool`; empty turns it off) |
| `SLACK_BOT_TOKEN` | Slack bot token (`xoxb-…`, scopes `chat:write`, `im:write`, `users:read`, `users:read.email`). Slack is off without it |
| `SLACK_POOL_CHANNEL` | Channel for pool posts (default `#creatives`; the bot must be invited). Empty = no pool posts |
| `SLACK_POOL_MENTION` | `here` (default): pool posts use @here; `channel`: @channel |
| `SLACK_REMIND_MINUTES` | Minutes before the reminder + manager message (default 10) |
| `SETS_REPORT_TIME` | When the missed-target Slack post goes out, team timezone HH:MM (default `19:00`; empty = off) |
| `SETS_REPORT_CHANNEL` | Where it goes (default `SLACK_POOL_CHANNEL`, i.e. `#creatives`) |
| `SET_TASK_PATTERN` | Regex for ClickUp task names that are sets (default `^\s*\d`: starts with a number) |
| `SET_DONE_STATUSES` | Comma-separated status words that count a set as made (default `review,done,complete,closed,approved`) |
| `POINTS_START` | Points everyone starts each month on (default 100) |
| `POINTS_RULES` | Which rules take points (default `frozen,noshots,behind,manual`) |
| `POINTS_CHECK_TIME` | When yesterday's ClickUp rules are checked, team time HH:MM (default `09:00`), so the Slack message arrives in the morning |
| `APP_URL` | Link used in Slack messages (default the Railway URL) |
| `CLICKUP_GAP_MINUTES` | "Behind on ClickUp": Jibble time minus ClickUp time for the day (default 60) |
| `MANUAL_ENTRY_LAG_MINUTES`, `MANUAL_ENTRY_MIN_MINUTES` | "ClickUp time added by hand": saved this long after it ended (15), and at least this long (10) |
| `SLACK_DRY_RUN` | `on` logs Slack messages instead of sending (always on in demo mode) |
| `MOCK=1` | Demo mode with fake data, no keys needed |

## Running it

```bash
npm install
npm run mock                 # demo with fake data → http://localhost:3000
cp .env.example .env         # fill in the keys
npm run dev                  # dev server with real data
npm run build && npm start   # production
npx tsc --noEmit             # typecheck (there is no test suite or linter configured)
```

## Deploying (Railway)

- The Railway service is connected to this GitHub repo and **redeploys automatically on every push to `main`**. Railway runs `npm run build` and `npm start`, and Next uses Railway's `PORT`.
- One-time setup: set the environment variables, add a **Volume** (e.g. mounted at `/data`), and generate a domain.
- Workflow used so far: make changes on a branch, open a PR, merge to `main`, and Railway deploys it.

## Common changes

| Task | How |
|---|---|
| Add a person | Add `{ name, department }` to `TEAM` in `team.config.ts`. Use `aliases: ['their Jibble email or full name']` if the name differs, and `clickup: false` if they don't use ClickUp. |
| Remove a person | Delete their line from `team.config.ts`. Empty departments disappear automatically. |
| Reorder department lanes | `DEPARTMENTS` in `team.config.ts` (departments not listed go at the end) |
| Fix someone not found or not linked | Settings page (no deploy needed, but needs the volume), or an alias in `team.config.ts` |
| Change thresholds or timezone | Environment variables on Railway (no code change) |
| Change the look | `app/globals.css`: colour tokens at the top (`:root` and the light-mode block) |
| Change who's on the Sets tab | `SETS_TEAM` in `team.config.ts` (team list names; empty = everyone). Also limits the Weekly sets column and the 7 PM report. |
| Change who gets the points messages | `POINTS_NOTIFY` in `team.config.ts` (team list names) |
| Change who's told on Slack | `SLACK_MANAGERS` (escalations) in `team.config.ts`, `SLACK_POOL_MENTION` (pool posts) on Railway; message wording in `lib/alerts.ts` |

## Decisions and gotchas

- **Running ClickUp timers:** the date-range `time_entries` list can omit running timers, so `/time_entries/current?assignee=` is called per person and **wins over the list**. That's about 1 + N ClickUp calls per minute, which is inside ClickUp's 100/min limit for ~20 people. Watch this if the team grows a lot (more than ~80 people).
- **ClickUp token must be Owner/Admin**, or the board shows `ClickUp 403 … TIMEENTRY_059` and everyone lands in the pool.
- **Jibble API fields used:** `TimeEntries` with `$select=id,personId,type,time,belongsToDate` and `$expand=activity($select=name),project($select=name)`; `People` with `id,fullName,email,status`; `Screenshots`. Adding unverified fields to `$select` can break every Jibble call, so test carefully.
- **Timezones:** everything "per day" uses the team timezone via `lib/time.ts`, never the server's. Clock times shown in the browser use the viewer's local time.
- **A day without a clock-out** is counted up to midnight (or now for today) in the weekly report.
- **Weekly averages** are per day the person clocked in, so days off don't pull them down.
- **Single instance only:** state lives in one process. Don't scale the Railway service to more than one replica.
- **Security:** set `DASHBOARD_PASSWORD`. Anyone with the login can assign people, change Free/Busy and edit Settings. There is no read-only role yet.

## Change history

1. Initial board: live states, pool, alerts, today's report.
2. Settings page for manual Jibble/ClickUp links; data folder defaults to the Railway volume.
3. Running ClickUp timers read from the current-timer endpoint (fixed people with a running timer showing as idle).
4. `clickup: false` (Jibble-only people) and roster changes.
5. Person panel (Jibble activities + ClickUp tasks per day) and the new aurora theme.
6. Weekly tab with averages, CSV and print.
7. ClickUp time during Jibble breaks removed and flagged; pool made manual (`AUTO_POOL`); Daily tab for any date with per-day CSV.
8. ClickUp time after clock-out removed too; a ClickUp timer on a "Pool" task puts the person in the pool (`POOL_TASK_WORD`).
9. Slack: Needs-attention DMs with reminder + manager escalation, and pool posts in #creatives.
10. Pool posts always tag Chirayu, Nischay and Anurag; one pool reminder after 15 min.
11. Pool membership survives breaks and paused timers; 1-minute grace before flagging a timer left running off the clock.
12. Pool posts use @here instead of tagging people one by one.
13. A ClickUp timer on a shoot / meeting / explaining-task task pauses the screen checks and their Slack messages (`QUIET_TASK_WORDS`).
14. Sets tab (daily sets sheet, ClickUp set counting, Google Sheet import), sets on the Weekly tab and CSV, and the 7 PM missed-target Slack report.
15. Points tab (KPI): −1 per frozen screen, missing screenshots, being behind on ClickUp, or ClickUp time added by hand; notes and restore. Next.js 16.4.2 → 16.4.6 (security fixes).
16. Removed Anay, Chirayu, Kazeem, Mahesh, Nischay, Samriddhi, Santushti and Vidit from the team list.
17. Frozen-screen check rebuilt (finer grid, counts changed areas, needs 3+ identical screenshots) after it flagged people who were working; blank screen needs 2 screenshots; screenshot lookback 45 min; Slack tries every known email for each person.
18. Slack DM to `POINTS_NOTIFY` (Apurwa) for every point taken; ClickUp point checks moved to 09:00.
19. Monthly tab: monthly report per person (hours, breaks, ClickUp, sets, points, week-by-week), highlights, CSV and print.
20. "No screenshots" waits longer (`FIRST_SHOT_GRACE_MINUTES`) when no screenshot has arrived yet since clock-in, and respects a person's own screenshot rhythm, after Kirti was flagged 30 min after clocking in.

## Ideas not built yet

- Read-only login for viewers who shouldn't assign people or edit Settings.
- Editing the team list from the Settings page (it's code-only today).
- Saving daily snapshots so the weekly report can include missed-break and frozen-screen totals (these come from screenshots and aren't rebuilt for past weeks).
