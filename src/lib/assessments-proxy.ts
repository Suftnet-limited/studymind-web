import 'server-only';
import { NextResponse } from 'next/server';
import { authenticatedAiFetch } from '@/lib/studymind-identity';

const UUID = /^[0-9a-f-]{36}$/i;
export const isId = (v: string) => UUID.test(v);
const bad = () => NextResponse.json({ error: 'Not found' }, { status: 404 });
export const badId = bad;

/**
 * Forwards one assessment call to the AI backend, which alone decides who may see or change an assessment (another student's id is a 404).
 * 4xx messages from the backend are written for students ("Pick a time in the future"), so they pass through; 5xx become a generic 502,
 * except 503 (AI temporarily unavailable), whose message is also student-safe.
 */
export async function forward(path: string, init: RequestInit = {}, timeoutMs = 12000): Promise<NextResponse> {
  try {
    const upstream = await authenticatedAiFetch(path, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    if (!upstream || upstream.status === 401) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    if (upstream.status === 204) return new NextResponse(null, { status: 204 });
    const data = await upstream.json().catch(() => ({}));
    if (upstream.ok) return NextResponse.json(data, { status: upstream.status, headers: { 'Cache-Control': 'private, no-store' } });
    const detail = typeof (data as { detail?: unknown }).detail === 'string' ? (data as { detail: string }).detail : '';
    if (upstream.status === 404) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    if (upstream.status < 500 || upstream.status === 503) return NextResponse.json({ error: detail || 'Request failed' }, { status: upstream.status });
    return NextResponse.json({ error: detail && upstream.status === 502 ? detail : 'Assessments are unavailable right now' }, { status: 502 });
  } catch { return NextResponse.json({ error: 'Learning service unavailable' }, { status: 502 }); }
}

export const jsonBody = async (request: Request) => JSON.stringify(await request.json().catch(() => ({})));
