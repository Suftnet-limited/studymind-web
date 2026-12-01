'use client';
import { useCallback, useEffect, useMemo, useState, type KeyboardEvent, type ReactNode } from 'react';
import { studyMindAiService } from '@/services/studymind-ai.service';
import type { Outline } from '@/lib/learning-ai.mjs';
import { cn } from '@/lib/utils';
import { ChatTab } from './chat-tab';
import { QuizTab } from './quiz-tab';
import { FlashcardsTab } from './flashcards-tab';
import { SummaryTab } from './summary-tab';
import { AssignmentsTab } from './assignments-tab';
import { StudentsTab } from './students-tab';
import { AssessmentTab } from './assessment-tab';
import type { Preset } from './shared';
import { gcseOutline } from '@/lib/gcse';

const BASE_TABS = [
  { id: 'documents', label: 'Documents' }, { id: 'chat', label: 'Chat' }, { id: 'quiz', label: 'Quiz' },
  { id: 'flashcards', label: 'Flashcards' }, { id: 'summary', label: 'Summary' },
  { id: 'assignments', label: 'Assignments' },
] as const;
const OWNER_CLASS_TABS = [...BASE_TABS, { id: 'students', label: 'Enrollment' }] as const;
const GCSE_TABS = [
  { id: 'documents', label: 'Documents' }, { id: 'chat', label: 'Chat' }, { id: 'quiz', label: 'Quiz' },
  { id: 'flashcards', label: 'Flashcards' }, { id: 'summary', label: 'Summary' }, { id: 'assessment', label: 'Assessment' },
] as const;
type TabId = (typeof OWNER_CLASS_TABS)[number]['id'] | (typeof GCSE_TABS)[number]['id'];

/**
 * The module's sections: Documents (upload and materials) and the four AI learning features. Every panel stays mounted so a chat
 * or a quiz survives tab changes. Chat is the default; its "no materials yet" hint, the paperclip and the suggestion chips jump to other sections.
 */
export function StudyTools({ moduleId, moduleTitle, hasMaterials, documents, userName, isOwner = false, isClassModule = false, ownerId = '', gcse = false }: { moduleId: string; moduleTitle?: string; hasMaterials: boolean; documents: ReactNode; userName: string; isOwner?: boolean; isClassModule?: boolean; ownerId?: string; gcse?: boolean }) {
  const showStudents = isOwner && isClassModule;
  // GCSE students get Chat, Quiz, Flashcards, Summary and Assessment and open on Chat. Documents is back, but the page lists only their own notes (the shared class materials are managed by the teacher). No Assignments tab; every other module is unchanged.
  const TABS: readonly { id: TabId; label: string }[] = gcse && !isOwner ? GCSE_TABS : showStudents ? OWNER_CLASS_TABS : BASE_TABS;
  const [picked, setPicked] = useState<TabId | null>(null);
  const tab: TabId = picked ?? 'chat';
  const [preset, setPreset] = useState<Preset>(null);
  const startOnTopic = (p: NonNullable<Preset>) => { setPreset(p); setPicked(p.tool); document.getElementById(`ai-tab-${p.tool}`)?.focus(); };
  // Topic suggestions (the module's weeks and indexed documents), shared by Quiz, Flashcards and Summary. Reloaded when one of those tabs opens, so new uploads show up.
  const [rawOutline, setOutline] = useState<Outline | null>(null);
  // GCSE students see readable chapter names and never the teacher-only sections (teaching notes, answers).
  const outline = useMemo(() => (gcse && !isOwner ? gcseOutline(rawOutline) : rawOutline), [rawOutline, gcse, isOwner]);
  const loadOutline = useCallback(async () => { try { setOutline(await studyMindAiService.outline(moduleId)); } catch { /* suggestions are optional: the free-text topic still works */ } }, [moduleId]);
  useEffect(() => { if (tab === 'chat' || tab === 'quiz' || tab === 'flashcards' || tab === 'summary') void loadOutline(); }, [tab, loadOutline]);
  // The strip scrolls on narrow screens (labels are never shrunk or clipped): bring the selected tab into view, horizontally only.
  useEffect(() => {
    const el = document.getElementById(`ai-tab-${tab}`), list = el?.parentElement;
    if (!el || !list) return;
    const left = el.offsetLeft, right = left + el.offsetWidth;
    if (left < list.scrollLeft) list.scrollLeft = Math.max(0, left - 8);
    else if (right > list.scrollLeft + list.clientWidth) list.scrollLeft = right - list.clientWidth + 8;
  }, [tab]);
  const move = (e: KeyboardEvent, i: number) => {
    const next = e.key === 'ArrowRight' ? (i + 1) % TABS.length : e.key === 'ArrowLeft' ? (i + TABS.length - 1) % TABS.length : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : null;
    if (next === null) return;
    e.preventDefault(); setPicked(TABS[next].id); document.getElementById(`ai-tab-${TABS[next].id}`)?.focus();
  };
  return <section aria-labelledby="study-tools-title" className="min-w-0 space-y-5">
    <h2 id="study-tools-title" className="sr-only">Study tools</h2>
    {/* font sizes use `!` because the global unlayered `button{font:inherit}` rule otherwise beats every Tailwind font utility */}
    <div role="tablist" aria-label="Module sections" className="relative flex w-full max-w-full gap-0.5 overflow-x-auto overflow-y-hidden border-b border-zinc-200 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:gap-1.5">
      {TABS.map((t, i) => <button key={t.id} id={`ai-tab-${t.id}`} role="tab" type="button" aria-selected={tab === t.id} aria-controls={`ai-panel-${t.id}`} tabIndex={tab === t.id ? 0 : -1}
        onClick={() => setPicked(t.id)} onKeyDown={e => move(e, i)}
        className={cn('relative -mb-px shrink-0 grow whitespace-nowrap rounded-t-xl px-3 py-2.5 text-center font-semibold! transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 text-[length:13px]! sm:grow-0 sm:px-5 sm:text-[15px]!',
          tab === t.id ? 'bg-violet-50 text-violet-700 after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-violet-600' : 'text-zinc-600 hover:bg-zinc-50 hover:text-violet-700')}>{t.label}</button>)}
    </div>
    <div id="ai-panel-documents" role="tabpanel" aria-labelledby="ai-tab-documents" hidden={tab !== 'documents'}>{documents}</div>
    <div id="ai-panel-chat" role="tabpanel" aria-labelledby="ai-tab-chat" hidden={tab !== 'chat'}><ChatTab moduleId={moduleId} hasMaterials={hasMaterials} userName={userName} outline={outline} preset={preset}
      onOpenTool={(t) => { setPicked(t); document.getElementById(`ai-tab-${t}`)?.focus(); }} /></div>
    <div id="ai-panel-quiz" role="tabpanel" aria-labelledby="ai-tab-quiz" hidden={tab !== 'quiz'}><QuizTab moduleId={moduleId} outline={outline} preset={preset} /></div>
    <div id="ai-panel-flashcards" role="tabpanel" aria-labelledby="ai-tab-flashcards" hidden={tab !== 'flashcards'}><FlashcardsTab moduleId={moduleId} outline={outline} preset={preset} /></div>
    <div id="ai-panel-summary" role="tabpanel" aria-labelledby="ai-tab-summary" hidden={tab !== 'summary'}><SummaryTab moduleId={moduleId} outline={outline} preset={preset} /></div>
    {!(gcse && !isOwner) && <div id="ai-panel-assignments" role="tabpanel" aria-labelledby="ai-tab-assignments" hidden={tab !== 'assignments'}><AssignmentsTab moduleId={moduleId} moduleTitle={moduleTitle} isOwner={isOwner} /></div>}
    {gcse && !isOwner && <div id="ai-panel-assessment" role="tabpanel" aria-labelledby="ai-tab-assessment" hidden={tab !== 'assessment'}><AssessmentTab moduleId={moduleId} /></div>}
    {showStudents && <div id="ai-panel-students" role="tabpanel" aria-labelledby="ai-tab-students" hidden={tab !== 'students'}><StudentsTab moduleId={moduleId} ownerId={ownerId} /></div>}
  </section>;
}
