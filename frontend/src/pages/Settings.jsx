import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import Avatar from '../components/Avatar.jsx';
import Brand from '../components/Brand.jsx';
import Button from '../components/Button.jsx';
import Input from '../components/Input.jsx';
import Modal from '../components/Modal.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';
import {
  ArrowLeftIcon,
  BellIcon,
  CheckIcon,
  LockIcon,
  LogoutIcon,
  MailIcon,
  SparkIcon,
} from '../components/icons.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { validateName } from '../utils/validators.js';

const PREFERENCES = [
  { id: 'notifications', icon: BellIcon, title: 'Notifications', body: 'Message alerts and sound', enabled: true },
  { id: 'receipts', icon: CheckIcon, title: 'Read receipts', body: 'Let contacts see when you read messages', enabled: true },
  { id: 'encryption', icon: LockIcon, title: 'End-to-end encryption', body: 'Activates in Phase 6 — always on when available', enabled: null },
];

/** Settings — profile management and app preferences. */
export default function Settings() {
  const navigate = useNavigate();
  const { user, updateProfile, signOut } = useAuth();

  const [name, setName] = useState(user?.name ?? '');
  const [about, setAbout] = useState(user?.about ?? '');
  const [nameError, setNameError] = useState(null);
  const [saved, setSaved] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);

  function handleSave(e) {
    e.preventDefault();
    const nextError = validateName(name);
    setNameError(nextError);
    if (nextError) return;
    updateProfile({ name: name.trim(), about: about.trim() });
    setSaved(true);
    setTimeout(() => setSaved(false), 2200);
  }

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="sticky top-0 z-10 border-b border-line bg-surface/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-2xl items-center gap-3 px-5">
          <button
            type="button"
            onClick={() => navigate('/app')}
            aria-label="Back to chats"
            className="flex h-9 w-9 items-center justify-center rounded-full text-ink-soft transition hover:bg-surface-2 hover:text-ink"
          >
            <ArrowLeftIcon className="h-5 w-5" />
          </button>
          <h1 className="text-lg font-semibold text-ink">Settings</h1>
          <div className="ml-auto">
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-5 pb-16 pt-8">
        {/* Profile card */}
        <section className="rounded-3xl border border-line bg-surface p-6 shadow-soft">
          <div className="flex items-center gap-4">
            <Avatar name={user?.name ?? 'You'} size="xl" />
            <div className="min-w-0">
              <p className="truncate text-lg font-semibold text-ink">{user?.name}</p>
              <p className="flex items-center gap-1.5 truncate text-sm text-ink-soft">
                <MailIcon className="h-3.5 w-3.5 shrink-0" />
                {user?.email}
              </p>
            </div>
          </div>

          <form onSubmit={handleSave} className="mt-6 space-y-4">
            <Input
              label="Display name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setSaved(false);
              }}
              error={nameError}
              placeholder="How others will see you"
            />
            <Input
              label="About"
              value={about}
              onChange={(e) => {
                setAbout(e.target.value);
                setSaved(false);
              }}
              placeholder="A short line about you"
              hint="Visible to your contacts."
            />
            <div className="flex items-center gap-3">
              <Button type="submit">Save changes</Button>
              {saved && (
                <span className="flex items-center gap-1.5 text-sm font-medium text-emerald-600 dark:text-emerald-400 fade-in">
                  <CheckIcon className="h-4 w-4" /> Saved
                </span>
              )}
            </div>
          </form>
        </section>

        {/* Preferences */}
        <section className="mt-8">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-soft">
            Preferences
          </h2>
          <ul className="mt-3 space-y-2.5">
            {PREFERENCES.map((pref) => (
              <li
                key={pref.id}
                className="flex items-center gap-3.5 rounded-2xl border border-line bg-surface px-4 py-3.5"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-strong">
                  <pref.icon className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink">{pref.title}</p>
                  <p className="truncate text-xs text-ink-soft">{pref.body}</p>
                </div>
                <span
                  className={
                    pref.enabled === null
                      ? 'rounded-full bg-surface-2 px-2.5 py-1 text-[10px] font-semibold text-ink-soft'
                      : 'rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400'
                  }
                >
                  {pref.enabled === null ? 'Phase 6' : 'On'}
                </span>
              </li>
            ))}
          </ul>
        </section>

        {/* About + session */}
        <section className="mt-8 space-y-2.5">
          <div className="flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3.5">
            <div className="flex items-center gap-3">
              <Brand markClassName="h-8 w-8" />
              <div>
                <p className="text-sm font-semibold text-ink">Cipher</p>
                <p className="flex items-center gap-1.5 text-xs text-ink-soft">
                  <SparkIcon className="h-3.5 w-3.5" /> Phase 2 preview build
                </p>
              </div>
            </div>
            <Link to="/" className="text-sm font-medium text-brand-strong hover:underline">
              About the project
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setSignOutOpen(true)}
            className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3.5 text-left text-sm font-semibold text-rose-600 transition hover:border-rose-500/40 hover:bg-rose-500/5 dark:text-rose-400"
          >
            <LogoutIcon className="h-5 w-5" />
            Sign out
          </button>
        </section>
      </main>

      <Modal open={signOutOpen} onClose={() => setSignOutOpen(false)} title="Sign out?">
        <p className="text-sm text-ink-soft">
          You will need to sign in again to access your conversations.
        </p>
        <div className="mt-5 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={() => setSignOutOpen(false)}
            className="h-10 rounded-xl border border-line px-4 text-sm font-medium text-ink transition hover:bg-surface-2"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={async () => {
              await signOut();
              navigate('/', { replace: true });
            }}
            className="h-10 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white transition hover:bg-rose-500"
          >
            Sign out
          </button>
        </div>
      </Modal>
    </div>
  );
}
