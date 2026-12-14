import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import AuthLayout, { ModeNotice } from '../../components/AuthLayout.jsx';
import Button from '../../components/Button.jsx';
import Input from '../../components/Input.jsx';
import { KeyIcon } from '../../components/icons.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { validateConfirm, validatePassword } from '../../utils/validators.js';

/**
 * ResetPassword — set a new password after opening the mailed recovery link.
 * Supabase establishes a recovery session when the link is opened (handled by
 * services/supabase.js `detectSessionInUrl`); without one we ask for a new
 * link instead of pretending to reset anything.
 */
export default function ResetPassword() {
  const navigate = useNavigate();
  const { updatePassword, recoveryMode, isDemo, mode } = useAuth();

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(false);

  const noRecoverySession = mode === 'live' && !recoveryMode;

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError(null);
    const nextErrors = {
      password: validatePassword(password),
      confirm: validateConfirm(password, confirm),
    };
    setErrors(nextErrors);
    if (nextErrors.password || nextErrors.confirm) return;

    setBusy(true);
    try {
      await updatePassword(password);
      navigate('/login', {
        replace: true,
        state: { notice: 'Password updated — sign in with your new password.' },
      });
    } catch (err) {
      setFormError(err?.message ?? 'Could not update the password.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title="Set a new password"
      subtitle="Choose a strong password you have not used before."
      footer={
        <Link to="/login" className="font-semibold text-brand-strong hover:underline">
          ← Back to sign in
        </Link>
      }
    >
      {noRecoverySession ? (
        <div className="rounded-2xl border border-line bg-surface p-6 text-center fade-in">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-brand-soft text-brand-strong">
            <KeyIcon className="h-6 w-6" />
          </div>
          <p className="mt-3 text-sm font-semibold text-ink">
            Open the link from your email
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
            Passwords can only be reset through the secure link we emailed you.
            If the link has expired, request a new one.
          </p>
          <Button as={Link} to="/forgot-password" className="mt-5 w-full">
            Request a new link
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <ModeNotice>
            Demo mode — passwords do not exist in this preview; the form is
            shown for layout completeness.
          </ModeNotice>

          {formError && (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-600 dark:text-rose-400">
              {formError}
            </p>
          )}

          <Input
            label="New password"
            type="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
          />
          <Input
            label="Confirm new password"
            type="password"
            autoComplete="new-password"
            placeholder="Repeat your new password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            error={errors.confirm}
          />

          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy ? 'Saving…' : 'Update password'}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
