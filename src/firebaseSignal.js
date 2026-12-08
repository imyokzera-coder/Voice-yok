import { getDatabase, ref, set, update, push, onValue, off, get, remove, onChildAdded } from '@react-native-firebase/database';

const db = getDatabase();

// ===== USERS =====
export async function registerUser(userId, data) {
  await set(ref(db, `users/${userId}`), {
    name: data.name,
    avatar: data.avatar || null,
    callsign: data.callsign || '',
    lastSeen: Date.now(),
  });
}

export async function updateUser(userId, patch) {
  await update(ref(db, `users/${userId}`), patch);
}

export async function getUser(userId) {
  const s = await get(ref(db, `users/${userId}`));
  return s.exists() ? s.val() : null;
}

export function onUser(userId, cb) {
  const r = ref(db, `users/${userId}`);
  const fn = onValue(r, (s) => cb(s.exists() ? s.val() : null));
  return () => off(r, 'value', fn);
}

// ===== PRIVATE CHATS =====
const cid = (a, b) => [a, b].sort().join('_');

export async function sendPrivateMessage(a, b, msg) {
  await push(ref(db, `privateChats/${cid(a, b)}/messages`), {
    ...msg,
    senderId: a,
    timestamp: Date.now(),
  });
}

export function onPrivateMessages(a, b, cb) {
  const r = ref(db, `privateChats/${cid(a, b)}/messages`);
  const fn = onValue(r, (s) => {
    const v = s.val() || {};
    const list = Object.entries(v)
      .map(([k, x]) => ({ id: k, ...x }))
      .sort((x, y) => (x.timestamp || 0) - (y.timestamp || 0));
    cb(list);
  });
  return () => off(r, 'value', fn);
}

// ===== ROOMS =====
export async function createRoom(roomId, title, user) {
  const ex = await get(ref(db, `rooms/${roomId}`));
  if (ex.exists()) throw new Error('ROOM_EXISTS');
  await set(ref(db, `rooms/${roomId}`), {
    title,
    hostId: user.id,
    createdAt: Date.now(),
    participants: {
      [user.id]: {
        peerId: user.id,
        name: user.name,
        callsign: user.callsign || '',
        isHost: true,
      },
    },
  });
}

export async function joinRoom(roomId, user) {
  const rr = ref(db, `rooms/${roomId}`);
  const s = await get(rr);
  if (!s.exists()) throw new Error('ROOM_NOT_FOUND');
  const room = s.val();
  const parts = room.participants || {};
  if (Object.keys(parts).length >= 15) throw new Error('ROOM_FULL');
  parts[user.id] = {
    peerId: user.id,
    name: user.name,
    callsign: user.callsign || '',
    isHost: room.hostId === user.id,
  };
  await update(rr, { participants: parts });
  return { roomName: room.title };
}

export async function leaveRoom(roomId, userId) {
  const rr = ref(db, `rooms/${roomId}`);
  const s = await get(rr);
  if (!s.exists()) return;
  const parts = s.val().participants || {};
  delete parts[userId];
  if (Object.keys(parts).length === 0) {
    await remove(rr);
    return;
  }
  await update(rr, { participants: parts });
}

export function onParticipants(roomId, cb) {
  const r = ref(db, `rooms/${roomId}/participants`);
  const fn = onValue(r, (s) => {
    const v = s.val() || {};
    cb(
      Object.values(v).map((p) => ({
        peerId: p.peerId,
        name: p.name,
        callsign: p.callsign || '',
        isHost: !!p.isHost,
      }))
    );
  });
  return () => off(r, 'value', fn);
}

export async function sendRoomMessage(roomId, msg) {
  await push(ref(db, `rooms/${roomId}/messages`), {
    ...msg,
    timestamp: Date.now(),
  });
}

export function onRoomMessages(roomId, cb) {
  const r = ref(db, `rooms/${roomId}/messages`);
  const fn = onValue(r, (s) => {
    const v = s.val() || {};
    cb(
      Object.entries(v)
        .map(([k, x]) => ({ id: k, ...x }))
        .sort((x, y) => (x.timestamp || 0) - (y.timestamp || 0))
    );
  });
  return () => off(r, 'value', fn);
}

// ===== SIGNALS =====
export async function sendSignal(roomId, toUserId, payload) {
  await push(ref(db, `rooms/${roomId}/signals/${toUserId}`), payload);
}

export function onSignal(roomId, myUserId, cb) {
  const r = ref(db, `rooms/${roomId}/signals/${myUserId}`);
  const fn = onChildAdded(r, (s) => {
    cb(s.val());
    s.ref.remove();
  });
  return () => off(r, 'child_added', fn);
}

export async function clearSignals(roomId, userId) {
  await remove(ref(db, `rooms/${roomId}/signals/${userId}`));
    }
