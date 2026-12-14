/** Date/time formatting helpers for chat UI. */

export function toDate(value) {
  return value instanceof Date ? value : new Date(value);
}

/** Message timestamp inside bubbles: "14:32". */
export function formatTime(value) {
  return toDate(value).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function isSameDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** Date-divider label above message groups: "Today" | "Yesterday" | "12 Jun 2025". */
export function formatDayLabel(value) {
  const date = toDate(value);
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(date, now)) return 'Today';
  if (isSameDay(date, yesterday)) return 'Yesterday';
  return date.toLocaleDateString([], {
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  });
}

/** Conversation-list timestamp: time today, weekday this week, else date. */
export function formatConversationTime(value) {
  const date = toDate(value);
  const now = new Date();
  if (isSameDay(date, now)) return formatTime(date);
  const weekAgo = new Date(now);
  weekAgo.setDate(now.getDate() - 6);
  if (date >= weekAgo) {
    return date.toLocaleDateString([], { weekday: 'short' });
  }
  return date.toLocaleDateString([], { day: '2-digit', month: '2-digit', year: '2-digit' });
}

/** Presence line under a contact name. */
export function formatLastSeen(value) {
  const date = toDate(value);
  const now = new Date();
  if (isSameDay(date, now)) return `last seen today at ${formatTime(date)}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(date, yesterday)) return `last seen yesterday at ${formatTime(date)}`;
  return `last seen ${date.toLocaleDateString([], { day: 'numeric', month: 'short' })} at ${formatTime(date)}`;
}
