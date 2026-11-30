import { badId, forward, isId } from '@/lib/assessments-proxy';
export const runtime = 'nodejs';
export async function POST(_r: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; return isId(id) ? forward(`/api/assessments/${id}/start`, { method: 'POST' }) : badId();
}
