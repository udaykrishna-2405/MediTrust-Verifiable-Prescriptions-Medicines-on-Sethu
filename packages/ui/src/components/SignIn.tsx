/**
 * Sign-in used by every app: email + password. Patients can also sign up.
 */
import { useState, type FormEvent } from 'react';
import type { ApiClient, AuthResult } from '@meditrust/shared';
import { Button } from './Button';
import { Card } from './Card';
import { SelectField, TextField } from './Field';
import { ErrorNotice } from './ErrorNotice';

type AuthApi = Pick<ApiClient, 'login' | 'registerPatient'>;

export interface SignInProps {
  api: AuthApi;
  /** Called with the signed-in result (token set). */
  onSignedIn: (result: AuthResult) => void;
  /** Shows "Create account" (patient app only). */
  allowSignUp?: boolean;
  /** Text under the title, e.g. "For pharmacists". */
  audience?: string;
  /** Demo accounts shown as quick-fill buttons. */
  demoAccounts?: { label: string; email: string }[];
  demoPassword?: string;
}

export function SignIn({ api, onSignedIn, allowSignUp, audience, demoAccounts, demoPassword }: SignInProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [yob, setYob] = useState('');
  const [gender, setGender] = useState('undisclosed');
  const [blood, setBlood] = useState('unknown');
  const [emergency, setEmergency] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [fieldError, setFieldError] = useState<Record<string, string>>({});

  async function run(fn: () => Promise<void>) {
    setBusy(true); setError(null);
    try { await fn(); } catch (e) { setError(e); } finally { setBusy(false); }
  }
  const handle = (r: AuthResult) => onSignedIn(r);

  function submit(e: FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!/^\S+@\S+\.\S+$/.test(email)) errs.email = 'Enter a valid email address';
    if (mode === 'signup') {
      if (password.length < 8) errs.password = 'Use at least 8 characters';
      if (!name.trim()) errs.name = 'Enter your name';
      const y = Number(yob);
      if (!Number.isInteger(y) || y < 1900 || y > new Date().getFullYear()) errs.yob = 'Enter the year you were born';
    } else if (!password) errs.password = 'Enter your password';
    setFieldError(errs);
    if (Object.keys(errs).length) return;
    void run(async () => {
      handle(mode === 'login'
        ? await api.login({ email, password })
        : await api.registerPatient({ email, password, displayName: name.trim(), yearOfBirth: Number(yob), gender: gender as never, bloodGroup: blood as never, ...(emergency ? { emergencyContact: emergency } : {}) }));
    });
  }

  return (
    <Card title={mode === 'login' ? 'Sign in' : 'Create your account'}>
      <form className="mt-stack" onSubmit={submit} noValidate>
        {audience && <p className="mt-hint">{audience}</p>}
        {error ? <ErrorNotice error={error} /> : null}
        {mode === 'signup' && (
          <>
            <TextField label="Your name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} error={fieldError.name} />
            <TextField label="Year of birth" inputMode="numeric" placeholder="1994" value={yob} onChange={(e) => setYob(e.target.value.replace(/\D/g, '').slice(0, 4))} error={fieldError.yob} />
            <SelectField label="Gender" value={gender} onChange={(e) => setGender(e.target.value)} options={[{ value: 'undisclosed', label: 'Prefer not to say' }, { value: 'female', label: 'Female' }, { value: 'male', label: 'Male' }, { value: 'other', label: 'Other' }]} />
            <SelectField label="Blood group" value={blood} onChange={(e) => setBlood(e.target.value)} options={['unknown', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((v) => ({ value: v, label: v === 'unknown' ? 'Don’t know' : v }))} />
            <TextField label="Emergency contact (optional)" placeholder="Name and phone" value={emergency} onChange={(e) => setEmergency(e.target.value)} />
          </>
        )}
        <TextField label="Email" type="email" autoComplete="email" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} error={fieldError.email} />
        <TextField label="Password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} error={fieldError.password} />
        <Button type="submit" block loading={busy}>{mode === 'login' ? 'Sign in' : 'Create account'}</Button>
        {mode === 'signup' && <p className="mt-hint">The demo government issues you a health ID card (a made-up DEMO-HID number) straight into your vault.</p>}
        {allowSignUp && (
          <Button variant="ghost" block onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(null); setFieldError({}); }}>
            {mode === 'login' ? 'New here? Create an account' : 'I already have an account'}
          </Button>
        )}
        {demoAccounts && demoAccounts.length > 0 && mode === 'login' && (
          <div className="mt-stack">
            <p className="mt-hint">Demo accounts (password {demoPassword}):</p>
            <div className="mt-row">
              {demoAccounts.map((d) => (
                <Button key={d.email} size="sm" variant="secondary" onClick={() => { setEmail(d.email); if (demoPassword) setPassword(demoPassword); }}>{d.label}</Button>
              ))}
            </div>
          </div>
        )}
      </form>
    </Card>
  );
}
