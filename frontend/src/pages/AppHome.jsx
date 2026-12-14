import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';

import AppShell from '../components/AppShell.jsx';
import ChatView from '../components/ChatView.jsx';
import EmptyChat from '../components/EmptyChat.jsx';
import ErrorState from '../components/ErrorState.jsx';
import NewChatModal from '../components/NewChatModal.jsx';
import Sidebar from '../components/Sidebar.jsx';
import Spinner from '../components/Spinner.jsx';
import { useChat } from '../context/ChatContext.jsx';

/**
 * AppHome — the messaging workspace.
 * Routes: /app (no selection) and /app/c/:conversationId (active thread).
 * On mobile only one pane shows at a time (Sidebar OR ChatView).
 */
export default function AppHome() {
  const { conversationId } = useParams();
  const navigate = useNavigate();
  const { status, conversations, contacts, retry } = useChat();
  const [newChatOpen, setNewChatOpen] = useState(false);

  const active = conversations.find((c) => c.id === conversationId) ?? null;
  const activeContact = active
    ? contacts.find((c) => c.id === active.contactId) ?? {
        id: active.contactId,
        name: 'Unknown contact',
        online: false,
      }
    : null;

  if (conversationId && status === 'ready' && !active) {
    // Unknown conversation id (e.g. deleted): fall back to the list.
    return <Navigate to="/app" replace />;
  }

  if (status === 'error') {
    return (
      <AppShell showChat={false}>
        <div className="flex min-h-dvh items-center justify-center">
          <ErrorState
            title="Something went wrong"
            message="The chat service could not be reached."
            onRetry={retry}
          />
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell showChat={Boolean(active)}>
      {/* List pane */}
      <div className="h-full min-h-0">
        <Sidebar activeId={active?.id ?? null} onNewChat={() => setNewChatOpen(true)} />
      </div>

      {/* Thread pane */}
      {active && activeContact ? (
        <div className="relative h-full min-h-0 flex-1">
          <ChatView conversation={active} contact={activeContact} />
        </div>
      ) : (
        <div className="relative hidden h-full min-h-0 flex-1 md:block">
          {status === 'loading' ? (
            <div className="flex h-full items-center justify-center">
              <Spinner label="Loading conversations…" />
            </div>
          ) : (
            <EmptyChat />
          )}
        </div>
      )}

      <NewChatModal
        open={newChatOpen}
        onClose={() => setNewChatOpen(false)}
        onStarted={(id) => navigate(`/app/c/${id}`)}
      />
    </AppShell>
  );
}
