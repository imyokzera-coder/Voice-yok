import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY_URL = '@vy_signal_url';
let signalBaseUrl = ''; // сюда можно подставить свой доступный без VPN HTTP/WS-узел

const rooms = new Map();
const users = new Map();
const queues = new Map();
const pms = new Map();

export async function loadSignalUrl() {
  try {
    const saved = await AsyncStorage.getItem(STORAGE_KEY_URL);
    if (saved) signalBaseUrl = saved.replace(/\/+$/, '');
  } catch (e) {}
  return signalBaseUrl;
}

export async function setSignalUrl(url) {
  signalBaseUrl = String(url || '').trim().replace(/\/+$/, '');
  try {
    if (signalBaseUrl) await AsyncStorage.setItem(STORAGE_KEY_URL, signalBaseUrl);
    else await AsyncStorage.removeItem(STORAGE_KEY_URL);
  } catch (e) {}
}

export function getSignalUrl() {
  return signalBaseUrl;
}

async function req(path, body) {
  if (!signalBaseUrl) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(`${signalBaseUrl}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP_${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function getRoom(roomId) {
  if (!rooms.has(roomId)) {
    rooms.set(roomId, { title: roomId, participants: new Map(), messages: [] });
  }
  return rooms.get(roomId);
}

export async function registerUser(userId, profile) {
  users.set(userId, { ...(users.get(userId) || {}), ...profile, lastSeen: Date.now() });
  try { await req('/user/register', { userId, profile }); } catch (e) {}
}

export async function updateUser(userId, patch) {
  users.set(userId, { ...(users.get(userId) || {}), ...patch, lastSeen: Date.now() });
  try { await req('/user/update', { userId, patch }); } catch (e) {}
}

export async function getUser(userId) {
  try {
    const d = await req(`/user/${encodeURIComponent(userId)}`);
    if (d?.user) return d.user;
  } catch (e) {}
  return users.get(userId) || null;
}

export function onUser(userId, cb) {
  let active = true;
  const tick = async () => {
    if (!active) return;
    const u = await getUser(userId);
    if (active && u) cb(u);
  };
  tick();
  const iv = setInterval(tick, 4000);
  return () => { active = false; clearInterval(iv); };
}

export async function createRoom(roomId, title, user) {
  const r = getRoom(roomId);
  r.title = title;
  r.participants.set(user.id, { ...user, peerId: user.id, joinedAt: Date.now() });
  try { await req('/room/create', { roomId, title, user }); } catch (e) {}
}

export async function joinRoom(roomId, user) {
  try {
    const d = await req('/room/join', { roomId, user });
    if (d?.roomName) return { roomName: d.roomName };
  } catch (e) {}
  const r = getRoom(roomId);
  r.participants.set(user.id, { ...user, peerId: user.id, joinedAt: Date.now() });
  return { roomName: r.title || roomId };
}

export async function leaveRoom(roomId, userId) {
  getRoom(roomId).participants.delete(userId);
  try { await req('/room/leave', { roomId, userId }); } catch (e) {}
}

export function onParticipants(roomId, cb) {
  let active = true;
  const tick = async () => {
    if (!active) return;
    try {
      const d = await req(`/room/${encodeURIComponent(roomId)}/state`);
      if (active && Array.isArray(d?.participants)) { cb(d.participants); return; }
    } catch (e) {}
    if (active) cb(Array.from(getRoom(roomId).participants.values()));
  };
  tick();
  const iv = setInterval(tick, 2500);
  return () => { active = false; clearInterval(iv); };
}

export async function sendRoomMessage(roomId, msg) {
  const item = { id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, timestamp: Date.now(), ...msg };
  getRoom(roomId).messages.push(item);
  try { await req('/room/msg', { roomId, msg: item }); } catch (e) {}
}

export function onRoomMessages(roomId, cb) {
  let active = true;
  const tick = async () => {
    if (!active) return;
    try {
      const d = await req(`/room/${encodeURIComponent(roomId)}/state`);
      if (active && Array.isArray(d?.messages)) { cb(d.messages); return; }
    } catch (e) {}
    if (active) cb(getRoom(roomId).messages);
  };
  tick();
  const iv = setInterval(tick, 2500);
  return () => { active = false; clearInterval(iv); };
}

export async function sendSignal(roomId, fromId, payload) {
  const key = `${roomId}:${fromId}`;
  const list = queues.get(key) || [];
  list.push({ ...payload, from: fromId, ts: Date.now() });
  queues.set(key, list);
  try { await req('/signal/send', { roomId, fromId, payload }); } catch (e) {}
}

export function onSignal(roomId, myUserId, cb) {
  let active = true;
  const seen = new Set();
  const tick = async () => {
    if (!active) return;
    try {
      const d = await req(`/signal/poll?roomId=${encodeURIComponent(roomId)}&forId=${encodeURIComponent(myUserId)}`);
      for (const s of (d?.signals || [])) {
        const sigKey = s.id || `${s.from}_${s.ts}_${s.type || 'cand'}`;
        if (!seen.has(sigKey)) { seen.add(sigKey); cb(s); }
      }
    } catch (e) {}
  };
  const iv = setInterval(tick, 1500);
  return () => { active = false; clearInterval(iv); };
}

export async function clearSignals(roomId, userId) {
  queues.delete(`${roomId}:${userId}`);
  try { await req('/signal/clear', { roomId, userId }); } catch (e) {}
}

export async function sendPrivateMessage(fromId, toId, msg) {
  const key = [fromId, toId].sort().join(':');
  const item = { id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, senderId: fromId, timestamp: Date.now(), ...msg };
  const list = pms.get(key) || [];
  list.push(item);
  pms.set(key, list);
  try { await req('/pm/send', { fromId, toId, msg: item }); } catch (e) {}
}

export function onPrivateMessages(myId, peerId, cb) {
  let active = true;
  const key = [myId, peerId].sort().join(':');
  const tick = async () => {
    if (!active) return;
    try {
      const d = await req(`/pm/list?a=${encodeURIComponent(myId)}&b=${encodeURIComponent(peerId)}`);
      if (active && Array.isArray(d?.messages)) { cb(d.messages); return; }
    } catch (e) {}
    if (active) cb(pms.get(key) || []);
  };
  tick();
  const iv = setInterval(tick, 2500);
  return () => { active = false; clearInterval(iv); };
}
