import { NextResponse } from 'next/server';
import { forward, isId, jsonBody } from '@/lib/assessments-proxy';
export const runtime = 'nodejs';
export const maxDuration = 120;   // writing the questions can take a while

export async function GET(request: Request) {
  const moduleId = new URL(request.url).searchParams.get('module_id') ?? '';
  if (!isId(moduleId)) return NextResponse.json({ error: 'module_id is required' }, { status: 400 });
  return forward(`/api/assessments?module_id=${moduleId}`);
}

export async function POST(request: Request) {
  return forward('/api/assessments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: await jsonBody(request) }, 110000);
}
