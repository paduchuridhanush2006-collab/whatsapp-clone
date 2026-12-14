import { Link } from 'react-router-dom';

import AppShell from '../components/AppShell.jsx';
import Button from '../components/Button.jsx';

/**
 * ShellPreview — the messaging shell scaffold (route: /app).
 *
 * Shows the final layout direction: conversation sidebar + chat area with
 * empty states. Wired to real data in Phases 2–7.
 */
export default function ShellPreview() {
  return (
    <div className="flex h-dvh flex-col">
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 bg-brand-soft px-4 py-2 text-xs font-medium text-brand-strong">
        <span>Phase 1 preview — UI shell only.</span>
        <span className="hidden sm:inline">
          Accounts, messaging and encryption arrive in later phases.
        </span>
        <Button as={Link} to="/" variant="ghost" size="sm" className="h-7 rounded-full px-3 text-xs">
          ← Back to overview
        </Button>
      </div>
      <div className="min-h-0 flex-1">
        <AppShell />
      </div>
    </div>
  );
}
