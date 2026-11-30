import { NextResponse } from 'next/server';
import { authenticatedAiFetch } from '@/lib/studymind-identity';
export const runtime = 'nodejs';

/** The signed-in student's GCSE subjects with topic progress, their tier and what to revise next. The AI backend decides who may see it (404 while GCSE is closed). */
export async function GET() {
  try {
    const upstream = await authenticatedAiFetch('/api/gcse/overview');
    if (!upstream || upstream.status === 401) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    if (upstream.status === 404) return NextResponse.json({ error: 'GCSE is not available' }, { status: 404 });
    if (!upstream.ok) return NextResponse.json({ error: 'Unable to load your GCSE progress' }, { status: upstream.status < 500 ? upstream.status : 502 });
    return NextResponse.json(await upstream.json(), { headers: { 'Cache-Control': 'private, no-store' } });
  } catch { return NextResponse.json({ error: 'Learning service unavailable' }, { status: 502 }); }
}
