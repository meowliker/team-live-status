'use client';

import { useCallback, useEffect, useState } from 'react';
import type { PerfManual, PerfPerson, PerfState } from '@/lib/types';
import { DEPT_COLORS, initials } from './format';

const monthLabel = (m: string) => new Date(m + '-15T12:00:00Z').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const shiftMonth = (m: string, n: number) => {
  const [y, mo] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1 + n, 15)).toISOString().slice(0, 7);
};
const sg = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(Math.round(n * 10) / 10);
const f1 = (n: number) => (Math.round(n * 10) / 10).toLocaleString('en-US', { maximumFractionDigits: 1 });

/** Gold / silver / bronze crown for the top three, biggest for first place down to smallest for third. */
function Crown({ rank }: { rank: number }) {
  if (rank !== 1 && rank !== 2 && rank !== 3) return null;
  const col = rank === 1 ? { f: '#F0C000', s: '#C99A00' } : rank === 2 ? { f: '#C4C8D0', s: '#9298A2' } : { f: '#CD7F32', s: '#A0632A' };
  const sz = rank === 1 ? 26 : rank === 2 ? 20 : 16;
  return (
    <svg viewBox="0 0 24 22" width={sz} height={Math.round((sz * 22) / 24)} style={{ verticalAlign: 'middle' }} aria-label={`Rank ${rank}`}>
      <path d="M3 17 L1 6 L7.5 10.5 L12 3 L16.5 10.5 L23 6 L21 17 Z" fill={col.f} stroke={col.s} strokeWidth="1" strokeLinejoin="round" />
      <rect x="2.5" y="17.3" width="19" height="3" rx="1" fill={col.f} stroke={col.s} strokeWidth="0.6" />
      <circle cx="12" cy="3" r="1.5" fill={col.s} />
    </svg>
  );
}

/** Editor KPI scoreboard, computed from the team's own ClickUp/Jibble data. Edits are manager-only. */
export default function Performance({ dept, deptColor, timezone, me }: { dept: string; deptColor: Map<string, string>; timezone: string; me: string }) {
  const thisMonth = new Date().toLocaleDateString('en-CA', { timeZone: timezone }).slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [data, setData] = useState<PerfState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/performance?month=${month}`, { cache: 'no-store' });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Could not load performance');
      setData(d);
      setError(null);
    } catch (e) { setError((e as Error).message); }
  }, [month]);
  useEffect(() => { setData(null); load(); }, [load]);
  useEffect(() => { const t = setInterval(load, 60e3); return () => clearInterval(t); }, [load]);

  const act = async (body: Record<string, string | number | undefined>) => {
    const r = await fetch('/api/performance', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, by: me || undefined }) });
    if (!r.ok) { setError((await r.json().catch(() => ({}))).error || 'Could not save'); return; }
    setError(null);
    load();
  };

  if (!data) return <div className="panel"><div className="empty">{error ? `⚠️ ${error}` : 'Loading performance…'}</div></div>;

  const admin = data.admins.some((a) => a.toLowerCase() === me.trim().toLowerCase());
  const people = data.people.filter((p) => dept === 'All' || p.department === dept);
  const active = people.filter((p) => p.active);
  const avg = active.length ? active.reduce((t, p) => t + p.total, 0) / active.length : 0;
  const topSets = [...active].sort((a, b) => b.sets - a.sets)[0];
  const totalWinners = active.reduce((t, p) => t + p.winners + p.mildWinners, 0);
  const totalOverdue = active.reduce((t, p) => t + p.overdue, 0);

  return (
    <div className="panel week perf">
      <div className="week-h">
        <div className="week-nav">
          <button className="btn sm" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month">‹</button>
          <div>
            <h2>Performance · {monthLabel(month)}</h2>
            <div className="hint">Editor KPI, live from ClickUp: sets (+1, +2 for new concept / AI video), ±1 per hour vs the {data.target} h target, +{data.winnerPoints} per winner / +{data.mildWinnerPoints} mild, {data.overduePoints} per overdue set. {admin ? 'You can add points and ROI by hand.' : 'Only a manager can edit.'}</div>
          </div>
          <button className="btn sm" disabled={month >= thisMonth} onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Next month">›</button>
        </div>
        <div className="grow" />
        <button className={`chip ${month === thisMonth ? 'on' : ''}`} onClick={() => setMonth(thisMonth)}>This month</button>
        <button className={`chip ${month === shiftMonth(thisMonth, -1) ? 'on' : ''}`} onClick={() => setMonth(shiftMonth(thisMonth, -1))}>Last month</button>
      </div>
      {error && <div className="banner err" onClick={() => setError(null)}>⚠️ {error}</div>}
      {!data.clickupOk && <div className="banner err" style={{ marginTop: -4 }}>ClickUp couldn’t be read, so sets are estimated from tracked time and winners/overdue show 0. They’ll fill in on the next refresh.</div>}

      <div className="wtiles">
        <div><span>Team average</span><b>{sg(avg)}</b><small>points, {active.length} people active</small></div>
        <div><span>Top scorer</span><b style={{ fontSize: 18 }}>{active[0]?.name.split(' ')[0] || '–'}</b><small>{active[0] ? `${sg(active[0].total)} points` : 'no data yet'}</small></div>
        <div><span>Most sets</span><b style={{ fontSize: 18 }}>{topSets?.name.split(' ')[0] || '–'}</b><small>{topSets ? `${topSets.sets} sets` : '–'}</small></div>
        <div><span>Winners</span><b>{totalWinners}</b><small>{totalOverdue} overdue this month</small></div>
      </div>

      {!data.adsConnected && <div className="hint">Ads ROAS is empty until Meta/Facebook is connected — the column is ready and will fill in per person once it is.</div>}

      <div className="scroll">
        <table className="perf-t">
          <thead><tr><th>#</th><th className="l">Member</th><th className="l">Role</th><th>Hours</th><th>Sets</th><th>Winners</th><th>Overdue</th><th>Ads ROAS</th><th>Total</th></tr></thead>
          <tbody>
            {people.map((p) => (
              <PersonRow key={p.name} p={p} color={deptColor.get(p.department) || DEPT_COLORS[0]} open={open === p.name}
                toggle={() => setOpen(open === p.name ? null : p.name)} admin={admin} act={act} month={month} thisMonth={thisMonth} />
            ))}
            {!people.length && <tr><td colSpan={9}><div className="empty">No one to show for this filter.</div></td></tr>}
          </tbody>
        </table>
      </div>

      <RulesNote data={data} />
    </div>
  );
}

/** Plain-language explanation of how points are counted, matching the artifact's Rules tab. */
function RulesNote({ data }: { data: PerfState }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="perf-rules">
      <button className="btn sm" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'How points are counted'}</button>
      {open && (
        <div className="kv2" style={{ marginTop: 10 }}>
          <div>
            <Line label="Each video set closed" value="+1" cls="pos" />
            <Line label="Set tagged “new concept” or “AI video”" value="+2" cls="pos" />
            <Line label="Set tagged “winner variation”" value="+1" cls="pos" />
            <Line label="Each hour over the hours target" value="+1" cls="pos" />
            <Line label="Each hour short of the target" value="−1" cls="neg" />
          </div>
          <div>
            <Line label="Creative becomes a winner" value={sg(data.winnerPoints)} cls="pos" />
            <Line label="Creative becomes a mild winner" value={sg(data.mildWinnerPoints)} cls="pos" />
            <Line label="Set still Assigned / In progress past its due date" value={sg(data.overduePoints)} cls="neg" />
            <Line label="Day marked “Not done” on the Sets sheet" value={sg(data.overduePoints)} cls="neg" />
            <Line label="Added by hand (shoots, training, behaviour…)" value="±" />
          </div>
          <p className="hint" style={{ gridColumn: '1 / -1', margin: 0 }}>
            A set is overdue only while the editor still holds it (Assigned or In progress). Once it reaches In Review or later it’s never counted against them — a late review is the strategist’s delay. The hours target is {data.hoursPerDay} h for each working day (Mon–Sat) in the month: {data.target} h over {data.workingDays} days. Winners count in the month ClickUp last updated the task. A day you mark “Not done” on the Sets sheet also counts as an overdue set here, with the reason you wrote. Sets, winners and overdue are read live from ClickUp; the board refreshes every morning after 11:30 IST.
          </p>
        </div>
      )}
    </div>
  );
}

function PersonRow({ p, color, open, toggle, admin, act, month, thisMonth }: {
  p: PerfPerson; color: string; open: boolean; toggle: () => void; admin: boolean;
  act: (b: Record<string, string | number | undefined>) => void; month: string; thisMonth: string;
}) {
  const [view, setView] = useState<'why' | 'numbers' | 'add' | 'roi'>('why');
  return (
    <>
      <tr className={`perf-row ${open ? 'open' : ''} ${p.active ? '' : 'dim'}`} onClick={toggle}>
        <td className="rankcell">{p.rank ? <span className="rankwrap"><Crown rank={p.rank} />{p.rank}</span> : '–'}</td>
        <td className="l"><div className="who"><div className="av sm" style={{ background: color }}>{initials(p.name)}</div><span className="nm">{p.name}</span></div></td>
        <td className="l"><span className="dept">{p.department}</span></td>
        <td>{p.active ? f1(p.hours) : <span className="muted">0</span>}</td>
        <td>{p.sets}</td>
        <td>{p.winners + p.mildWinners ? <span className="pos">{p.winners + p.mildWinners}</span> : <span className="muted">–</span>}</td>
        <td>{p.overdue ? <span className="neg">{p.overdue}</span> : <span className="muted">–</span>}</td>
        <td>{p.ads && p.ads.running ? <span className={`roas ${p.ads.roas >= 1.2 ? 'good' : p.ads.roas >= 1 ? 'mid' : 'low'}`}>{p.ads.roas.toFixed(2)}</span> : <span className="muted" title="Meta/Facebook not connected yet">—</span>}</td>
        <td><b className={p.total >= 0 ? 'pos' : 'neg'}>{sg(p.total)}</b></td>
      </tr>
      {open && (
        <tr className="perf-detail"><td colSpan={9}>
          <div className="seg">
            <button className={view === 'why' ? 'on' : ''} onClick={() => setView('why')}>Why this score</button>
            <button className={view === 'numbers' ? 'on' : ''} onClick={() => setView('numbers')}>Numbers</button>
            {admin && <button className={view === 'add' ? 'on' : ''} onClick={() => setView('add')}>Add points</button>}
            {admin && <button className={view === 'roi' ? 'on' : ''} onClick={() => setView('roi')}>ROI</button>}
          </div>
          {view === 'why' && <WhyView p={p} />}
          {view === 'numbers' && <NumbersView p={p} />}
          {view === 'add' && admin && <AddView p={p} act={act} month={month} thisMonth={thisMonth} />}
          {view === 'roi' && admin && <RoiView p={p} act={act} month={month} />}
        </td></tr>
      )}
    </>
  );
}

const Line = ({ label, value, cls }: { label: string; value: string; cls?: string }) => (
  <div className="kv-line"><span>{label}</span><b className={cls}>{value}</b></div>
);

function WhyView({ p }: { p: PerfPerson }) {
  const winLabel = `Winners${p.mildWinners ? ` (${p.winners} full, ${p.mildWinners} mild)` : p.winners ? ` (${p.winners})` : ''}`;
  const odLabel = `Overdue sets${p.overdue ? ` (${p.overdue}${p.notDone.length ? `, ${p.notDone.length} not done` : ''})` : ''}`;
  return (
    <>
      <div className="kv2">
        <div>
          <Line label={`Video sets (${p.sets})`} value={sg(p.setPts)} cls="pos" />
          <Line label={p.active ? `Hours vs target (${f1(p.hours)} / ${p.target} h)` : 'Hours'} value={p.active ? sg(p.hoursPts) : '–'} cls={p.hoursPts >= 0 ? 'pos' : 'neg'} />
          <Line label={winLabel} value={p.winnerPts ? sg(p.winnerPts) : '0'} cls="pos" />
        </div>
        <div>
          <Line label={odLabel} value={p.overduePts ? sg(p.overduePts) : '0'} cls={p.overduePts < 0 ? 'neg' : undefined} />
          <Line label="Added by hand" value={p.manualPts ? sg(p.manualPts) : '0'} cls={p.manualPts >= 0 ? 'pos' : 'neg'} />
          <Line label="Total" value={sg(p.total)} cls={p.total >= 0 ? 'pos' : 'neg'} />
        </div>
      </div>
      {p.notDone.length > 0 && (
        <div className="perf-reasons">
          <div className="hint">Marked “Not done” on the Sets sheet (counted as overdue):</div>
          {p.notDone.map((nd) => (
            <div key={nd.date} className="kv-line"><span>{nd.date}</span><b className="neg">{nd.reason || 'no reason given'}</b></div>
          ))}
        </div>
      )}
    </>
  );
}

function NumbersView({ p }: { p: PerfPerson }) {
  return (
    <div className="kv2">
      <div>
        <Line label="Days present" value={String(p.daysPresent || '–')} />
        <Line label="Hours (ClickUp)" value={`${f1(p.hours)} h`} />
        <Line label="Avg hours / day" value={`${f1(p.avgHours)} h`} />
        <Line label="Sets closed" value={String(p.sets)} />
        <Line label="Sets / day" value={f1(p.perDaySets)} />
        <Line label="Improvement vs target" value={`${sg(p.delta)} h`} cls={p.delta >= 0 ? 'pos' : 'neg'} />
      </div>
      <div>
        <Line label="New concept sets" value={String(p.newConcept)} />
        <Line label="AI video sets" value={String(p.aiVideo)} />
        <Line label="Winner variation sets" value={String(p.winnerVar)} />
        <Line label="Winners / mild" value={`${p.winners} / ${p.mildWinners}`} />
        <Line label="Overdue (ClickUp)" value={String(p.overdueClickup)} cls={p.overdueClickup ? 'neg' : undefined} />
        <Line label="Not done (Sets sheet)" value={String(p.notDone.length)} cls={p.notDone.length ? 'neg' : undefined} />
        <Line label="Total points" value={sg(p.total)} cls={p.total >= 0 ? 'pos' : 'neg'} />
      </div>
    </div>
  );
}

function AddView({ p, act, month, thisMonth }: { p: PerfPerson; act: (b: Record<string, string | number | undefined>) => void; month: string; thisMonth: string }) {
  const [label, setLabel] = useState('');
  const [points, setPoints] = useState('');
  const [note, setNote] = useState('');
  return (
    <div className="addwrap">
      {p.manual.length ? p.manual.map((m) => <ManualRow key={m.id} m={m} act={act} />) : <div className="empty">No points added by hand this month.</div>}
      {month === thisMonth && (
        <form className="addform" onSubmit={(e) => { e.preventDefault(); const n = Number(points); if (!label.trim() || !Number.isFinite(n) || n === 0) return; act({ action: 'add', name: p.name, label, points: n, note }); setLabel(''); setPoints(''); setNote(''); }}>
          <input className="setin" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="What for (e.g. Shoot, Training, Behaviour)" />
          <input className="setin narrow" type="number" step="0.5" value={points} onChange={(e) => setPoints(e.target.value)} placeholder="± pts" />
          <input className="setin wide" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" />
          <button className="btn sm" disabled={!label.trim() || !points || Number(points) === 0}>Add</button>
        </form>
      )}
      <div className="hint">Use a minus to deduct. Excuse an entry to set it to 0 while keeping the reason.</div>
    </div>
  );
}

function ManualRow({ m, act }: { m: PerfManual; act: (b: Record<string, string | number | undefined>) => void }) {
  return (
    <div className={`ded ${m.excused ? 'restored' : ''}`}>
      <div className="ded-main">
        <span className="ded-pts">{m.excused ? '0' : sg(m.points)}</span>
        <div className="ded-t">
          <div><b>{m.label}</b>{m.note ? ` — ${m.note}` : ''}</div>
          <small className="muted">{m.date}{m.by ? ` · by ${m.by}` : ''}{m.excused ? ` · excused by ${m.excused.by} (${m.excused.reason})` : ''}</small>
        </div>
      </div>
      <div className="ded-acts">
        {m.excused
          ? <button className="btn sm" onClick={() => act({ action: 'unexcuse', id: m.id })}>Undo excuse</button>
          : m.points < 0 && <button className="btn sm good" onClick={() => act({ action: 'excuse', id: m.id, note: 'genuine reason' })}>Excuse</button>}
        <button className="btn sm" onClick={() => act({ action: 'delete', id: m.id })}>Delete</button>
      </div>
    </div>
  );
}

function RoiView({ p, act, month }: { p: PerfPerson; act: (b: Record<string, string | number | undefined>) => void; month: string }) {
  const [salary, setSalary] = useState(p.roi ? String(p.roi.salaryInr) : '');
  const [ai, setAi] = useState(p.roi ? String(p.roi.aiUsd) : '');
  return (
    <div className="addwrap">
      <p className="hint">Fill these in each week. ROI needs ad profit (from Meta, coming later) minus salary and AI credits.</p>
      <form className="addform" onSubmit={(e) => { e.preventDefault(); act({ action: 'roi', name: p.name, date: month, salary: Number(salary) || 0, ai: Number(ai) || 0 }); }}>
        <label className="roi-l">Salary (₹)<input className="setin narrow" type="number" value={salary} onChange={(e) => setSalary(e.target.value)} placeholder="e.g. 25000" /></label>
        <label className="roi-l">AI credits ($)<input className="setin narrow" type="number" value={ai} onChange={(e) => setAi(e.target.value)} placeholder="e.g. 20" /></label>
        <button className="btn sm">Save</button>
      </form>
      {p.roi && <div className="hint">Saved: ₹{p.roi.salaryInr.toLocaleString('en-IN')} salary · ${p.roi.aiUsd} AI credits{p.roi.by ? ` · by ${p.roi.by}` : ''}. Ad profit will be added once Meta is connected.</div>}
    </div>
  );
}
