import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  CONTACTS,
  buildConversations,
  nextId,
} from '../services/mockData.js';

/**
 * ChatContext — conversations, messages and chat actions.
 *
 * ⚠️ Backed by in-memory preview fixtures (Phase 2). The action surface is
 * the contract for later phases:
 *   - Phase 5 loads conversations/messages from the Flask API.
 *   - Phase 7 streams new messages via Supabase Realtime.
 *   - Phase 6 replaces `text` with an encrypted envelope { nonce, ciphertext }
 *     that is sealed on send and opened on render — the UI reads `displayText`
 *     computed by the crypto layer.
 */

const ChatContext = createContext(null);

export function useChat() {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error('useChat must be used inside <ChatProvider>');
  return ctx;
}

export function ChatProvider({ children }) {
  const [status, setStatus] = useState('loading'); // 'loading' | 'ready' | 'error'
  const [error, setError] = useState(null);
  const [conversations, setConversations] = useState([]);
  const timersRef = useRef([]);

  // Simulated initial fetch so loading skeletons are real UI states.
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      setConversations(buildConversations());
      setStatus('ready');
    }, 450);
    timersRef.current.push(timer);
    return () => {
      cancelled = true;
      timersRef.current.forEach(clearTimeout);
      timersRef.current = [];
    };
  }, []);

  const schedule = useCallback((fn, delay) => {
    const id = setTimeout(fn, delay);
    timersRef.current.push(id);
    return id;
  }, []);

  const selectConversation = useCallback((conversationId) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === conversationId ? { ...c, unread: 0 } : c)),
    );
  }, []);

  const markIncomingRead = useCallback((conversationId) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === conversationId ? { ...c, unread: 0 } : c)),
    );
  }, []);

  const sendMessage = useCallback(
    (conversationId, text) => {
      const trimmed = text.trim();
      if (!trimmed) return null;

      const message = {
        id: nextId('msg'),
        senderId: 'me',
        text: trimmed,
        sentAt: new Date(),
        status: 'sent',
      };

      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId ? { ...c, messages: [...c.messages, message] } : c,
        ),
      );

      // Preview delivery pipeline: sent → delivered → read.
      const setStatusFor = (status) =>
        setConversations((prev) =>
          prev.map((c) =>
            c.id === conversationId
              ? {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === message.id ? { ...m, status } : m,
                  ),
                }
              : c,
          ),
        );
      schedule(() => setStatusFor('delivered'), 900);
      schedule(() => setStatusFor('read'), 2600);
      return message;
    },
    [schedule],
  );

  const deleteMessage = useCallback((conversationId, messageId) => {
    setConversations((prev) =>
      prev.map((c) =>
        c.id === conversationId
          ? { ...c, messages: c.messages.filter((m) => m.id !== messageId) }
          : c,
      ),
    );
  }, []);

  const deleteConversation = useCallback((conversationId) => {
    setConversations((prev) => prev.filter((c) => c.id !== conversationId));
  }, []);

  /** Start (or reopen) a 1:1 conversation with a contact. Returns its id. */
  const startConversation = useCallback((contactId) => {
    let createdId = null;
    setConversations((prev) => {
      const existing = prev.find((c) => c.contactId === contactId);
      if (existing) {
        createdId = existing.id;
        return prev;
      }
      createdId = nextId('conv');
      return [
        { id: createdId, contactId, unread: 0, messages: [], createdAt: new Date() },
        ...prev,
      ];
    });
    return createdId;
  }, []);

  const retry = useCallback(() => {
    setStatus('loading');
    setError(null);
    setConversations(buildConversations());
    schedule(() => setStatus('ready'), 350);
  }, [schedule]);

  const value = useMemo(
    () => ({
      status,
      error,
      conversations,
      contacts: CONTACTS,
      selectConversation,
      markIncomingRead,
      sendMessage,
      deleteMessage,
      deleteConversation,
      startConversation,
      retry,
    }),
    [
      status,
      error,
      conversations,
      selectConversation,
      markIncomingRead,
      sendMessage,
      deleteMessage,
      deleteConversation,
      startConversation,
      retry,
    ],
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}
