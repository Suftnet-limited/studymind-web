'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { ChevronDown, Lock, Mail, User } from 'lucide-react';
import { currentNext, withNext } from '@/lib/return-to';
import { useGoogleReCaptcha } from 'react-google-recaptcha-v3';
import { RecaptchaProvider } from '@/components/recaptcha-provider';
import { getRecaptchaToken } from '@/lib/recaptcha-client';
import { AuthShell } from '@/components/auth/auth-shell';
import { RecaptchaNotice } from '@/components/auth/recaptcha-notice';
import { AuthError, AuthField, AuthSubmit, PasswordChecks } from '@/components/auth/auth-field';
import { GCSE_ROLE_VALUE, gcseOptionVisible } from '@/lib/gcse';

// This release is for students and lecturers only. Independent learners are not offered, whatever the backend allows.
const ROLE_LABELS: Record<string, string> = { student: 'Student', lecturer: 'Lecturer', [GCSE_ROLE_VALUE]: 'GCSE Student' };
const ROLE_HELP: Record<string, string> = {
  student: 'Join your lecturer\'s modules and keep your own private notes.',
  lecturer: 'Create class modules, share materials with your students and use the study tools yourself.',
  [GCSE_ROLE_VALUE]: 'Revise for your GCSEs with ready-made Mathematics and Chemistry modules. We only ask for your name, email and password.',
};
const MIN_PASSWORD = 12;

export default function RegisterLearning() { return <RecaptchaProvider><RegisterForm /></RecaptchaProvider>; }

function RegisterForm() {
  const router = useRouter();
  const [next, setNext] = useState<string | null>(null);
  useEffect(() => setNext(currentNext()), []);
  const { executeRecaptcha } = useGoogleReCaptcha();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [roles, setRoles] = useState<string[]>(['student', 'lecturer']);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('student');
  const [examBoard, setExamBoard] = useState<string | null>(null);

  const EXAM_BOARDS = [
    { value: 'aqa', label: 'AQA' },
    { value: 'edexcel', label: 'Edexcel' },
    { value: 'ocr', label: 'OCR' },
  ];
  useEffect(() => {
    fetch('/api/studymind/auth/config').then(r => r.json()).then(c => {
      let list = ['student', 'lecturer'];
      if (Array.isArray(c.enabled_roles) && c.enabled_roles.length) {
        const allowed = Object.keys(ROLE_LABELS).filter(r => r !== GCSE_ROLE_VALUE && c.enabled_roles.includes(r));
        if (allowed.length) list = allowed;
      }
      // GCSE is a separate, flag-controlled sign-up path (it is not one of the backend's enabled roles).
      const gcse = gcseOptionVisible(c, window.location.search);
      if (gcse) list = [...list, GCSE_ROLE_VALUE];
      setRoles(list);
      setRole(current => list.includes(current) ? current : list[0]);
      if (gcse && new URLSearchParams(window.location.search).has('gcse')) setRole(GCSE_ROLE_VALUE);
    }).catch(() => {});
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    if (role === GCSE_ROLE_VALUE && !examBoard) {
      setError('Please select your exam board before continuing.'); setBusy(false); return;
    }
    try {
      const recaptchaToken = await getRecaptchaToken(executeRecaptcha, 'register');
      const response = await fetch('/api/studymind/auth/register', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email, full_name: fullName, password, recaptchaToken,
          ...(role === GCSE_ROLE_VALUE
            ? { role: 'student', learning_profile: GCSE_ROLE_VALUE, exam_board: examBoard }
            : { role }),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to create account');
      if (!result.authenticated) throw new Error('Account created. Please sign in with your new credentials.');
      router.replace(currentNext() ?? '/my-learning'); router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : 'Registration failed'); }
    finally { setBusy(false); }
  }
  return <AuthShell>
    <h1 className="text-2xl font-bold tracking-tight text-slate-900">Create your Ciquis account</h1>
    <p className="mt-1.5 text-sm text-slate-500">One account for web and mobile. Your courses and materials stay in sync across every device.</p>
    <form onSubmit={submit} className="mt-7">
      {error && <AuthError message={error} />}
      <div className="space-y-3">
        <AuthField label="Full name" name="full_name" icon={<User className="size-4" />} placeholder="Alex Rivera" autoComplete="name" required minLength={2} maxLength={120} autoFocus value={fullName} onChange={e => setFullName(e.target.value)} />
        <AuthField label="Email" name="email" type="email" icon={<Mail className="size-4" />} placeholder="you@example.com" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} />
        <AuthField label="Password" name="password" type="password" icon={<Lock className="size-4" />} placeholder={`At least ${MIN_PASSWORD} characters`} autoComplete="new-password" required minLength={MIN_PASSWORD} maxLength={128} value={password} onChange={e => setPassword(e.target.value)}>
          <PasswordChecks password={password} minLength={MIN_PASSWORD} />
        </AuthField>
        <div>
          <label htmlFor="account-type" className="mb-1.5 block text-xs font-semibold text-slate-700">Account type</label>
          <div className="relative">
            <select id="account-type" name="role" value={role} onChange={e => { setRole(e.target.value); setExamBoard(null); }}
              className="h-12 w-full appearance-none rounded-xl border border-zinc-200 bg-white px-3.5 pr-10 text-sm text-slate-900 outline-none transition-all duration-200 hover:border-zinc-300 focus:border-violet-400 focus:ring-2 focus:ring-violet-100">
              {roles.map(r => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
          </div>
          <p className="mt-1.5 text-xs text-slate-400">{ROLE_HELP[role]}</p>
        </div>
        {role === GCSE_ROLE_VALUE && (
          <div>
            <p className="mb-2 text-xs font-semibold text-slate-700">Exam board <span className="text-red-500" aria-hidden>*</span></p>
            <div className="flex gap-2" role="group" aria-label="Exam board">
              {EXAM_BOARDS.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setExamBoard(value)}
                  aria-pressed={examBoard === value}
                  className={[
                    'flex-1 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-1',
                    examBoard === value
                      ? 'border-violet-600 bg-violet-600 text-white shadow-sm'
                      : 'border-zinc-200 bg-white text-slate-700 hover:border-violet-300 hover:text-violet-700',
                  ].join(' ')}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      <AuthSubmit busy={busy} busyText="Creating account…">Create account</AuthSubmit>
    </form>
    <p className="mt-5 text-center text-sm text-slate-500">Already registered?{' '}<Link href={withNext('/my-learning', next)} className="font-semibold text-violet-700 hover:underline">Sign in</Link></p>
    <RecaptchaNotice />
  </AuthShell>;
}
