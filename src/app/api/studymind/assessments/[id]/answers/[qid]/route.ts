import { badId, forward, isId, jsonBody } from '@/lib/assessments-proxy';
export const runtime = 'nodejs';
/** Autosave of one answer. */
export async function PUT(request: Request, { params }: { params: Promise<{ id: string; qid: string }> }) {
  const { id, qid } = await params;
  if (!isId(id) || !isId(qid)) return badId();
  return forward(`/api/assessments/${id}/answers/${qid}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: await jsonBody(request) });
}
