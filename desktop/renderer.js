// ===== STATE =====
const state = {
  tab: 'home',
  name: 'Yokzera',
  userCode: '',
  myLocalIp: '',
  contacts: [],
  searchId: '',
  lobbies: [],
  roomCode: '',
  roomName: '',
  isInRoom: false,
  isHost: false,
  roomParticipants: [],
  roomChatMessages: [],
  roomChatInput: '',
  speakingParticipants: [],
  myMicOn: true,
  toast: null,
  showCreateModal: false,
  showJoinModal: false,
  showNameModal: false,
  newRoomName: '',
  joinRoomCode: '',
  newNameInput: '',
  language: 'ru',
};

const LANG = {
  ru: {
    home: 'Home', chat: 'Chat', profile: 'Profile',
    friends: 'Друзья', rooms: 'Комнаты', create: 'Создать', noRooms: 'Нет комнат',
    addFriend: 'Добавь друга', joinRoom: 'Войти в комнату', roomCode: 'Код комнаты',
    participants: 'Участники', copyId: 'Копировать ID', copied: 'Скопировано',
    chatRoom: 'Чат комнаты', typeMsg: 'Введите сообщение...',
    leaveRoom: 'Покинуть', host: 'ХОСТ', you: 'ВЫ',
    speaking: 'говорит...', roomCreated: 'Комната создана',
    joinedRoom: 'Вы вошли в комнату', someoneJoined: 'присоединился',
    enterId: 'Введите ID', roomName: 'Название комнаты',
    changeNick: 'Сменить ник', newNick: 'Новый ник', save: 'Сохранить', cancel: 'Отмена',
    callsign: 'Позывной', settings: 'Настройки', micTest: 'ПРОВЕРКА МИКРОФОНА',
    micTestDesc: 'Нажмите — запишется 3 секунды', recording: 'Запись',
    language: 'ЯЗЫК', connectionType: 'ТИП ПОДКЛЮЧЕНИЯ',
    p2p: 'Прямое подключение', relay: 'Через сервер',
    noMessages: 'Нет сообщений', addFriendDesc: 'Добавьте друга по ID',
    search: 'Поиск по ID...',
  },
  en: {
    home: 'Home', chat: 'Chat', profile: 'Profile',
    friends: 'Friends', rooms: 'Rooms', create: 'Create', noRooms: 'No rooms',
    addFriend: 'Add friend', joinRoom: 'Join room', roomCode: 'Room code',
    participants: 'Participants', copyId: 'Copy ID', copied: 'Copied',
    chatRoom: 'Room chat', typeMsg: 'Type message...',
    leaveRoom: 'Leave', host: 'HOST', you: 'YOU',
    speaking: 'speaking...', roomCreated: 'Room created',
    joinedRoom: 'You joined', someoneJoined: 'joined',
    enterId: 'Enter ID', roomName: 'Room name',
    changeNick: 'Change nick', newNick: 'New nick', save: 'Save', cancel: 'Cancel',
    callsign: 'Callsign', settings: 'Settings', micTest: 'MIC TEST',
    micTestDesc: 'Tap — 3 seconds recording', recording: 'Recording',
    language: 'LANGUAGE', connectionType: 'CONNECTION TYPE',
    p2p: 'Direct', relay: 'Via server',
    noMessages: 'No messages', addFriendDesc: 'Add a friend by ID',
    search: 'Search by ID...',
  },
};

const t = () => LANG[state.language];

// ===== PEERJS =====
let peer = null;
let connections = {};
let calls = {};
let localStream = null;

// ===== UTILS =====
const generateCallsign = () => {
  const a = Math.floor(Math.random() * 90) + 10;
  const b = Math.floor(Math.random() * 90) + 10;
  const c = Math.floor(Math.random() * 9) + 1;
  return `10.${a}.${b}.${c}`;
};

const generateRoomId = () => 'vy-' + Math.random().toString(36).substring(2, 8).toUpperCase();

const showToast = (message, type = 'success') => {
  state.toast = { message, type };
  render();
  setTimeout(() => { state.toast = null; render(); }, 2500);
};

const copyToClipboard = (text) => {
  navigator.clipboard.writeText(text).then(() => {
    showToast(t().copied + ': ' + text);
  });
};

const saveState = () => {
  try {
    localStorage.setItem('vy_state', JSON.stringify({
      name: state.name, userCode: state.userCode, myLocalIp: state.myLocalIp,
      contacts: state.contacts, lobbies: state.lobbies, language: state.language,
    }));
  } catch (e) {}
};

const loadState = () => {
  try {
    const saved = localStorage.getItem('vy_state');
    if (saved) {
      const data = JSON.parse(saved);
      Object.assign(state, data);
    }
    if (!state.userCode) {
      state.userCode = 'YOK' + Math.random().toString(36).substring(2, 7).toUpperCase();
    }
    if (!state.myLocalIp) {
      state.myLocalIp = generateCallsign();
    }
  } catch (e) {}
};

// ===== ROOM FUNCTIONS =====
const cleanupRoom = () => {
  Object.values(connections).forEach(conn => { try { conn.close(); } catch (e) {} });
  Object.values(calls).forEach(call => { try { call.close(); } catch (e) {} });
  connections = {};
  calls = {};
  if (localStream) {
    localStream.getTracks().forEach(t => t.stop());
    localStream = null;
  }
  if (peer) { try { peer.destroy(); } catch (e) {} peer = null; }
  state.roomParticipants = [];
  state.roomChatMessages = [];
  state.speakingParticipants = [];
  state.isInRoom = false;
  state.isHost = false;
  state.roomCode = '';
  state.roomName = '';
};

const broadcastToRoom = (data, excludePeerId = null) => {
  Object.entries(connections).forEach(([peerId, conn]) => {
    if (peerId !== excludePeerId && conn.open) {
      try { conn.send(data); } catch (e) {}
    }
  });
};

const handleRoomMessage = (data, fromPeerId) => {
  switch (data.type) {
    case 'participants':
      state.roomParticipants = data.participants;
      state.roomName = data.roomName || state.roomName;
      break;
    case 'participant_joined':
      state.roomParticipants.push({ peerId: data.peerId, name: data.name, isHost: false, isSpeaking: false });
      showToast(`${data.name} ${t().someoneJoined}`);
      break;
    case 'participant_left':
      state.roomParticipants = state.roomParticipants.filter(p => p.peerId !== data.peerId);
      state.speakingParticipants = state.speakingParticipants.filter(p => p !== data.peerId);
      delete connections[data.peerId];
      delete calls[data.peerId];
      break;
    case 'chat_message':
      state.roomChatMessages.push({
        id: Date.now().toString() + Math.random(),
        peerId: data.peerId, name: data.name, text: data.text,
        time: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
      });
      break;
  }
  render();
  scrollToBottom();
};

const createRoom = () => {
  const title = state.newRoomName.trim();
  if (!title) { alert(t().enterId); return; }
  const roomId = generateRoomId();
  const peerId = `vyroom-${roomId}`;
  peer = new Peer(peerId);
  peer.on('open', (id) => {
    state.isHost = true;
    state.isInRoom = true;
    state.roomCode = roomId;
    state.roomName = title;
    state.roomParticipants = [{ peerId: id, name: state.name, isHost: true, isSpeaking: false }];
    state.showCreateModal = false;
    state.newRoomName = '';
    showToast(`${t().roomCreated}: ${roomId}`);
    render();
  });
  peer.on('connection', (conn) => {
    conn.on('open', () => {
      connections[conn.peer] = conn;
      conn.on('data', (data) => handleRoomMessage(data, conn.peer));
      conn.on('close', () => {
        state.roomParticipants = state.roomParticipants.filter(p => p.peerId !== conn.peer);
        delete connections[conn.peer];
        render();
      });
      const currentParticipants = Object.keys(connections).map(p => ({
        peerId: p, name: connections[p].metadata?.name || 'User', isHost: false, isSpeaking: false,
      }));
      currentParticipants.unshift({ peerId: peer.id, name: state.name, isHost: true, isSpeaking: false });
      conn.send({ type: 'participants', participants: currentParticipants, roomName: state.roomName });
      broadcastToRoom({ type: 'participant_joined', peerId: conn.peer, name: conn.metadata?.name || 'User' }, conn.peer);
      if (localStream) {
        const call = peer.call(conn.peer, localStream);
        calls[conn.peer] = call;
      }
    });
  });
  peer.on('call', (call) => {
    call.answer(localStream);
    calls[call.peer] = call;
  });
  peer.on('error', (err) => {
    console.log('Peer error:', err);
    if (err.type === 'unavailable-id') alert('Room ID already exists');
  });
};

const joinRoom = () => {
  const code = state.joinRoomCode.trim().toUpperCase();
  if (!code) { alert(t().enterId); return; }
  const peerId = `vyroom-${code}`;
  peer = new Peer();
  peer.on('open', (id) => {
    const conn = peer.connect(peerId, { metadata: { name: state.name } });
    conn.on('open', () => {
      connections[peerId] = conn;
      state.isInRoom = true;
      state.isHost = false;
      state.roomCode = code;
      state.showJoinModal = false;
      state.joinRoomCode = '';
      showToast(`${t().joinedRoom}: ${code}`);
      navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => {
        localStream = stream;
        const call = peer.call(peerId, stream);
        calls[peerId] = call;
      }).catch(e => console.log('Mic error:', e));
      render();
    });
    conn.on('data', (data) => handleRoomMessage(data, peerId));
    conn.on('close', () => { cleanupRoom(); render(); });
  });
  peer.on('call', (call) => {
    if (localStream) call.answer(localStream);
    else {
      navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => {
        localStream = stream;
        call.answer(stream);
      }).catch(e => {});
    }
    calls[call.peer] = call;
  });
  peer.on('error', (err) => {
    console.log('Peer error:', err);
    if (err.type === 'peer-unavailable') alert('Room not found');
  });
};

const leaveRoom = () => {
  if (state.isHost) broadcastToRoom({ type: 'participant_left', peerId: peer?.id });
  else Object.values(connections).forEach(conn => { try { conn.send({ type: 'participant_left', peerId: peer?.id }); } catch (e) {} });
  cleanupRoom();
  state.tab = 'home';
  render();
};

const sendRoomChat = () => {
  if (!state.roomChatInput.trim()) return;
  const msgData = { type: 'chat_message', peerId: peer?.id, name: state.name, text: state.roomChatInput };
  broadcastToRoom(msgData);
  state.roomChatMessages.push({
    id: Date.now().toString(), peerId: peer?.id, name: state.name,
    text: state.roomChatInput, isMe: true,
    time: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
  });
  state.roomChatInput = '';
  render();
  scrollToBottom();
};

const toggleMic = () => {
  state.myMicOn = !state.myMicOn;
  if (localStream) localStream.getAudioTracks().forEach(t => { t.enabled = state.myMicOn; });
  render();
};

const scrollToBottom = () => {
  setTimeout(() => {
    const el = document.getElementById('chat-messages');
    if (el) el.scrollTop = el.scrollHeight;
  }, 100);
};

// ===== RENDER =====
const render = () => {
  const root = document.getElementById('root');
  const tr = t();
  let html = '<div class="container">';
  
  // Toast
  if (state.toast) {
    html += `<div class="toast toast-${state.toast.type}">${state.toast.message}</div>`;
  }
  
  // Top bar
  html += `
    <div class="topbar">
      <div class="logo">💀 voice yok</div>
      <div class="icon-btn" onclick="showSettings()">⚙️</div>
    </div>
  `;
  
  // Content
  html += '<div class="content">';
  
  if (state.tab === 'home') {
    html += renderHome(tr);
  } else if (state.tab === 'chat') {
    html += renderChat(tr);
  } else if (state.tab === 'profile') {
    html += renderProfile(tr);
  } else if (state.tab === 'room' && state.isInRoom) {
    html += renderRoom(tr);
  }
  
  html += '</div>';
  
  // Tab bar (не показываем в комнате)
  if (state.tab !== 'room' || !state.isInRoom) {
    html += `
      <div class="tabbar">
        <div class="tab ${state.tab === 'home' ? 'active' : ''}" onclick="setTab('home')">
          <div class="tab-icon">${state.tab === 'home' ? '🏠' : '🏠'}</div>
          <div>${tr.home}</div>
        </div>
        <div class="tab ${state.tab === 'chat' ? 'active' : ''}" onclick="setTab('chat')">
          <div class="tab-icon">${state.tab === 'chat' ? '💬' : '💬'}</div>
          <div>${tr.chat}</div>
        </div>
        <div class="tab ${state.tab === 'profile' ? 'active' : ''}" onclick="setTab('profile')">
          <div class="tab-icon">${state.tab === 'profile' ? '👤' : '👤'}</div>
          <div>${tr.profile}</div>
        </div>
      </div>
    `;
  }
  
  // Modals
  if (state.showCreateModal) {
    html += `
      <div class="modal-bg">
        <div class="modal-card">
          <div class="modal-title">${tr.roomName}</div>
          <input class="input" id="newRoomNameInput" value="${state.newRoomName}" placeholder="${tr.language === 'ru' ? 'Например: Deathmatch' : 'e.g. Deathmatch'}" autofocus>
          <div class="modal-buttons">
            <button class="modal-btn modal-btn-cancel" onclick="state.showCreateModal=false;render()">${tr.cancel}</button>
            <button class="modal-btn modal-btn-primary" onclick="createRoom()">${tr.create}</button>
          </div>
        </div>
      </div>
    `;
  }
  
  if (state.showJoinModal) {
    html += `
      <div class="modal-bg">
        <div class="modal-card">
          <div class="modal-title">${tr.joinRoom}</div>
          <input class="input" id="joinRoomCodeInput" value="${state.joinRoomCode}" placeholder="${tr.roomCode}" autofocus>
          <div class="modal-buttons">
            <button class="modal-btn modal-btn-cancel" onclick="state.showJoinModal=false;render()">${tr.cancel}</button>
            <button class="modal-btn modal-btn-green" onclick="joinRoom()">${tr.joinRoom}</button>
          </div>
        </div>
      </div>
    `;
  }
  
  if (state.showNameModal) {
    html += `
      <div class="modal-bg">
        <div class="modal-card">
          <div class="modal-title">${tr.changeNick}</div>
          <input class="input" id="newNameInput" value="${state.newNameInput}" placeholder="${tr.newNick}" autofocus>
          <div class="modal-buttons">
            <button class="modal-btn modal-btn-cancel" onclick="state.showNameModal=false;render()">${tr.cancel}</button>
            <button class="modal-btn modal-btn-primary" onclick="saveName()">${tr.save}</button>
          </div>
        </div>
      </div>
    `;
  }
  
  html += '</div>';
  root.innerHTML = html;
  
  // Focus inputs after render
  setTimeout(() => {
    const newRoomInput = document.getElementById('newRoomNameInput');
    if (newRoomInput) newRoomInput.focus();
    const joinInput = document.getElementById('joinRoomCodeInput');
    if (joinInput) joinInput.focus();
    const nameInput = document.getElementById('newNameInput');
    if (nameInput) nameInput.focus();
  }, 50);
};

const renderHome = (tr) => {
  let html = `<div class="section-title">${tr.friends}</div>`;
  html += '<div class="friends-row">';
  html += `
    <div class="friend-card">
      <div class="friend-avatar">👤</div>
      <div class="friend-name">${state.name}</div>
    </div>
    <button class="add-btn" onclick="setTab('chat')">
      <span>+</span>
      Add
    </button>
  `;
  html += '</div>';
  
  html += '<div class="section-header">';
  html += `<div class="section-title" style="margin:0">${tr.rooms}</div>`;
  html += '<div style="display:flex;gap:8px">';
  html += `<button class="create-btn btn-outline" onclick="state.showJoinModal=true;render()">🔗 ${tr.joinRoom}</button>`;
  html += `<button class="create-btn" onclick="state.showCreateModal=true;render()">+ ${tr.create}</button>`;
  html += '</div></div>';
  
  if (state.lobbies.length === 0) {
    html += `<div class="empty">${tr.noRooms}</div>`;
  } else {
    state.lobbies.forEach((l, idx) => {
      html += `
        <div class="lobby-card">
          <div class="lobby-icon">🎮</div>
          <div class="lobby-info">
            <div class="lobby-title">${l.title}</div>
            <div class="lobby-sub">${l.players}/${l.max} · ${l.ip}</div>
          </div>
          <button class="delete-btn" onclick="deleteLobby(${idx})">🗑</button>
        </div>
      `;
    });
  }
  
  return html;
};

const renderChat = (tr) => {
  let html = `
    <div class="search-row">
      <div class="search-box">
        <span>🔍</span>
        <input class="search-input" placeholder="${tr.search}" value="${state.searchId}" oninput="state.searchId=this.value">
      </div>
      <button class="add-friend-btn" onclick="addFriend()">✏️</button>
    </div>
  `;
  
  if (state.contacts.length === 0) {
    html += `<div class="empty">${tr.addFriendDesc}</div>`;
  } else {
    state.contacts.forEach(c => {
      html += `
        <div class="chat-item">
          <div class="chat-avatar">${c.name[0]}</div>
          <div style="flex:1">
            <div class="chat-name">${c.name}</div>
            <div class="chat-last">${c.lastMsg || ''}</div>
          </div>
        </div>
      `;
    });
  }
  
  return html;
};

const renderProfile = (tr) => {
  return `
    <div class="profile-center">
      <div class="profile-avatar">👤</div>
      <div class="profile-name" onclick="state.showNameModal=true;state.newNameInput=state.name;render()">
        ${state.name} ✏️
      </div>
      <div class="profile-id" onclick="copyToClipboard('${state.userCode}')">
        ID: ${state.userCode} 📋
      </div>
      <div class="profile-callsign" onclick="copyToClipboard('${state.myLocalIp}')">
        ${tr.callsign}: ${state.myLocalIp} 📋
      </div>
      <div class="card mt-24 w-full">
        <div class="settings-row" onclick="showSettings()">
          <div class="settings-text">${tr.settings}</div>
          <div>→</div>
        </div>
      </div>
    </div>
  `;
};

const renderRoom = (tr) => {
  let html = `
    <div class="room-header">
      <div style="flex:1">
        <div class="room-title">${state.roomName || 'Room'}</div>
        <div class="room-sub" onclick="copyToClipboard('${state.roomCode}')">ID: ${state.roomCode} 📋</div>
      </div>
      <div class="room-actions">
        <button class="mic-btn" onclick="toggleMic()">${state.myMicOn ? '🎤' : '🔇'}</button>
        <button class="leave-btn" onclick="leaveRoom()">${tr.leaveRoom}</button>
      </div>
    </div>
    <div class="participants-section">
      <div class="participants-header">
        <div class="section-title" style="margin:0">${tr.participants} (${state.roomParticipants.length}/15)</div>
        <button class="copy-id-btn" onclick="copyToClipboard('${state.roomCode}')">📋 ${tr.copyId}</button>
      </div>
      <div class="participants-list">
  `;
  
  state.roomParticipants.forEach(p => {
    const isSpeaking = state.speakingParticipants.includes(p.peerId);
    const isMe = p.peerId === peer?.id;
    html += `
      <div class="participant-chip ${isSpeaking ? 'speaking' : ''}">
        <div class="participant-avatar ${isSpeaking ? 'speaking' : ''}">
          ${p.name[0]?.toUpperCase() || '?'}
          ${isSpeaking ? '<div class="speaking-dot"></div>' : ''}
        </div>
        <div class="participant-name">${isMe ? `${p.name} (${tr.you})` : p.name}</div>
        ${p.isHost ? `<div class="host-badge">${tr.host}</div>` : ''}
      </div>
    `;
  });
  
  html += '</div></div>';
  
  html += '<div class="chat-section">';
  html += `<div class="chat-header-bar"><div class="section-title" style="margin:0">${tr.chatRoom}</div></div>`;
  html += '<div class="chat-messages" id="chat-messages">';
  
  if (state.roomChatMessages.length === 0) {
    html += `<div class="empty">${tr.noMessages}</div>`;
  } else {
    state.roomChatMessages.forEach(m => {
      html += `
        <div class="msg-bubble ${m.isMe ? 'msg-me' : 'msg-other'}">
          ${!m.isMe ? `<div class="msg-author">${m.name}</div>` : ''}
          <div class="msg-text">${m.text}</div>
          <div class="msg-time">${m.time}</div>
        </div>
      `;
    });
  }
  
  html += '</div>';
  html += `
    <div class="chat-input-bar">
      <input class="chat-input" id="roomChatInput" placeholder="${tr.typeMsg}" value="${state.roomChatInput}" oninput="state.roomChatInput=this.value" onkeypress="if(event.key==='Enter')sendRoomChat()">
      <button class="send-btn" onclick="sendRoomChat()">📤</button>
    </div>
  `;
  html += '</div>';
  
  return html;
};

// ===== ACTIONS =====
window.setTab = (tab) => { state.tab = tab; render(); };
window.showSettings = () => { alert('Settings: Language, Mic Test, Connection Type'); };
window.addFriend = () => {
  const id = state.searchId.trim().toUpperCase();
  if (!id) { alert(t().enterId); return; }
  if (id === state.userCode) { alert('Cannot add yourself'); return; }
  if (state.contacts.some(c => c.code === id)) { alert('Already added'); return; }
  state.contacts.unshift({ code: id, name: id, lastMsg: 'Added', time: 'now', online: true });
  state.searchId = '';
  saveState();
  render();
};
window.deleteLobby = (idx) => {
  if (confirm('Delete?')) {
    state.lobbies.splice(idx, 1);
    saveState();
    render();
  }
};
window.saveName = () => {
  const trimmed = state.newNameInput.trim();
  if (!trimmed) return;
  state.name = trimmed;
  state.showNameModal = false;
  saveState();
  render();
};

// ===== INIT =====
loadState();
render();
console.log('VoiceYok Desktop loaded!');
