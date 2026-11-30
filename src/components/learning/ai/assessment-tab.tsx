'use client';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ErrorBox, LoadingBlock } from '@/components/learning/states';
import { studyMindGcseService } from '@/services/studymind-gcse.service';
import { studyMindAssessmentService, type Assessment, type AssessmentSummary, type CreateAssessment } from '@/services/studymind-assessments.service';
import { errorText } from './shared';
import { CreatePanel } from './assessment/create-panel';
import { Dashboard } from './assessment/dashboard';
import { Take } from './assessment/take';
import { Results } from './assessment/results';
import { newRequestId } from './assessment/format';

type View = { kind: 'home' } | { kind: 'take'; id: string } | { kind: 'results'; id: string };

/** GCSE practice assessments: My Assessments beside Create Assessment, then the workspace and results. Shown only for GCSE subjects. */
export function AssessmentTab({ moduleId }: { moduleId: string }) {
  const cache = useQueryClient();
  const [view, setView] = useState<View>({ kind: 'home' });
  const [drawer, setDrawer] = useState(false);
  const [notice, setNotice] = useState('');
  const [openError, setOpenError] = useState('');
  const [pendingId, setPendingId] = useState<string | null>(null);

  const overview = useQuery({ queryKey: ['gcse', 'overview'], queryFn: studyMindGcseService.overview, retry: false });
  const list = useQuery({ queryKey: ['assessments', moduleId], queryFn: () => studyMindAssessmentService.list(moduleId), retry: false });
  const subject = overview.data?.subjects.find(s => s.module_id === moduleId);
  const refresh = () => { void cache.invalidateQueries({ queryKey: ['assessments', moduleId] }); void cache.invalidateQueries({ queryKey: ['gcse'] }); };

  const setTier = useMutation({ mutationFn: studyMindGcseService.setTier, onSuccess: () => cache.invalidateQueries({ queryKey: ['gcse'] }) });
  const create = useMutation({
    mutationFn: (req: CreateAssessment) => studyMindAssessmentService.create(req),
    onSuccess: (a, req) => {
      cache.setQueryData(['assessment', a.id], a); refresh(); setDrawer(false);
      if (req.mode === 'now') setView({ kind: 'take', id: a.id });
      else setNotice(req.mode === 'later' ? 'Saved. Find it under My Assessments when you’re ready.' : 'Scheduled. You can start it early with Start now.');
    },
  });
  const open = useMutation({
    mutationFn: (a: AssessmentSummary) => studyMindAssessmentService.start(a.id),
    onMutate: a => { setPendingId(a.id); setOpenError(''); },
    onSuccess: a => { cache.setQueryData(['assessment', a.id], a); refresh(); setView({ kind: 'take', id: a.id }); },
    onError: e => setOpenError(errorText(e, 'Unable to start the assessment')),
    onSettled: () => setPendingId(null),
  });
  const remove = useMutation({
    mutationFn: (a: AssessmentSummary) => studyMindAssessmentService.remove(a.id),
    onSuccess: () => { setOpenError(''); refresh(); }, onError: e => setOpenError(errorText(e, 'Unable to delete the assessment')),
  });

  const onOpen = (a: AssessmentSummary) => {
    setNotice(''); setOpenError('');
    if (a.status === 'completed') { void cache.invalidateQueries({ queryKey: ['assessment', a.id] }); setView({ kind: 'results', id: a.id }); }
    else if (a.status === 'in_progress') { void cache.invalidateQueries({ queryKey: ['assessment', a.id] }); setView({ kind: 'take', id: a.id }); }
    else open.mutate(a);
  };
  const home = () => { setView({ kind: 'home' }); refresh(); };

  if (view.kind === 'take') return <div data-testid="assessment-tab"><Take id={view.id} onExit={home} onDone={a => { cache.setQueryData(['assessment', a.id], a); setView({ kind: 'results', id: a.id }); }} /></div>;
  if (view.kind === 'results') return <div data-testid="assessment-tab"><ResultsLoader id={view.id} moduleId={moduleId} onBack={home} onTake={id => setView({ kind: 'take', id })} /></div>;

  if (overview.isLoading || list.isLoading) return <LoadingBlock label="Loading your assessments…" rows={3} />;
  if (overview.isError) return <ErrorBox message={errorText(overview.error, 'Unable to load your topics')} onRetry={() => overview.refetch()} />;
  if (list.isError) return <ErrorBox message={errorText(list.error, 'Unable to load your assessments')} onRetry={() => list.refetch()} />;
  if (!subject) return <ErrorBox message="This subject's topics are not available yet." />;

  return <div data-testid="assessment-tab" className="grid items-start gap-5 lg:grid-cols-[minmax(0,66fr)_minmax(0,34fr)]">
    <div className="min-w-0">
      {notice && <p role="status" className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}
      <Dashboard items={list.data ?? []} pendingId={pendingId} error={openError} onOpen={onOpen} onDelete={a => remove.mutate(a)} onNew={() => setDrawer(true)} />
    </div>
    <aside aria-label="Create assessment" data-testid="assessment-sidebar" data-open={drawer}
      className={drawer
        ? 'fixed inset-0 z-50 bg-white lg:static lg:z-auto lg:max-h-[calc(100vh-3rem)] lg:overflow-hidden lg:rounded-2xl lg:border lg:border-zinc-200 lg:shadow-[0_8px_30px_rgba(76,29,149,0.05)]'
        : 'hidden lg:sticky lg:top-4 lg:flex lg:h-[calc(100vh-3rem)] lg:max-h-[760px] lg:flex-col lg:overflow-hidden lg:rounded-2xl lg:border lg:border-zinc-200 lg:bg-white lg:shadow-[0_8px_30px_rgba(76,29,149,0.05)]'}>
      <div className={drawer ? 'flex h-full flex-col lg:h-[calc(100vh-3rem)] lg:max-h-[760px]' : 'flex h-full min-h-0 flex-1 flex-col'}>
        <CreatePanel moduleId={moduleId} subject={subject} tier={overview.data?.tier ?? null} tierBusy={setTier.isPending} tierError={setTier.isError ? errorText(setTier.error, 'Unable to save your tier') : ''} onTier={t => setTier.mutate(t)} busy={create.isPending} error={create.isError ? errorText(create.error, 'Unable to create the assessment') : ''}
          onCreate={req => { setNotice(''); create.mutate(req); }} onClose={() => setDrawer(false)} />
      </div>
    </aside>
  </div>;
}

function ResultsLoader({ id, moduleId, onBack, onTake }: { id: string; moduleId: string; onBack: () => void; onTake: (id: string) => void }) {
  const cache = useQueryClient();
  const overview = useQuery({ queryKey: ['gcse', 'overview'], queryFn: studyMindGcseService.overview, retry: false });
  const q = useQuery({ queryKey: ['assessment', id], queryFn: () => studyMindAssessmentService.get(id), retry: false, refetchOnWindowFocus: false });
  const again = useMutation({
    mutationFn: (req: CreateAssessment) => studyMindAssessmentService.create(req),
    onSuccess: a => { cache.setQueryData(['assessment', a.id], a); void cache.invalidateQueries({ queryKey: ['assessments', moduleId] }); onTake(a.id); },
  });
  if (q.isLoading) return <LoadingBlock label="Loading your results…" rows={3} />;
  if (q.isError || !q.data) return <div className="space-y-3"><ErrorBox message={errorText(q.error, 'Unable to load your results')} onRetry={() => q.refetch()} /><button type="button" onClick={onBack} className="text-sm font-semibold text-violet-700 hover:underline">Back to assessments</button></div>;
  const a: Assessment = q.data;
  const settings = (topic_ids: string[], scope: CreateAssessment['scope']): CreateAssessment => ({
    module_id: a.module_id, scope, topic_ids, question_types: a.question_types, question_count: a.question_count, time_limit_minutes: a.time_limit_minutes, mode: 'now', client_request_id: newRequestId(),
  });
  return <Results a={a} subject={overview.data?.subjects.find(x => x.module_id === moduleId)?.subject ?? null} retaking={again.isPending} retakeError={again.isError ? errorText(again.error, 'Unable to start a new assessment') : ''} onBack={onBack}
    onRetake={() => again.mutate(settings(a.scope === 'all' ? [] : a.topics.map(t => t.id), a.scope))}
    onPractise={topicId => again.mutate(settings([topicId], 'single'))} />;
}
