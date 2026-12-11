import { edit, summary } from '@/lib/performance';
import { todayStr } from '@/lib/time';
import type { PerfEdit } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// GET /api/performance?month=YYYY-MM (defaults to this month) [&fresh=1]
export async function GET(req: Request) {
  const url = new URL(req.url);
  const month = url.searchParams.get('month') || todayStr().slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(month)) return Response.json({ error: 'month must be YYYY-MM' }, { status: 400 });
  try {
    const state = await summary(month, url.searchParams.get('fresh') === '1');
    return Response.json(state, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}

// POST a PerfEdit { action, ... , by }. Admin only (checked in edit() against CONFIG.perfAdmins).
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as PerfEdit;
  const error = edit(b);
  if (error) return Response.json({ error }, { status: error.startsWith('Only a manager') ? 403 : 400 });
  return Response.json({ ok: true });
}
