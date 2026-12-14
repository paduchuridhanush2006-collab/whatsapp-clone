import Sidebar from './Sidebar.jsx';
import ChatArea from './ChatArea.jsx';
import { cn } from '../utils/cn.js';

/**
 * AppShell — responsive two-pane messaging layout (sidebar + chat area).
 *
 * Desktop: side-by-side panes.
 * Mobile: stacked, sidebar first. Real chat navigation lands in Phase 2.
 */
export default function AppShell({ banner }) {
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      {banner && (
        <div
          className={cn(
            'flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium',
            'bg-brand-soft text-brand-strong',
          )}
        >
          {banner}
        </div>
      )}
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <div className="flex min-h-0 flex-1 md:flex-none">
          <Sidebar />
        </div>
        <div className="flex min-h-0 flex-1">
          <ChatArea />
        </div>
      </div>
    </div>
  );
}
