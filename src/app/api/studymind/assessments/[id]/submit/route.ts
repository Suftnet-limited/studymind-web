import { badId, forward, isId } from '@/lib/assessments-proxy';
export const runtime = 'nodejs';
export const maxDuration = 120;   // marking written answers calls the AI
export async function POST(_r: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; return isId(id) ? forward(`/api/assessments/${id}/submit`, { method: 'POST' }, 110000) : badId();
}
