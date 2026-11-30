import type { Chapter, Outline } from '@/lib/learning-ai.mjs';
// GCSE learning pathway, web side. The AI backend is the authority (it enforces the same flag and allowlist); this
// keeps the web app from offering or forwarding GCSE sign-up while the pathway is closed.
//
//   GCSE_ENABLED=true          open to everyone. Anything else, including unset, means closed.
//   GCSE_INTERNAL_EMAILS=a@x   comma-separated accounts that may still sign up and test while it is closed.

export type GcseEnv = Record<string, string | undefined>;

export const gcseEnabled = (env: GcseEnv = process.env): boolean => env.GCSE_ENABLED === 'true';

export const gcseInternalEmails = (env: GcseEnv = process.env): string[] =>
  (env.GCSE_INTERNAL_EMAILS ?? '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean);

export const gcseOpenTo = (email: string, env: GcseEnv = process.env): boolean =>
  gcseEnabled(env) || gcseInternalEmails(env).includes(email.trim().toLowerCase());

export type RegistrationProfile =
  | { ok: true; learning_profile?: 'gcse' }
  | { ok: false; status: number; error: string };

/** Decide what a sign-up request may say about the GCSE profile. Non-GCSE sign-ups pass through untouched. */
export function parseRegistrationProfile(requested: unknown, role: unknown, email: string, env: GcseEnv = process.env): RegistrationProfile {
  if (requested === undefined || requested === null || requested === '') return { ok: true };
  if (requested !== 'gcse') return { ok: false, status: 400, error: 'Invalid registration details' };
  if (role !== 'student') return { ok: false, status: 400, error: 'GCSE accounts are student accounts' };
  if (!gcseOpenTo(email, env)) return { ok: false, status: 403, error: "GCSE sign-up isn't open yet." };
  return { ok: true, learning_profile: 'gcse' };
}

/** What the sign-up page may show. `?gcse=internal` only reveals the option to testers; the allowlist still decides. */
export function gcseOptionVisible(config: { gcse_enabled?: boolean; gcse_internal?: boolean }, search: string): boolean {
  if (config.gcse_enabled === true) return true;
  return config.gcse_internal === true && new URLSearchParams(search).get('gcse') === 'internal';
}

export const GCSE_ROLE_VALUE = 'gcse';


// ── Chapter picker for GCSE students ─────────────────────────────────────────

const SMALL = new Set(['and', 'or', 'of', 'the', 'in', 'on', 'to', 'for', 'a', 'an', 'with', 'by']);
const KEEP_UPPER = new Set(['hcf', 'lcm', 'ph', 'dna', 'rna', 'co2']);

/** "C1A-ATOMIC-STRUCTURE-AND-ISOTOPES" -> "Atomic Structure and Isotopes": the leading topic code and the file extension go, separators become spaces, words are title-cased. */
export function readableChapterName(raw: string): string {
  const base = raw.replace(/\.[A-Za-z0-9]{1,5}$/, '').replace(/^[a-z]{1,2}\d{1,2}[a-z]?[-_ ]+/i, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!base) return raw;
  return base.toLowerCase().split(' ').map((w, i) => (KEEP_UPPER.has(w) ? w.toUpperCase() : i > 0 && SMALL.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');
}

/** Sections that exist in the shared GCSE notes for teachers. Students must not pick them as a focus for Chat, Quiz, Flashcards or Summary. */
const TEACHER_ONLY_SECTION = /^\s*(teaching notes|answers and marking guidance)\s*$/i;

/** The outline a GCSE student sees: readable chapter names, without teaching notes or answers (and anything nested under them). */
export function gcseOutline(outline: Outline | null): Outline | null {
  if (!outline) return outline;
  const chapters = outline.chapters.map(group => {
    const sections: Chapter[] = [];
    let hiddenLevel = 0;   // while > 0, skip sections nested deeper than the hidden heading
    for (const sec of group.sections) {
      if (hiddenLevel && sec.level > hiddenLevel) continue;
      hiddenLevel = 0;
      if (TEACHER_ONLY_SECTION.test(sec.title)) { hiddenLevel = sec.level; continue; }
      sections.push(sec);
    }
    return { document: readableChapterName(group.document), sections, readable: true };
  }).filter(g => g.sections.length > 0);
  return { ...outline, chapters, documents: outline.documents.map(d => ({ ...d, label: readableChapterName(d.label) })) };
}
