import { ApiError } from '@/services/studymind-modules.service';

export type GcseStatus = 'not_started' | 'needs_work' | 'improving' | 'secure';
export type GcseTopic = {
  id: string; title: string; tiers: 'both' | 'higher'; in_tier: boolean; status: GcseStatus;
  attempts: number; latest_score: number | null; best_score: number | null; last_attempt_at: string | null;
};
export type GcseSubject = {
  module_id: string; title: string; subject: string | null; spec_code: string | null;
  topics_total: number; topics_started: number; topics_secure: number;
  areas: { id: string; title: string; topics: GcseTopic[] }[];
};
export type GcseRecommendation = { module_id: string; subject: string; topic_id: string; topic: string; status: GcseStatus; reason: string };
export type GcseOverview = { tier: 'foundation' | 'higher' | null; subjects: GcseSubject[]; recommendations: GcseRecommendation[] };

async function json<T>(res: Response, fallback: string): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((body as { error?: string }).error || fallback, res.status);
  return body as T;
}

export const studyMindGcseService = {
  overview: async () => json<GcseOverview>(await fetch('/api/studymind/gcse/overview', { cache: 'no-store' }), 'Unable to load your GCSE progress'),
  setTier: async (tier: 'foundation' | 'higher') => json<{ learning_profile: { tier: string } }>(
    await fetch('/api/studymind/gcse/tier', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tier }) }), 'Unable to save your tier'),
};
