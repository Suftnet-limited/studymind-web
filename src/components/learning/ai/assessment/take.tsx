'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, CheckCircle2, Clock, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AIContentRenderer } from '@/components/shared/ai-content-renderer';
import { withMathDelimiters } from '@/lib/math-delimiters';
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
  const [seen, setSeen] = useState<Set<number>>(() => new Set());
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
  const go = async (n: number) => { await flushOne(q.id); setSeen(prev => new Set(prev).add(i)); setI(Math.max(0, Math.min(qs.length - 1, n))); };
  const unanswered = qs.length - answered;

  const skipped = qs.filter((x, n) => seen.has(n) && n !== i && !(answers[x.id] ?? '').trim());
  const openSubmit = async () => { await flushAll(); setConfirm(true); };
  const exit = async () => { await flushAll(); onExit(); };
  const stateOf = (x: AQuestion, n: number) => (n === i ? 'current' : (answers[x.id] ?? '').trim() ? 'answered' : seen.has(n) ? 'skipped' : 'remaining');
  const ghost = 'inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#e9e7f0] bg-white px-4 text-sm! font-semibold! text-zinc-600 hover:bg-[#f3f0ff] hover:text-[#7c3aed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7c3aed] disabled:opacity-40';

  return <div className="rounded-3xl bg-[#f5f4f9] p-3 sm:p-5" data-testid="assessment-take">
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_282px]">
      {/* Main card: top bar, scrolling question body, bottom navigation */}
      <section aria-label="Assessment" className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[#e9e7f0] bg-white shadow-[0_8px_30px_rgba(124,58,237,0.06)] lg:h-[calc(100vh-11rem)] lg:min-h-[560px]">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-t-2xl border-b border-[#f0eefb] bg-white px-4 py-3 sm:px-5">
          <button type="button" onClick={exit} aria-label="Save and exit" className={ghost}><ArrowLeft className="size-4" aria-hidden />Exit</button>
          <div className="min-w-0 flex-1 basis-48">
            <h3 className="truncate text-base font-bold text-[#111034]">{a.title}</h3>
            <p className="truncate text-xs text-zinc-400">{a.question_types.map(t => QTYPE_LABEL[t]).join(' · ')} · {qs.length} questions</p>
          </div>
          <div className="order-last flex min-w-0 basis-full items-center gap-3 md:order-none md:basis-64 md:flex-1">
            <div role="progressbar" aria-label="Answered" aria-valuemin={0} aria-valuemax={qs.length} aria-valuenow={answered} className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-[#f0eefb]"><div className="h-full rounded-full bg-gradient-to-r from-[#7c3aed] to-[#a78bfa] transition-all" style={{ width: `${(answered / qs.length) * 100}%` }} /></div>
            <span className="shrink-0 text-sm font-bold tabular-nums text-[#7c3aed]"><span className="sr-only">Question {i + 1} of {qs.length}</span><span aria-hidden>{i + 1} / {qs.length}</span></span>
          </div>
          {left !== null && <span role="timer" aria-label="Time left" className={cn('inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-semibold tabular-nums', left < 60000 ? 'border-red-200 bg-red-50 text-red-700' : 'border-[#e9e7f0] bg-white text-[#111034]')}><Clock className="size-4 text-zinc-400" aria-hidden />{clockText(left)}</span>}
          <button type="button" onClick={exit} title={left !== null ? 'Saves your answers. The timer keeps running.' : 'Saves your answers so you can continue later.'} className={ghost}>Pause</button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-8 sm:py-7" data-testid="assessment-question">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="rounded-full bg-[#7c3aed] px-3 py-1 text-xs font-bold text-white" aria-hidden>Question {i + 1}</span>
            <span className="text-zinc-400">{QTYPE_LABEL[q.qtype]}</span>
            <span className="rounded-full bg-[#f3f0ff] px-3 py-1 text-xs font-bold text-[#7c3aed] ml-auto" data-testid="question-marks">[{q.max_marks} {q.max_marks === 1 ? 'mark' : 'marks'}]</span>
          </div>
          <div className="mt-4 rounded-2xl border border-[#ede9fd] bg-[#faf9ff] p-5 sm:p-7">
            <span className="inline-block rounded-full bg-[#f3f0ff] px-3 py-1 text-xs font-semibold text-[#7c3aed]">{q.topic}</span>
            <div className="mt-3 text-[17px] font-semibold leading-relaxed text-[#111034]"><AIContentRenderer content={withMathDelimiters(q.question)} /></div>
          </div>
          <div className="mt-5"><AnswerInput q={q} value={answers[q.id] ?? ''} onChange={v => change(q, v)} disabled={submit.isPending} /></div>
        </div>

        <footer className="flex items-center justify-between gap-3 rounded-b-2xl border-t border-[#f0eefb] bg-white px-4 py-3 sm:px-5">
          <button type="button" onClick={() => go(i - 1)} disabled={i === 0} className={ghost}><ArrowLeft className="size-4" aria-hidden />Previous</button>
          <div className="hidden items-center gap-1.5 sm:flex" aria-hidden>
            {qs.map((x, n) => <span key={x.id} className={cn('h-2 rounded-full transition-all', n === i ? 'w-6 bg-[#7c3aed]' : n < i ? 'w-2 bg-[#c4b5fd]' : 'w-2 bg-[#e9e7f0]')} />)}
          </div>
          {i < qs.length - 1
            ? <button type="button" onClick={() => go(i + 1)} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#7c3aed] px-5 text-sm! font-semibold! text-white hover:bg-[#6d28d9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7c3aed] focus-visible:ring-offset-2">Next<ArrowRight className="size-4" aria-hidden /></button>
            : <button type="button" onClick={openSubmit} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#7c3aed] px-5 text-sm! font-semibold! text-white hover:bg-[#6d28d9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7c3aed] focus-visible:ring-offset-2">Review & submit</button>}
        </footer>
      </section>

      {/* Sidebar card: progress, question map, study note, submit */}
      <aside aria-label="Question navigator" className="min-w-0 rounded-2xl border border-[#e9e7f0] bg-white shadow-[0_8px_30px_rgba(124,58,237,0.06)] lg:sticky lg:top-4">
        <div className="space-y-5 p-4">
          <h4 className="text-sm font-bold text-[#111034]">Progress Overview</h4>
          <div className="rounded-2xl bg-[#f3f0ff] p-4">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#7c3aed]">Answered</p>
            <p className="mt-1 text-3xl font-extrabold tabular-nums text-[#111034]" data-testid="answered-count">{answered} / {qs.length}</p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white"><div className="h-full rounded-full bg-[#7c3aed] transition-all" style={{ width: `${(answered / qs.length) * 100}%` }} /></div>
            <p className="mt-2 text-xs text-zinc-500" data-testid="save-state" aria-live="polite">{save === 'saving' ? 'Saving…' : save === 'saved' ? 'All changes saved' : save === 'error' ? 'Not saved yet. Retrying…' : 'Your answers save as you go. Marks are shown after you submit.'}</p>
          </div>
          <div>
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-zinc-400">Question map</p>
            <div className="grid grid-cols-6 gap-1.5">
              {qs.map((x, n) => { const st = stateOf(x, n); return <button key={x.id} type="button" onClick={() => go(n)} aria-label={`Question ${n + 1}${(answers[x.id] ?? '').trim() ? ', answered' : ', not answered'}`} aria-current={n === i ? 'step' : undefined} data-state={st}
                className={cn('flex h-9 items-center justify-center rounded-lg border text-xs! font-semibold! transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7c3aed]',
                  st === 'current' ? 'border-[#7c3aed] bg-[#7c3aed] text-white' : st === 'answered' ? 'border-[#c4b5fd] bg-[#f3f0ff] text-[#7c3aed]' : st === 'skipped' ? 'border-[#fed7aa] bg-[#fff7ed] text-[#c2410c]' : 'border-[#e9e7f0] text-zinc-500 hover:border-[#c4b5fd]')}>{n + 1}</button>; })}
            </div>
            <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-zinc-500" aria-label="Legend">
              {[['border-[#c4b5fd] bg-[#f3f0ff]', 'Answered'], ['border-[#fed7aa] bg-[#fff7ed]', 'Skipped'], ['border-[#e9e7f0] bg-white', 'Remaining']].map(([c, l]) => <li key={l} className="flex items-center gap-1.5"><span className={cn('size-3 rounded border', c)} aria-hidden />{l}</li>)}
            </ul>
          </div>
          {skipped.length > 0 && <div className="rounded-2xl border border-[#ede9fd] bg-[#faf9ff] p-3.5 text-xs leading-relaxed text-zinc-600" data-testid="skipped-note">
            <p className="mb-1 font-bold text-[#7c3aed]">Come back to these</p>
            You left {skipped.length === 1 ? `question ${qs.indexOf(skipped[0]) + 1}` : `questions ${skipped.map(x => qs.indexOf(x) + 1).join(', ')}`} without an answer. Use the map to return before you submit.
          </div>}
        </div>
        <div className="border-t border-[#f0eefb] p-4">
          <button type="button" onClick={openSubmit} className="h-11 w-full rounded-xl border-2 border-[#7c3aed] bg-white text-sm! font-semibold! text-[#7c3aed] hover:bg-[#f3f0ff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7c3aed]">Submit assessment</button>
          <p className="mt-2 text-center text-xs text-zinc-400">{unanswered} {unanswered === 1 ? 'question' : 'questions'} remaining{skipped.length ? ` · ${skipped.length} skipped` : ''}</p>
        </div>
      </aside>
    </div>
    {save === 'error' && saveError && <p role="alert" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{saveError}{locked.current ? '' : ' Your answer is kept on this page and will be sent as soon as it can be.'}</p>}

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
    {(q.options ?? []).map(o => { const on = value === o.id; return <label key={o.id} className={cn('flex cursor-pointer items-center gap-3 rounded-2xl border-2 bg-white p-3.5 text-[15px] text-[#111034] transition focus-within:ring-2 focus-within:ring-[#7c3aed]', on ? 'border-[#7c3aed] bg-[#faf9ff]' : 'border-[#e9e7f0] hover:border-[#c4b5fd]')}>
      <input type="radio" name={`q-${q.id}`} checked={on} disabled={disabled} onChange={() => onChange(o.id)} className="sr-only" />
      <span aria-hidden className={cn('flex size-[26px] shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold uppercase', on ? 'border-[#7c3aed] bg-[#f3f0ff] text-[#7c3aed]' : 'border-[#e9e7f0] text-zinc-400')}>{o.id}</span>
      <span className="min-w-0"><AIContentRenderer inline content={withMathDelimiters(o.text)} /></span>
    </label>; })}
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
    {formatted && <div className="mt-2 rounded-xl border border-dashed border-zinc-200 bg-zinc-50 p-3 text-sm" data-testid="answer-preview"><p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-zinc-400">Preview</p><AIContentRenderer content={withMathDelimiters(value)} /></div>}
  </div>;
}
