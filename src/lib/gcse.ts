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
