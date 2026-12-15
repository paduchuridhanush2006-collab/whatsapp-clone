import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import AuthLayout, { ModeNotice } from '../../components/AuthLayout.jsx';
import Button from '../../components/Button.jsx';
import Input from '../../components/Input.jsx';
import { MailIcon } from '../../components/icons.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { getAuthService } from '../../services/authService.js';
import {
  validateConfirm,
  validateEmail,
  validateName,
  validatePassword,
} from '../../utils/validators.js';

/** Signup — create an account (Supabase Auth with email verification). */
export default function Signup() {
  const navigate = useNavigate();
  const { signUp, isDemo, mode } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [verifyEmail, setVerifyEmail] = useState(null);
  const [resendState, setResendState] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError(null);
    const nextErrors = {
      name: validateName(name),
      email: validateEmail(email),
      password: validatePassword(password),
      confirm: validateConfirm(password, confirm),
    };
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;

    setBusy(true);
    try {
      const result = await signUp({ name, email, password });
      if (result.needsEmailVerification) {
        setVerifyEmail(email.trim());
      } else {
        navigate('/app', { replace: true });
      }
    } catch (err) {
      setFormError(err?.message ?? 'Sign-up failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handleResend() {
    setResendState(null);
    try {
      await getAuthService().resendVerification(verifyEmail);
      setResendState('sent');
    } catch (err) {
      setResendState(err?.message ?? 'Could not resend the email.');
    }
  }

  if (verifyEmail) {
    return (
      <AuthLayout
        title="Confirm your email"
        subtitle="One more step before your account is ready."
        footer={
          <Link to="/login" className="font-semibold text-brand-strong hover:underline">
            ← Back to sign in
          </Link>
        }
      >
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-center fade-in">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <MailIcon className="h-6 w-6" />
          </div>
          <p className="mt-3 text-sm font-semibold text-ink">Check your inbox</p>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
            We sent a verification link to{' '}
            <strong className="text-ink">{verifyEmail}</strong>. Open it to
            activate your account, then sign in.
          </p>
          {resendState === 'sent' && (
            <p className="mt-3 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              Verification email sent again.
            </p>
          )}
          {resendState && resendState !== 'sent' && (
            <p className="mt-3 text-xs font-medium text-rose-500">{resendState}</p>
          )}
          <div className="mt-5 flex flex-col gap-2.5">
            <Button variant="secondary" onClick={handleResend} disabled={resendState === 'sent'}>
              Resend verification email
            </Button>
            <Button as={Link} to="/login">
              Go to sign in
            </Button>
          </div>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="One account for private, end-to-end encrypted messaging."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-brand-strong hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <ModeNotice>
          {isDemo
            ? 'Demo mode — accounts are simulated locally and no email is sent. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY for real registration with email verification.'
            : null}
        </ModeNotice>

        {formError && (
          <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-600 dark:text-rose-400">
            {formError}
          </p>
        )}
        {mode === 'live' && (
          <p className="text-xs text-ink-soft">
            You will need to confirm your email after signing up.
          </p>
        )}

        <Input
          label="Display name"
          autoComplete="name"
          placeholder="How others will see you"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={errors.name}
        />
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
        />
        <Input
          label="Password"
          type="password"
          autoComplete="new-password"
          placeholder="At least 8 characters"
          hint="Use 8+ characters. Strong passwords keep accounts safe."
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
        />
        <Input
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          placeholder="Repeat your password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          error={errors.confirm}
        />

        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {busy ? 'Creating account…' : 'Create account'}
        </Button>
      </form>
    </AuthLayout>
  );
}
