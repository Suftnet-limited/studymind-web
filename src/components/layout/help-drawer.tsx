'use client';

import Link from 'next/link';
import { CircleHelp, X } from 'lucide-react';
import { useId, useRef } from 'react';

const gcseSteps = [
  { icon: '📚', title: 'Your modules', description: "You're enrolled in GCSE Maths and Chemistry. Click either module on your dashboard to get started." },
  { icon: '💬', title: 'Ask the AI Tutor', description: 'Type any question about your topic. The AI answers from your revision materials and tells you exactly where to find it.' },
  { icon: '🎯', title: 'Focus on a topic', description: "Use the 'Choose chapters' dropdown to narrow down to the topic you're revising. The AI will only answer from that chapter." },
  { icon: '✅', title: 'Test yourself', description: 'Go to Quiz or Flashcards to generate practice questions from any topic in seconds.' },
  { icon: '📝', title: 'Take an Assessment', description: 'The Assessment tab gives you exam-style questions with full step-by-step worked solutions.' },
  { icon: '📄', title: 'Add your own notes', description: 'Use the Documents tab to upload your personal notes. The AI will use them alongside your class materials.' },
];

const generalSteps = [
  { icon: '📚', title: 'Create or join a module', description: "Create your own module and upload your notes, or join your lecturer's class with a course code." },
  { icon: '💬', title: 'Ask the AI Tutor', description: 'Ask anything about your module. The AI answers from your uploaded materials.' },
  { icon: '🎯', title: 'Focus your search', description: 'Use the topic picker to narrow the AI down to a specific topic or week.' },
  { icon: '✅', title: 'Quiz and flashcards', description: 'Generate practice questions and revision cards from any of your materials.' },
  { icon: '📝', title: 'Summarise', description: 'Get a clear structured summary of any document or entire module in seconds.' },
  { icon: '⭐', title: 'Upload more notes', description: 'The more you upload, the smarter the AI gets about your specific course.' },
];

export function HelpDrawer({ isGcse }: { isGcse: boolean }) {
  const drawer = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const steps = isGcse ? gcseSteps : generalSteps;
  const close = () => drawer.current?.close();

  return (
    <>
      <button
        type="button"
        aria-label="Help"
        aria-haspopup="dialog"
        onClick={() => drawer.current?.showModal()}
        className="inline-flex shrink-0 items-center justify-center rounded-xl p-2.5 text-zinc-700 transition hover:bg-zinc-100 hover:text-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
      >
        <CircleHelp className="size-5" aria-hidden />
      </button>
      <dialog
        ref={drawer}
        aria-labelledby={titleId}
        onClick={event => { if (event.target === event.currentTarget) close(); }}
        className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-white text-zinc-900 shadow-2xl backdrop:bg-zinc-950/45 sm:w-[380px] motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out motion-safe:starting:translate-x-full"
      >
        <div className="flex h-full flex-col">
          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-zinc-200 px-5 py-4">
            <div>
              <h2 id={titleId} className="text-lg font-bold">Getting Started</h2>
              <p className="text-sm text-zinc-600">Your quick guide to Ciquis</p>
            </div>
            <button
              type="button"
              aria-label="Close help"
              onClick={close}
              className="rounded-lg p-2 text-zinc-600 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">
            <h3 className="text-lg font-bold">{isGcse ? 'Welcome to Ciquis GCSE 👋' : 'Getting Started with Ciquis 👋'}</h3>
            <p className="mt-1 text-sm text-zinc-600">
              {isGcse ? "Here's how to make the most of your revision" : "Here's how to make the most of your learning"}
            </p>
            <ol className="mt-5 list-decimal space-y-4 pl-6 marker:font-semibold marker:text-violet-700">
              {steps.map(step => (
                <li key={step.title} className="pl-1">
                  <h4 className="text-sm font-semibold"><span aria-hidden className="mr-2">{step.icon}</span>{step.title}</h4>
                  <p className="mt-1 text-sm leading-relaxed text-zinc-600">{step.description}</p>
                </li>
              ))}
            </ol>
          </div>
          <div className="shrink-0 border-t border-zinc-200 px-5 py-4">
            <Link
              href="/my-learning"
              onClick={close}
              className="block rounded-xl bg-violet-600 px-4 py-3 text-center text-sm font-semibold text-white transition hover:bg-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2"
            >
              {isGcse ? 'Go to my modules →' : 'Go to my dashboard →'}
            </Link>
          </div>
        </div>
      </dialog>
    </>
  );
}
