import { NextResponse } from 'next/server';
import { authenticatedAiFetch } from '@/lib/studymind-identity';
export const runtime = 'nodejs';

const TIERS = ['foundation', 'higher'];

/** Choose Foundation or Higher. Only this route can change the tier. */
export async function PUT(request: Request) {
  const body = await request.json().catch(() => null);
  const tier = body && typeof body === 'object' ? (body as { tier?: unknown }).tier : undefined;
  if (typeof tier !== 'string' || !TIERS.includes(tier)) return NextResponse.json({ error: 'Choose Foundation or Higher' }, { status: 400 });
  try {
    const upstream = await authenticatedAiFetch('/api/gcse/tier', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tier }) });
    if (!upstream || upstream.status === 401) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) return NextResponse.json({ error: upstream.status === 404 ? 'GCSE is not available' : upstream.status === 403 ? 'Only GCSE students choose a tier' : 'Unable to save your tier' }, { status: upstream.status < 500 ? upstream.status : 502 });
    return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } });
  } catch { return NextResponse.json({ error: 'Learning service unavailable' }, { status: 502 }); }
}
