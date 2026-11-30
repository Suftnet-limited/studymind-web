import { badId, forward, isId } from '@/lib/assessments-proxy';
export const runtime = 'nodejs';
type Ctx = { params: Promise<{ id: string }> };

export async function GET(_r: Request, { params }: Ctx) { const { id } = await params; return isId(id) ? forward(`/api/assessments/${id}`) : badId(); }
export async function DELETE(_r: Request, { params }: Ctx) { const { id } = await params; return isId(id) ? forward(`/api/assessments/${id}`, { method: 'DELETE' }) : badId(); }
