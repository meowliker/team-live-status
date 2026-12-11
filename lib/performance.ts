// Performance (editor KPI scoreboard), native to this app.
//
// This is the "KPI scoreboard" ported from the Claude artifact, computed from the team's OWN ClickUp data
// (the same data the Monthly tab uses) so it shows for everyone with no claude.ai sign-in. Each person earns:
//   - Video sets:  +1 per set closed, +2 if tagged "new concept" or "ai video", +1 if "winner variation"
//   - Hours:       +1 per hour over the hours target, -1 per hour under it (target = 7h per working day)
//   - Winners:     +10 per ClickUp "winner" status, +5 per "mild winner", in the month it was marked
//   - Overdue:     -2 per set still Assigned / In progress after its due date (the editor still holds it)
//   - Added by hand: manual points a manager (admin) adds or deducts, each excusable
//
// Sets, winners and overdue are read live from ClickUp with the app's own token (lib/clickup.ts): tasks due in
// the month (sets + overdue) across the workspace, and winner/mild-winner tasks by status. If ClickUp can't be
// read, the board falls back to the tracked-time set count and shows 0 winners/overdue rather than breaking.
//
// Editing (manual points, excuses, ROI inputs) is ADMIN-ONLY: a POST must carry a `by` name listed in
// CONFIG.perfAdmins (default: Apurwa). The whole app already sits behind DASHBOARD_PASSWORD; within it,
// identity is the "I am" name, same trust model as the Points tab.
//
// Staged (off until set up): Ads ROAS needs a Meta/Facebook integration this app doesn't have yet;
// `adsFor()` returns null until then and the UI shows "not connected".

import { SETS_TEAM, TEAM } from '../team.config';
import { CONFIG, clickupOn } from './config';
import * as clickup from './clickup';
import { engine } from './engine';
import { getMonth } from './month';
import { notDoneDaysForMonth } from './sets';
import { readJson, writeJson } from './store';
import { addDays, startOfDay, todayStr } from './time';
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

// A set counts as done (made) when its status is one of SET_DONE_STATUSES, a done/closed type, or a winner.
const isDoneStatus = (status: string, type: string) =>
  ['done', 'closed'].includes(type) || CONFIG.setDoneStatuses.some((w) => status.includes(w)) || CONFIG.kpiWinnerStatuses.includes(status);
// A set is "held" by the editor (so it can be overdue) only in these statuses (Assigned / In progress).
const isHeldStatus = (status: string) => CONFIG.kpiOverdueStatuses.includes(status);
const normTag = (t: string) => t.toLowerCase().replace(/[^a-z]/g, '');
// Only creative production tasks are sets. Everything real has a production/concept tag or an …-INS-… / numeric name.
const CREATIVE_TAGS = ['production', 'appcreated', 'newconcept', 'aivideo', 'winnervariation', 'longcomplicatedvideo'];
const setNameRe = (() => { try { return new RegExp(CONFIG.setTaskPattern, 'i'); } catch { return /^\s*\d/; } })();
const isSetTask = (t: clickup.PerfTask) => {
  const tags = t.tags.map(normTag);
  return CREATIVE_TAGS.some((c) => tags.includes(c)) || /-ins-/i.test(t.name) || setNameRe.test(t.name);
};
// One tag category per set (highest first): new concept / AI video +2, winner variation +1, otherwise +1.
function setTag(tags: string[]): { bucket: 'newConcept' | 'aiVideo' | 'winnerVar' | 'normalSets'; pts: number } {
  const t = tags.map(normTag);
  if (t.includes('newconcept')) return { bucket: 'newConcept', pts: 2 };
  if (t.includes('aivideo')) return { bucket: 'aiVideo', pts: 2 };
  if (t.includes('winnervariation')) return { bucket: 'winnerVar', pts: 1 };
  return { bucket: 'normalSets', pts: 1 };
}

type Agg = { setsCount: number; setPts: number; winners: number; mildWinners: number; overdue: number; newConcept: number; aiVideo: number; winnerVar: number; normalSets: number };
const emptyAgg = (): Agg => ({ setsCount: 0, setPts: 0, winners: 0, mildWinners: 0, overdue: 0, newConcept: 0, aiVideo: 0, winnerVar: 0, normalSets: 0 });

/**
 * Winners, overdue sets and tag-weighted set counts for the month, straight from ClickUp (the same data the
 * artifact used). Keyed by roster name. Returns ok=false (and empty) if ClickUp can't be read, so the board
 * falls back to the tracked-time set count instead of breaking.
 */
async function clickupKpis(month: string, dates: string[]): Promise<{ ok: boolean; byName: Map<string, Agg> }> {
  const byName = new Map<string, Agg>();
  if (CONFIG.mock || !clickupOn() || !dates.length) return { ok: false, byName };

  // ClickUp user id → roster name (respecting Settings-page links and Jibble-only people), Performance people only.
  const idToName = new Map<number, string>();
  try {
    for (const r of engine().roster()) if (r.cu?.id && !r.jibbleOnly && onPerf(r.member.name)) idToName.set(r.cu.id, r.member.name);
  } catch { /* engine not ready */ }
  if (!idToName.size) return { ok: false, byName };

  const monthOf = (ms: number) => todayStr(new Date(ms)).slice(0, 7);
  const fromMs = startOfDay(dates[0]).getTime();
  const toMs = Math.min(Date.now(), startOfDay(addDays(dates[dates.length - 1], 1)).getTime());
  const now = Date.now();
  const A = (name: string) => { if (!byName.has(name)) byName.set(name, emptyAgg()); return byName.get(name)!; };
  const names = (ids: number[]) => ids.map((id) => idToName.get(id)).filter((n): n is string => !!n);

  try {
    const [due, wins] = await Promise.all([
      clickup.perfTasksDueBetween(fromMs, toMs),
      clickup.perfWinnersUpdatedBetween(CONFIG.kpiWinnerStatuses, fromMs, toMs),
    ]);

    for (const t of due) {
      if (!isSetTask(t) || t.due === null || monthOf(t.due) !== month) continue;
      const who = names(t.assignees);
      if (!who.length) continue;
      if (isDoneStatus(t.status, t.statusType)) {
        const tag = setTag(t.tags);
        for (const n of who) { const a = A(n); a.setsCount++; a.setPts += tag.pts; a[tag.bucket]++; }
      } else if (isHeldStatus(t.status) && t.due < now) {
        for (const n of who) A(n).overdue++;
      }
    }

    for (const t of wins) {
      if (monthOf(t.updated) !== month) continue;
      const who = names(t.assignees);
      const mild = t.status.includes('mild');
      for (const n of who) { const a = A(n); if (mild) a.mildWinners++; else a.winners++; }
    }
    return { ok: true, byName };
  } catch (e) {
    console.warn(`performance ClickUp: ${(e as Error).message}`);
    return { ok: false, byName: new Map() };
  }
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
  const { ok: clickupOk, byName: kpi } = await clickupKpis(month, rep.dates);

  const base = rep.people.filter((p) => onPerf(p.name));
  const people: PerfPerson[] = base.map((p) => {
    const hours = r1((p.totalClickup || 0) / 60);
    const daysPresent = p.daysPresent || 0;
    const a = kpi.get(p.name);

    // Sets + tag points from ClickUp; fall back to the tracked-time set count if ClickUp couldn't be read.
    const sets = clickupOk ? (a?.setsCount ?? 0) : (p.setsSummary?.total ?? 0);
    const setPts = clickupOk ? r1(a?.setPts ?? 0) : r1(sets * CONFIG.kpiSetPoints);
    const winners = a?.winners ?? 0;
    const mildWinners = a?.mildWinners ?? 0;
    // Overdue = ClickUp (still Assigned/In progress past due) + days marked "Not done" on the Sets sheet.
    const overdueClickup = a?.overdue ?? 0;
    const notDone = notDoneDaysForMonth(p.name, month);
    const overdue = overdueClickup + notDone.length;

    const active = hours > 0 || sets > 0 || winners > 0 || mildWinners > 0;
    const hoursPts = active ? r1(hours - target) : 0;
    const winnerPts = r1(winners * CONFIG.kpiWinnerPoints + mildWinners * CONFIG.kpiMildWinnerPoints);
    const overduePts = r1(overdue * CONFIG.kpiOverduePoints);

    // Manual (admin) points for this person this month; excused entries count 0.
    const mine = f.manual.filter((m) => m.name === p.name && m.date.startsWith(month));
    const manualPts = r1(mine.filter((m) => !m.excused).reduce((s, m) => s + m.points, 0));

    const total = r1(setPts + hoursPts + winnerPts + overduePts + manualPts);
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
      setPts,
      hoursPts,
      manualPts,
      winnerPts,
      overduePts,
      total,
      avgHours: daysPresent ? r1(hours / daysPresent) : 0,
      perDaySets: daysPresent ? r1(sets / daysPresent) : 0,
      winners,
      mildWinners,
      overdue,
      overdueClickup,
      notDone,
      newConcept: a?.newConcept ?? 0,
      aiVideo: a?.aiVideo ?? 0,
      winnerVar: a?.winnerVar ?? 0,
      normalSets: a?.normalSets ?? 0,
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
    winnerPoints: CONFIG.kpiWinnerPoints,
    mildWinnerPoints: CONFIG.kpiMildWinnerPoints,
    overduePoints: CONFIG.kpiOverduePoints,
    admins: CONFIG.perfAdmins,
    adsConnected: CONFIG.perfAdsOn,
    clickupOk,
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
