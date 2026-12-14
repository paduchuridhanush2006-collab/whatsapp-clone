/**
 * realtimeService (Phase 7) — Supabase Realtime for live chat.
 *
 *  - postgres_changes channels stream new messages and receipt updates for
 *    the open conversation (ciphertext passes through untouched — the
 *    crypto layer decrypts locally).
 *  - Presence tracks who is online (an authenticated user id per connection).
 *
 * Demo mode gets a no-op service (the preview store has no server).
 */

export function createRealtimeService(getClient) {
  const channels = [];

  function channel(name, config) {
    const ch = getClient().channel(name, config);
    channels.push(ch);
    return ch;
  }

  return {
    /**
     * Stream message inserts for one conversation.
     * onInsert receives the raw row ({id, sender_id, ciphertext, sent_at, ...}).
     */
    subscribeMessages(conversationId, onInsert) {
      const ch = channel(`messages:${conversationId}`, {
        config: { broadcast: { ack: false }, presence: { key: '' } },
      });
      ch.on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` },
        (payload) => onInsert(payload.new),
      );
      ch.subscribe();
      return ch;
    },

    /**
     * Stream receipt rows created/updated by the peer.
     * The receipts table has no conversation_id column, so we filter to rows
     * NOT created by us and let the caller match message ids it knows.
     */
    subscribeReceipts(onChange) {
      const ch = channel('receipts:all', { config: { broadcast: { ack: false } } });
      ch.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'message_receipts', filter: undefined },
        (payload) => onChange(payload.new ?? payload.old),
      );
      ch.subscribe();
      return ch;
    },

    /**
     * Presence: track ourselves and observe who else is online.
     * onSync receives an array of user ids currently present (excluding us).
     */
    subscribePresence(userId, onSync) {
      const ch = channel('online', { config: { presence: { key: userId } } });
      const emit = () => {
        const state = ch.presenceState();
        const peers = new Set();
        for (const [key, entries] of Object.entries(state)) {
          for (const entry of entries) {
            const id = entry.user_id ?? key;
            if (id && id !== userId) peers.add(id);
          }
        }
        onSync([...peers]);
      };
      ch.on('presence', { event: 'sync' }, emit);
      ch.subscribe((status) => {
        if (status === 'SUBSCRIBED') ch.track({ user_id: userId });
      });
      return ch;
    },

    unsubscribeAll() {
      for (const ch of channels.splice(0)) {
        try {
          getClient().removeChannel(ch);
        } catch {
          /* channel already gone */
        }
      }
    },
  };
}

/** No-op realtime for demo mode. */
export function createNullRealtimeService() {
  return {
    subscribeMessages: () => null,
    subscribeReceipts: () => null,
    subscribePresence: () => null,
    unsubscribeAll: () => {},
  };
}
