'use client';
import { useState } from 'react';
import { ArrowLeft, CheckCircle2, ChevronDown, CircleDashed, RotateCcw, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AIContentRenderer } from '@/components/shared/ai-content-renderer';
import { QTYPE_LABEL, type AQuestion, type Assessment } from '@/services/studymind-assessments.service';
import { marks, scopeText } from './format';

const VERDICT = {
  correct: { label: 'Correct', chip: 'bg-emerald-50 text-emerald-700', icon: <CheckCircle2 className="size-4" aria-hidden /> },
  partial: { label: 'Partial marks', chip: 'bg-amber-50 text-amber-700', icon: <CircleDashed className="size-4" aria-hidden /> },
  incorrect: { label: 'Incorrect', chip: 'bg-red-50 text-red-700', icon: <XCircle className="size-4" aria-hidden /> },
} as const;
const barTone = (p: number) => (p >= 80 ? 'bg-emerald-500' : p >= 50 ? 'bg-amber-500' : 'bg-red-500');

/** Marks, topic performance, every question with the student's answer, the expected answer and a worked solution, and what to revise next. */
export function Results({ a, retaking, retakeError, onBack, onRetake, onPractise }: {
  a: Assessment; retaking: boolean; retakeError: string; onBack: () => void; onRetake: () => void; onPractise: (topicId: string) => void;
}) {
  const r = a.result;
  const score = a.score ?? 0;
  return <div className="space-y-5" data-testid="assessment-results">
    <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-sm font-semibold text-violet-700 hover:underline"><ArrowLeft className="size-4" aria-hidden />Back to assessments</button>
    <section className="rounded-2xl border border-zinc-200 bg-white p-6" aria-labelledby="results-title">
      <div className="flex flex-wrap items-center justify-between gap-5">
        <div className="min-w-0">
          <h3 id="results-title" className="text-xl font-bold text-[#111034]">{a.title}</h3>
          <p className="mt-0.5 text-sm text-zinc-500">{scopeText(a)} · {a.question_count} questions</p>
          <p className="mt-3 inline-block rounded-lg bg-zinc-50 px-3 py-1.5 text-xs text-zinc-600" data-testid="results-note">{r?.note ?? 'AI-marked practice feedback. It is not a GCSE grade.'}</p>
        </div>
        <div className="flex items-center gap-5">
          <div className="text-center"><p className="text-4xl font-extrabold tabular-nums text-[#111034]" data-testid="results-score">{Math.round(score)}%</p><p className="text-xs text-zinc-500" data-testid="results-marks">{marks(a.marks_awarded)} / {a.marks_available} marks</p></div>
        </div>
      </div>
      {r && <div className="mt-5 grid grid-cols-3 gap-3 text-center">
        {(['correct', 'partial', 'incorrect'] as const).map(k => <div key={k} className={cn('rounded-xl px-3 py-3', VERDICT[k].chip)}><p className="text-2xl font-bold tabular-nums" data-testid={`count-${k}`}>{r[k]}</p><p className="text-xs font-semibold">{VERDICT[k].label}</p></div>)}
      </div>}
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" onClick={onRetake} disabled={retaking} className="inline-flex h-11 items-center gap-2 rounded-xl bg-violet-600 px-5 text-sm! font-semibold! text-white hover:bg-violet-700 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"><RotateCcw className="size-4" aria-hidden />{retaking ? 'Writing new questions…' : 'Retake'}</button>
        <button type="button" onClick={onBack} className="h-11 rounded-xl border border-violet-200 px-5 text-sm! font-semibold! text-violet-700 hover:bg-violet-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500">Done</button>
      </div>
      {retakeError && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{retakeError}</p>}
      <p className="mt-2 text-xs text-zinc-400">Retake writes a fresh set of questions on the same topics and settings.</p>
    </section>

    {r && r.topics.length > 0 && <section className="rounded-2xl border border-zinc-200 bg-white p-6" aria-labelledby="topic-perf">
      <h4 id="topic-perf" className="text-base font-bold text-[#111034]">Topic performance</h4>
      <ul className="mt-3 space-y-3">{r.topics.map(t => <li key={t.topic_id} data-testid="topic-performance">
        <div className="flex items-center justify-between text-sm"><span className="font-medium text-zinc-800">{t.topic}</span><span className="tabular-nums text-zinc-600">{marks(t.marks)}/{t.available} · {Math.round(t.percent)}%</span></div>
        <div role="progressbar" aria-label={t.topic} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(t.percent)} className="mt-1 h-2 overflow-hidden rounded-full bg-zinc-100"><div className={cn('h-full rounded-full', barTone(t.percent))} style={{ width: `${t.percent}%` }} /></div>
      </li>)}</ul>
    </section>}

    {r && <section className="rounded-2xl border border-violet-100 bg-violet-50/50 p-6" aria-labelledby="revise-next" data-testid="results-recommended">
      <h4 id="revise-next" className="text-base font-bold text-[#111034]">Revise next</h4>
      {r.recommended.length === 0 ? <p className="mt-1 text-sm text-zinc-600">Every topic was 80% or better. Nice work: try a wider assessment to keep it fresh.</p>
        : <ul className="mt-3 space-y-2">{r.recommended.map(t => <li key={t.topic_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-4 py-3">
          <span className="text-sm"><span className="font-semibold text-[#111034]">{t.topic}</span> <span className="text-zinc-500">· {Math.round(t.percent)}%</span></span>
          <button type="button" onClick={() => onPractise(t.topic_id)} disabled={retaking} className="h-9 rounded-lg border border-violet-200 px-3 text-xs! font-semibold! text-violet-700 hover:bg-violet-50 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500">Practise this topic</button>
        </li>)}</ul>}
    </section>}

    <section aria-labelledby="review-title"><h4 id="review-title" className="mb-3 text-base font-bold text-[#111034]">Your answers</h4>
      <ol className="space-y-3">{a.questions.map((q, n) => <Review key={q.id} q={q} n={n} />)}</ol></section>
  </div>;
}

function Review({ q, n }: { q: AQuestion; n: number }) {
  const [open, setOpen] = useState(false);
  const v = VERDICT[q.verdict ?? 'incorrect'];
  const chosen = q.qtype === 'mcq' ? q.options?.find(o => o.id === q.answer) : null;
  const right = q.qtype === 'mcq' ? q.options?.find(o => o.id === q.correct_answer) : null;
  return <li className="rounded-2xl border border-zinc-200 bg-white" data-testid="review-question" data-verdict={q.verdict}>
    <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-start gap-3 p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 sm:p-5">
      <span className={cn('mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold', v.chip)}>{v.icon}{v.label}</span>
      <span className="min-w-0 flex-1"><span className="block text-xs text-zinc-500">Question {n + 1} · {QTYPE_LABEL[q.qtype]} · {q.topic}</span><span className="mt-0.5 block text-sm font-medium text-[#111034]"><AIContentRenderer inline content={q.question} /></span></span>
      <span className="shrink-0 text-sm font-bold tabular-nums text-zinc-700" data-testid="review-marks">{marks(q.marks_awarded)}/{q.max_marks}</span>
      <ChevronDown className={cn('size-4 shrink-0 text-zinc-400 transition', open && 'rotate-180')} aria-hidden />
    </button>
    {open && <div className="space-y-4 border-t border-zinc-100 px-4 py-4 text-sm sm:px-5">
      <Block label="Your answer">{chosen ? <span>{chosen.id.toUpperCase()}) <AIContentRenderer inline content={chosen.text} /></span> : (q.answer ?? '').trim() ? <AIContentRenderer content={q.answer ?? ''} /> : <span className="text-zinc-400">No answer given</span>}</Block>
      <Block label="Expected answer">{right ? <span>{right.id.toUpperCase()}) <AIContentRenderer inline content={right.text} /></span> : <AIContentRenderer content={q.correct_answer ?? ''} />}</Block>
      {q.mark_scheme && q.mark_scheme.length > 0 && <Block label="Marking points"><ul className="list-disc space-y-0.5 pl-5">{q.mark_scheme.map((p, k) => <li key={k}><AIContentRenderer inline content={p.point} /> <span className="text-zinc-400">({p.marks})</span></li>)}</ul></Block>}
      {q.feedback && <Block label={q.marking_method === 'ai' ? 'Feedback (AI practice marking)' : 'Feedback'}><AIContentRenderer content={q.feedback} /></Block>}
      {q.explanation && <Block label="Explanation"><AIContentRenderer content={q.explanation} /></Block>}
      {q.worked_solution && <Block label="Worked solution"><AIContentRenderer content={q.worked_solution} /></Block>}
    </div>}
  </li>;
}

const Block = ({ label, children }: { label: string; children: React.ReactNode }) => <div><p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-zinc-400">{label}</p><div className="text-zinc-800">{children}</div></div>;
