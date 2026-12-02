import database from '@react-native-firebase/database';

const roomsRef = () => database().ref('rooms');

export async function createRoom(roomId, roomName, user) {
  const roomPath = roomsRef().child(roomId);
  const snapshot = await roomPath.once('value');
  if (snapshot.exists()) throw new Error('ROOM_EXISTS');

  await roomPath.set({
    name: roomName,
    hostId: user.id,
    createdAt: database.ServerValue.TIMESTAMP,
    maxPlayers: 15,
  });

  await roomPath.child('participants').child(user.id).set({
    name: user.name,
    callsign: user.callsign || '',
    isHost: true,
    joinedAt: database.ServerValue.TIMESTAMP,
  });

  return roomId;
}

export async function joinRoom(roomId, user) {
  const roomPath = roomsRef().child(roomId);
  const snapshot = await roomPath.once('value');
  if (!snapshot.exists()) throw new Error('ROOM_NOT_FOUND');

  const data = snapshot.val();
  const participants = data.participants || {};
  const count = Object.keys(participants).length;
  if (count >= (data.maxPlayers || 15)) throw new Error('ROOM_FULL');

  if (participants[user.id]) {
    return { roomId, roomName: data.name, hostId: data.hostId };
  }

  await roomPath.child('participants').child(user.id).set({
    name: user.name,
    callsign: user.callsign || '',
    isHost: false,
    joinedAt: database.ServerValue.TIMESTAMP,
  });

  return { roomId, roomName: data.name, hostId: data.hostId };
}

export async function leaveRoom(roomId, userId) {
  if (!roomId || !userId) return;
  const roomPath = roomsRef().child(roomId);
  await roomPath.child('participants').child(userId).remove();
  const snap = await roomPath.child('participants').once('value');
  if (!snap.exists() || Object.keys(snap.val() || {}).length === 0) {
    await roomPath.remove();
  }
}

export function onParticipants(roomId, callback) {
  const ref = roomsRef().child(roomId).child('participants');
  const handler = (snapshot) => {
    const val = snapshot.val() || {};
    const list = Object.entries(val).map(([id, p]) => ({
      peerId: id,
      name: p?.name || 'User',
      isHost: !!p?.isHost,
      callsign: p?.callsign || '',
    }));
    callback(list);
  };
  ref.on('value', handler);
  return () => ref.off('value', handler);
}

export async function sendRoomMessage(roomId, message) {
  const msgRef = roomsRef().child(roomId).child('messages').push();
  await msgRef.set({
    ...message,
    timestamp: database.ServerValue.TIMESTAMP,
  });
}

export function onRoomMessages(roomId, callback) {
  const ref = roomsRef()
    .child(roomId)
    .child('messages')
    .orderByChild('timestamp')
    .limitToLast(150);
  const handler = (snapshot) => {
    const val = snapshot.val() || {};
    const list = Object.entries(val)
      .map(([id, m]) => ({ id, ...m, timestamp: m.timestamp || Date.now() }))
      .sort((a, b) => a.timestamp - b.timestamp);
    callback(list);
  };
  ref.on('value', handler);
  return () => ref.off('value', handler);
}

export async function sendSignal(roomId, fromId, signal) {
  const signalRef = roomsRef()
    .child(roomId)
    .child('signals')
    .child(fromId)
    .push();
  await signalRef.set({
    ...signal,
    timestamp: database.ServerValue.TIMESTAMP,
  });
  return signalRef.key;
}

export function onSignal(roomId, myId, callback) {
  const ref = roomsRef().child(roomId).child('signals');
  const handler = (snapshot) => {
    const val = snapshot.val() || {};
    Object.entries(val).forEach(([fromId, signals]) => {
      if (fromId === myId) return;
      Object.entries(signals || {}).forEach(([key, s]) => {
        if (s) {
          callback({ fromId, ...s });
          // Удаляем сигнал после обработки, чтобы не обрабатывать повторно
          roomsRef().child(roomId).child('signals').child(fromId).child(key).remove();
        }
      });
    });
  };
  ref.on('value', handler);
  return () => ref.off('value', handler);
}

export async function clearSignals(roomId, userId) {
  if (!roomId || !userId) return;
  await roomsRef().child(roomId).child('signals').child(userId).remove();
}

export async function getRoomInfo(roomId) {
  const snap = await roomsRef().child(roomId).once('value');
  if (!snap.exists()) return null;
  return snap.val();
}
