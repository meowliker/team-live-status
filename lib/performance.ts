// Performance (editor KPI scoreboard), native to this app.
//
// This is the "KPI scoreboard" ported from the Claude artifact, computed from the team's OWN ClickUp data
// (the same data the Monthly tab uses) so it shows for everyone with no claude.ai sign-in. Each person earns:
//   - Video sets:  +1 per set closed (see note on tag bonuses below)
//   - Hours:       +1 per hour over the hours target, -1 per hour under it (target = 7h per working day)
//   - Added by hand: manual points a manager (admin) adds or deducts, each excusable
//   - Winners / Overdue / Ads: see "Staged" below — extension points wired but off until configured.
//
// Editing (manual points, excuses, ROI inputs) is ADMIN-ONLY: a POST must carry a `by` name listed in
// CONFIG.perfAdmins (default: Apurwa). The whole app already sits behind DASHBOARD_PASSWORD; within it,
// identity is the "I am" name, same trust model as the Points tab.
//
// Staged (wired, off until set up — see TODOs): winner/mild-winner points and overdue penalties need this
// workspace's ClickUp list + custom-field IDs verified (KPI_* env vars), and the +2 bonus for new-concept /
// AI-video sets needs per-set tags. Ads ROAS needs a Meta/Facebook integration this app doesn't have yet;
// `adsFor()` returns null until then and the UI shows "not connected".

import { SETS_TEAM, TEAM } from '../team.config';
import { CONFIG } from './config';
import { getMonth } from './month';
import { readJson, writeJson } from './store';
import { addDays, todayStr } from './time';
import type { PerfAds, PerfEdit, PerfFile, PerfManual, PerfPerson, PerfState } from './types';

const onPerf = (name: string) => !SETS_TEAM.length || SETS_TEAM.includes(name);
const isAdmin = (name?: string) => !!name && CONFIG.perfAdmins.some((a) => a.toLowerCase() === name.trim().toLowerCase());

// ───────────────────────── storage (performance.json) ─────────────────────────
const g = globalThis as unknown as { __perf?: PerfFile; __perfTimer?: NodeJS.Timeout; __perfCache?: { month: string; at: number; state: PerfState } };
const load = (): PerfFile => (g.__perf ??= { manual: [], roi: {}, ...readJson<Partial<PerfFile>>('performance.json', {}) } as PerfFile);
const save = () => writeJson('performance.json', load());
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Ad performance for a person. Null until a Meta/Facebook integration is added (see Staged above). */
export function adsFor(_name: string, _month: string): PerfAds | null {
  // TODO(ads): when Meta is wired in, return { running, purchases, roas, cpc, ctr, wins, currency, shopifyRoas }.
  return null;
}

/** Working days (Mon–Sat) in the month up to today, used for the hours target. */
function workingDays(dates: string[]): number {
  return dates.filter((d) => {
    const [y, m, dd] = d.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, dd)).getUTCDay() !== 0; // 0 = Sunday
  }).length;
}

/** The full KPI state for a month, computed from the app's own ClickUp/Jibble monthly data. */
export async function summary(month: string, fresh = false): Promise<PerfState> {
  const cache = g.__perfCache;
  if (!fresh && cache && cache.month === month && Date.now() - cache.at < 5 * 60e3) return cache.state;

  const rep = await getMonth(month, fresh);
  const today = todayStr();
  const wd = workingDays(rep.dates);
  const hoursPerDay = CONFIG.kpiHoursPerDay;
  const target = r1(wd * hoursPerDay);
  const f = load();

  const base = rep.people.filter((p) => onPerf(p.name));
  const people: PerfPerson[] = base.map((p) => {
    const hours = r1((p.totalClickup || 0) / 60);
    const sets = p.setsSummary?.total ?? 0;
    const daysPresent = p.daysPresent || 0;
    const active = hours > 0 || sets > 0;

    const setPts = sets * CONFIG.kpiSetPoints;
    const hoursPts = active ? r1(hours - target) : 0;

    // Manual (admin) points for this person this month; excused entries count 0.
    const mine = f.manual.filter((m) => m.name === p.name && m.date.startsWith(month));
    const manualPts = r1(mine.filter((m) => !m.excused).reduce((a, m) => a + m.points, 0));

    // Staged — 0 until configured (see Staged note at the top of the file).
    const winnerPts = 0;
    const overduePts = 0;

    const total = r1(setPts + hoursPts + manualPts + winnerPts + overduePts);
    const roi = f.roi[`${month}_${p.name}`] || null;

    return {
      name: p.name,
      department: p.department,
      active,
      hours,
      sets,
      daysPresent,
      target,
      delta: hoursPts,
      setPts: r1(setPts),
      hoursPts,
      manualPts,
      winnerPts,
      overduePts,
      total,
      avgHours: daysPresent ? r1(hours / daysPresent) : 0,
      perDaySets: daysPresent ? r1(sets / daysPresent) : 0,
      manual: mine.sort((a, b) => b.at.localeCompare(a.at)),
      roi,
      ads: adsFor(p.name, month),
    };
  });

  // Rank the active people by total (desc); inactive get no rank (and no crown).
  people.sort((a, b) => Number(b.active) - Number(a.active) || b.total - a.total || a.name.localeCompare(b.name));
  let rank = 0;
  for (const p of people) p.rank = p.active ? ++rank : null;

  const state: PerfState = {
    month,
    generatedAt: new Date().toISOString(),
    timezone: rep.timezone,
    hoursPerDay,
    workingDays: wd,
    target,
    setPoints: CONFIG.kpiSetPoints,
    admins: CONFIG.perfAdmins,
    adsConnected: CONFIG.perfAdsOn,
    departments: rep.departments,
    people,
    upTo: today,
  };
  g.__perfCache = { month, at: Date.now(), state };
  return state;
}

// ───────────────────────── editing (admin only) ─────────────────────────
/** Add/excuse/delete a manual point, or save ROI inputs. Admin only (checked against CONFIG.perfAdmins). */
export function edit(b: PerfEdit): string | null {
  const by = (b.by || '').trim().slice(0, 60);
  if (!isAdmin(by)) return 'Only a manager can edit the performance board.';
  const f = load();

  if (b.action === 'add') {
    if (!TEAM.some((m) => m.name === b.name) || !onPerf(b.name || '')) return 'Unknown person';
    const points = Number(b.points);
    if (!Number.isFinite(points) || points === 0) return 'Enter a non-zero point value';
    const note = (b.note || '').trim().slice(0, 500);
    const date = b.date && /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : todayStr();
    const entry: PerfManual = { id: newId(), name: b.name!, date, at: new Date().toISOString(), points: r1(points), label: (b.label || 'Added by hand').trim().slice(0, 80), note, by };
    f.manual.push(entry);
  } else if (b.action === 'excuse' || b.action === 'unexcuse') {
    const m = f.manual.find((x) => x.id === b.id);
    if (!m) return 'Not found';
    if (b.action === 'excuse') m.excused = { by, at: new Date().toISOString(), reason: (b.note || '').trim().slice(0, 200) || 'genuine reason' };
    else delete m.excused;
  } else if (b.action === 'delete') {
    const i = f.manual.findIndex((x) => x.id === b.id);
    if (i < 0) return 'Not found';
    f.manual.splice(i, 1);
  } else if (b.action === 'roi') {
    if (!TEAM.some((m) => m.name === b.name)) return 'Unknown person';
    const month = b.date && /^\d{4}-\d{2}$/.test(b.date) ? b.date : todayStr().slice(0, 7);
    const salary = Number(b.salary), ai = Number(b.ai);
    f.roi[`${month}_${b.name}`] = { salaryInr: Number.isFinite(salary) ? salary : 0, aiUsd: Number.isFinite(ai) ? ai : 0, by, at: new Date().toISOString() };
  } else {
    return 'Bad action';
  }
  save();
  g.__perfCache = undefined; // force a recompute next read
  return null;
}

// ───────────────────────── daily 11:30 IST refresh ─────────────────────────
let lastRefresh = '';
async function tick() {
  const nowHm = new Date().toLocaleTimeString('en-GB', { timeZone: CONFIG.timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const today = todayStr();
  if (nowHm < CONFIG.perfRefreshTime || lastRefresh === today) return;
  lastRefresh = today;
  try { await summary(today.slice(0, 7), true); } catch (e) { console.warn(`performance refresh: ${(e as Error).message}`); }
}

/** Recompute the board once a day after KPI_REFRESH_TIME (default 11:30 team time) so it's fresh each morning. */
export function startPerformance() {
  if (g.__perfTimer) return;
  // Clear the stale-day marker on older months rolling over; the interval just checks the clock each minute.
  for (const k of Object.keys(load().roi)) if (k < addDays(todayStr(), -400)) delete load().roi[k];
  g.__perfTimer = setInterval(() => { tick(); }, 60e3);
}
