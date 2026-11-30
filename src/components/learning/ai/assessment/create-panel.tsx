'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Info, Loader2, Sparkles, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { GcseSubject } from '@/services/studymind-gcse.service';
import { QTYPE_LABEL, type CreateAssessment, type QType, type Scope } from '@/services/studymind-assessments.service';
import { newRequestId } from './format';

const COUNTS = [5, 10, 15, 20, 25, 30];
const LIMITS: [number | null, string][] = [[null, 'No time limit'], [10, '10 minutes'], [15, '15 minutes'], [20, '20 minutes'], [30, '30 minutes'], [45, '45 minutes'], [60, '60 minutes']];
const TYPES: { id: QType; blurb: string }[] = [
  { id: 'mcq', blurb: 'Choose the correct answer' },
  { id: 'short_answer', blurb: 'Write a short answer, marked with feedback' },
  { id: 'exam_style', blurb: 'Structured questions with working, in the style of a GCSE paper' },
];
const SCOPES: { id: Scope; label: string }[] = [{ id: 'single', label: 'Single' }, { id: 'combined', label: 'Combined' }, { id: 'all', label: 'All topics' }];
type Mode = 'now' | 'later' | 'scheduled';

const field = 'h-11 w-full appearance-none truncate rounded-lg pr-10 border border-zinc-200 bg-white pl-3 text-sm text-zinc-900 outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-50';
const Chevron = () => <ChevronDown aria-hidden className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />;
const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

/** The "Create Assessment" form. Topics come from the module's real curriculum, already limited to the student's tier. */
export function CreatePanel({ moduleId, subject, tier, tierBusy = false, tierError = '', busy, error, onTier, onCreate, onClose }: {
  moduleId: string; subject: GcseSubject; tier: string | null; tierBusy?: boolean; tierError?: string; busy: boolean; error: string; onTier: (tier: 'foundation' | 'higher') => void; onCreate: (req: CreateAssessment) => void; onClose?: () => void;
}) {
  const topics = useMemo(() => subject.areas.flatMap(a => a.topics).filter(t => t.in_tier), [subject]);
  const [scope, setScope] = useState<Scope>('single');
  const [single, setSingle] = useState('');
  const [combined, setCombined] = useState<string[]>([]);
  const [types, setTypes] = useState<QType[]>(['mcq']);
  const [count, setCount] = useState(10);
  const [limit, setLimit] = useState<number | null>(null);
  const [mode, setMode] = useState<Mode>('now');
  const [when, setWhen] = useState(() => localInput(new Date(Date.now() + 24 * 3600 * 1000)));
  const requestId = useRef(newRequestId());   // a retry of the same form reuses it, so one click can never make two assessments

  // Changing tier can hide topics that were already picked: forget those.
  useEffect(() => {
    const ok = new Set(topics.map(t => t.id));
    setSingle(cur => (cur && !ok.has(cur) ? '' : cur));
    setCombined(cur => (cur.every(id => ok.has(id)) ? cur : cur.filter(id => ok.has(id))));
  }, [topics]);

  const topicIds = scope === 'single' ? (single ? [single] : []) : scope === 'combined' ? combined : [];
  const whenOk = mode !== 'scheduled' || new Date(when).getTime() > Date.now();
  const valid = types.length > 0 && count >= types.length && whenOk && (scope === 'all' ? topics.length > 0 : scope === 'single' ? topicIds.length === 1 : topicIds.length >= 2);
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter(x => x !== v) : [...list, v]);
  // Settings changed, or the last create finished without error: the next submit is a different request.
  useEffect(() => { requestId.current = newRequestId(); }, [scope, single, combined, types, count, limit, mode, when]);
  const wasBusy = useRef(false);
  useEffect(() => { if (wasBusy.current && !busy && !error) requestId.current = newRequestId(); wasBusy.current = busy; }, [busy, error]);

  const submit = (m: Mode) => {
    if (!valid || busy) return;
    onCreate({ module_id: moduleId, scope, topic_ids: topicIds, question_types: types, question_count: count, time_limit_minutes: limit, mode: m,
      scheduled_for: m === 'scheduled' ? new Date(when).toISOString() : null, client_request_id: `${requestId.current}-${m}` });
  };
  const primary = mode === 'scheduled' ? 'Schedule Assessment' : mode === 'later' ? 'Save for Later' : 'Create & Start Assessment';

  return <form aria-label="Create assessment" data-testid="assessment-create" onSubmit={e => { e.preventDefault(); submit(mode); }} className="flex h-full min-h-0 flex-col">
    <div className="flex items-center justify-between gap-3 border-b border-zinc-100 px-5 py-4">
      <h3 className="text-base font-bold text-[#111034]">Create Assessment</h3>
      {onClose && <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 lg:hidden"><X className="size-5" /></button>}
    </div>

    <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5" data-testid="assessment-create-scroll">
      <fieldset disabled={busy || tierBusy} className="space-y-2" data-testid="assessment-tier">
        <legend className="mb-2 text-sm font-semibold text-[#111034]">Your tier</legend>
        <div role="radiogroup" aria-label="Your tier" className="flex gap-2">
          {(['foundation', 'higher'] as const).map(t => <button key={t} type="button" role="radio" aria-checked={tier === t} onClick={() => tier !== t && onTier(t)}
            className={cn('h-9 rounded-full border px-4 text-sm! font-semibold! transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-60',
              tier === t ? 'border-violet-600 bg-violet-600 text-white' : 'border-zinc-300 bg-white text-zinc-700 hover:border-violet-300')}>{t === 'foundation' ? 'Foundation' : 'Higher'}</button>)}
        </div>
        {!tier && <p className="text-xs text-zinc-500">Choose your tier so questions match your exam entry.</p>}
        {tierError && <p role="alert" className="text-xs text-red-600">{tierError}</p>}
      </fieldset>

      <fieldset disabled={busy} className="space-y-3">
        <legend className="mb-2 text-sm font-semibold text-[#111034]">Topic scope</legend>
        <div role="radiogroup" aria-label="Topic scope" className="grid grid-cols-3 gap-1 rounded-xl border border-zinc-200 p-1">
          {SCOPES.map(s => <button key={s.id} type="button" role="radio" aria-checked={scope === s.id} onClick={() => setScope(s.id)}
            className={cn('rounded-lg px-2 py-2 text-xs! font-semibold! transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500', scope === s.id ? 'bg-violet-600 text-white' : 'text-zinc-600 hover:bg-violet-50')}>{s.label}</button>)}
        </div>
        {scope === 'single' && <div className="relative"><label htmlFor="as-topic" className="sr-only">Topic</label>
          <select id="as-topic" value={single} onChange={e => setSingle(e.target.value)} className={field}>
            <option value="">Select a topic…</option>
            {subject.areas.map(a => { const list = a.topics.filter(t => t.in_tier); return list.length ? <optgroup key={a.id} label={a.title}>{list.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}</optgroup> : null; })}
          </select><Chevron /></div>}
        {scope === 'combined' && <div>
          <p className="mb-1.5 text-xs text-zinc-500">Choose at least two topics. {combined.length} selected.</p>
          <div role="group" aria-label="Topics" className="max-h-56 space-y-3 overflow-y-auto rounded-xl border border-zinc-200 p-3">
            {subject.areas.map(a => { const list = a.topics.filter(t => t.in_tier); return list.length ? <div key={a.id}>
              <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-zinc-400">{a.title}</p>
              {list.map(t => <label key={t.id} className="flex cursor-pointer items-center gap-2 py-1 text-sm text-zinc-800">
                <input type="checkbox" checked={combined.includes(t.id)} onChange={() => setCombined(toggle(combined, t.id))} className="size-4 rounded border-zinc-300 accent-violet-600" />{t.title}</label>)}
            </div> : null; })}
          </div></div>}
        {scope === 'all' && <p className="rounded-xl bg-violet-50 px-3 py-2.5 text-xs text-violet-800">Questions are spread across all {topics.length} topics{tier ? ` in your ${tier === 'higher' ? 'Higher' : 'Foundation'} tier` : ''}.</p>}
      </fieldset>

      <fieldset disabled={busy}>
        <legend className="mb-2 text-sm font-semibold text-[#111034]">Question types</legend>
        <div className="space-y-2">
          {TYPES.map(t => <label key={t.id} className={cn('flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition', types.includes(t.id) ? 'border-violet-400 bg-violet-50/60' : 'border-zinc-200 hover:border-zinc-300')}>
            <input type="checkbox" checked={types.includes(t.id)} onChange={() => setTypes(toggle(types, t.id))} className="mt-0.5 size-4 rounded border-zinc-300 accent-violet-600" />
            <span><span className="block text-sm font-semibold text-[#111034]">{QTYPE_LABEL[t.id]}</span><span className="block text-xs text-zinc-500">{t.blurb}</span></span>
          </label>)}
        </div>
        {types.length === 0 && <p role="alert" className="mt-1.5 text-xs text-red-600">Choose at least one question type.</p>}
      </fieldset>

      <fieldset disabled={busy}>
        <legend className="mb-2 text-sm font-semibold text-[#111034]">Number of questions</legend>
        <div role="radiogroup" aria-label="Number of questions" className="flex flex-wrap gap-2">
          {COUNTS.map(n => <button key={n} type="button" role="radio" aria-checked={count === n} onClick={() => setCount(n)}
            className={cn('h-10 min-w-12 rounded-lg border px-3 text-sm! font-semibold! transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500', count === n ? 'border-violet-600 bg-violet-600 text-white' : 'border-zinc-200 text-zinc-700 hover:border-violet-300')}>{n}</button>)}
        </div>
      </fieldset>

      <div>
        <label htmlFor="as-limit" className="mb-2 block text-sm font-semibold text-[#111034]">Time limit <span className="font-normal text-zinc-400">(optional)</span></label>
        <div className="relative">
          <select id="as-limit" value={limit ?? ''} disabled={busy} onChange={e => setLimit(e.target.value ? Number(e.target.value) : null)} className={field}>
            {LIMITS.map(([v, l]) => <option key={l} value={v ?? ''}>{l}</option>)}
          </select><Chevron />
        </div>
      </div>

      <fieldset disabled={busy}>
        <legend className="mb-2 text-sm font-semibold text-[#111034]">When</legend>
        <div className="space-y-2">
          {([['now', 'Start immediately'], ['later', 'Save for later'], ['scheduled', 'Schedule']] as [Mode, string][]).map(([v, l]) => <label key={v} className="flex cursor-pointer items-center gap-2.5 text-sm text-zinc-800">
            <input type="radio" name="as-when" checked={mode === v} onChange={() => setMode(v)} className="size-4 accent-violet-600" />{l}</label>)}
        </div>
        {mode === 'scheduled' && <div className="mt-2"><label htmlFor="as-when-at" className="sr-only">Date and time</label>
          <input id="as-when-at" type="datetime-local" value={when} min={localInput(new Date())} onChange={e => setWhen(e.target.value)} className={field} />
          {!whenOk && <p role="alert" className="mt-1 text-xs text-red-600">Pick a time in the future.</p>}</div>}
      </fieldset>
    </div>

    <div className="sticky bottom-0 space-y-3 border-t border-zinc-100 bg-white px-5 py-4" data-testid="assessment-create-footer">
      <p className="flex items-start gap-2 text-xs text-zinc-500"><Info className="mt-0.5 size-3.5 shrink-0 text-violet-500" aria-hidden />Multiple choice is marked automatically. Written answers are marked by AI as practice feedback, not a GCSE grade.</p>
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
      <button type="submit" disabled={!valid || busy} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 text-sm! font-semibold! text-white shadow-sm transition hover:bg-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">
        {busy ? <><Loader2 className="size-4 animate-spin" aria-hidden />Writing your questions…</> : <><Sparkles className="size-4" aria-hidden />{primary}</>}
      </button>
      {mode !== 'later' && <button type="button" disabled={!valid || busy} onClick={() => submit('later')} className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-violet-200 bg-white px-4 text-sm! font-semibold! text-violet-700 transition hover:bg-violet-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:cursor-not-allowed disabled:opacity-50">Save for Later</button>}
    </div>
  </form>;
}
