import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import AuthLayout, { PreviewNotice } from '../../components/AuthLayout.jsx';
import Button from '../../components/Button.jsx';
import Input from '../../components/Input.jsx';
import { validateConfirm, validatePassword } from '../../utils/validators.js';

/**
 * ResetPassword — set a new password from a mailed link.
 * The token hand-off from the email link is wired in Phase 4 (Supabase).
 */
export default function ResetPassword() {
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(false);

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
      // TODO(Phase 4): supabase.auth.updateUser({ password })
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
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <PreviewNotice>
          Preview build — the emailed reset token is not validated yet; that
          wiring arrives with Supabase Auth in Phase 4.
        </PreviewNotice>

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
    </AuthLayout>
  );
}
