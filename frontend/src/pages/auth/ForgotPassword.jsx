import { useState } from 'react';
import { Link } from 'react-router-dom';

import AuthLayout, { ModeNotice } from '../../components/AuthLayout.jsx';
import Button from '../../components/Button.jsx';
import Input from '../../components/Input.jsx';
import { MailIcon } from '../../components/icons.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { validateEmail } from '../../utils/validators.js';

/** ForgotPassword — request a password-reset email (Supabase Auth). */
export default function ForgotPassword() {
  const { sendPasswordReset, isDemo } = useAuth();

  const [email, setEmail] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    const nextError = validateEmail(email);
    setError(nextError);
    if (nextError) return;

    setBusy(true);
    try {
      await sendPasswordReset(email);
      setSent(true);
    } catch (err) {
      setError(err?.message ?? 'Could not send the reset email.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your email and we will send you a link to set a new password."
      footer={
        <Link to="/login" className="font-semibold text-brand-strong hover:underline">
          ← Back to sign in
        </Link>
      }
    >
      {sent ? (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-center fade-in">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <MailIcon className="h-6 w-6" />
          </div>
          <p className="mt-3 text-sm font-semibold text-ink">Check your inbox</p>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
            If an account exists for <strong className="text-ink">{email}</strong>,
            a reset link is on its way.
          </p>
          {isDemo && (
            <p className="mt-3 text-xs text-ink-soft">
              Demo mode: no email is actually sent — there is no mail server
              connected.
            </p>
          )}
          <Button as={Link} to="/login" variant="secondary" className="mt-5 w-full">
            Return to sign in
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <ModeNotice>
            Demo mode — password recovery is simulated (no email is sent). Add
            Supabase env vars for the real recovery email flow.
          </ModeNotice>

          <Input
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={error}
          />

          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy ? 'Sending…' : 'Send reset link'}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
