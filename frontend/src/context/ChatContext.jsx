import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { useAuth } from './AuthContext.jsx';
import { getChatService } from '../services/chatService.js';
import {
  decryptFrom,
  encryptFor,
  ensurePeerSession,
  initializeCrypto,
} from '../services/cryptoService.js';
import {
  createNullRealtimeService,
  createRealtimeService,
} from '../services/realtimeService.js';
import { supabase } from '../services/supabase.js';
import {
  CONTACTS,
  buildConversations,
  nextId,
} from '../services/mockData.js';
import { mapApiConversation, mapApiMessage, outgoingStatus } from '../utils/chatModel.js';

/**
 * ChatContext — conversations, messages and chat actions.
 *
 * Two data sources behind one contract:
 *   - Demo mode (no Supabase env): the labelled Phase 2 preview fixtures with
 *     simulated delivery ticks.
 *   - Live mode: the Flask API + client-side E2EE (Signal sessions) +
 *     Supabase Realtime (postgres_changes for messages/receipts, presence for
 *     online indicators). Plaintext exists only in this client.
 */

const ChatContext = createContext(null);

export function useChat() {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error('useChat must be used inside <ChatProvider>');
  return ctx;
}

export function ChatProvider({ children }) {
  const { user, status: authStatus, isDemo } = useAuth();

  const [status, setStatus] = useState('loading'); // 'loading' | 'ready' | 'error'
  const [error, setError] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [contacts, setContacts] = useState([]);

  const timersRef = useRef([]);
  const chatApiRef = useRef(null);
  const cryptoRef = useRef(null);
  const realtimeRef = useRef(null);
  const activeConvRef = useRef(null);
  const myMessageIdsRef = useRef(new Set());

  const chatApi = () => {
    if (!chatApiRef.current) chatApiRef.current = getChatService();
    return chatApiRef.current;
  };

  /* ------------------------------------------------------------------ */
  /* Demo mode — the labelled preview pipeline (unchanged behaviour).     */
  /* ------------------------------------------------------------------ */

  const schedule = useCallback((fn, delay) => {
    const id = setTimeout(fn, delay);
    timersRef.current.push(id);
    return id;
  }, []);

  /* ------------------------------------------------------------------ */
  /* Live mode helpers                                                   */
  /* ------------------------------------------------------------------ */

  const ensureCrypto = useCallback(async () => {
    if (!cryptoRef.current) {
      cryptoRef.current = await initializeCrypto(user.id, chatApi());
    }
    return cryptoRef.current;
  }, [user]);

  const loadConversations = useCallback(async () => {
    const rows = await chatApi().listConversations();
    const mapped = rows.map((row) => mapApiConversation(row));
    setConversations(mapped);
    setContacts(mapped.map((c) => c.contact));
    setStatus('ready');
    return mapped;
  }, []);

  const loadMessages = useCallback(async (conversationId, peerId) => {
    const session = await ensureCrypto();
    const { changed } = await ensurePeerSession(session, peerId, chatApi()).catch(() => ({ changed: false }));
    const rows = await chatApi().listMessages(conversationId);
    const messages = [];
    for (const row of rows) {
      let text = '';
      try {
        text = await decryptFrom(session, row.senderId === user.id ? peerId : row.senderId, row.ciphertext);
      } catch {
        text = '[unable to decrypt]';
      }
      messages.push(mapApiMessage({ ...row, senderId: row.senderId === user.id ? 'me' : row.senderId }, { text, myUserId: user.id }));
      if (row.senderId === user.id) myMessageIdsRef.current.add(row.id);
    }
    setConversations((prev) =>
      prev.map((c) =>
        c.id === conversationId ? { ...c, messages, keyChangeWarning: changed || c.keyChangeWarning } : c,
      ),
    );
    return messages;
  }, [user, ensureCrypto]);

  const sendReceipts = useCallback(async (conversationId, peerMessages, statusToSet) => {
    try {
      for (const row of peerMessages) {
        await chatApi().markReceipt(row.id, statusToSet);
      }
    } catch {
      /* receipts are best-effort */
    }
  }, []);

  /* ------------------------------------------------------------------ */
  /* Initialization                                                      */
  /* ------------------------------------------------------------------ */

  useEffect(() => {
    if (authStatus !== 'authenticated') return undefined;
    let cancelled = false;

    if (isDemo) {
      const timer = setTimeout(() => {
        if (cancelled) return;
        setConversations(buildConversations());
        setContacts(CONTACTS);
        setStatus('ready');
      }, 450);
      timersRef.current.push(timer);
      return () => {
        cancelled = true;
        timersRef.current.forEach(clearTimeout);
        timersRef.current = [];
      };
    }

    (async () => {
      try {
        setStatus('loading');
        setError(null);
        await loadConversations();
        if (cancelled) return;
        const realtime = createRealtimeService(() => supabase);
        realtimeRef.current = realtime;
        realtime.subscribePresence(user.id, (peerIds) => {
          const online = new Set(peerIds);
          setContacts((prev) => prev.map((c) => ({ ...c, online: online.has(c.id) })));
          setConversations((prev) =>
            prev.map((c) => ({
              ...c,
              contact: { ...c.contact, online: online.has(c.contactId) },
            })),
          );
        });
      } catch (err) {
        if (!cancelled) {
          setStatus('error');
          setError(err?.message ?? 'Could not load conversations.');
        }
      }
    })();

    return () => {
      cancelled = true;
      realtimeRef.current?.unsubscribeAll();
      realtimeRef.current = null;
    };
  }, [authStatus, isDemo, user, loadConversations]);

  /* ------------------------------------------------------------------ */
  /* Actions                                                             */
  /* ------------------------------------------------------------------ */

  const selectConversation = useCallback(
    (conversationId) => {
      activeConvRef.current = conversationId;
      setConversations((prev) =>
        prev.map((c) => (c.id === conversationId ? { ...c, unread: 0 } : c)),
      );

      if (isDemo) return;

      const conversation = conversations.find((c) => c.id === conversationId);
      if (!conversation) return;

      (async () => {
        const rows = await chatApi().listMessages(conversationId);
        const session = await ensureCrypto();
        await ensurePeerSession(session, conversation.contactId, chatApi()).catch(() => {});
        const incoming = rows.filter((r) => r.senderId !== user.id);
        await sendReceipts(conversationId, incoming.slice(-20), 'read');

        realtimeRef.current?.unsubscribeAll?.();
        const realtime = realtimeRef.current ?? createRealtimeService(() => supabase);
        realtimeRef.current = realtime;

        realtime.subscribeMessages(conversationId, (row) => {
          (async () => {
            if (row.sender_id === user.id) return;
            let text = '[unable to decrypt]';
            try {
              text = await decryptFrom(session, row.sender_id, row.ciphertext);
            } catch {
              /* keep the placeholder */
            }
            const message = mapApiMessage(
              { id: row.id, senderId: row.sender_id, sentAt: row.sent_at, receipts: [] },
              { text, myUserId: user.id },
            );
            setConversations((prev) =>
              prev.map((c) =>
                c.id === conversationId
                  ? {
                      ...c,
                      messages: c.messages.some((m) => m.id === message.id)
                        ? c.messages
                        : [...c.messages, message],
                      unread: activeConvRef.current === conversationId ? 0 : c.unread + 1,
                    }
                  : c,
              ),
            );
            chatApi().markReceipt(row.id, 'read').catch(() => {});
          })();
        });

        realtime.subscribeReceipts((receipt) => {
          if (!myMessageIdsRef.current.has(receipt.message_id)) return;
          setConversations((prev) =>
            prev.map((c) =>
              c.id === conversationId
                ? {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === receipt.message_id
                        ? { ...m, status: outgoingStatus([receipt]) === 'sent' ? m.status : outgoingStatus([receipt]) }
                        : m,
                    ),
                  }
                : c,
            ),
          );
        });
      })();
    },
    [isDemo, conversations, user, ensureCrypto, sendReceipts],
  );

  const markIncomingRead = useCallback((conversationId) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === conversationId ? { ...c, unread: 0 } : c)),
    );
  }, []);

  const sendMessage = useCallback(
    (conversationId, text) => {
      const trimmed = text.trim();
      if (!trimmed) return null;

      if (isDemo) {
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
        const setStatusFor = (next) =>
          setConversations((prev) =>
            prev.map((c) =>
              c.id === conversationId
                ? {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === message.id ? { ...m, status: next } : m,
                    ),
                  }
                : c,
            ),
          );
        schedule(() => setStatusFor('delivered'), 900);
        schedule(() => setStatusFor('read'), 2600);
        return message;
      }

      // Live: encrypt locally, ship ciphertext, keep plaintext in memory only.
      const localId = nextId('msg');
      const optimistic = {
        id: localId,
        senderId: 'me',
        text: trimmed,
        sentAt: new Date(),
        status: 'sent',
      };
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId ? { ...c, messages: [...c.messages, optimistic] } : c,
        ),
      );

      (async () => {
        try {
          const conversation = conversations.find((c) => c.id === conversationId);
          const session = await ensureCrypto();
          await ensurePeerSession(session, conversation.contactId, chatApi());
          const ciphertext = await encryptFor(session, conversation.contactId, trimmed);
          const sent = await chatApi().sendMessage(conversationId, {
            ciphertext,
            clientMessageId: crypto.randomUUID(),
          });
          myMessageIdsRef.current.add(sent.id);
          setConversations((prev) =>
            prev.map((c) =>
              c.id === conversationId
                ? {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === localId ? { ...m, id: sent.id } : m,
                    ),
                  }
                : c,
            ),
          );
        } catch (err) {
          setConversations((prev) =>
            prev.map((c) =>
              c.id === conversationId
                ? {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === localId ? { ...m, status: 'failed' } : m,
                    ),
                  }
                : c,
            ),
          );
        }
      })();

      return optimistic;
    },
    [isDemo, conversations, ensureCrypto, schedule],
  );

  const deleteMessage = useCallback(
    (conversationId, messageId) => {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId
            ? { ...c, messages: c.messages.filter((m) => m.id !== messageId) }
            : c,
        ),
      );
      if (!isDemo) chatApi().deleteMessage(messageId).catch(() => {});
    },
    [isDemo],
  );

  const deleteConversation = useCallback(
    (conversationId) => {
      setConversations((prev) => prev.filter((c) => c.id !== conversationId));
      if (!isDemo) chatApi().deleteConversation(conversationId).catch(() => {});
    },
    [isDemo],
  );

  const startConversation = useCallback(
    (contactId) => {
      if (isDemo) {
        let createdId = null;
        setConversations((prev) => {
          const existing = prev.find((c) => c.contactId === contactId);
          if (existing) {
            createdId = existing.id;
            return prev;
          }
          createdId = nextId('conv');
          const contact = CONTACTS.find((c) => c.id === contactId) ?? {
            id: contactId,
            name: 'New contact',
            about: '',
            online: false,
            lastSeen: null,
          };
          return [
            { id: createdId, contactId, name: contact.name, contact, unread: 0, messages: [], createdAt: new Date() },
            ...prev,
          ];
        });
        return createdId;
      }

      // Live: create/reuse via the API (idempotent), then reload the list.
      return (async () => {
        const existing = conversations.find((c) => c.contactId === contactId);
        if (existing) return existing.id;
        const conversation = await chatApi().createConversation(contactId);
        await loadConversations();
        return conversation.id;
      })();
    },
    [isDemo, conversations, loadConversations],
  );

  /** Contact search for NewChatModal: local filter (demo) / API (live). */
  const searchContacts = useCallback(
    async (query) => {
      const q = (query ?? '').trim().toLowerCase();
      if (isDemo) {
        return CONTACTS.filter((c) => !q || c.name.toLowerCase().includes(q));
      }
      if (!q) return contacts;
      const users = await chatApi().searchUsers(q).catch(() => []);
      return users.map((u) => ({
        id: u.id,
        name: u.displayName || u.username || 'User',
        about: u.about ?? '',
        online: false,
        lastSeen: null,
      }));
    },
    [isDemo, contacts],
  );

  const retry = useCallback(() => {
    setStatus('loading');
    setError(null);
    if (isDemo) {
      setConversations(buildConversations());
      setContacts(CONTACTS);
      schedule(() => setStatus('ready'), 350);
      return;
    }
    loadConversations().catch((err) => {
      setStatus('error');
      setError(err?.message ?? 'Could not load conversations.');
    });
  }, [isDemo, loadConversations, schedule]);

  const value = useMemo(
    () => ({
      status,
      error,
      conversations,
      contacts,
      selectConversation,
      markIncomingRead,
      sendMessage,
      deleteMessage,
      deleteConversation,
      startConversation,
      searchContacts,
      retry,
    }),
    [
      status,
      error,
      conversations,
      contacts,
      selectConversation,
      markIncomingRead,
      sendMessage,
      deleteMessage,
      deleteConversation,
      startConversation,
      searchContacts,
      retry,
    ],
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}
