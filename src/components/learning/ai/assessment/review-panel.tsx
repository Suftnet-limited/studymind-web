'use client';
import type { ReactNode } from 'react';
import { Calculator, CheckCircle2, ChevronLeft, ChevronRight, CircleHelp, FlaskConical, Lightbulb, Sigma, Target, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AIContentRenderer } from '@/components/shared/ai-content-renderer';
import { withMathDelimiters } from '@/lib/math-delimiters';
import { parseWorkedSteps } from '@/lib/worked-steps';
import { QTYPE_LABEL, type AQuestion } from '@/services/studymind-assessments.service';

const MATH_CLASS = 'text-base leading-relaxed [&_.katex-display]:my-1 [&_.katex-display]:text-center [&_.katex-display>.katex]:text-[1.2em]';
const rich = (text: string, inline = false) => <AIContentRenderer inline={inline} content={withMathDelimiters(text)} />;

const subjectLabel = (s: string | null) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : 'GCSE');
const SubjectIcon = ({ subject }: { subject: string | null }) => (subject === 'chemistry' ? <FlaskConical className="size-4" aria-hidden /> : subject === 'mathematics' ? <Sigma className="size-4" aria-hidden /> : <Calculator className="size-4" aria-hidden />);

/**
 * The expanded review of one question: subject and question header with a pager, then the question, your answer and the expected answer,
 * the key method (marking points), the worked solution as numbered steps, feedback and a conclusion.
 */
export function ReviewPanel({ q, n, total, subject, onPrev, onNext }: { q: AQuestion; n: number; total: number; subject: string | null; onPrev: () => void; onNext: () => void }) {
  const chosen = q.qtype === 'mcq' ? q.options?.find(o => o.id === q.answer) : null;
  const right = q.qtype === 'mcq' ? q.options?.find(o => o.id === q.correct_answer) : null;
  const good = q.verdict === 'correct' || q.verdict === 'partial';
  const answered = !!(chosen || (q.answer ?? '').trim());
  const given = chosen ? <>{chosen.id.toUpperCase()}) {rich(chosen.text, true)}</> : answered ? rich(q.answer ?? '') : <span className="text-zinc-500">No answer given</span>;
  const expectedInline = right ? <>{right.id.toUpperCase()}) {rich(right.text, true)}</> : rich(q.correct_answer ?? '', true);
  const expected = right ? expectedInline : rich(q.correct_answer ?? '');
  const steps = parseWorkedSteps(q.worked_solution);

  return <div className="border-t border-zinc-100" data-testid="review-panel">
    {/* Header: subject, question number and type, topic, pager */}
    <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-zinc-100 bg-white px-4 py-3 sm:px-6">
      <span className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-br from-violet-700 to-violet-500 px-4 py-2 text-sm font-bold text-white"><SubjectIcon subject={subject} />{subjectLabel(subject)}</span>
      <div className="order-3 min-w-0 basis-full sm:order-none sm:flex-1 sm:basis-0">
        <p className="flex flex-wrap items-center gap-2"><span className="whitespace-nowrap text-lg font-bold text-violet-900">Question {n + 1}</span><span className="rounded-full bg-violet-100 px-3 py-0.5 text-xs font-semibold text-violet-800">{QTYPE_LABEL[q.qtype]}</span></p>
        <p className="text-sm text-zinc-700 sm:truncate">{q.topic}</p>
      </div>
      <div className="ml-auto inline-flex items-center overflow-hidden rounded-xl border border-violet-100 shadow-sm" role="group" aria-label="Question pager">
        <button type="button" onClick={onPrev} disabled={n === 0} aria-label="Previous question" className="px-3 py-2 text-violet-900 hover:bg-violet-50 disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"><ChevronLeft className="size-4" aria-hidden /></button>
        <span className="min-w-14 bg-violet-50/60 px-3 py-2 text-center text-sm font-bold tabular-nums text-[#111034]" aria-live="polite">{n + 1} / {total}</span>
        <button type="button" onClick={onNext} disabled={n === total - 1} aria-label="Next question" className="px-3 py-2 text-violet-900 hover:bg-violet-50 disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"><ChevronRight className="size-4" aria-hidden /></button>
      </div>
    </header>

    <div className="grid gap-4 p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-5">
      {/* Left: question, answers, key method */}
      <div className="min-w-0 space-y-4">
        <section className="overflow-hidden rounded-2xl border border-violet-100 bg-white">
          <div className="bg-[#f1eefd] p-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-100 px-3 py-1 text-sm font-semibold text-violet-800"><CircleHelp className="size-4" aria-hidden />Question</span>
            <div className="mt-3 text-base font-semibold leading-relaxed text-[#111034]">{rich(q.question)}</div>
          </div>
          <div className="space-y-3 p-3">
            <div className={cn('rounded-xl px-4 py-3', good ? 'bg-[#e3f4e0] text-green-900' : 'bg-red-50 text-red-900')} data-testid="review-your-answer">
              <p className="flex items-center gap-2 text-sm font-bold">{good ? <CheckCircle2 className="size-5 text-green-600" aria-hidden /> : <XCircle className="size-5 text-red-600" aria-hidden />}Your answer</p>
              <div className={cn('mt-1 pl-7 text-2xl font-extrabold', good ? 'text-green-800' : 'text-red-800')}>{given}</div>
            </div>
            <div className="rounded-xl bg-[#e8ecfb] px-4 py-3 text-indigo-950" data-testid="review-expected">
              <p className="flex items-center gap-2 text-sm font-bold text-indigo-900"><Target className="size-5 text-indigo-500" aria-hidden />Expected answer</p>
              <div className="mt-1 pl-7 text-lg font-semibold text-[#111034]">{expected}</div>
            </div>
          </div>
        </section>

        {q.mark_scheme && q.mark_scheme.length > 0 && <section className="overflow-hidden rounded-2xl border border-violet-100 bg-white" aria-label="Key method">
          <h5 className="flex items-center gap-2 bg-[#ebe7fb] px-4 py-3 text-base font-bold text-violet-900"><Lightbulb className="size-5 text-violet-600" aria-hidden />Key method</h5>
          <ol className="space-y-2.5 p-4">{q.mark_scheme.map((p, k) => <li key={k} className="flex items-start gap-3">
            <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-violet-100 text-sm font-bold text-violet-700" aria-hidden>{k + 1}</span>
            <span className="min-w-0 text-sm leading-relaxed text-zinc-800">{rich(p.point, true)}</span>
          </li>)}</ol>
        </section>}
      </div>

      {/* Right: worked solution, feedback, explanation, conclusion */}
      <div className="min-w-0 space-y-4">
        {q.worked_solution && <section className="overflow-hidden rounded-2xl border border-violet-100 bg-white" aria-label="Worked solution">
          <h5 className="flex items-center gap-3 bg-[#ebe7fb] px-5 py-3.5 text-lg font-bold text-violet-900"><Calculator className="size-6 text-violet-600" aria-hidden />Worked solution</h5>
          <div className="p-5">
            {steps ? <ol className="space-y-5" data-testid="worked-steps">{steps.map(st => <li key={st.n} className="flex items-start gap-3" data-testid="worked-step">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-violet-500 text-sm font-bold text-white" aria-hidden>{st.n}</span>
              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-base font-bold text-violet-950"><span className="sr-only">Step {st.n}: </span>{rich(st.title, true)}</p>
                {st.description && <div className="text-sm text-zinc-700">{rich(st.description)}</div>}
                {st.formulas.map((f, i) => <div key={i} className="mx-auto w-fit max-w-full overflow-x-auto rounded-xl bg-[#f1eefd] px-5 py-3"><AIContentRenderer className={MATH_CLASS} content={f} /></div>)}
              </div>
            </li>)}</ol> : <div className="text-base leading-relaxed text-zinc-800"><AIContentRenderer className={MATH_CLASS} content={withMathDelimiters(q.worked_solution)} /></div>}
          </div>
        </section>}

        {(q.feedback || q.explanation) && <section className="space-y-3 rounded-2xl border border-violet-100 bg-white p-4 sm:p-5">
          {q.feedback && <Note label={q.marking_method === 'ai' ? 'Feedback (AI practice marking)' : 'Feedback'}>{rich(q.feedback)}</Note>}
          {q.explanation && <Note label="Explanation">{rich(q.explanation)}</Note>}
        </section>}

        <section className="rounded-2xl bg-[#e3f4e0] px-5 py-4" data-testid="review-conclusion">
          <p className="flex items-center gap-2 text-base font-bold text-green-800"><CheckCircle2 className="size-5 text-green-600" aria-hidden />Conclusion</p>
          <div className="mt-1 pl-7 text-sm text-zinc-800">The correct answer is <strong className="text-[#111034]">{expectedInline}</strong>.</div>
        </section>
      </div>
    </div>
  </div>;
}

const Note = ({ label, children }: { label: string; children: ReactNode }) => (
  <div><p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-zinc-400">{label}</p><div className="text-sm text-zinc-800">{children}</div></div>
);
