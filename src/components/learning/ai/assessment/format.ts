import { QTYPE_LABEL, type AssessmentSummary, type AStatus } from '@/services/studymind-assessments.service';

export const STATUS: Record<AStatus, { label: string; chip: string; cta: string }> = {
  draft: { label: 'Draft', chip: 'bg-zinc-100 text-zinc-700', cta: 'Start' },
  scheduled: { label: 'Scheduled', chip: 'bg-sky-50 text-sky-700', cta: 'Start now' },
  in_progress: { label: 'In Progress', chip: 'bg-amber-50 text-amber-700', cta: 'Continue' },
  completed: { label: 'Completed', chip: 'bg-emerald-50 text-emerald-700', cta: 'Review' },
};

export const dateText = (iso: string | null) => {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
};
export const dateTimeText = (iso: string | null) => {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
};
export const scopeText = (a: Pick<AssessmentSummary, 'scope' | 'topics'>) =>
  a.scope === 'all' ? 'All topics' : a.scope === 'single' ? a.topics[0]?.title ?? 'Single topic' : `${a.topics.length} topics combined`;
export const typesText = (a: Pick<AssessmentSummary, 'question_types'>) => a.question_types.map(t => QTYPE_LABEL[t]).join(', ');
export const clockText = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}`;
};
export const newRequestId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
export const marks = (n: number | null | undefined) => (n === null || n === undefined ? '–' : Number.isInteger(n) ? String(n) : n.toFixed(1));
