# Performance tab — how the KPI scoreboard works

This document explains every rule and calculation behind the **Performance** tab
(the editor/strategist KPI scoreboard). It's written so anyone — not only a
developer — can understand how each person's score is produced and where the
numbers come from.

- **Live page:** the **Performance** tab on https://team-live-status-production.up.railway.app
- **It refreshes automatically** once a day after **11:30 AM IST**, and recomputes on demand (5‑minute cache) whenever someone opens it.
- **Who can edit it:** only managers listed in `PERF_ADMINS` (currently **Apurwa**). Everyone behind the dashboard login can *view* it. Identity is the "I am" name chosen on the board.

---

## 1. Where the data comes from

| Data | Source | Used for |
|---|---|---|
| Hours tracked | ClickUp time entries (per person, for the month) | Hours score, averages |
| Days present | Jibble clock‑ins (monthly report) | "Days present", per‑day averages |
| Sets + tags | ClickUp tasks **due in the month** (whole workspace) | Sets count and set points |
| Overdue (automatic) | ClickUp task status + due date | Overdue penalty |
| Overdue (manual) | **Sets tab** "Status = Not done" + the reason typed there | Overdue penalty with a reason |
| Winners | ClickUp task **status** = `winner` / `mild winner` | Winner bonus |
| Added by hand | Points a manager adds on the Performance tab (`performance.json`) | Manual adjustments |
| Ads / ROAS | **Not connected yet** (needs Meta/Facebook) | Column is blank until then |

Everything is read live with the app's own ClickUp token — no one needs to sign
in to anything. If ClickUp can't be reached, the board falls back to an
estimated set count, shows **0** winners/overdue, and displays a notice rather
than breaking.

---

## 2. The score

A person's **Total** is the sum of five parts:

```
Total = Set points + Hours points + Winner points + Overdue points + Added by hand
```

All point values below are the defaults and can be changed with environment
variables (see §8) — no code change needed.

### 2.1 Video sets

Each **completed** set earns points based on its ClickUp tag:

| Set tag | Points |
|---|---|
| New concept | **+2** |
| AI video | **+2** |
| Winner variation | **+1** |
| Normal / no tag | **+1** |

- A set is counted **once**, at its highest category (new concept / AI video win over winner variation, which wins over normal).
- A task counts as a **set** when it's a creative production task — it has a production/concept tag (`production`, `app-created`, `new concept`, `ai video`, `winner variation`, `long/complicated video`) or a set‑style name (contains `-INS-`, or starts with a number).
- A set counts as **completed** ("made") when its ClickUp status is one of: *in review, done, complete, closed, approved* (or a done/closed status, or a winner status).
- A set is counted in the **month its due date falls in**. Tasks with no due date aren't counted as sets.

### 2.2 Hours vs target

- **Target** = `7 hours` × the number of **working days** (Monday–Saturday) in the month up to today.
- Score = **+1 for every hour over** the target, **−1 for every hour under** it.
- Hours are the ClickUp tracked time for the month. Hours are only scored once a person has tracked some time (otherwise the line shows "–").

### 2.3 Winners

When an ad proves out, its ClickUp task gets a **winner** status:

| Status | Points |
|---|---|
| `winner` | **+10** |
| `mild winner` | **+5** |

- Credited to the task's **assignee(s)** on the roster.
- Counted in the **month ClickUp last updated the task** (ClickUp doesn't record the exact moment a status changes, so "last updated" is the closest honest proxy — this matches how the original scoreboard did it).
- Winners are found across the whole workspace, wherever the task lives (Astrorekha, Quilting, Canva, …).

### 2.4 Overdue  →  **−2 each**

A set is overdue in two situations, and **both** cost 2 points:

1. **Still with the editor, past its due date (automatic).** The set's ClickUp status is **Assigned** or **In progress** *and* its due date has passed.
   - The moment a set reaches **In Review** or any later stage it is **never** counted against the editor again — a late review is the reviewer/strategist's delay, not the editor's.
   - Unassigned sets aren't counted.
2. **Marked "Not done" on the Sets tab (manual).** When you set the **Status** column to **Not done** for a person on a day, that day counts as one overdue set, and the **reason** you type in the Reason column is shown on their Performance card.

The **Overdue** column shows the combined total; expand a person to see the ClickUp count and the Sets‑sheet "Not done" days (with reasons) separately.

### 2.5 Added by hand (manager only)

Managers can add or deduct points for things ClickUp can't see — shoots,
training, behaviour, learnings, etc. — each with a note. A genuine reason
(laptop, power, approved leave) can be **excused**, which keeps the entry visible
but sets it to **0**.

---

## 3. A worked example

> **Deepti**, mid‑month. Working days so far: 18 → target = 18 × 7 = **126 h**.
> - Tracked **131 h** → Hours = **+5**
> - 22 sets closed: 6 new concept (+12), 4 AI video (+8), 12 normal (+12) → Sets = **+32**
> - 1 winner (+10), 1 mild winner (+5) → Winners = **+15**
> - 2 sets still "In progress" past due, and 1 day marked "Not done" → Overdue = 3 × −2 = **−6**
> - Manager added +10 for a shoot → Added by hand = **+10**
>
> **Total = 5 + 32 + 15 − 6 + 10 = +56**

---

## 4. Ranking and crowns

- Only **active** people are ranked (active = tracked some hours, or has sets/winners).
- Ranked by **Total**, highest first. The top three get 🥇 gold, 🥈 silver and 🥉 bronze crowns.

---

## 5. The Slack #creatives report

Separately from the scoreboard, at **7 PM** the app posts a "daily target" message
in the **#creatives** channel listing anyone who missed their set target that day.
For each person it includes the **reason you typed** on the Sets tab (`Reason: …`);
if none was typed, it works one out from that day's Jibble/ClickUp activity.

---

## 6. Monthly refresh and caching

- The board **recomputes once a day after 11:30 AM IST** so it's fresh each morning.
- Opening the tab uses a **5‑minute cache**; past that it recomputes from live ClickUp/Jibble data.
- You can switch months with the **‹ ›** / **This month** / **Last month** controls. The current month is the most accurate (it reflects live ClickUp state); older months reflect whatever ClickUp holds now.

---

## 7. Ads / ROAS (not connected yet)

The **Ads ROAS** column exists but is **blank** (`—`) for everyone. It will fill
in per person automatically once a Meta/Facebook integration is added. Ad numbers
do **not** affect points today. Plan when connected: keep INR amounts in INR and
use Shopify's real revenue ÷ ad spend as the headline ROAS.

---

## 8. Settings (environment variables)

All thresholds are configurable on Railway without code changes:

| Variable | Default | Meaning |
|---|---|---|
| `PERF_ADMINS` | `Apurwa` | "I am" names allowed to edit the board |
| `KPI_HOURS_PER_DAY` | `7` | Hours target per working day (Mon–Sat) |
| `KPI_SET_POINTS` | `1` | Base points per set (tags add more) |
| `KPI_WINNER_POINTS` | `10` | Points for a `winner` |
| `KPI_MILD_WINNER_POINTS` | `5` | Points for a `mild winner` |
| `KPI_WINNER_STATUSES` | `winner,mild winner` | Which statuses count as a winner |
| `KPI_OVERDUE_POINTS` | `-2` | Points lost per overdue set |
| `KPI_OVERDUE_STATUSES` | `assigned,in progress` | Statuses that mean "editor still holds it" |
| `KPI_REFRESH_TIME` | `11:30` | Daily recompute time (team timezone) |
| `KPI_ADS` | `off` | Turns the ads/ROAS section on once Meta is wired in |

---

## 9. Where it lives in the code (for developers)

| File | Responsibility |
|---|---|
| `lib/performance.ts` | Builds the whole scoreboard: pulls the monthly report, computes sets/winners/overdue, applies points, ranks, handles admin edits, runs the daily refresh |
| `lib/clickup.ts` | ClickUp REST client, incl. `perfTasksDueBetween` (sets + overdue) and `perfWinnersUpdatedBetween` (winners) |
| `lib/sets.ts` | The Sets sheet, incl. `notDoneDaysForMonth` (the manual overdue + reason) and the 7 PM Slack report |
| `lib/month.ts` | Monthly hours + attendance the scoreboard builds on |
| `lib/config.ts` | All the `KPI_*` / `PERF_*` settings above |
| `lib/types.ts` | `PerfPerson` / `PerfState` shapes |
| `app/Performance.tsx` | The tab's UI (table, crowns, per‑person breakdown, rules panel) |
| `app/api/performance/route.ts` | `GET` the scoreboard, `POST` an admin edit |

Scoring is defensive: any ClickUp failure is caught and the board degrades
gracefully instead of erroring, so the tab always renders.
