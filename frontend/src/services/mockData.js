/**
 * Preview fixtures for Phase 2 UI development.
 *
 * ⚠️ TEMPORARY. These shapes mirror the planned Supabase schema
 * (supabase/README.md) so the UI is data-layer-agnostic:
 *   - Phase 4 replaces the mock auth adapter with Supabase Auth.
 *   - Phases 5–7 replace the mock chat adapter with the Flask API +
 *     Supabase Realtime, carrying ciphertext payloads instead of `text`.
 *
 * No real accounts or secrets live here; anything resembling a password is
 * never stored — see context/AuthContext.jsx.
 */

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

export const CURRENT_USER = {
  id: 'me',
  name: 'You',
  email: 'you@example.com',
  about: 'Hey there! I am using Cipher.',
};

export const CONTACTS = [
  {
    id: 'u-amina',
    name: 'Amina Rahman',
    about: 'Design is thinking made visual.',
    online: true,
    lastSeen: new Date(),
  },
  {
    id: 'u-marcus',
    name: 'Marcus Chen',
    about: 'Shipping small, shipping often.',
    online: false,
    lastSeen: new Date(Date.now() - 3 * HOUR),
  },
  {
    id: 'u-sofia',
    name: 'Sofia Almeida',
    about: 'Coffee first.',
    online: true,
    lastSeen: new Date(),
  },
  {
    id: 'u-liam',
    name: 'Liam O’Connor',
    about: 'On a run 🏃',
    online: false,
    lastSeen: new Date(Date.now() - 26 * HOUR),
  },
  {
    id: 'u-priya',
    name: 'Priya Nair',
    about: 'Reading > everything.',
    online: false,
    lastSeen: new Date(Date.now() - 2 * DAY),
  },
  {
    id: 'u-tomas',
    name: 'Tomás Vidal',
    about: 'Available',
    online: true,
    lastSeen: new Date(),
  },
];

let seq = 0;
export function nextId(prefix = 'id') {
  seq += 1;
  return `${prefix}-${Date.now().toString(36)}-${seq}`;
}

function msg(senderId, text, minutesAgo, status = 'read') {
  return {
    id: nextId('msg'),
    senderId,
    text,
    sentAt: new Date(Date.now() - minutesAgo * MIN),
    status, // 'sent' | 'delivered' | 'read' (outgoing only)
  };
}

/** Fresh conversation fixtures (called once per app load). */
export function buildConversations() {
  return [
    {
      id: 'conv-amina',
      contactId: 'u-amina',
      unread: 2,
      messages: [
        msg('u-amina', 'Hey! Is this app actually private?', 210),
        msg('me', 'Every message is encrypted on your device. The server only sees ciphertext.', 205),
        msg('u-amina', 'Love it 🔒', 204),
        msg('me', 'That is the whole idea — keys stay on our devices, and nobody else can read a thing.', 32),
        msg('u-amina', 'When do we get the encryption part?', 12),
        msg('u-amina', 'And read receipts too?', 11),
      ],
    },
    {
      id: 'conv-marcus',
      contactId: 'u-marcus',
      unread: 0,
      messages: [
        msg('u-marcus', 'Did you push the new build?', 300),
        msg('me', 'Yes — the preview link is in the PR description.', 296),
        msg('u-marcus', 'Nice, it looks clean on mobile 👌', 291),
      ],
    },
    {
      id: 'conv-sofia',
      contactId: 'u-sofia',
      unread: 1,
      messages: [
        msg('me', 'Coffee tomorrow at 10?', 1500),
        msg('u-sofia', 'Works for me!', 1420),
        msg('u-sofia', 'Actually can we make it 11?', 95),
      ],
    },
    {
      id: 'conv-liam',
      contactId: 'u-liam',
      unread: 0,
      messages: [
        msg('u-liam', 'Trail run on Saturday?', 2600),
        msg('me', 'Depends on the rain ☔', 2580),
        msg('u-liam', 'Fair. I will check the forecast Friday.', 2575),
      ],
    },
    {
      id: 'conv-priya',
      contactId: 'u-priya',
      unread: 0,
      messages: [
        msg('u-priya', 'Have you read “Zero to One”?', 8000),
        msg('me', 'Twice 😄', 7900),
      ],
    },
  ];
}
