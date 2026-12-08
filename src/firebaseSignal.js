// Firebase через Cloudflare Worker прокси
const WORKER_URL = 'https://dark-tree-3afe.im-yokzera.workers.dev';

async function api(method, path, body) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (body !== undefined) opts.body = JSON.stringify(body);
  const res = await fetch(`${WORKER_URL}/db/${path}`, opts);
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status}: ${txt}`);
  }
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

const PUSH_CHARS = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz';
let lastPushTime = 0;
const lastRandChars = [];
function generatePushKey() {
  const now = Date.now();
  const duplicateTime = now === lastPushTime;
  lastPushTime = now;
  const timeStampChars = new Array(8);
  for (let i = 7; i >= 0; i--) {
    timeStampChars[i] = PUSH_CHARS.charAt(now % 64);
    now = Math.floor(now / 64);
  }
  let id = timeStampChars.join('');
  for (let i = 0; i < 12; i++) {
    const n = duplicateTime && i < 12 ? lastRandChars[i] : Math.floor(Math.random() * 64);
    if (!duplicateTime || i >= 12) lastRandChars[i] = n;
    id += PUSH_CHARS.charAt(n);
  }
  return id;
}

// ===== USERS =====
export async function registerUser(userId, data) {
  await api('PUT', `users/${userId}`, { name: data.name, avatar: data.avatar || null, callsign: data.callsign || '', lastSeen: Date.now() });
}
export async function updateUser(userId, patch) { await api('PATCH', `users/${userId}`, patch); }
export async function getUser(userId) { return await api('GET', `users/${userId}`); }
export function onUser(userId, cb) {
  let stopped = false;
  const poll = async () => {
    if (stopped) return;
    try { const v = await api('GET', `users/${userId}`); if (!stopped) cb(v || null); } catch (e) {}
    setTimeout(poll, 3000);
  };
  poll();
  return () => { stopped = true; };
}

// ===== PRIVATE CHATS =====
const cid = (a, b) => [a, b].sort().join('_');
export async function sendPrivateMessage(a, b, msg) {
  const key = generatePushKey();
  await api('PUT', `privateChats/${cid(a, b)}/messages/${key}`, { ...msg, senderId: a, timestamp: Date.now() });
}
export function onPrivateMessages(a, b, cb) {
  let stopped = false;
  const poll = async () => {
    if (stopped) return;
    try {
      const v = await api('GET', `privateChats/${cid(a, b)}/messages`);
      const list = Object.entries(v || {}).map(([k, x]) => ({ id: k, ...x })).sort((x, y) => (x.timestamp || 0) - (y.timestamp || 0));
      if (!stopped) cb(list);
    } catch (e) {}
    setTimeout(poll, 1500);
  };
  poll();
  return () => { stopped = true; };
}

// ===== ROOMS =====
export async function createRoom(roomId, title, user) {
  const existing = await api('GET', `rooms/${roomId}`);
  if (existing) throw new Error('ROOM_EXISTS');
  await api('PUT', `rooms/${roomId}`, {
    title, hostId: user.id, createdAt: Date.now(),
    participants: { [user.id]: { peerId: user.id, name: user.name, callsign: user.callsign || '', isHost: true } },
  });
}
export async function joinRoom(roomId, user) {
  const room = await api('GET', `rooms/${roomId}`);
  if (!room) throw new Error('ROOM_NOT_FOUND');
  const parts = room.participants || {};
  if (Object.keys(parts).length >= 15) throw new Error('ROOM_FULL');
  parts[user.id] = { peerId: user.id, name: user.name, callsign: user.callsign || '', isHost: room.hostId === user.id };
  await api('PATCH', `rooms/${roomId}`, { participants: parts });
  return { roomName: room.title };
}
export async function leaveRoom(roomId, userId) {
  const room = await api('GET', `rooms/${roomId}`);
  if (!room) return;
  const parts = room.participants || {};
  delete parts[userId];
  if (Object.keys(parts).length === 0) { await api('DELETE', `rooms/${roomId}`); return; }
  await api('PATCH', `rooms/${roomId}`, { participants: parts });
}
export function onParticipants(roomId, cb) {
  let stopped = false;
  const poll = async () => {
    if (stopped) return;
    try {
      const v = await api('GET', `rooms/${roomId}/participants`);
      const list = Object.values(v || {}).map(p => ({ peerId: p.peerId, name: p.name, callsign: p.callsign || '', isHost: !!p.isHost }));
      if (!stopped) cb(list);
    } catch (e) {}
    setTimeout(poll, 2000);
  };
  poll();
  return () => { stopped = true; };
}
export async function sendRoomMessage(roomId, msg) {
  const key = generatePushKey();
  await api('PUT', `rooms/${roomId}/messages/${key}`, { ...msg, timestamp: Date.now() });
}
export function onRoomMessages(roomId, cb) {
  let stopped = false;
  const poll = async () => {
    if (stopped) return;
    try {
      const v = await api('GET', `rooms/${roomId}/messages`);
      const list = Object.entries(v || {}).map(([k, x]) => ({ id: k, ...x })).sort((x, y) => (x.timestamp || 0) - (y.timestamp || 0));
      if (!stopped) cb(list);
    } catch (e) {}
    setTimeout(poll, 1500);
  };
  poll();
  return () => { stopped = true; };
}

// ===== SIGNALS =====
export async function sendSignal(roomId, toUserId, payload) {
  const key = generatePushKey();
  await api('PUT', `rooms/${roomId}/signals/${toUserId}/${key}`, payload);
}
export function onSignal(roomId, myUserId, cb) {
  let stopped = false;
  const seen = new Set();
  const poll = async () => {
    if (stopped) return;
    try {
      const v = await api('GET', `rooms/${roomId}/signals/${myUserId}`);
      if (v) {
        const entries = Object.entries(v).sort((a, b) => a[0].localeCompare(b[0]));
        for (const [k, sig] of entries) {
          if (!seen.has(k)) { seen.add(k); cb(sig); api('DELETE', `rooms/${roomId}/signals/${myUserId}/${k}`).catch(() => {}); }
        }
      }
    } catch (e) {}
    setTimeout(poll, 700);
  };
  poll();
  return () => { stopped = true; };
}
export async function clearSignals(roomId, userId) { await api('DELETE', `rooms/${roomId}/signals/${userId}`); }
