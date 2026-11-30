'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, CheckCircle2, Clock, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AIContentRenderer } from '@/components/shared/ai-content-renderer';
import { ErrorBox, LoadingBlock } from '@/components/learning/states';
import { QTYPE_LABEL, studyMindAssessmentService, type AQuestion, type Assessment } from '@/services/studymind-assessments.service';
import { errorText } from '../shared';
import { clockText } from './format';

type Save = 'idle' | 'saving' | 'saved' | 'error';
const SYMBOLS = ['²', '³', '√', '×', '÷', 'π', '°', '±', '≤', '≥', '→', '⇌', 'Δ'];

/** The assessment workspace: one question at a time, autosaved, with a navigator, timer and a confirmed submit. No answers are shown here. */
export function Take({ id, onExit, onDone }: { id: string; onExit: () => void; onDone: (a: Assessment) => void }) {
  const cache = useQueryClient();
  const load = useQuery({ queryKey: ['assessment', id], queryFn: () => studyMindAssessmentService.get(id), retry: false, refetchOnWindowFocus: false, staleTime: Infinity });
  if (load.isLoading) return <LoadingBlock label="Opening your assessment…" rows={3} />;
  if (load.isError || !load.data) return <div className="space-y-3"><ErrorBox message={errorText(load.error, 'Unable to open this assessment')} onRetry={() => load.refetch()} /><button type="button" onClick={onExit} className="text-sm font-semibold text-violet-700 hover:underline">Back to assessments</button></div>;
  if (load.data.status === 'completed') { queueMicrotask(() => onDone(load.data)); return null; }
  return <Workspace key={id} a={load.data} onExit={() => { void cache.invalidateQueries({ queryKey: ['assessments'] }); onExit(); }} onDone={onDone} />;
}

function Workspace({ a, onExit, onDone }: { a: Assessment; onExit: () => void; onDone: (a: Assessment) => void }) {
  const cache = useQueryClient();
  const qs = a.questions;
  const [i, setI] = useState(() => { const first = qs.findIndex(q => !(q.answer ?? '').trim()); return first < 0 ? 0 : first; });
  const [answers, setAnswers] = useState<Record<string, string>>(() => Object.fromEntries(qs.map(q => [q.id, q.answer ?? ''])));
  const [save, setSave] = useState<Save>('idle');
  const [saveError, setSaveError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const dirty = useRef<Set<string>>(new Set());
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const latest = useRef(answers); latest.current = answers;
  const locked = useRef(false);

  const flushOne = useCallback(async (qid: string) => {
    clearTimeout(timers.current[qid]);
    if (!dirty.current.has(qid)) return true;
    setSave('saving');
    try {
      await studyMindAssessmentService.saveAnswer(a.id, qid, latest.current[qid] ?? '');
      dirty.current.delete(qid);
      if (dirty.current.size === 0) { setSave('saved'); setSaveError(''); }
      return true;
    } catch (e) {
      setSave('error'); setSaveError(errorText(e, 'Could not save'));
      if ((e as { status?: number }).status === 409) { locked.current = true; dirty.current.clear(); }   // time is up: stop retrying
      else timers.current[qid] = setTimeout(() => void flushOne(qid), 4000);                              // keep trying: nothing is lost
      return false;
    }
  }, [a.id]);
  const flushAll = useCallback(async () => { const ids = [...dirty.current]; const r = await Promise.all(ids.map(flushOne)); return r.every(Boolean); }, [flushOne]);

  const change = (q: AQuestion, value: string) => {
    setAnswers(prev => ({ ...prev, [q.id]: value }));
    latest.current = { ...latest.current, [q.id]: value };
    dirty.current.add(q.id); setSave('saving');
    clearTimeout(timers.current[q.id]);
    timers.current[q.id] = setTimeout(() => void flushOne(q.id), q.qtype === 'mcq' ? 150 : 700);
  };
  useEffect(() => () => { Object.values(timers.current).forEach(clearTimeout); }, []);
  useEffect(() => {   // leaving the page with unsent changes: try to warn and flush
    const warn = (e: BeforeUnloadEvent) => { if (dirty.current.size) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const submit = useMutation({
    mutationFn: async () => { if (!locked.current && !(await flushAll())) throw new Error('Your latest answers could not be saved yet. Check your connection and try again.'); return studyMindAssessmentService.submit(a.id); },
    onSuccess: done => { cache.setQueryData(['assessment', a.id], done); void cache.invalidateQueries({ queryKey: ['assessments'] }); void cache.invalidateQueries({ queryKey: ['gcse'] }); onDone(done); },
  });

  // Timer, counted from the server's clock so a wrong device clock cannot extend or cut the time.
  const offset = useMemo(() => Date.parse(a.server_now) - Date.now(), [a.server_now]);
  const deadline = a.deadline_at ? Date.parse(a.deadline_at) : null;
  const [left, setLeft] = useState<number | null>(deadline ? deadline - (Date.now() + offset) : null);
  const auto = useRef(false);
  useEffect(() => {
    if (!deadline) return;
    const t = setInterval(() => setLeft(deadline - (Date.now() + offset)), 1000);
    return () => clearInterval(t);
  }, [deadline, offset]);
  useEffect(() => { if (left !== null && left <= 0 && !auto.current) { auto.current = true; submit.mutate(); } }, [left]); // eslint-disable-line react-hooks/exhaustive-deps

  const q = qs[i];
  const answered = qs.filter(x => (answers[x.id] ?? '').trim()).length;
  const go = async (n: number) => { await flushOne(q.id); setI(Math.max(0, Math.min(qs.length - 1, n))); };
  const unanswered = qs.length - answered;

  return <div className="space-y-4" data-testid="assessment-take">
    <header className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <button type="button" onClick={async () => { await flushAll(); onExit(); }} className="mb-1 inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:underline"><ArrowLeft className="size-3.5" aria-hidden />Save and exit</button>
          <h3 className="truncate text-lg font-bold text-[#111034]">{a.title}</h3>
        </div>
        <div className="flex items-center gap-4">
          {left !== null && <span role="timer" aria-label="Time left" className={cn('inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold tabular-nums', left < 60000 ? 'bg-red-50 text-red-700' : 'bg-violet-50 text-violet-700')}><Clock className="size-4" aria-hidden />{clockText(left)}</span>}
          <span aria-live="polite" className="text-xs text-zinc-500" data-testid="save-state">{save === 'saving' ? 'Saving…' : save === 'saved' ? 'All changes saved' : save === 'error' ? 'Not saved yet. Retrying…' : ''}</span>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between text-xs text-zinc-500"><span>Question {i + 1} of {qs.length}</span><span>{answered} answered</span></div>
      <div role="progressbar" aria-label="Answered" aria-valuemin={0} aria-valuemax={qs.length} aria-valuenow={answered} className="mt-1.5 h-2 overflow-hidden rounded-full bg-zinc-100"><div className="h-full rounded-full bg-violet-600 transition-all" style={{ width: `${(answered / qs.length) * 100}%` }} /></div>
    </header>
    {save === 'error' && saveError && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{saveError}{locked.current ? '' : ' Your answer is kept on this page and will be sent as soon as it can be.'}</p>}

    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_240px]">
      <section aria-label={`Question ${i + 1}`} className="min-w-0 rounded-2xl border border-zinc-200 bg-white p-5 sm:p-7" data-testid="assessment-question">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-violet-50 px-2.5 py-1 font-semibold text-violet-700">{QTYPE_LABEL[q.qtype]}</span>
          <span className="rounded-full bg-zinc-100 px-2.5 py-1 font-medium text-zinc-600">{q.topic}</span>
          <span className="ml-auto font-semibold text-zinc-700" data-testid="question-marks">[{q.max_marks} {q.max_marks === 1 ? 'mark' : 'marks'}]</span>
        </div>
        <div className="mt-4 text-[15px] leading-relaxed text-[#111034]"><AIContentRenderer content={q.question} /></div>
        <div className="mt-5"><AnswerInput q={q} value={answers[q.id] ?? ''} onChange={v => change(q, v)} disabled={submit.isPending} /></div>
        <div className="mt-6 flex items-center justify-between gap-3">
          <button type="button" onClick={() => go(i - 1)} disabled={i === 0} className="inline-flex h-11 items-center gap-2 rounded-xl border border-violet-200 bg-white px-5 text-sm! font-semibold! text-violet-700 hover:bg-violet-50 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"><ArrowLeft className="size-4" aria-hidden />Previous</button>
          {i < qs.length - 1
            ? <button type="button" onClick={() => go(i + 1)} className="inline-flex h-11 items-center gap-2 rounded-xl bg-violet-600 px-5 text-sm! font-semibold! text-white hover:bg-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500">Next<ArrowRight className="size-4" aria-hidden /></button>
            : <button type="button" onClick={async () => { await flushAll(); setConfirm(true); }} className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm! font-semibold! text-white hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500">Review & submit</button>}
        </div>
      </section>

      <aside className="min-w-0 rounded-2xl border border-zinc-200 bg-white p-4 lg:sticky lg:top-6 lg:h-fit" aria-label="Question navigator">
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-zinc-400">Questions</p>
        <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-10 lg:grid-cols-5">
          {qs.map((x, n) => <button key={x.id} type="button" onClick={() => go(n)} aria-label={`Question ${n + 1}${(answers[x.id] ?? '').trim() ? ', answered' : ', not answered'}`} aria-current={n === i ? 'step' : undefined}
            className={cn('flex h-9 items-center justify-center rounded-lg border text-xs! font-semibold! transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500',
              n === i ? 'border-violet-600 bg-violet-600 text-white' : (answers[x.id] ?? '').trim() ? 'border-violet-200 bg-violet-50 text-violet-700' : 'border-zinc-200 text-zinc-600 hover:border-violet-300')}>{n + 1}</button>)}
        </div>
        <button type="button" onClick={async () => { await flushAll(); setConfirm(true); }} className="mt-4 h-10 w-full rounded-xl bg-emerald-600 text-sm! font-semibold! text-white hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500">Submit assessment</button>
      </aside>
    </div>

    {confirm && <div role="dialog" aria-modal="true" aria-labelledby="submit-title" className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <h4 id="submit-title" className="text-lg font-bold text-[#111034]">Submit your assessment?</h4>
        <p className="mt-2 text-sm text-zinc-600">{unanswered > 0 ? `${unanswered} ${unanswered === 1 ? 'question has' : 'questions have'} no answer and will score 0. ` : 'You have answered every question. '}You can’t change your answers after submitting. Written answers are marked by AI, which can take a little while.</p>
        {submit.isError && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{errorText(submit.error, 'Unable to submit')}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" disabled={submit.isPending} onClick={() => { setConfirm(false); submit.reset(); }} className="h-11 rounded-xl border border-zinc-200 px-5 text-sm! font-semibold! text-zinc-700 hover:bg-zinc-50 disabled:opacity-50">Keep working</button>
          <button type="button" disabled={submit.isPending} onClick={() => submit.mutate()} className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm! font-semibold! text-white hover:bg-emerald-700 disabled:opacity-60">
            {submit.isPending ? <><Loader2 className="size-4 animate-spin" aria-hidden />Marking…</> : submit.isError ? 'Try again' : <><CheckCircle2 className="size-4" aria-hidden />Submit</>}</button>
        </div>
      </div>
    </div>}
    {!confirm && submit.isPending && <p role="status" className="text-center text-sm text-zinc-500">Time is up. Submitting and marking your answers…</p>}
    {!confirm && submit.isError && <ErrorBox message={errorText(submit.error, 'Unable to submit')} onRetry={() => submit.mutate()} />}
  </div>;
}

function AnswerInput({ q, value, onChange, disabled }: { q: AQuestion; value: string; onChange: (v: string) => void; disabled: boolean }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  if (q.qtype === 'mcq') return <div role="radiogroup" aria-label="Choose one answer" className="space-y-2">
    {(q.options ?? []).map(o => <label key={o.id} className={cn('flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-sm transition', value === o.id ? 'border-violet-500 bg-violet-50/60' : 'border-zinc-200 hover:border-violet-300')}>
      <input type="radio" name={`q-${q.id}`} checked={value === o.id} disabled={disabled} onChange={() => onChange(o.id)} className="mt-1 size-4 accent-violet-600" />
      <span className="min-w-0"><span className="mr-2 font-semibold uppercase text-violet-700">{o.id}</span><AIContentRenderer inline content={o.text} /></span>
    </label>)}
  </div>;
  const insert = (sym: string) => {
    const el = ref.current; if (!el) return onChange(value + sym);
    const s = el.selectionStart ?? value.length, e = el.selectionEnd ?? value.length;
    onChange(value.slice(0, s) + sym + value.slice(e));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(s + sym.length, s + sym.length); });
  };
  const formatted = /\$|\\ce\{/.test(value);
  return <div>
    <label htmlFor={`a-${q.id}`} className="mb-1.5 block text-xs font-semibold text-zinc-600">{q.qtype === 'exam_style' ? 'Your answer (show your working)' : 'Your answer'}</label>
    <div className="mb-1.5 flex flex-wrap gap-1" role="toolbar" aria-label="Symbols">
      {SYMBOLS.map(s => <button key={s} type="button" disabled={disabled} onClick={() => insert(s)} aria-label={`Insert ${s}`} className="h-8 min-w-8 rounded-md border border-zinc-200 bg-white px-2 text-sm! text-zinc-700 hover:border-violet-300 hover:bg-violet-50 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500">{s}</button>)}
    </div>
    <textarea ref={ref} id={`a-${q.id}`} value={value} disabled={disabled} onChange={e => onChange(e.target.value)} rows={q.qtype === 'exam_style' ? 9 : 4} maxLength={8000}
      placeholder={q.qtype === 'exam_style' ? 'Write your working and answer…' : 'Write your answer…'}
      className="w-full resize-y rounded-xl border border-zinc-200 bg-white p-3 text-sm leading-relaxed text-zinc-900 outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-60" />
    <p className="mt-1 text-xs text-zinc-400">For formulas, use $x^2$ or \ce&#123;H2O&#125; and check the preview.</p>
    {formatted && <div className="mt-2 rounded-xl border border-dashed border-zinc-200 bg-zinc-50 p-3 text-sm" data-testid="answer-preview"><p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-zinc-400">Preview</p><AIContentRenderer content={value} /></div>}
  </div>;
}
