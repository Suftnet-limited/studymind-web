'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, CheckCircle2, ClipboardList, Layers, MessageSquare, PenLine, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ErrorBox, LoadingBlock } from '@/components/learning/states';
import { studyMindGcseService, type GcseStatus, type GcseTopic } from '@/services/studymind-gcse.service';
import { errorText, type Preset } from './shared';

const STATUS: Record<GcseStatus, { label: string; chip: string }> = {
  not_started: { label: 'Not started', chip: 'bg-zinc-100 text-zinc-600' },
  needs_work: { label: 'Needs work', chip: 'bg-red-50 text-red-700' },
  improving: { label: 'Improving', chip: 'bg-amber-50 text-amber-700' },
  secure: { label: 'Secure', chip: 'bg-emerald-50 text-emerald-700' },
};
const tierWord = (tier: string | null) => (tier === 'foundation' ? 'Foundation' : tier === 'higher' ? 'Higher' : '');

type Start = (p: NonNullable<Preset>) => void;

/** Curriculum topics for a GCSE subject: your tier, what to revise next, and a one-click start on any topic in the existing tutor, quiz, flashcard and summary tools. */
export function GcseTopicsTab({ moduleId, onStart }: { moduleId: string; onStart: Start }) {
  const cache = useQueryClient();
  const overview = useQuery({ queryKey: ['gcse', 'overview'], queryFn: studyMindGcseService.overview, retry: false });
  const setTier = useMutation({ mutationFn: studyMindGcseService.setTier, onSuccess: () => cache.invalidateQueries({ queryKey: ['gcse'] }) });
  const subject = overview.data?.subjects.find(s => s.module_id === moduleId);
  const tier = overview.data?.tier ?? null;
  const recs = (overview.data?.recommendations ?? []).filter(r => r.module_id === moduleId);

  const go = (tool: NonNullable<Preset>['tool'], topic: string, message?: string) => onStart({ tool, topic, message, nonce: Date.now() });
  const t = tierWord(tier);
  const teach = (topic: string) => go('chat', topic, `Teach me "${topic}"${t ? ` at ${t} tier` : ''}, step by step. Start with the key ideas, then a worked example, then ask me one question to check I understand.`);
  const practise = (topic: string) => go('chat', topic, `Give me one ${t ? `${t}-tier ` : ''}exam-style practice question on "${topic}", with the marks in brackets. Wait for my answer, then mark it and show the worked solution.`);

  if (overview.isLoading) return <LoadingBlock label="Loading your topics…" rows={3} />;
  if (overview.isError) return <ErrorBox message={errorText(overview.error, 'Unable to load your topics')} onRetry={() => overview.refetch()} />;
  if (!subject) return <ErrorBox message="This subject's topics are not available yet." />;

  const pct = subject.topics_total ? Math.round((subject.topics_secure / subject.topics_total) * 100) : 0;
  return <div className="space-y-6" data-testid="gcse-topics">
    <section className="rounded-2xl border border-zinc-200 bg-white p-5" aria-labelledby="gcse-tier-title">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 id="gcse-tier-title" className="text-sm font-bold text-[#111034]">Your tier</h3>
          <p className="mt-0.5 text-xs text-zinc-500">{tier ? 'The tutor and your topic list follow this choice. You can change it any time.' : 'Choose Foundation or Higher so the questions fit your exam entry.'}</p>
        </div>
        <div role="group" aria-label="Tier" className="inline-flex rounded-xl border border-zinc-200 p-1">
          {(['foundation', 'higher'] as const).map(v => <button key={v} type="button" aria-pressed={tier === v} disabled={setTier.isPending} onClick={() => setTier.mutate(v)}
            className={cn('rounded-lg px-4 py-1.5 text-sm font-semibold! transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-60',
              tier === v ? 'bg-violet-600 text-white' : 'text-zinc-600 hover:bg-violet-50 hover:text-violet-700')}>{tierWord(v)}</button>)}
        </div>
      </div>
      {setTier.isError && <p role="alert" className="mt-3 text-xs text-red-600">{errorText(setTier.error, 'Unable to save your tier')}</p>}
      <div className="mt-4">
        <div className="flex items-center justify-between text-xs text-zinc-500"><span>{subject.topics_secure} of {subject.topics_total} topics secure</span><span>{pct}%</span></div>
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-zinc-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Topics secure"><div className="h-full rounded-full bg-violet-600 transition-all" style={{ width: `${pct}%` }} /></div>
      </div>
    </section>

    {recs.length > 0 && <section aria-labelledby="gcse-next-title" data-testid="gcse-recommendations">
      <h3 id="gcse-next-title" className="mb-2 flex items-center gap-2 text-sm font-bold text-[#111034]"><Sparkles className="size-4 text-violet-600" aria-hidden />Revise next</h3>
      <ul className="grid gap-2 sm:grid-cols-2">
        {recs.slice(0, 4).map(r => <li key={r.topic_id} className="rounded-xl border border-violet-100 bg-violet-50/50 p-3">
          <p className="text-sm font-semibold text-[#111034]">{r.topic}</p>
          <p className="mt-0.5 text-xs text-zinc-600">{r.reason}</p>
          <div className="mt-2 flex gap-2">
            <ToolBtn icon={<MessageSquare className="size-3.5" />} label="Teach me" onClick={() => teach(r.topic)} />
            <ToolBtn icon={<ClipboardList className="size-3.5" />} label="Quiz me" onClick={() => go('quiz', r.topic)} />
          </div>
        </li>)}
      </ul>
    </section>}

    {subject.areas.map(area => {
      const visible = area.topics.filter(x => x.in_tier);
      if (!visible.length) return null;
      return <section key={area.id} aria-labelledby={`gcse-area-${area.id}`}>
        <h3 id={`gcse-area-${area.id}`} className="mb-2 text-sm font-bold text-[#111034]">{area.title}</h3>
        <ul className="space-y-2">
          {visible.map(topic => <TopicRow key={topic.id} topic={topic} onTeach={() => teach(topic.title)} onPractise={() => practise(topic.title)} onQuiz={() => go('quiz', topic.title)} onCards={() => go('flashcards', topic.title)} onSummary={() => go('summary', topic.title)} />)}
        </ul>
      </section>;
    })}
  </div>;
}

function TopicRow({ topic, onTeach, onPractise, onQuiz, onCards, onSummary }: { topic: GcseTopic; onTeach: () => void; onPractise: () => void; onQuiz: () => void; onCards: () => void; onSummary: () => void }) {
  const st = STATUS[topic.status];
  return <li className="rounded-xl border border-zinc-200 bg-white p-3" data-testid="gcse-topic" data-topic-id={topic.id}>
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="min-w-0 flex-1 text-sm font-semibold text-[#111034]">{topic.title}</span>
      {topic.tiers === 'higher' && <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">Higher only</span>}
      <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold', st.chip)}>
        {topic.status === 'secure' && <CheckCircle2 className="size-3" aria-hidden />}{st.label}{topic.latest_score !== null && ` · ${Math.round(topic.latest_score)}%`}
      </span>
    </div>
    <div className="mt-2 flex flex-wrap gap-2">
      <ToolBtn icon={<MessageSquare className="size-3.5" />} label="Teach me" onClick={onTeach} />
      <ToolBtn icon={<PenLine className="size-3.5" />} label="Practice question" onClick={onPractise} />
      <ToolBtn icon={<ClipboardList className="size-3.5" />} label="Quiz me" onClick={onQuiz} />
      <ToolBtn icon={<Layers className="size-3.5" />} label="Flashcards" onClick={onCards} />
      <ToolBtn icon={<BookOpen className="size-3.5" />} label="Summary" onClick={onSummary} />
    </div>
  </li>;
}

function ToolBtn({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold! text-zinc-700 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500">{icon}{label}</button>;
}
