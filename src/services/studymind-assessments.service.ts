import { ApiError } from '@/services/studymind-modules.service';

export type QType = 'mcq' | 'short_answer' | 'exam_style';
export type Scope = 'single' | 'combined' | 'all';
export type AStatus = 'draft' | 'scheduled' | 'in_progress' | 'completed';
export type Verdict = 'correct' | 'partial' | 'incorrect';

export const QTYPE_LABEL: Record<QType, string> = { mcq: 'Multiple Choice', short_answer: 'Short Answer', exam_style: 'Exam-style' };

export type AQuestion = {
  id: string; position: number; qtype: QType; topic: string; question: string; options: { id: string; text: string }[] | null; max_marks: number; answer: string | null;
  // only once completed
  correct_answer?: string; mark_scheme?: { point: string; marks: number }[] | null; explanation?: string | null; worked_solution?: string | null;
  marks_awarded?: number; verdict?: Verdict; feedback?: string; marking_method?: 'auto' | 'ai';
};
export type AResult = {
  correct: number; partial: number; incorrect: number; note: string;
  topics: { topic_id: string; topic: string; marks: number; available: number; percent: number; status: string }[];
  recommended: { topic_id: string; topic: string; percent: number }[];
};
export type AssessmentSummary = {
  id: string; module_id: string; title: string; scope: Scope; topics: { id: string; title: string }[]; tier: string | null; question_types: QType[]; question_count: number;
  time_limit_minutes: number | null; status: AStatus; scheduled_for: string | null; created_at: string | null; started_at: string | null; deadline_at: string | null; submitted_at: string | null;
  answered: number; score: number | null; marks_awarded: number | null; marks_available: number | null; marking_method: string; server_now: string;
};
export type Assessment = AssessmentSummary & { questions: AQuestion[]; result?: AResult };
export type CreateAssessment = {
  module_id: string; scope: Scope; topic_ids: string[]; question_types: QType[]; question_count: number; time_limit_minutes: number | null;
  mode: 'now' | 'later' | 'scheduled'; scheduled_for?: string | null; client_request_id: string;
};

async function json<T>(res: Response, fallback: string): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((body as { error?: string }).error || fallback, res.status);
  return body as T;
}
const send = (method: string, body?: unknown) => ({ method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });

export const studyMindAssessmentService = {
  list: async (moduleId: string) => (await json<{ assessments: AssessmentSummary[] }>(await fetch(`/api/studymind/assessments?module_id=${moduleId}`, { cache: 'no-store' }), 'Unable to load your assessments')).assessments,
  get: async (id: string) => json<Assessment>(await fetch(`/api/studymind/assessments/${id}`, { cache: 'no-store' }), 'Unable to open this assessment'),
  create: async (req: CreateAssessment) => json<Assessment>(await fetch('/api/studymind/assessments', send('POST', req)), 'Unable to create the assessment'),
  start: async (id: string) => json<Assessment>(await fetch(`/api/studymind/assessments/${id}/start`, send('POST')), 'Unable to start the assessment'),
  saveAnswer: async (id: string, questionId: string, answer: string) => json<{ saved: boolean; answered: number }>(await fetch(`/api/studymind/assessments/${id}/answers/${questionId}`, send('PUT', { answer })), 'Unable to save your answer'),
  submit: async (id: string) => json<Assessment>(await fetch(`/api/studymind/assessments/${id}/submit`, send('POST')), 'Unable to submit the assessment'),
  remove: async (id: string) => { const res = await fetch(`/api/studymind/assessments/${id}`, send('DELETE')); if (!res.ok) throw new ApiError('Unable to delete the assessment', res.status); },
};
