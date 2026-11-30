'use client';
import { useState } from 'react';
import { CalendarClock, ClipboardCheck, ClipboardList, Loader2, Plus, Trash2, Wand2, MessageSquareText } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { AssessmentSummary } from '@/services/studymind-assessments.service';
import { STATUS, dateText, dateTimeText, marks, scopeText, typesText } from './format';

/** "My Assessments": the student's assessments as cards, or a short guide when there are none yet. */
export function Dashboard({ items, pendingId, error, onOpen, onDelete, onNew }: {
  items: AssessmentSummary[]; pendingId: string | null; error: string; onOpen: (a: AssessmentSummary) => void; onDelete: (a: AssessmentSummary) => void; onNew: () => void;
}) {
  return <section aria-labelledby="my-assessments" className="min-w-0">
    <div className="mb-4 flex items-center justify-between gap-3">
      <h3 id="my-assessments" className="text-lg font-bold text-[#111034]">My Assessments</h3>
      <button type="button" onClick={onNew} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-violet-600 px-4 text-sm! font-semibold! text-white hover:bg-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 lg:hidden"><Plus className="size-4" aria-hidden />Create</button>
    </div>
    {error && <p role="alert" className="mb-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
    {items.length === 0 ? <Empty /> : <ul className="space-y-3" data-testid="assessment-list">
      {items.map(a => <Card key={a.id} a={a} busy={pendingId === a.id} onOpen={() => onOpen(a)} onDelete={() => onDelete(a)} />)}
    </ul>}
  </section>;
}

function Empty() {
  const steps = [
    { icon: <Wand2 className="size-5" />, title: 'Choose your topics', text: 'Pick one topic, a few, or the whole subject.' },
    { icon: <ClipboardList className="size-5" />, title: 'Take the assessment', text: 'Answer at your own pace. Your work saves as you go.' },
    { icon: <MessageSquareText className="size-5" />, title: 'Get feedback', text: 'See your marks, worked solutions and what to revise next.' },
  ];
  return <div data-testid="assessment-empty" className="rounded-2xl border border-dashed border-zinc-300 bg-white px-6 py-10 text-center">
    <span className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-violet-50 text-violet-600" aria-hidden><ClipboardCheck className="size-8" /></span>
    <h4 className="mt-4 text-lg font-bold text-[#111034]">No assessments yet</h4>
    <p className="mx-auto mt-1 max-w-md text-sm text-zinc-500">Create your first assessment to test what you know and find out what to revise next.</p>
    <ol className="mt-7 grid gap-3 text-left sm:grid-cols-3">
      {steps.map((s, i) => <li key={s.title} className="rounded-xl border border-zinc-200 bg-zinc-50/60 p-4">
        <span className="flex size-9 items-center justify-center rounded-lg bg-white text-violet-600 shadow-sm" aria-hidden>{s.icon}</span>
        <p className="mt-3 text-sm font-semibold text-[#111034]">{i + 1}. {s.title}</p><p className="mt-1 text-xs text-zinc-500">{s.text}</p>
      </li>)}
    </ol>
  </div>;
}

function Card({ a, busy, onOpen, onDelete }: { a: AssessmentSummary; busy: boolean; onOpen: () => void; onDelete: () => void }) {
  const st = STATUS[a.status];
  const [confirm, setConfirm] = useState(false);
  const pct = a.status === 'completed' ? Math.round(a.score ?? 0) : a.question_count ? Math.round((a.answered / a.question_count) * 100) : 0;   // completed: the score; otherwise how much is answered
  return <li data-testid="assessment-card" data-status={a.status} className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-[0_8px_30px_rgba(76,29,149,0.04)]">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h4 className="truncate text-base font-bold text-[#111034]">{a.title}</h4>
        <p className="mt-0.5 text-xs text-zinc-500">Created {dateText(a.created_at)} · {a.question_count} questions · {typesText(a)}</p>
      </div>
      <span className={cn('rounded-full px-2.5 py-1 text-xs font-semibold', st.chip)}>{st.label}</span>
    </div>
    <dl className="mt-3 grid gap-x-6 gap-y-1 text-xs text-zinc-600 sm:grid-cols-2">
      <div className="flex gap-1.5"><dt className="text-zinc-400">Topics</dt><dd className="truncate font-medium text-zinc-700">{scopeText(a)}</dd></div>
      <div className="flex gap-1.5"><dt className="text-zinc-400">Marking</dt><dd className="font-medium text-zinc-700">{a.marking_method}</dd></div>
      {a.status === 'scheduled' && <div className="flex gap-1.5"><dt className="text-zinc-400"><CalendarClock className="inline size-3.5" aria-hidden /> For</dt><dd className="font-medium text-zinc-700">{dateTimeText(a.scheduled_for)}</dd></div>}
      {a.time_limit_minutes && <div className="flex gap-1.5"><dt className="text-zinc-400">Time limit</dt><dd className="font-medium text-zinc-700">{a.time_limit_minutes} min</dd></div>}
    </dl>
    {(a.status === 'in_progress' || a.status === 'completed') && <div className="mt-3">
      <div className="flex items-center justify-between text-xs text-zinc-500">
        <span>{a.status === 'completed' ? `${marks(a.marks_awarded)} / ${a.marks_available} marks` : `${a.answered} of ${a.question_count} answered`}</span>
        {a.status === 'completed' && a.score !== null && <span className="text-sm font-bold text-[#111034]" data-testid="assessment-card-score">{Math.round(a.score)}%</span>}
      </div>
      <div role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="mt-1.5 h-1 overflow-hidden rounded-full bg-zinc-100">
        <div className={cn('h-full rounded-full', a.status === 'completed' ? 'bg-emerald-500' : 'bg-violet-600')} style={{ width: `${pct}%` }} />
      </div>
    </div>}
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <button type="button" onClick={onOpen} disabled={busy} className={cn('inline-flex h-10 min-w-28 items-center justify-center gap-2 rounded-xl px-4 text-sm! font-semibold! focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-60',
          a.status === 'completed' ? 'border border-zinc-300 bg-white text-zinc-900 hover:bg-zinc-50' : 'bg-violet-600 text-white hover:bg-violet-700')}>
        {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}{st.cta}</button>
      {confirm ? <>
        <span className="text-xs text-zinc-600">Delete this assessment?</span>
        <button type="button" onClick={onDelete} className="h-9 rounded-lg bg-red-600 px-3 text-xs! font-semibold! text-white hover:bg-red-700">Delete</button>
        <button type="button" onClick={() => setConfirm(false)} className="h-9 rounded-lg border border-zinc-200 px-3 text-xs! font-semibold! text-zinc-700 hover:bg-zinc-50">Keep</button>
      </> : <button type="button" onClick={() => setConfirm(true)} aria-label={`Delete ${a.title}`} className="ml-auto rounded-lg p-2 text-zinc-400 hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"><Trash2 className="size-4" aria-hidden /></button>}
    </div>
  </li>;
}
