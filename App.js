import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { StyleSheet, Text, View, TextInput, SafeAreaView, ScrollView, KeyboardAvoidingView, Platform, Clipboard, Alert, Animated, TouchableOpacity, Vibration, Image, Modal, Dimensions, Pressable, StatusBar, FlatList, PanResponder, Switch } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Audio } from 'expo-av';
import { RTCPeerConnection, mediaDevices, RTCIceCandidate, RTCSessionDescription } from 'react-native-webrtc';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { BlurView } from 'expo-blur';
import { WsSignal } from './src/signal/wsSignal';

const { width, height } = Dimensions.get('window');
const CLICK_SOUND = require('./assets/click.mp3');
const REQUEST_PREFIX = '__CHAT_REQUEST__:';

const LANG = {
  ru: { settings:'Настройки', design:'ОФОРМЛЕНИЕ', designDesc:'Настрой акцент под себя', hue:'Оттенок', sat:'Насыщенность', bright:'Яркость', reset:'Сбросить', glass:'МАТОВОЕ СТЕКЛО', glassDesc:'Размытие фона', glassBlur:'Сила размытия', glassBlurHint:'0 — выкл, 100 — макс', micTest:'ПРОВЕРКА МИКРОФОНА', micTestDesc:'Нажмите — запишется 3 секунды', recording:'Запись', language:'ЯЗЫК', connectionType:'ТИП ПОДКЛЮЧЕНИЯ', p2p:'Прямое подключение', relay:'Через сервер', friends:'Друзья', rooms:'Комнаты', create:'Создать', noRooms:'Нет комнат', addFriend:'Добавь друга по ID', home:'Home', chat:'Chat', profile:'Profile', call:'Звонок', exit:'Выйти', participants:'Участники', invite:'Пригласить', copyId:'Копировать ID', copied:'Скопировано', enterId:'Введите ID', alreadyAdded:'Уже добавлен', cannotAddSelf:'Нельзя добавить себя', roomName:'Название комнаты', changeNick:'Сменить ник', newNick:'Новый ник', callsign:'Позывной', connected:'Подключено', you:'ВЫ', peer:'Собеседник', connectedShort:'Подключён', waiting:'Ожидание...', cancel:'Отмена', save:'Сохранить', deleteQ:'Удалить?', deleteW:'Удалить', nameTaken:'Название занято', micErr:'Нет доступа к микрофону', galErr:'Нужен доступ к галерее', noContacts:'Нет друзей', search:'Поиск по ID...', writeMsg:'Сообщение...', voiceMsg:'Голосовое сообщение', noMessages:'Нет сообщений', roomFull:'Комната заполнена (15/15)', host:'ХОСТ', joinRoom:'Войти', roomCode:'Код комнаты', leaveRoom:'Выйти', typeMsg:'Введите сообщение...', roomChat:'Чат комнаты', close:'Закрыть', inviteSent:'Приглашение отправлено', createGroup:'Создать группу', groupName:'Название группы', was:'был(а) рядом в', online:'в сети', addContact:'Добавить в контакты', block:'Заблокировать', blocked:'Заблокирован', unblock:'Разблокировать', blockErr:'Пользователь заблокирован', startChat:'Начните переписку', now:'сейчас', deleteChat:'Удалить чат', deleteChatQ:'Удалить чат и контакт?', chatRequest:'запросил переписку', accept:'Принять', decline:'Отклонить', requestFrom:'хочет начать переписку', requestSent:'Запрос отправлен', requestDeclined:'Запрос отклонён', requestAccepted:'Запрос принят', micOn:'Мик вкл', micOff:'Мик выкл' },
  en: { settings:'Settings', design:'STYLE', designDesc:'Tune the accent', hue:'Hue', sat:'Saturation', bright:'Brightness', reset:'Reset', glass:'GLASS EFFECT', glassDesc:'Blur background', glassBlur:'Blur strength', glassBlurHint:'0 — off, 100 — max', micTest:'MIC TEST', micTestDesc:'Tap — 3s recording', recording:'Recording', language:'LANGUAGE', connectionType:'CONNECTION TYPE', p2p:'Direct', relay:'Via server', friends:'Friends', rooms:'Rooms', create:'Create', noRooms:'No rooms', addFriend:'Add friend by ID', home:'Home', chat:'Chat', profile:'Profile', call:'Call', exit:'Exit', participants:'Participants', invite:'Invite', copyId:'Copy ID', copied:'Copied', enterId:'Enter ID', alreadyAdded:'Already added', cannotAddSelf:'Cannot add yourself', roomName:'Room name', changeNick:'Change nick', newNick:'New nick', callsign:'Callsign', connected:'Connected', you:'YOU', peer:'Peer', connectedShort:'Connected', waiting:'Waiting...', cancel:'Cancel', save:'Save', deleteQ:'Delete?', deleteW:'Delete', nameTaken:'Name taken', micErr:'No mic', galErr:'Need gallery', noContacts:'No friends', search:'Search by ID...', writeMsg:'Message...', voiceMsg:'Voice message', noMessages:'No messages', roomFull:'Room full (15/15)', host:'HOST', joinRoom:'Join', roomCode:'Room code', leaveRoom:'Leave', typeMsg:'Type...', roomChat:'Room chat', close:'Close', inviteSent:'Invite sent', createGroup:'Create group', groupName:'Group name', was:'was around at', online:'online', addContact:'Add to contacts', block:'Block', blocked:'Blocked', unblock:'Unblock', blockErr:'User blocked', startChat:'Start chat', now:'now', deleteChat:'Delete chat', deleteChatQ:'Delete chat and contact?', chatRequest:'requested chat', accept:'Accept', decline:'Decline', requestFrom:'wants to chat', requestSent:'Request sent', requestDeclined:'Request declined', requestAccepted:'Request accepted', micOn:'Mic on', micOff:'Mic off' }
};

const DEFAULT_THEME = { h: 215, s: 0.72, l: 0.62, glass: true, blur: 50 };
function hslToRgba(h, s, l, a) { h /= 360; const q = l < 0.5 ? l * (1 + s) : l + s - l * s; const p = 2 * l - q; const f = (t) => { if (t < 0) t += 1; if (t > 1) t -= 1; if (t < 1 / 6) return p + (q - p) * 6 * t; if (t < 1 / 2) return q; if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6; return p; }; const r = Math.round(f(h + 1 / 3) * 255), g = Math.round(f(h) * 255), b = Math.round(f(h - 1 / 3) * 255); return `rgba(${r},${g},${b},${a})`; }
function themeToColors(th) { const h = th.h, s = th.s, l = th.l; return { bg: '#0b0b0f', card: 'rgba(255,255,255,0.05)', card2: 'rgba(255,255,255,0.09)', border: 'rgba(255,255,255,0.12)', glassHi: 'rgba(255,255,255,0.22)', primary: hslToRgba(h, s, l, 1), primarySoft: hslToRgba(h, s, l, 0.20), primaryLine: hslToRgba(h, s, l, 0.45), green: '#2fbf71', greenSoft: 'rgba(47,191,113,0.20)', red: '#e5484d', redSoft: 'rgba(229,72,77,0.20)', text: '#e9ecef', muted: '#8b929e', pill: 'rgba(255,255,255,0.10)', bubbleMe: hslToRgba(h, s, l, 0.28), bubbleOther: 'rgba(255,255,255,0.06)' }; }

const genCallsign = () => `10.${Math.floor(Math.random()*90)+10}.${Math.floor(Math.random()*90)+10}.${Math.floor(Math.random()*9)+1}`;
const genUserId = () => { const c='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s=''; for(let i=0;i<8;i++)s+=c[Math.floor(Math.random()*c.length)]; return s; };
const genRoomId = () => Math.random().toString(36).substring(2,8).toUpperCase();
const fmtTime = (s) => `${Math.floor(s/60).toString().padStart(2,'0')}:${(s%60).toString().padStart(2,'0')}`;
const fmtLastSeen = (ts) => { if(!ts) return ''; const d=new Date(ts); const diff=Date.now()-ts; if(diff<60000) return 'online'; return `${d.getHours().toString().padStart(2,'0')}:${d.getMinutes().toString().padStart(2,'0')}`; };

const DEFAULT_ICE_SERVERS = [
  { urls: 'stun:stun.yandex.ru:3478' },
  { urls: 'stun:stun.mail.ru:3478' },
  { urls: 'stun:stun.vk.com:3478' },
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turn:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turn:openrelay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' }
];

function useAudioPlayer() { const s = useRef(null); const v = useRef(1); return useMemo(() => ({ async replace(src){ if(s.current){try{await s.current.unloadAsync();}catch(e){}} const {sound}=await Audio.Sound.createAsync(src,{shouldPlay:false,volume:v.current}); s.current=sound; }, play(){if(s.current)s.current.playAsync();}, pause(){if(s.current)s.current.pauseAsync();}, seekTo(p){if(s.current)s.current.setPositionAsync(p);}, get volume(){return v.current;}, set volume(x){v.current=x;if(s.current)s.current.setVolumeAsync(x);} }), []); }
function useAudioRecorder(opts) { const r = useRef(null); const u = useRef(null); return useMemo(() => ({ get uri(){return u.current;}, async prepareToRecordAsync(){ if(r.current){try{await r.current.stopAndUnloadAsync();}catch(e){}} const x=new Audio.Recording(); await x.prepareToRecordAsync(opts); r.current=x; }, record(){if(r.current)r.current.startRecordingAsync();}, async stop(){ if(r.current){ await r.current.stopAndUnloadAsync(); u.current=r.current.getURI(); r.current=null; } } }), []); }

const GLASS_BASE = { borderRadius: 999, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)', backgroundColor: 'rgba(20,20,26,0.92)', alignItems: 'center', justifyContent: 'center', flexDirection: 'row' };
const CARD_BASE = { ...GLASS_BASE, borderRadius: 18 };

const GlassCard = ({ style, children, intensity = 40, glass = true }) => (
  <View style={[CARD_BASE, style]}>
    {glass && <BlurView intensity={intensity} tint="dark" style={StyleSheet.absoluteFill} />}
    <View style={{ position: 'relative', zIndex: 1, flex: 1, width: '100%' }}>{children}</View>
  </View>
);

const GlassButton = ({ onPress, style, children, activeScale = 0.94, intensity = 50, glass = true, icon = false }) => {
  const scale = useRef(new Animated.Value(1)).current;
  return (
    <Animated.View style={{ transform: [{ scale }], flexShrink: 0 }}>
      <Pressable
        onPressIn={() => { Vibration.vibrate(8); Animated.spring(scale, { toValue: activeScale, useNativeDriver: true, speed: 50, bounciness: 0 }).start(); }}
        onPressOut={() => Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 20, bounciness: 8 }).start()}
        onPress={onPress}
      >
        <View style={[GLASS_BASE, { minHeight: 38, paddingHorizontal: icon ? 0 : 12 }, style]}>
          {glass && <BlurView intensity={intensity} tint="dark" style={StyleSheet.absoluteFill} />}
          <View style={{ position: 'relative', zIndex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: '100%', paddingHorizontal: icon ? 0 : 2 }}>{children}</View>
        </View>
      </Pressable>
    </Animated.View>
  );
};

const Slider = ({ value, onChange, min=0, max=1, step=0, label, color, textColor, trackColor }) => {
  const trackRef = useRef(null);
  const trackPos = useRef({ x: 0, width: width - 80 });
  const pct = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const setFromPageX = (pageX) => { let local = pageX - trackPos.current.x; local = Math.max(0, Math.min(trackPos.current.width, local)); let p = local / trackPos.current.width; let v = min + p * (max - min); if (step) v = Math.round(v / step) * step; onChange(v); };
  const pan = useMemo(() => PanResponder.create({ onStartShouldSetPanResponder: () => true, onMoveShouldSetPanResponder: () => true, onPanResponderGrant: (e) => setFromPageX(e.nativeEvent.pageX), onPanResponderMove: (e) => setFromPageX(e.nativeEvent.pageX) }), [min, max, step]);
  return (
    <View style={{ marginVertical: 12 }}>
      <Text style={{ color: textColor, fontSize: 12, fontWeight: '600', marginBottom: 8 }}>{label}</Text>
      <View ref={trackRef} onLayout={(e) => { trackRef.current?.measureInWindow((x, y, ww) => { trackPos.current = { x, width: ww }; }); }} style={{ height: 34, justifyContent: 'center' }} {...pan.panHandlers}>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: trackColor }}><View style={{ height: 6, borderRadius: 3, backgroundColor: color, width: `${pct * 100}%` }} /></View>
        <View style={{ position: 'absolute', left: `${pct * 100}%`, width: 22, height: 22, borderRadius: 11, backgroundColor: color, marginLeft: -11, borderWidth: 2, borderColor: 'rgba(255,255,255,0.85)' }} />
      </View>
    </View>
  );
};

// ===== ЛОКАЛЬНАЯ ШИНА =====
const genId = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
const localBus = {
  users: new Map(),
  listeners: new Map(),
  on(ev, fn) { if (!this.listeners.has(ev)) this.listeners.set(ev, new Set()); this.listeners.get(ev).add(fn); return () => this.listeners.get(ev).delete(fn); },
  emit(ev, payload) { (this.listeners.get(ev) || []).forEach(fn => fn(payload)); },
};
const registerUser = (code, data) => { localBus.users.set(code, { ...(localBus.users.get(code) || {}), ...data }); localBus.emit('user:' + code, localBus.users.get(code)); };
const updateUser = (code, data) => registerUser(code, data);
const getUser = async (code) => localBus.users.get(code) || null;
const onUser = (code, cb) => { cb(localBus.users.get(code)); return localBus.on('user:' + code, cb); };

// ===== WS SIGNALING (свой Cloudflare Worker) =====
let currentTracker = null;
let presenceInterval = null;
let currentRoomMeta = null;

const sendPresence = (roomId, me) => {
  if (currentTracker) {
    try {
      currentTracker.sendSignal({
        type: 'presence',
        from: me.peerId,
        signal: { type: 'presence', ...me },
      });
    } catch (e) {}
  }
};

const fbCreateRoom = async (roomId, title, user) => {
  if (currentTracker) { try { currentTracker.close(); } catch (e) {} currentTracker = null; }
  const me = { peerId: user.id, name: user.name, callsign: user.callsign, avatar: user.avatar };
  currentRoomMeta = { roomId, me };
  currentTracker = new WsSignal(roomId, user.id, me);

  currentTracker.on('status', (st) => {
    localBus.emit('wsStatus:' + roomId, st);
  });

  currentTracker.on('peer-join', (ev) => {
    if (ev.meta && ev.peerId) {
      localBus.emit('participants:' + roomId, { peerId: ev.peerId, ...ev.meta });
    }
    sendPresence(roomId, me);
  });

  currentTracker.on('peer-leave', (ev) => {
    if (ev.peerId) localBus.emit('participantLeave:' + roomId, ev.peerId);
  });

  currentTracker.on('peers', (list) => {
    (list || []).forEach((p) => {
      if (p && p.peerId) localBus.emit('participants:' + roomId, p);
    });
  });

  currentTracker.on('signal', (sig) => {
    if (sig && sig.signal && sig.signal.type === 'presence') {
      localBus.emit('participants:' + roomId, { ...sig.signal, peerId: sig.from || sig.signal.peerId });
    } else {
      localBus.emit('signal:' + roomId, { ...sig, from: sig.from || user.id });
    }
  });

  currentTracker.on('message', (msg) => localBus.emit('message:' + roomId, msg));

  await currentTracker.start();
  registerUser(user.id, user);
  localBus.emit('participants:' + roomId, me);
  sendPresence(roomId, me);
  if (presenceInterval) clearInterval(presenceInterval);
  presenceInterval = setInterval(() => sendPresence(roomId, me), 5000);
};

const fbJoinRoom = async (roomId, user) => {
  await fbCreateRoom(roomId, roomId, user);
  return { roomName: roomId };
};

const fbLeaveRoom = async () => {
  if (presenceInterval) { clearInterval(presenceInterval); presenceInterval = null; }
  if (currentTracker) { currentTracker.close(); currentTracker = null; }
  currentRoomMeta = null;
};

const onParticipants = (roomId, cb) => {
  const seen = new Map();
  const unsub1 = localBus.on('participants:' + roomId, (p) => {
    if (!p || !p.peerId) return;
    seen.set(p.peerId, { peerId: p.peerId, name: p.name || 'Peer', callsign: p.callsign || '', avatar: p.avatar || null });
    cb(Array.from(seen.values()));
  });
  const unsub2 = localBus.on('participantLeave:' + roomId, (peerId) => {
    seen.delete(peerId);
    cb(Array.from(seen.values()));
  });
  return () => { unsub1(); unsub2(); };
};

const sendRoomMessage = async (roomId, payload) => {
  const full = { id: payload.id || genId(), ...payload };
  if (currentTracker) { try { currentTracker.sendMessage(full); } catch (e) {} }
  localBus.emit('message:' + roomId, full);
};
const onRoomMessages = (roomId, cb) => localBus.on('message:' + roomId, cb);
const sendSignal = (roomId, from, payload) => {
  if (currentTracker) { try { currentTracker.sendSignal({ ...payload, from }); } catch (e) {} }
};
const onSignal = (roomId, userId, cb) => localBus.on('signal:' + roomId, cb);
const clearSignals = async () => {};

const sendPrivateMessage = async (from, to, payload) => {
  const key = [from, to].sort().join(':');
  const msg = { ...payload, senderId: from, targetId: to, id: genId(), timestamp: Date.now() };
  if (currentTracker) { try { currentTracker.sendMessage({ type: 'private', ...msg }); } catch (e) {} }
  localBus.emit('private:' + key, msg);
};
const onPrivateMessages = (a, b, cb) => {
  const key = [a, b].sort().join(':');
  return localBus.on('private:' + key, cb);
};

export default function App() {
  const [theme, setTheme] = useState(DEFAULT_THEME);
  const [screen, setScreen] = useState('main');
  const [tab, setTab] = useState('home');
  const [name, setName] = useState('');
  const [userCode, setUserCode] = useState('');
  const [avatar, setAvatar] = useState(null);
  const [myLocalIp, setMyLocalIp] = useState('');
  const [contacts, setContacts] = useState([]);
  const [blocked, setBlocked] = useState([]);
  const [activeChat, setActiveChat] = useState(null);
  const [peerUser, setPeerUser] = useState(null);
  const [privateMessages, setPrivateMessages] = useState({});
  const [msg, setMsg] = useState('');
  const [lobbies, setLobbies] = useState([]);
  const [roomCode, setRoomCode] = useState('');
  const [roomName, setRoomName] = useState('');
  const [wsStatus, setWsStatus] = useState('idle');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [joinRoomCode, setJoinRoomCode] = useState('');
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showChatMenu, setShowChatMenu] = useState(false);
  const [showPersonalModal, setShowPersonalModal] = useState(false);
  const [personalId, setPersonalId] = useState('');
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [showNameModal, setShowNameModal] = useState(false);
  const [newNameInput, setNewNameInput] = useState('');
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showChatOptions, setShowChatOptions] = useState(false);
  const [searchId, setSearchId] = useState('');
  const [isInCall, setIsInCall] = useState(false);
  const [callMinimized, setCallMinimized] = useState(false);
  const [callPillHidden, setCallPillHidden] = useState(false);
  const [callPillPos, setCallPillPos] = useState({ x: 20, y: 100 });
  const [roomMinimized, setRoomMinimized] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const [myMicOn, setMyMicOn] = useState(true);
  const [connectionToast, setConnectionToast] = useState(null);
  const [chatVoiceRecording, setChatVoiceRecording] = useState(false);
  const [chatVoiceDuration, setChatVoiceDuration] = useState(0);
  const [language, setLanguage] = useState('ru');
  const [connectionType, setConnectionType] = useState('p2p');
  const [testRecording, setTestRecording] = useState(false);
  const [testDuration, setTestDuration] = useState(0);
  const [isInRoom, setIsInRoom] = useState(false);
  const [roomParticipants, setRoomParticipants] = useState([]);
  const [roomChatMessages, setRoomChatMessages] = useState([]);
  const [roomChatInput, setRoomChatInput] = useState('');
  const [showRoomScroll, setShowRoomScroll] = useState(false);
  const [showPrivScroll, setShowPrivScroll] = useState(false);
  const [pendingRequest, setPendingRequest] = useState(null);
  const [participantsExpanded, setParticipantsExpanded] = useState(true);
  const [remoteMicStates, setRemoteMicStates] = useState({});

  const colors = useMemo(() => themeToColors(theme), [theme]);
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const t = LANG[language];
  const peerConnection = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const chatFlatListRef = useRef(null);
  const roomChatFlatListRef = useRef(null);
  const unsubParticipants = useRef(null);
  const unsubMessages = useRef(null);
  const unsubSignal = useRef(null);
  const unsubStatus = useRef(null);
  const unsubPeer = useRef(null);
  const unsubPriv = useRef(null);
  const clickPlayer = useAudioPlayer();
  const clickReady = useRef(false);
  const clickBusy = useRef(false);
  const lastClickAt = useRef(0);
  const chatVoiceRecorder = useAudioRecorder(Audio.RecordingOptionsPresets.HIGH_QUALITY);
  const chatVoiceTimer = useRef(null);
  const player = useAudioPlayer();
  const testRecorder = useAudioRecorder(Audio.RecordingOptionsPresets.HIGH_QUALITY);
  const testPlayer = useAudioPlayer();
  const testTimer = useRef(null);
  const callTimer = useRef(null);
  const isMounted = useRef(true);
  const isRecordingRef = useRef(false);
  const callPillDrag = useRef({ startX: 0, startY: 0, curX: 20, curY: 100 });
  const tabScales = useRef({ home: new Animated.Value(1), chat: new Animated.Value(1), profile: new Animated.Value(1) }).current;
  const tabOpacities = useRef({ home: new Animated.Value(1), chat: new Animated.Value(0.5), profile: new Animated.Value(0.5) }).current;

  const callPillPan = useMemo(() => PanResponder.create({ onStartShouldSetPanResponder: () => true, onMoveShouldSetPanResponder: () => true, onPanResponderGrant: (e) => { callPillDrag.current = { startX: e.nativeEvent.pageX, startY: e.nativeEvent.pageY, curX: callPillPos.x, curY: callPillPos.y }; }, onPanResponderMove: (e) => { const dx = e.nativeEvent.pageX - callPillDrag.current.startX; const dy = e.nativeEvent.pageY - callPillDrag.current.startY; setCallPillPos({ x: Math.max(0, Math.min(width - 190, callPillDrag.current.curX + dx)), y: Math.max(0, Math.min(height - 160, callPillDrag.current.curY + dy)) }); }, onPanResponderRelease: () => { try { AsyncStorage.setItem('@vy_call_pill_pos', JSON.stringify(callPillPos)); } catch(e){} } }), [callPillPos]);

  useEffect(() => { const keys = ['home', 'chat', 'profile']; keys.forEach(k => { Animated.spring(tabScales[k], { toValue: k === tab ? 1.1 : 1, useNativeDriver: true, stiffness: 300, damping: 18 }).start(); Animated.timing(tabOpacities[k], { toValue: k === tab ? 1 : 0.5, duration: 250, useNativeDriver: true }).start(); }); }, [tab]);
  useEffect(() => { isMounted.current = true; return () => { isMounted.current = false; }; }, []);
  useEffect(() => { let c = false; (async () => { try { await clickPlayer.replace(CLICK_SOUND); clickPlayer.volume = 0; clickPlayer.play(); setTimeout(() => { if (c) return; try { clickPlayer.pause(); clickPlayer.volume = 1; clickReady.current = true; } catch (e) { } }, 180); } catch (e) { } })(); return () => { c = true; }; }, []);
  useEffect(() => { if (isInCall) callTimer.current = setInterval(() => setCallDuration(p => p + 1), 1000); else { clearInterval(callTimer.current); setCallDuration(0); } return () => clearInterval(callTimer.current); }, [isInCall]);
  useEffect(() => { (async () => { try { let sc = await AsyncStorage.getItem('@vy_callsign'); if (!sc) { sc = genCallsign(); await AsyncStorage.setItem('@vy_callsign', sc); } setMyLocalIp(sc); let code = await AsyncStorage.getItem('@vy_code'); if (!code) { code = genUserId(); await AsyncStorage.setItem('@vy_code', code); } setUserCode(code); const sn = await AsyncStorage.getItem('@vy_name'); if (sn) setName(sn); else setShowOnboarding(true); const sa = await AsyncStorage.getItem('@vy_avatar'); if (sa) setAvatar(sa); const sc2 = await AsyncStorage.getItem('@vy_contacts'); if (sc2) setContacts(JSON.parse(sc2)); const sl = await AsyncStorage.getItem('@vy_lobbies'); if (sl) setLobbies(JSON.parse(sl)); const sg = await AsyncStorage.getItem('@vy_language'); if (sg) setLanguage(sg); const st = await AsyncStorage.getItem('@vy_connection_type'); if (st) setConnectionType(st); const sb = await AsyncStorage.getItem('@vy_blocked'); if (sb) setBlocked(JSON.parse(sb)); const cp = await AsyncStorage.getItem('@vy_call_pill_pos'); if (cp) setCallPillPos(JSON.parse(cp)); const th = await AsyncStorage.getItem('@vy_theme'); if (th) { const parsed = JSON.parse(th); setTheme({ ...DEFAULT_THEME, ...parsed }); } } catch (e) { } })(); }, []);
  useEffect(() => { try { AsyncStorage.setItem('@vy_theme', JSON.stringify(theme)); } catch (e) { } }, [theme]);
  useEffect(() => { if (!userCode || !name) return; registerUser(userCode, { name, avatar, callsign: myLocalIp }); const iv = setInterval(() => updateUser(userCode, { lastSeen: Date.now() }), 30000); return () => clearInterval(iv); }, [userCode, name, avatar, myLocalIp]);

  const playClick = useCallback(() => { if (!clickReady.current) return; const n = Date.now(); if (n - lastClickAt.current < 40 || clickBusy.current) return; lastClickAt.current = n; clickBusy.current = true; try { clickPlayer.seekTo(0); clickPlayer.play(); } catch (e) { } setTimeout(() => { clickBusy.current = false; }, 70); }, []);
  const showConnectionToast = (message, type = 'success') => { setConnectionToast({ message, type }); setTimeout(() => setConnectionToast(null), 2500); };
  const copyToClipboard = (text) => { playClick(); Clipboard.setString(text); showConnectionToast(t.copied + ': ' + text); };
  const savePrivateMessages = async (nm) => { setPrivateMessages(nm); try { await AsyncStorage.setItem('@vy_private_messages', JSON.stringify(nm)); } catch (e) { } };
  const safeScrollToEnd = (ref) => { try { if (ref && ref.current) ref.current.scrollToEnd({ animated: false }); } catch (e) { } };

  const cleanupRoomListeners = () => {
    if (unsubParticipants.current) { try { unsubParticipants.current(); } catch (e) { } unsubParticipants.current = null; }
    if (unsubMessages.current) { try { unsubMessages.current(); } catch (e) { } unsubMessages.current = null; }
    if (unsubSignal.current) { try { unsubSignal.current(); } catch (e) { } unsubSignal.current = null; }
    if (unsubStatus.current) { try { unsubStatus.current(); } catch (e) { } unsubStatus.current = null; }
  };

  const cleanupRoom = async () => {
    cleanupRoomListeners();
    if (roomCode && userCode) { try { await fbLeaveRoom(); await clearSignals(); } catch (e) { } }
    if (peerConnection.current) { try { peerConnection.current.close(); } catch (e) { } peerConnection.current = null; }
    if (localStreamRef.current) { try { localStreamRef.current.getTracks().forEach(x => x.stop()); } catch (e) { } localStreamRef.current = null; }
    if (remoteStreamRef.current) { try { remoteStreamRef.current.getTracks().forEach(x => x.stop()); } catch (e) { } remoteStreamRef.current = null; }
    setRoomParticipants([]); setRoomChatMessages([]); setIsInRoom(false); setIsInCall(false); setCallMinimized(false); setRoomCode(''); setRoomName(''); setRoomMinimized(false); setRemoteMicStates({}); setWsStatus('idle');
  };

  const startRoomListeners = async (roomId) => {
    cleanupRoomListeners();
    try {
      if (!peerConnection.current && localStreamRef.current) {
        peerConnection.current = new RTCPeerConnection({ iceServers: DEFAULT_ICE_SERVERS });
        localStreamRef.current.getTracks().forEach(x => peerConnection.current.addTrack(x, localStreamRef.current));
        peerConnection.current.onicecandidate = (ev) => { if (ev.candidate && roomId) sendSignal(roomId, userCode, { candidate: ev.candidate }); };
        peerConnection.current.ontrack = (ev) => { if (ev.streams && ev.streams[0]) remoteStreamRef.current = ev.streams[0]; };
      }
    } catch (e) { }

    unsubStatus.current = localBus.on('wsStatus:' + roomId, (st) => {
      if (!isMounted.current || !st) return;
      const label = st.code ? `${st.state}:${st.code}` : st.state;
      setWsStatus(label);
      if (st.state === 'timeout' || st.state === 'error') {
        showConnectionToast(`WS ${label}`, 'error');
      }
    });

    setRoomParticipants([{ peerId: userCode, name, callsign: myLocalIp, avatar }]);
    unsubParticipants.current = onParticipants(roomId, (l) => {
      const others = (l || []).filter(p => p.peerId !== userCode);
      setRoomParticipants([{ peerId: userCode, name, callsign: myLocalIp, avatar }, ...others]);
    });

    unsubMessages.current = onRoomMessages(roomId, (m) => {
      if (!m) return;
      const list = Array.isArray(m) ? m : [m];
      setRoomChatMessages((prev) => {
        const seen = new Set(prev.map(x => x.id));
        const next = [...prev];
        for (const item of list) {
          const id = item.id || `${item.peerId}-${item.timestamp}-${item.text}`;
          if (seen.has(id)) continue;
          seen.add(id);
          next.push({
            ...item,
            id,
            isMe: item.peerId === userCode,
            time: item.timestamp ? new Date(item.timestamp).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : ''
          });
        }
        return next;
      });
      setTimeout(() => safeScrollToEnd(roomChatFlatListRef), 100);
    });

    unsubSignal.current = onSignal(roomId, userCode, async (sig) => {
      try {
        if (sig.signal && sig.signal.type === 'presence') {
          const p = sig.signal;
          setRoomParticipants(prev => {
            const others = prev.filter(x => x.peerId !== p.peerId && x.peerId !== userCode);
            return [{ peerId: userCode, name, callsign: myLocalIp, avatar }, ...others, p];
          });
          return;
        }
        if (!peerConnection.current) return;
        if (sig.type === 'offer') {
          await peerConnection.current.setRemoteDescription(new RTCSessionDescription(sig.signal));
          const a = await peerConnection.current.createAnswer();
          await peerConnection.current.setLocalDescription(a);
          await sendSignal(roomId, userCode, { type: 'answer', signal: a });
        } else if (sig.type === 'answer') {
          await peerConnection.current.setRemoteDescription(new RTCSessionDescription(sig.signal));
        } else if (sig.candidate) {
          await peerConnection.current.addIceCandidate(new RTCIceCandidate(sig.candidate));
        } else if (sig.type === 'micState') {
          setRemoteMicStates(prev => ({ ...prev, [sig.from]: sig.micOn }));
        }
      } catch (e) { }
    });
  };

  const createRoom = async () => {
    const title = newRoomName.trim();
    if (!title) return Alert.alert(t.enterId);
    playClick();
    const roomId = genRoomId();
    const user = { id: userCode, name, callsign: myLocalIp, avatar };
    try {
      const stream = await mediaDevices.getUserMedia({ audio: true, video: false });
      localStreamRef.current = stream;
      await fbCreateRoom(roomId, title, user);
      const nl = { id: roomId, title, ip: myLocalIp, players: 1, max: 15 };
      const u = [nl, ...lobbies];
      setLobbies(u);
      await AsyncStorage.setItem('@vy_lobbies', JSON.stringify(u));
      setRoomCode(roomId);
      setRoomName(title);
      setIsInRoom(true);
      setShowCreateModal(false);
      setNewRoomName('');
      setScreen('room');
      await startRoomListeners(roomId);
    } catch (e) {
      if (e.message === 'ROOM_EXISTS') Alert.alert(t.nameTaken);
      else Alert.alert('Ошибка', e.message || 'Не удалось создать');
      if (localStreamRef.current) { localStreamRef.current.getTracks().forEach(x => x.stop()); localStreamRef.current = null; }
    }
  };

  const joinRoom = async () => {
    const code = joinRoomCode.trim().toUpperCase();
    if (!code) return Alert.alert(t.enterId);
    playClick();
    const user = { id: userCode, name, callsign: myLocalIp, avatar };
    try {
      const stream = await mediaDevices.getUserMedia({ audio: true, video: false });
      localStreamRef.current = stream;
      const info = await fbJoinRoom(code, user);
      setRoomCode(code);
      setRoomName(info.roomName || code);
      setIsInRoom(true);
      setShowJoinModal(false);
      setJoinRoomCode('');
      setScreen('room');
      await startRoomListeners(code);
      const nl = { id: code, title: info.roomName || code, ip: myLocalIp, players: 1, max: 15 };
      setLobbies(prev => { const u = [nl, ...prev.filter(l => l.id !== code)]; AsyncStorage.setItem('@vy_lobbies', JSON.stringify(u)); return u; });
    } catch (e) {
      if (e.message === 'ROOM_NOT_FOUND') Alert.alert('Комната не найдена');
      else if (e.message === 'ROOM_FULL') Alert.alert(t.roomFull);
      else Alert.alert('Ошибка', e.message || 'Не удалось войти');
      if (localStreamRef.current) { localStreamRef.current.getTracks().forEach(x => x.stop()); localStreamRef.current = null; }
    }
  };

  const leaveRoom = async () => {
    playClick();
    const rid = roomCode;
    if (!rid) { setScreen('main'); return; }
    const u = lobbies.filter(l => l.id !== rid);
    await cleanupRoom();
    setLobbies(u);
    await AsyncStorage.setItem('@vy_lobbies', JSON.stringify(u));
    setScreen('main');
  };

  const sendRoomChatMessage = async () => {
    if (!roomChatInput.trim() || !roomCode) return;
    playClick();
    const text = roomChatInput.trim();
    setRoomChatInput('');
    try {
      await sendRoomMessage(roomCode, { id: genId(), peerId: userCode, name, text, timestamp: Date.now() });
    } catch (e) { Alert.alert('Ошибка отправки'); }
  };

  const toggleRoomMic = () => {
    playClick();
    const n = !myMicOn;
    setMyMicOn(n);
    if (localStreamRef.current) { try { localStreamRef.current.getAudioTracks().forEach(x => { x.enabled = n; }); } catch (e) { } }
    if (roomCode) { try { sendSignal(roomCode, userCode, { type: 'micState', from: userCode, micOn: n }); } catch (e) { } }
  };

  const inviteFriend = (f) => { playClick(); setShowInviteModal(false); showConnectionToast(`${t.inviteSent}: ${f.name}`); };

  const testMic = async () => {
    playClick();
    if (testRecording) {
      clearInterval(testTimer.current);
      try { await testRecorder.stop(); } catch (e) { }
      setTestRecording(false);
      const d = testDuration;
      setTestDuration(0);
      if (d > 0 && testRecorder.uri) { try { await testPlayer.replace({ uri: testRecorder.uri }); await testPlayer.play(); } catch (e) { } }
    } else {
      const st = await Audio.requestPermissionsAsync();
      if (!st.granted) { Alert.alert(t.micErr); return; }
      await Audio.setAudioModeAsync({ playsInSilentMode: true, allowsRecordingIOS: true });
      try { await testRecorder.prepareToRecordAsync(); testRecorder.record(); } catch (e) { }
      setTestRecording(true);
      setTestDuration(0);
      testTimer.current = setInterval(() => setTestDuration(p => p + 1), 1000);
      setTimeout(() => {
        setTestRecording(prev => {
          if (prev) {
            clearInterval(testTimer.current);
            try { testRecorder.stop(); } catch (e) { }
            setTestDuration(0);
            if (testRecorder.uri) { setTimeout(async () => { try { await testPlayer.replace({ uri: testRecorder.uri }); await testPlayer.play(); } catch (e) { } }, 300); }
            return false;
          }
          return prev;
        });
      }, 3000);
    }
  };

  const saveLanguage = async (l) => { playClick(); setLanguage(l); await AsyncStorage.setItem('@vy_language', l); };
  const saveConnectionType = async (tp) => { playClick(); setConnectionType(tp); await AsyncStorage.setItem('@vy_connection_type', tp); };

  const chatVoicePressIn = async () => {
    if (isRecordingRef.current) return;
    isRecordingRef.current = true;
    Vibration.vibrate(10);
    try {
      const st = await Audio.requestPermissionsAsync();
      if (!st.granted) { Alert.alert(t.micErr); isRecordingRef.current = false; return; }
      await Audio.setAudioModeAsync({ playsInSilentMode: true, allowsRecordingIOS: true, stayActiveInBackground: false });
      await chatVoiceRecorder.prepareToRecordAsync();
      chatVoiceRecorder.record();
      setChatVoiceRecording(true);
      setChatVoiceDuration(0);
      chatVoiceTimer.current = setInterval(() => setChatVoiceDuration(p => p + 1), 1000);
    } catch (e) { isRecordingRef.current = false; }
  };

  const chatVoicePressOut = async () => {
    if (!isRecordingRef.current) return;
    isRecordingRef.current = false;
    try {
      clearInterval(chatVoiceTimer.current);
      await chatVoiceRecorder.stop();
      const d = chatVoiceDuration;
      const uri = chatVoiceRecorder.uri;
      setChatVoiceRecording(false);
      setChatVoiceDuration(0);
      if (d < 1 || !activeChat) return;
      const vm = { id: Date.now().toString(), text: `🎤 ${fmtTime(d)}`, sender: 'me', time: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }), isVoice: true, duration: d, uri };
      try { await sendPrivateMessage(userCode, activeChat.code, { name, text: `🎤 ${fmtTime(d)}`, isVoice: true, duration: d }); } catch (e) { }
      const cm = privateMessages[activeChat.code] || [];
      savePrivateMessages({ ...privateMessages, [activeChat.code]: [...cm, vm] });
    } catch (e) { setChatVoiceRecording(false); }
  };

  const playVoice = (uri) => { if (!uri) return; try { player.replace({ uri }); player.play(); } catch (e) { } };

  const pickAvatar = async () => {
    playClick();
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') { Alert.alert(t.galErr); return; }
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (!r.canceled && r.assets?.[0]?.uri) {
      setAvatar(r.assets[0].uri);
      await AsyncStorage.setItem('@vy_avatar', r.assets[0].uri);
      if (userCode) updateUser(userCode, { avatar: r.assets[0].uri });
    }
  };

  const isContact = (code) => contacts.some(c => c.code === code);

  const openPrivateChat = async (c) => {
    playClick();
    if (blocked.includes(c.code)) { Alert.alert(t.blockErr); return; }
    setActiveChat(c);
    setScreen('privateChat');
    setShowChatOptions(false);
    setShowPrivScroll(false);
    if (unsubPeer.current) { try { unsubPeer.current(); } catch (e) { } unsubPeer.current = null; }
    if (unsubPriv.current) { try { unsubPriv.current(); } catch (e) { } unsubPriv.current = null; }
    unsubPeer.current = onUser(c.code, (u) => { if (isMounted.current) setPeerUser(u); });
    unsubPriv.current = onPrivateMessages(userCode, c.code, (list) => {
      if (!isMounted.current) return;
      const mapped = (Array.isArray(list) ? list : [list]).map(m => {
        const isReq = m.text && m.text.startsWith(REQUEST_PREFIX);
        const cleanText = isReq ? m.text.slice(REQUEST_PREFIX.length) : m.text;
        return { ...m, sender: m.senderId === userCode ? 'me' : 'other', isMe: m.senderId === userCode, time: m.timestamp ? new Date(m.timestamp).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '', text: cleanText, isRequest: isReq && m.senderId !== userCode };
      });
      setPrivateMessages(prev => ({ ...prev, [c.code]: mapped }));
      const hasPending = mapped.some(m => m.isRequest && !m.isMe);
      if (hasPending && !pendingRequest) {
        const req = mapped.find(m => m.isRequest && !m.isMe);
        if (req) setPendingRequest({ from: c.code, name: req.name || c.code, text: req.text });
      }
      setTimeout(() => safeScrollToEnd(chatFlatListRef), 100);
    });
  };

  const closeChat = () => {
    try { if (unsubPeer.current) { unsubPeer.current(); unsubPeer.current = null; } } catch (e) { }
    try { if (unsubPriv.current) { unsubPriv.current(); unsubPriv.current = null; } } catch (e) { }
    setActiveChat(null); setPeerUser(null); setPendingRequest(null); setScreen('main');
  };

  const handleAcceptRequest = async () => {
    if (!pendingRequest) return;
    playClick();
    const fromCode = pendingRequest.from;
    const info = await getUser(fromCode);
    addContactByCode(fromCode, info);
    const cm = privateMessages[fromCode] || [];
    const cleaned = cm.map(m => ({ ...m, isRequest: false }));
    savePrivateMessages({ ...privateMessages, [fromCode]: cleaned });
    setPendingRequest(null);
    showConnectionToast(t.requestAccepted);
  };

  const handleDeclineRequest = async () => {
    if (!pendingRequest) return;
    playClick();
    const fromCode = pendingRequest.from;
    await blockUser(fromCode);
    setPendingRequest(null);
    showConnectionToast(t.requestDeclined);
  };

  const sendChatMessage = async () => {
    if (!msg.trim() || !activeChat) return;
    playClick();
    const text = msg.trim();
    setMsg('');
    const isUnknown = !isContact(activeChat.code) && !blocked.includes(activeChat.code);
    const finalText = isUnknown ? REQUEST_PREFIX + text : text;
    try { await sendPrivateMessage(userCode, activeChat.code, { name, text: finalText, isVoice: false, timestamp: Date.now() }); } catch (e) { Alert.alert('Ошибка'); }
    if (isUnknown) showConnectionToast(t.requestSent);
  };

  const addContactByCode = (code, info) => {
    if (code === userCode) return Alert.alert(t.cannotAddSelf);
    if (contacts.some(c => c.code === code)) return;
    const nc = { code, name: info?.name || code, lastMsg: t.startChat, time: t.now, online: true, avatar: info?.avatar || null };
    const u = [nc, ...contacts];
    setContacts(u);
    AsyncStorage.setItem('@vy_contacts', JSON.stringify(u));
  };

  const createPersonalChat = async () => {
    const id = personalId.trim().toUpperCase();
    if (!id) return Alert.alert(t.enterId);
    playClick();
    setShowPersonalModal(false);
    setPersonalId('');
    setShowChatMenu(false);
    const info = await getUser(id);
    if (info) {
      addContactByCode(id, info);
      openPrivateChat({ code: id, name: info.name, avatar: info.avatar });
    } else {
      Alert.alert('Пользователь не найден (доступен только в комнате или через общий сервер)');
    }
  };

  const blockUser = async (code) => {
    playClick();
    const tc = code || (activeChat && activeChat.code);
    if (!tc) return;
    setShowChatOptions(false);
    const u = [...new Set([...blocked, tc])];
    setBlocked(u);
    await AsyncStorage.setItem('@vy_blocked', JSON.stringify(u));
    const uc = contacts.filter(c => c.code !== tc);
    setContacts(uc);
    await AsyncStorage.setItem('@vy_contacts', JSON.stringify(uc));
    if (activeChat && activeChat.code === tc) closeChat();
  };

  const unblockUser = async (code) => {
    playClick();
    const tc = code || (activeChat && activeChat.code);
    if (!tc) return;
    const u = blocked.filter(b => b !== tc);
    setBlocked(u);
    await AsyncStorage.setItem('@vy_blocked', JSON.stringify(u));
  };

  const deleteChat = async () => {
    if (!activeChat) return;
    Alert.alert(t.deleteQ, t.deleteChatQ, [
      { text: t.cancel, style: 'cancel' },
      { text: t.deleteW, style: 'destructive', onPress: async () => {
        playClick();
        const uc = contacts.filter(c => c.code !== activeChat.code);
        setContacts(uc);
        await AsyncStorage.setItem('@vy_contacts', JSON.stringify(uc));
        closeChat();
      } }
    ]);
  };

  const saveName = async () => {
    const tr = newNameInput.trim();
    if (!tr) return;
    playClick();
    setName(tr);
    await AsyncStorage.setItem('@vy_name', tr);
    if (userCode) await updateUser(userCode, { name: tr });
    setShowNameModal(false);
    setNewNameInput('');
  };

  const openCreateModal = () => { playClick(); setNewRoomName(''); setShowCreateModal(true); };
  const deleteLobby = async (id) => { playClick(); const u = lobbies.filter(l => l.id !== id); setLobbies(u); await AsyncStorage.setItem('@vy_lobbies', JSON.stringify(u)); };
  const onScrollRoom = (e) => { try { const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent; const atBottom = contentOffset.y + layoutMeasurement.height >= contentSize.height - 20; setShowRoomScroll(!atBottom); } catch (e) { } };
  const onScrollPriv = (e) => { try { const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent; const atBottom = contentOffset.y + layoutMeasurement.height >= contentSize.height - 20; setShowPrivScroll(!atBottom); } catch (e) { } };

  const callPillEl = isInCall && callMinimized && !callPillHidden ? (
    <View style={[{ position: 'absolute', left: callPillPos.x, top: callPillPos.y, borderRadius: 999, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)', backgroundColor: 'rgba(20,20,26,0.92)', elevation: 10, zIndex: 50 }]} {...callPillPan.panHandlers}>
      {theme.glass && <BlurView intensity={theme.blur} tint="dark" style={StyleSheet.absoluteFill} />}
      <View style={{ position: 'relative', zIndex: 1, flexDirection: 'row', gap: 8, padding: 8 }}>
        <GlassButton icon glass={theme.glass} intensity={theme.blur} style={{ width: 40, height: 40, borderRadius: 999 }} onPress={() => { setCallMinimized(false); setScreen('call'); }}><Ionicons name="call" size={18} color={colors.green} /></GlassButton>
        <GlassButton icon glass={theme.glass} intensity={theme.blur} style={{ width: 40, height: 40, borderRadius: 999, backgroundColor: myMicOn ? colors.greenSoft : colors.redSoft }} onPress={toggleRoomMic}><Ionicons name={myMicOn ? 'mic' : 'mic-off'} size={18} color={myMicOn ? colors.green : colors.red} /></GlassButton>
        <GlassButton icon glass={theme.glass} intensity={theme.blur} style={{ width: 40, height: 40, borderRadius: 999, backgroundColor: colors.redSoft }} onPress={() => { setIsInCall(false); setCallMinimized(false); }}><Ionicons name="close" size={18} color={colors.red} /></GlassButton>
      </View>
    </View>
  ) : null;

  if (showOnboarding) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30 }}>
          <MaterialCommunityIcons name="skull" size={72} color={colors.green} />
          <Text style={{ color: colors.text, fontSize: 26, fontWeight: '800', marginTop: 14 }}>voice yok</Text>
          <Text style={{ color: colors.muted, fontSize: 14, marginTop: 8, textAlign: 'center' }}>Придумай ник — его увидят в комнатах</Text>
          <TextInput style={[styles.modalInput, { width: '100%', marginTop: 26 }]} placeholder="Твой ник" placeholderTextColor={colors.muted} value={newNameInput} onChangeText={setNewNameInput} autoFocus maxLength={20} />
          <GlassButton glass={theme.glass} intensity={theme.blur} style={[styles.primaryBtn, { width: '100%', marginTop: 14 }]} onPress={async () => { const tr = newNameInput.trim(); if (!tr) return Alert.alert('Введите ник'); playClick(); setName(tr); await AsyncStorage.setItem('@vy_name', tr); setShowOnboarding(false); setNewNameInput(''); }}>
            <Text style={styles.primaryBtnText}>Продолжить</Text>
          </GlassButton>
        </View>
      </SafeAreaView>
    );
  }

  if (screen === 'settings') {
    return (
      <SafeAreaView style={styles.container}>
        {connectionToast && <View style={[styles.connectionToast, { backgroundColor: connectionToast.type === 'success' ? colors.green : colors.red }]}><Ionicons name={connectionToast.type === 'success' ? 'checkmark-circle' : 'alert-circle'} size={18} color="#fff" /><Text style={{ color: '#fff', fontWeight: '600', marginLeft: 8, flex: 1 }}>{connectionToast.message}</Text></View>}
        <View style={styles.settingsHeader}><Text style={styles.headerTitle}>{t.settings}</Text><TouchableOpacity style={styles.closeBtn} onPress={() => setScreen('main')}><Ionicons name="close" size={22} color={colors.red} /></TouchableOpacity></View>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 120 }}>
          <Text style={styles.sectionLabel}>{t.glass}</Text>
          <GlassCard style={styles.card} glass={theme.glass} intensity={theme.blur}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14 }}>
              <View style={{ flex: 1, marginRight: 12 }}><Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>{t.glass}</Text><Text style={{ color: colors.muted, fontSize: 12, marginTop: 4 }}>{t.glassDesc}</Text></View>
              <Switch value={theme.glass} onValueChange={(v) => setTheme(p => ({ ...p, glass: v }))} trackColor={{ false: colors.card2, true: colors.primary }} thumbColor={theme.glass ? '#fff' : '#888'} />
            </View>
            <View style={{ paddingHorizontal: 14, paddingBottom: 8 }}>
              <Slider label={t.glassBlur} value={theme.blur} min={0} max={100} step={1} onChange={(v) => setTheme(p => ({ ...p, blur: v }))} color={colors.primary} textColor={colors.muted} trackColor={'rgba(255,255,255,0.18)'} />
              <Text style={{ color: colors.muted, fontSize: 11, marginTop: 4 }}>{t.glassBlurHint}</Text>
            </View>
          </GlassCard>

          <Text style={styles.sectionLabel}>{t.design}</Text>
          <GlassCard style={styles.card} glass={theme.glass} intensity={theme.blur}>
            <View style={{ padding: 14 }}>
              <Text style={{ color: colors.muted, fontSize: 13, marginBottom: 14 }}>{t.designDesc}</Text>
              <Slider label={t.hue} value={theme.h} min={0} max={360} step={1} onChange={(v) => setTheme(p => ({ ...p, h: v }))} color={colors.primary} textColor={colors.muted} trackColor={'rgba(255,255,255,0.18)'} />
              <Slider label={t.sat} value={theme.s} min={0} max={1} onChange={(v) => setTheme(p => ({ ...p, s: v }))} color={colors.primary} textColor={colors.muted} trackColor={'rgba(255,255,255,0.18)'} />
              <Slider label={t.bright} value={theme.l} min={0.25} max={0.8} onChange={(v) => setTheme(p => ({ ...p, l: v }))} color={colors.primary} textColor={colors.muted} trackColor={'rgba(255,255,255,0.18)'} />
              <GlassButton glass={theme.glass} intensity={theme.blur} style={[styles.primaryBtn, { backgroundColor: colors.card2, marginTop: 6 }]} onPress={() => { playClick(); setTheme(DEFAULT_THEME); }}>
                <Text style={[styles.primaryBtnText, { color: colors.text }]}>{t.reset}</Text>
              </GlassButton>
            </View>
          </GlassCard>

          <Text style={styles.sectionLabel}>{t.micTest}</Text>
          <GlassCard style={styles.card} glass={theme.glass} intensity={theme.blur}>
            <View style={{ padding: 14 }}>
              <Text style={{ color: colors.muted, fontSize: 13, marginBottom: 12 }}>{t.micTestDesc}</Text>
              <GlassButton glass={theme.glass} intensity={theme.blur} style={[styles.primaryBtn, { backgroundColor: testRecording ? colors.redSoft : colors.greenSoft }]} onPress={testMic}>
                <Ionicons name={testRecording ? 'stop' : 'mic'} size={18} color={testRecording ? colors.red : colors.green} style={{ marginRight: 6 }} />
                <Text style={[styles.primaryBtnText, { color: testRecording ? colors.red : colors.green }]}>{testRecording ? `${t.recording}... ${testDuration}s` : t.micTest}</Text>
              </GlassButton>
            </View>
          </GlassCard>

          <Text style={[styles.sectionLabel, { marginTop: 24 }]}>{t.language}</Text>
          <GlassCard style={styles.card} glass={theme.glass} intensity={theme.blur}>
            <TouchableOpacity style={[styles.settingsRow, language === 'ru' && { backgroundColor: colors.card2 }]} onPress={() => saveLanguage('ru')}><Text style={styles.settingsText}>🇷🇺 Русский</Text>{language === 'ru' && <Ionicons name="checkmark" size={20} color={colors.green} />}</TouchableOpacity>
            <TouchableOpacity style={[styles.settingsRow, language === 'en' && { backgroundColor: colors.card2 }]} onPress={() => saveLanguage('en')}><Text style={styles.settingsText}>🇬🇧 English</Text>{language === 'en' && <Ionicons name="checkmark" size={20} color={colors.green} />}</TouchableOpacity>
          </GlassCard>

          <Text style={[styles.sectionLabel, { marginTop: 24 }]}>{t.connectionType}</Text>
          <GlassCard style={styles.card} glass={theme.glass} intensity={theme.blur}>
            <TouchableOpacity style={[styles.settingsRow, connectionType === 'p2p' && { backgroundColor: colors.card2 }]} onPress={() => saveConnectionType('p2p')}><Text style={styles.settingsText}>P2P</Text>{connectionType === 'p2p' && <Ionicons name="checkmark" size={20} color={colors.green} />}</TouchableOpacity>
            <TouchableOpacity style={[styles.settingsRow, connectionType === 'relay' && { backgroundColor: colors.card2 }]} onPress={() => saveConnectionType('relay')}><Text style={styles.settingsText}>Relay</Text>{connectionType === 'relay' && <Ionicons name="checkmark" size={20} color={colors.green} />}</TouchableOpacity>
          </GlassCard>
        </ScrollView>
        {callPillEl}
      </SafeAreaView>
    );
  }

  if (screen === 'call') {
    const others = roomParticipants.filter(p => p.peerId !== userCode);
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <GlassButton icon glass={theme.glass} intensity={theme.blur} onPress={() => { setCallMinimized(true); setScreen('room'); }} style={{ padding: 6, borderRadius: 999 }}><Ionicons name="chevron-back" size={26} color={colors.text} /></GlassButton>
          <View style={{ flex: 1, marginLeft: 12 }}><Text style={styles.headerTitle}>{t.call}</Text><Text style={{ color: colors.green, fontWeight: '700' }}>{fmtTime(callDuration)}</Text></View>
        </View>
        <View style={styles.callArea}>
          <GlassCard style={styles.callCard} glass={theme.glass} intensity={theme.blur}>
            <View style={{ padding: 14, flex: 1, justifyContent: 'space-between' }}>
              <Text style={styles.callName}>{name}</Text>
              <Text style={styles.callSub}>{myLocalIp}</Text>
              <View style={{ marginTop: 16 }}>
                <GlassButton icon glass={theme.glass} intensity={theme.blur} onPress={toggleRoomMic} style={{ padding: 10, borderRadius: 999 }}><Ionicons name={myMicOn ? 'mic' : 'mic-off'} size={28} color={myMicOn ? colors.green : colors.red} /></GlassButton>
              </View>
            </View>
          </GlassCard>
          {others.map(p => (
            <GlassCard key={p.peerId} style={[styles.callCard, { borderColor: colors.green }]} glass={theme.glass} intensity={theme.blur}>
              <View style={{ padding: 14, flex: 1, justifyContent: 'space-between' }}>
                <Text style={styles.callName}>{p.name}</Text>
                <Text style={styles.callSub}>{p.callsign || '—'}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: remoteMicStates[p.peerId] !== false ? colors.green : colors.red }} />
                  <Text style={{ color: remoteMicStates[p.peerId] !== false ? colors.green : colors.red, fontSize: 12 }}>{remoteMicStates[p.peerId] !== false ? t.micOn : t.micOff}</Text>
                </View>
              </View>
            </GlassCard>
          ))}
          {others.length === 0 && (
            <GlassCard style={[styles.callCard, { borderColor: colors.border }]} glass={theme.glass} intensity={theme.blur}>
              <View style={{ padding: 14, flex: 1, justifyContent: 'space-between' }}><Text style={styles.callName}>{t.peer}</Text><Text style={styles.callSub}>{t.waiting}</Text></View>
            </GlassCard>
          )}
        </View>
        <View style={{ alignItems: 'center', paddingBottom: 40 }}>
          <GlassButton icon glass={theme.glass} intensity={theme.blur} style={styles.endCallBtn} onPress={() => { setIsInCall(false); setCallMinimized(false); setScreen('room'); }}>
            <Ionicons name="call" size={28} color="#fff" style={{ transform: [{ rotate: '135deg' }] }} />
          </GlassButton>
        </View>
        {callPillEl}
      </SafeAreaView>
    );
  }

  if (screen === 'privateChat' && activeChat) {
    const chatMsgs = (privateMessages[activeChat.code] || []).filter(m => !m.isRequest || m.isMe);
    const ls = peerUser ? fmtLastSeen(peerUser.lastSeen) : '';
    const isBlocked = blocked.includes(activeChat.code);
    const chatAvatar = peerUser?.avatar || activeChat?.avatar;
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" />
        <View style={styles.chatHeader}>
          <GlassButton icon glass={theme.glass} intensity={theme.blur} onPress={closeChat} style={{ padding: 4, borderRadius: 999 }}><Ionicons name="chevron-back" size={24} color={colors.text} /></GlassButton>
          <TouchableOpacity style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, marginLeft: 8 }} onPress={() => setShowProfile(true)}>
            <View style={styles.chatHeaderAvatar}>{chatAvatar ? <Image source={{ uri: chatAvatar }} style={styles.chatHeaderAvatarImg} /> : <Text style={{ color: '#fff', fontWeight: '700', fontSize: 16 }}>{(activeChat.name || '?')[0]}</Text>}{ls === 'online' && <View style={styles.chatHeaderOnline} />}</View>
            <View style={{ flex: 1 }}><Text style={styles.chatHeaderName} numberOfLines={1}>{peerUser?.name || activeChat.name}</Text><Text style={styles.chatHeaderStatus}>{ls === 'online' ? t.online : ls ? `${t.was} ${ls}` : ''}</Text></View>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => { playClick(); setIsInCall(true); setCallMinimized(false); setCallPillHidden(false); setScreen('call'); }} style={{ padding: 6 }}><Ionicons name="call" size={22} color={colors.green} /></TouchableOpacity>
          <TouchableOpacity onPress={() => setShowChatOptions(true)} style={{ padding: 6, marginLeft: 4 }}><Ionicons name="ellipsis-vertical" size={22} color={colors.muted} /></TouchableOpacity>
        </View>
        <FlatList ref={chatFlatListRef} data={chatMsgs} keyExtractor={(i) => i.id} style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 20 }} windowSize={10} onContentSizeChange={() => safeScrollToEnd(chatFlatListRef)} onScroll={onScrollPriv} scrollEventThrottle={16} ListEmptyComponent={<View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 60 }}><Text style={{ color: colors.muted, fontSize: 14 }}>{t.noMessages}</Text></View>} renderItem={({ item }) => (<View style={[styles.msgBubble, item.isMe ? styles.msgMe : styles.msgOther]}>{item.isVoice ? <TouchableOpacity onPress={() => playVoice(item.uri)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><View style={{ backgroundColor: colors.primary, width: 32, height: 32, borderRadius: 16, justifyContent: 'center', alignItems: 'center' }}><Ionicons name="play" size={14} color="#fff" /></View><Text style={styles.msgText}>{item.text}</Text></TouchableOpacity> : <Text style={styles.msgText}>{item.text}</Text>}<Text style={styles.msgTime}>{item.time}</Text></View>)} />
        {showPrivScroll && <View style={{ position: 'absolute', bottom: 90, right: 16 }}><TouchableOpacity style={styles.scrollDownBtn} onPress={() => safeScrollToEnd(chatFlatListRef)}><Ionicons name="chevron-down" size={18} color="#fff" /></TouchableOpacity></View>}
        {chatVoiceRecording && <View style={styles.recordingIndicator}><Ionicons name="mic" size={16} color="#fff" /><Text style={{ color: '#fff', fontWeight: '700', fontSize: 14, marginLeft: 6 }}>{fmtTime(chatVoiceDuration)}</Text></View>}
        {isBlocked && <View style={styles.blockedBanner}><Text style={styles.blockedBannerText}>{t.blocked}</Text><GlassButton glass={theme.glass} intensity={theme.blur} style={styles.unblockBtn} onPress={() => unblockUser(activeChat.code)}><Text style={styles.unblockBtnText}>{t.unblock}</Text></GlassButton></View>}
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={0}>
          <View style={styles.chatInputBar}>
            <TextInput style={styles.chatTextInput} placeholder={t.writeMsg} placeholderTextColor={colors.muted} value={msg} onChangeText={setMsg} multiline maxLength={500} />
            <TouchableOpacity style={styles.micBtn} onPressIn={chatVoicePressIn} onPressOut={chatVoicePressOut} activeOpacity={0.7}><Ionicons name="mic" size={22} color="#fff" /></TouchableOpacity>
            <GlassButton icon glass={theme.glass} intensity={theme.blur} style={[styles.sendBtn, { backgroundColor: msg.trim() ? colors.primary : colors.card2 }]} onPress={sendChatMessage}><Ionicons name="send" size={22} color={msg.trim() ? '#fff' : colors.muted} /></GlassButton>
          </View>
        </KeyboardAvoidingView>
        <Modal visible={showChatOptions} transparent animationType="fade" onRequestClose={() => setShowChatOptions(false)}><Pressable style={styles.modalBg} onPress={() => setShowChatOptions(false)}><GlassCard style={styles.bottomSheet} glass={theme.glass} intensity={theme.blur}><View style={styles.bottomSheetHandle} /><TouchableOpacity style={styles.bottomSheetRow} onPress={() => { setShowChatOptions(false); deleteChat(); }}><Ionicons name="trash-outline" size={22} color={colors.red} /><Text style={[styles.bottomSheetText, { color: colors.red }]}>{t.deleteChat}</Text></TouchableOpacity><View style={styles.bottomSheetDivider} /><TouchableOpacity style={styles.bottomSheetRow} onPress={() => { setShowChatOptions(false); blockUser(activeChat.code); }}><Ionicons name="ban" size={22} color={colors.red} /><Text style={[styles.bottomSheetText, { color: colors.red }]}>{t.block}</Text></TouchableOpacity><View style={styles.bottomSheetDivider} /><TouchableOpacity style={styles.bottomSheetRow} onPress={() => setShowChatOptions(false)}><Ionicons name="close" size={22} color={colors.muted} /><Text style={[styles.bottomSheetText, { color: colors.muted }]}>{t.cancel}</Text></TouchableOpacity></GlassCard></Pressable></Modal>
        <Modal visible={showProfile} transparent animationType="slide"><View style={styles.modalBg}><GlassCard style={styles.profileModal} glass={theme.glass} intensity={theme.blur}><TouchableOpacity onPress={() => setShowProfile(false)} style={{ position: 'absolute', top: 10, right: 10, padding: 6, zIndex: 10 }}><Ionicons name="close" size={20} color={colors.muted} /></TouchableOpacity><View style={{ padding: 24, alignItems: 'center', width: '100%' }}><View style={styles.profAvatar}>{chatAvatar ? <Image source={{ uri: chatAvatar }} style={styles.profAvatarImg} /> : <Text style={{ color: '#fff', fontWeight: '800', fontSize: 28 }}>{(activeChat.name || '?')[0]}</Text>}</View><Text style={styles.profName}>{peerUser?.name || activeChat.name}</Text><TouchableOpacity onPress={() => copyToClipboard(activeChat.code)} style={styles.profIdRow}><Text style={styles.profIdLabel}>ID: </Text><Text style={styles.profId}>{activeChat.code}</Text><Ionicons name="copy-outline" size={12} color={colors.muted} /></TouchableOpacity>{peerUser?.callsign && <Text style={styles.profCallsign}>{t.callsign}: {peerUser.callsign}</Text>}{ls !== 'online' && ls && <Text style={styles.profStatus}>{ls ? `${t.was} ${ls}` : ''}</Text>}{ls === 'online' && <Text style={[styles.profStatus, { color: colors.green }]}>{t.online}</Text>}<View style={styles.profActions}><GlassButton glass={theme.glass} intensity={theme.blur} style={[styles.profActionBtn, { backgroundColor: colors.greenSoft }]} onPress={() => { setShowProfile(false); setIsInCall(true); setCallMinimized(false); setCallPillHidden(false); setScreen('call'); }}><Ionicons name="call" size={16} color={colors.green} /><Text style={[styles.profActionText, { color: colors.green }]}>{t.call}</Text></GlassButton><GlassButton glass={theme.glass} intensity={theme.blur} style={[styles.profActionBtn, { backgroundColor: colors.primarySoft }]} onPress={() => setShowProfile(false)}><Ionicons name="chatbubble" size={16} color={colors.primary} /><Text style={[styles.profActionText, { color: colors.primary }]}>{t.chat}</Text></GlassButton></View><View style={styles.profActions}><GlassButton glass={theme.glass} intensity={theme.blur} style={[styles.profActionBtn, { backgroundColor: colors.card2 }]} onPress={() => { setShowProfile(false); if (blocked.includes(activeChat.code)) unblockUser(activeChat.code); else blockUser(activeChat.code); }}><Ionicons name={blocked.includes(activeChat.code) ? 'checkmark-circle' : 'ban'} size={16} color={blocked.includes(activeChat.code) ? colors.green : colors.red} /><Text style={[styles.profActionText, { color: blocked.includes(activeChat.code) ? colors.green : colors.red }]}>{blocked.includes(activeChat.code) ? t.unblock : t.block}</Text></GlassButton></View></View></GlassCard></View></Modal>
        <Modal visible={pendingRequest !== null} transparent animationType="fade"><View style={styles.modalBg}><GlassCard style={styles.modalCard} glass={theme.glass} intensity={theme.blur}><View style={{ padding: 22, alignItems: 'center', width: '100%' }}><MaterialCommunityIcons name="account-question" size={48} color={colors.primary} /><Text style={styles.modalTitle}>{pendingRequest?.name || '?'}</Text><Text style={{ color: colors.muted, fontSize: 14, textAlign: 'center', marginBottom: 20 }}>{t.requestFrom}</Text><View style={styles.modalButtons}><GlassButton glass={theme.glass} intensity={theme.blur} style={[styles.modalBtn, { backgroundColor: colors.card2 }]} onPress={handleDeclineRequest}><Text style={styles.modalBtnText}>{t.decline}</Text></GlassButton><GlassButton glass={theme.glass} intensity={theme.blur} style={[styles.modalBtn, { backgroundColor: colors.green }]} onPress={handleAcceptRequest}><Text style={styles.modalBtnText}>{t.accept}</Text></GlassButton></View></View></GlassCard></View></Modal>
        {callPillEl}
      </SafeAreaView>
    );
  }

  if (screen === 'room' && isInRoom) {
    return (
      <SafeAreaView style={styles.container}>
        {connectionToast && <View style={[styles.connectionToast, { backgroundColor: connectionToast.type === 'success' ? colors.green : colors.red }]}><Ionicons name={connectionToast.type === 'success' ? 'checkmark-circle' : 'alert-circle'} size={18} color="#fff" /><Text style={{ color: '#fff', fontWeight: '600', marginLeft: 8, flex: 1 }}>{connectionToast.message}</Text></View>}
        <View style={styles.roomHeader}>
          <View style={{ flex: 1, marginRight: 10 }}><Text style={styles.roomTitle} numberOfLines={1}>{roomName || 'Room'}</Text><TouchableOpacity onPress={() => copyToClipboard(roomCode)}><Text style={styles.roomIdText}>ID: {roomCode} · WS: {wsStatus} <Ionicons name="copy-outline" size={12} color={colors.muted} /></Text></TouchableOpacity></View>
          <GlassButton icon glass={theme.glass} intensity={theme.blur} style={styles.minBtn} onPress={() => { setRoomMinimized(true); setScreen('main'); }}><Ionicons name="chevron-down" size={22} color={colors.text} /></GlassButton>
          <GlassButton glass={theme.glass} intensity={theme.blur} style={styles.exitBtn} onPress={leaveRoom}><Text style={{ color: '#fff', fontWeight: '600' }}>{t.leaveRoom}</Text></GlassButton>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16 }} style={{ flex: 1 }}>
          <GlassCard style={[styles.bigCard, { marginBottom: 12 }]} glass={theme.glass} intensity={theme.blur}>
            <View style={{ padding: 14 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}><Text style={{ color: colors.text, fontSize: 15, fontWeight: '700' }}>{t.participants}</Text><Text style={{ color: colors.muted, fontSize: 13 }}>{roomParticipants.length} / 15</Text></View>
                <Text style={{ color: wsStatus === 'connected' ? colors.green : colors.muted, fontSize: 12, fontWeight: '700' }}>WS: {wsStatus}</Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <GlassButton glass={theme.glass} intensity={theme.blur} style={[styles.actionBtn, { backgroundColor: colors.greenSoft }]} onPress={() => { playClick(); setIsInCall(true); setCallMinimized(false); setCallPillHidden(false); setScreen('call'); }}><Ionicons name="call" size={14} color={colors.green} /><Text style={{ color: colors.green, fontWeight: '600', fontSize: 12 }}>{t.call}</Text></GlassButton>
                <GlassButton glass={theme.glass} intensity={theme.blur} style={styles.actionBtn} onPress={() => copyToClipboard(roomCode)}><Ionicons name="copy-outline" size={14} color={colors.muted} /><Text style={{ color: colors.muted, fontWeight: '600', fontSize: 12 }}>{t.copyId}</Text></GlassButton>
                <GlassButton glass={theme.glass} intensity={theme.blur} style={[styles.actionBtn, { backgroundColor: colors.primarySoft }]} onPress={() => { playClick(); setShowInviteModal(true); }}><Ionicons name="person-add" size={14} color={colors.primary} /><Text style={{ color: colors.primary, fontWeight: '600', fontSize: 12 }}>{t.invite}</Text></GlassButton>
              </View>
            </View>
          </GlassCard>
          <TouchableOpacity style={styles.expandHeader} onPress={() => setParticipantsExpanded(!participantsExpanded)}><Text style={styles.sectionTitle}>{t.participants}</Text><Ionicons name={participantsExpanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} /></TouchableOpacity>
          {participantsExpanded && (
            <View style={styles.participantsGrid}>
              {roomParticipants.map((p, idx) => {
                const isMe = p.peerId === userCode;
                const ip = p.callsign || myLocalIp;
                const micOn = isMe ? myMicOn : (remoteMicStates[p.peerId] !== false);
                return (
                  <GlassCard key={p.peerId + idx} style={styles.participantCard} glass={theme.glass} intensity={theme.blur}>
                    <View style={{ padding: 14, width: '100%' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                        <View style={styles.participantAvatar}>{p.avatar ? <Image source={{ uri: p.avatar }} style={styles.participantAvatarImg} /> : <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>{(p.name || '?')[0].toUpperCase()}</Text>}<View style={styles.participantOnlineDot} /></View>
                        <View style={{ flex: 1 }}><Text style={styles.participantName} numberOfLines={1}>{p.name}</Text><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}><View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: micOn ? colors.green : colors.red }} /><Text style={{ color: micOn ? colors.green : colors.red, fontSize: 10 }}>{micOn ? t.micOn : t.micOff}</Text></View></View>
                        {isMe && <View style={styles.participantYouBadge}><Text style={{ color: '#fff', fontWeight: '700', fontSize: 10 }}>{t.you}</Text></View>}
                      </View>
                      <View style={styles.participantDivider} />
                      <TouchableOpacity style={styles.participantIpChip} onPress={() => copyToClipboard(ip)} activeOpacity={0.7}><Text style={styles.participantIpText}>{ip}</Text><Ionicons name="copy-outline" size={14} color="#fff" /></TouchableOpacity>
                    </View>
                  </GlassCard>
                );
              })}
            </View>
          )}
        </ScrollView>
        <View style={styles.roomChatContainer}>
          <Text style={styles.roomChatTitle}>💬 {t.roomChat}</Text>
          <GlassCard style={styles.roomChatBox} glass={theme.glass} intensity={theme.blur}>
            <View style={{ flex: 1 }}>
              <FlatList ref={roomChatFlatListRef} data={roomChatMessages} keyExtractor={(i) => i.id} style={{ flex: 1 }} windowSize={10} onContentSizeChange={() => safeScrollToEnd(roomChatFlatListRef)} onScroll={onScrollRoom} scrollEventThrottle={16} ListEmptyComponent={<Text style={{ color: colors.muted, fontSize: 12, padding: 10 }}>{t.noMessages}</Text>} renderItem={({ item }) => (<View style={[styles.roomMsgBubble, item.isMe ? styles.msgMe : styles.msgOther]}><Text style={{ color: colors.muted, fontSize: 9, marginBottom: 1 }}>{item.name} · {item.time}</Text><Text style={styles.msgText}>{item.text}</Text></View>)} />
              {showRoomScroll && <View style={{ alignItems: 'flex-end', paddingHorizontal: 10, paddingBottom: 4 }}><TouchableOpacity style={styles.scrollDownBtn} onPress={() => safeScrollToEnd(roomChatFlatListRef)}><Ionicons name="chevron-down" size={16} color="#fff" /></TouchableOpacity></View>}
            </View>
          </GlassCard>
          <View style={styles.roomChatInputRow}>
            <TextInput style={styles.chatTextInput} placeholder={t.typeMsg} placeholderTextColor={colors.muted} value={roomChatInput} onChangeText={setRoomChatInput} onSubmitEditing={sendRoomChatMessage} returnKeyType="send" blurOnSubmit={false} maxLength={500} />
            <GlassButton icon glass={theme.glass} intensity={theme.blur} style={[styles.sendBtn, { backgroundColor: roomChatInput.trim() ? colors.primary : colors.card2 }]} onPress={sendRoomChatMessage}><Ionicons name="send" size={18} color={roomChatInput.trim() ? '#fff' : colors.muted} /></GlassButton>
          </View>
        </View>
        <Modal visible={showInviteModal} transparent animationType="fade"><View style={styles.modalBg}><GlassCard style={[styles.modalCard, { maxHeight: '70%' }]} glass={theme.glass} intensity={theme.blur}><View style={{ padding: 22, alignItems: 'center', width: '100%' }}><Text style={styles.modalTitle}>{t.invite}</Text><ScrollView style={{ maxHeight: 300, width: '100%' }}>{contacts.length === 0 && <Text style={{ color: colors.muted, textAlign: 'center', marginVertical: 20 }}>{t.noContacts}</Text>}{contacts.map(c => (<View key={c.code} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card2, justifyContent: 'center', alignItems: 'center' }}>{c.avatar ? <Image source={{ uri: c.avatar }} style={{ width: 40, height: 40, borderRadius: 20 }} /> : <Text style={{ color: '#fff', fontWeight: '700' }}>{(c.name || '?')[0]}</Text>}</View><Text style={{ color: colors.text, fontSize: 15 }}>{c.name}</Text></View><GlassButton glass={theme.glass} intensity={theme.blur} style={{ backgroundColor: colors.primary, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999 }} onPress={() => inviteFriend(c)}><Text style={{ color: '#fff', fontWeight: '600', fontSize: 13 }}>{t.invite}</Text></GlassButton></View>))}</ScrollView><GlassButton glass={theme.glass} intensity={theme.blur} style={[styles.primaryBtn, { marginTop: 16, backgroundColor: colors.redSoft }]} onPress={() => setShowInviteModal(false)}><Text style={[styles.primaryBtnText, { color: colors.red }]}>{t.close}</Text></GlassButton></View></GlassCard></View></Modal>
        {callPillEl}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      {connectionToast && <View style={[styles.connectionToast, { backgroundColor: connectionToast.type === 'success' ? colors.green : colors.red }]}><Ionicons name={connectionToast.type === 'success' ? 'checkmark-circle' : 'alert-circle'} size={18} color="#fff" /><Text style={{ color: '#fff', fontWeight: '600', marginLeft: 8, flex: 1 }}>{connectionToast.message}</Text></View>}
      <View style={styles.topBar}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><MaterialCommunityIcons name="skull" size={26} color={colors.green} /><Text style={styles.logo}>voice yok</Text></View>
        <GlassButton icon glass={theme.glass} intensity={theme.blur} style={styles.iconBtn} onPress={() => setScreen('settings')}><Ionicons name="settings-outline" size={20} color={colors.muted} /></GlassButton>
      </View>
      <View style={{ flex: 1 }}>
        {tab === 'home' && (
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 110 }}>
            <Text style={styles.sectionTitle}>{t.friends}</Text>
            <View style={styles.friendsRow}>
              <View style={styles.friendCard}>{avatar ? <Image source={{ uri: avatar }} style={styles.friendAvatar} /> : <View style={[styles.friendAvatar, styles.placeholderAvatar]}><Ionicons name="person" size={26} color={colors.muted} /></View>}<Text style={styles.friendName} numberOfLines={1}>{name}</Text></View>
              <GlassButton glass={theme.glass} intensity={theme.blur} style={styles.addFriendBtn} onPress={() => { playClick(); setTab('chat'); }}><Ionicons name="add" size={22} color={colors.primary} /><Text style={{ color: colors.primary, fontWeight: '600', fontSize: 12, marginTop: 2 }}>Add</Text></GlassButton>
            </View>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { flex: 1 }]} numberOfLines={1}>{t.rooms}</Text>
              <View style={{ flexDirection: 'row', gap: 6, flexShrink: 0 }}>
                <GlassButton glass={theme.glass} intensity={theme.blur} style={[styles.createBtn, { backgroundColor: colors.card2 }]} onPress={() => { playClick(); setShowJoinModal(true); }}><Ionicons name="log-in-outline" size={14} color={colors.text} /><Text style={{ color: colors.text, fontWeight: '600', marginLeft: 3, fontSize: 12 }} numberOfLines={1}>{t.joinRoom}</Text></GlassButton>
                <GlassButton glass={theme.glass} intensity={theme.blur} style={styles.createBtn} onPress={openCreateModal}><Ionicons name="add" size={14} color="#fff" /><Text style={{ color: '#fff', fontWeight: '600', marginLeft: 3, fontSize: 12 }} numberOfLines={1}>{t.create}</Text></GlassButton>
              </View>
            </View>
            {lobbies.length === 0 && <Text style={styles.empty}>{t.noRooms}</Text>}
            {lobbies.map(l => (
              <View key={l.id} style={styles.lobbyRow}>
                <GlassCard style={styles.lobbyCard} glass={theme.glass} intensity={theme.blur}>
                  <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', padding: 12, paddingRight: 8, gap: 10 }}>
                    <View style={styles.lobbyIcon}><Ionicons name="game-controller" size={22} color={colors.primary} /></View>
                    <View style={{ flex: 1, marginRight: 10 }}><Text style={styles.lobbyTitle} numberOfLines={1}>{l.title}</Text><Text style={styles.lobbySub}>{l.players}/{l.max} · {l.id}</Text></View>
                    <TouchableOpacity style={styles.deleteBtn} onPress={() => { playClick(); Alert.alert(t.deleteQ, l.title, [{ text: t.cancel, style: 'cancel' }, { text: t.deleteW, style: 'destructive', onPress: () => deleteLobby(l.id) }]); }}><Ionicons name="trash" size={18} color="#fff" /></TouchableOpacity>
                  </View>
                </GlassCard>
              </View>
            ))}
          </ScrollView>
        )}
        {tab === 'chat' && (
          <View style={{ flex: 1 }}>
            <View style={styles.searchRow}>
              <GlassCard style={styles.searchBox} glass={theme.glass} intensity={theme.blur}>
                <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, paddingHorizontal: 14 }}>
                  <Ionicons name="search" size={18} color={colors.muted} />
                  <TextInput style={styles.searchInput} placeholder={t.search} placeholderTextColor={colors.muted} value={searchId} onChangeText={setSearchId} autoCapitalize="characters" onSubmitEditing={async () => { const id = searchId.trim().toUpperCase(); if (!id) return; const info = await getUser(id); if (info) { addContactByCode(id, info); setSearchId(''); openPrivateChat({ code: id, name: info.name, avatar: info.avatar }); } else Alert.alert('Не найден'); }} />
                </View>
              </GlassCard>
              <GlassButton icon glass={theme.glass} intensity={theme.blur} style={styles.addBtn} onPress={() => { playClick(); setShowChatMenu(true); }}><Ionicons name="pencil" size={18} color="#fff" /></GlassButton>
            </View>
            <ScrollView contentContainerStyle={{ paddingBottom: 110 }}>
              {contacts.length === 0 && <Text style={styles.empty}>{t.addFriend}</Text>}
              {contacts.map(c => (
                <TouchableOpacity key={c.code} style={styles.chatItem} onPress={() => openPrivateChat(c)}>
                  <View style={[styles.chatAvatar, { backgroundColor: c.online ? 'rgba(47,191,113,0.18)' : 'rgba(255,255,255,0.08)' }]}>{c.avatar ? <Image source={{ uri: c.avatar }} style={styles.chatAvatarImg} /> : <Text style={{ color: '#fff', fontWeight: '700' }}>{(c.name || '?')[0]}</Text>}{c.online && <View style={styles.onlineDot} />}</View>
                  <View style={{ flex: 1 }}><Text style={styles.chatName}>{c.name}</Text><Text style={styles.chatLast} numberOfLines={1}>{c.lastMsg}</Text></View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}
        {tab === 'profile' && (
          <ScrollView contentContainerStyle={{ padding: 20, alignItems: 'center', paddingBottom: 120 }}>
            <TouchableOpacity onPress={pickAvatar}><View style={styles.profileAvatarWrap}>{avatar ? <Image source={{ uri: avatar }} style={styles.profileAvatar} /> : <View style={[styles.profileAvatar, styles.placeholderAvatar]}><Ionicons name="person" size={48} color={colors.muted} /></View>}<View style={styles.cameraBadge}><Ionicons name="camera" size={14} color="#fff" /></View></View></TouchableOpacity>
            <TouchableOpacity onPress={() => { playClick(); setNewNameInput(name); setShowNameModal(true); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 }}><Text style={styles.profileName}>{name}</Text><Ionicons name="pencil" size={16} color={colors.muted} /></TouchableOpacity>
            <TouchableOpacity onPress={() => copyToClipboard(userCode)} style={styles.profileIdRow}><Text style={styles.profileIdLabel}>ID: </Text><Text style={styles.profileId}>{userCode}</Text><Ionicons name="copy-outline" size={14} color={colors.muted} /></TouchableOpacity>
            <TouchableOpacity onPress={() => copyToClipboard(myLocalIp)} style={styles.profileCallsignRow}><Text style={styles.profileCallsignLabel}>{t.callsign}: </Text><Text style={[styles.profileCallsign, { color: colors.green }]}>{myLocalIp}</Text><Ionicons name="copy-outline" size={14} color={colors.green} /></TouchableOpacity>
            <View style={{ width: '100%', marginTop: 28 }}>
              <Text style={styles.sectionLabel}>{t.settings}</Text>
              <GlassCard style={styles.card} glass={theme.glass} intensity={theme.blur}>
                <TouchableOpacity style={styles.settingsRow} onPress={() => { playClick(); setScreen('settings'); }}><Text style={styles.settingsText}>{t.settings}</Text><Ionicons name="chevron-forward" size={18} color={colors.muted} /></TouchableOpacity>
              </GlassCard>
            </View>
          </ScrollView>
        )}
      </View>
      {isInRoom && screen === 'main' && roomMinimized && (
        <GlassButton glass={theme.glass} intensity={theme.blur} style={styles.roomPill} onPress={() => { setRoomMinimized(false); setScreen('room'); }}>
          <Ionicons name="game-controller" size={16} color={colors.primary} /><Text style={styles.roomPillText} numberOfLines={1}>{roomName || 'Room'}</Text><Ionicons name="chevron-up" size={16} color={colors.muted} />
        </GlassButton>
      )}
      <View style={styles.tabBarWrapper}>
        <GlassCard style={styles.tabBar} glass={theme.glass} intensity={theme.blur}>
          <View style={styles.tabBarInner}>
            {['home', 'chat', 'profile'].map((k) => {
              const isActive = tab === k;
              const iconName = isActive ? (k === 'home' ? 'home' : k === 'chat' ? 'chatbubbles' : 'person') : (k === 'home' ? 'home-outline' : k === 'chat' ? 'chatbubbles-outline' : 'person-outline');
              return (
                <TouchableOpacity key={k} style={styles.tabItem} onPress={() => { playClick(); setTab(k); }} activeOpacity={0.7}>
                  {isActive && <Animated.View style={[styles.activePill, { backgroundColor: colors.primarySoft }]} />}
                  <Animated.View style={{ transform: [{ scale: tabScales[k] }] }}>
                    <Ionicons name={iconName} size={24} color={isActive ? colors.primary : colors.muted} />
                    <Animated.Text style={[styles.tabLabel, { color: isActive ? colors.primary : colors.muted, opacity: tabOpacities[k] }]}>{k[0].toUpperCase() + k.slice(1)}</Animated.Text>
                  </Animated.View>
                </TouchableOpacity>
              );
            })}
          </View>
        </GlassCard>
      </View>
      <Modal visible={showCreateModal} transparent animationType="fade"><View style={styles.modalBg}><GlassCard style={styles.modalCard} glass={theme.glass} intensity={theme.blur}><View style={{ padding: 22, alignItems: 'center', width: '100%' }}><Text style={styles.modalTitle}>{t.roomName}</Text><TextInput style={styles.modalInput} placeholder="Например: Deathmatch" placeholderTextColor={colors.muted} value={newRoomName} onChangeText={setNewRoomName} autoFocus /><View style={styles.modalButtons}><GlassButton glass={theme.glass} intensity={theme.blur} style={[styles.modalBtn, { backgroundColor: colors.card2 }]} onPress={() => setShowCreateModal(false)}><Text style={styles.modalBtnText}>{t.cancel}</Text></GlassButton><GlassButton glass={theme.glass} intensity={theme.blur} style={[styles.modalBtn, { backgroundColor: colors.primary }]} onPress={createRoom}><Text style={styles.modalBtnText}>{t.create}</Text></GlassButton></View></View></GlassCard></View></Modal>
      <Modal visible={showJoinModal} transparent animationType="fade"><View style={[styles.modalBg, { paddingHorizontal: 24 }]}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ width: '100%', alignItems: 'center' }}><GlassCard style={{ width: width - 48 }} glass={theme.glass} intensity={theme.blur}><View style={{ padding: 22, alignItems: 'center', width: '100%' }}><Text style={styles.modalTitle}>{t.joinRoom}</Text><TextInput style={styles.modalInput} placeholder={t.roomCode} placeholderTextColor={colors.muted} value={joinRoomCode} onChangeText={setJoinRoomCode} autoFocus autoCapitalize="characters" onSubmitEditing={joinRoom} /><View style={styles.modalButtons}><GlassButton glass={theme.glass} intensity={theme.blur} style={[styles.modalBtn, { backgroundColor: colors.card2 }]} onPress={() => setShowJoinModal(false)}><Text style={styles.modalBtnText}>{t.cancel}</Text></GlassButton><GlassButton glass={theme.glass} intensity={theme.blur} style={[styles.modalBtn, { backgroundColor: colors.green }]} onPress={joinRoom}><Text style={styles.modalBtnText}>{t.joinRoom}</Text></GlassButton></View></View></GlassCard></KeyboardAvoidingView></View></Modal>
      <Modal visible={showNameModal} transparent animationType="fade"><View style={styles.modalBg}><GlassCard style={styles.modalCard} glass={theme.glass} intensity={theme.blur}><View style={{ padding: 22, alignItems: 'center', width: '100%' }}><Text style={styles.modalTitle}>{t.changeNick}</Text><TextInput style={styles.modalInput} placeholder={t.newNick} placeholderTextColor={colors.muted} value={newNameInput} onChangeText={setNewNameInput} autoFocus maxLength={20} /><View style={styles.modalButtons}><GlassButton glass={theme.glass} intensity={theme.blur} style={[styles.modalBtn, { backgroundColor: colors.card2 }]} onPress={() => setShowNameModal(false)}><Text style={styles.modalBtnText}>{t.cancel}</Text></GlassButton><GlassButton glass={theme.glass} intensity={theme.blur} style={[styles.modalBtn, { backgroundColor: colors.primary }]} onPress={saveName}><Text style={styles.modalBtnText}>{t.save}</Text></GlassButton></View></View></GlassCard></View></Modal>
      <Modal visible={showChatMenu} transparent animationType="fade"><View style={styles.modalBg}><GlassCard style={styles.modalCard} glass={theme.glass} intensity={theme.blur}><View style={{ padding: 22, alignItems: 'center', width: '100%' }}><GlassButton glass={theme.glass} intensity={theme.blur} style={styles.chatMenuBtn} onPress={() => { setShowChatMenu(false); setShowPersonalModal(true); }}><Ionicons name="person" size={20} color="#fff" /><Text style={styles.chatMenuText}>{t.addFriend}</Text></GlassButton><GlassButton glass={theme.glass} intensity={theme.blur} style={[styles.chatMenuBtn, { marginTop: 8 }]} onPress={() => { setShowChatMenu(false); setShowGroupModal(true); }}><Ionicons name="people" size={20} color="#fff" /><Text style={styles.chatMenuText}>{t.createGroup}</Text></GlassButton><GlassButton glass={theme.glass} intensity={theme.blur} style={[styles.chatMenuBtn, { backgroundColor: colors.redSoft, marginTop: 16 }]} onPress={() => setShowChatMenu(false)}><Ionicons name="close" size={20} color={colors.red} /><Text style={[styles.chatMenuText, { color: colors.red }]}>{t.close}</Text></GlassButton></View></GlassCard></View></Modal>
      <Modal visible={showPersonalModal} transparent animationType="fade"><View style={styles.modalBg}><GlassCard style={styles.modalCard} glass={theme.glass} intensity={theme.blur}><View style={{ padding: 22, alignItems: 'center', width: '100%' }}><Text style={styles.modalTitle}>{t.addFriend}</Text><TextInput style={styles.modalInput} placeholder="ID друга" placeholderTextColor={colors.muted} value={personalId} onChangeText={setPersonalId} autoFocus autoCapitalize="characters" onSubmitEditing={createPersonalChat} /><View style={styles.modalButtons}><GlassButton glass={theme.glass} intensity={theme.blur} style={[styles.modalBtn, { backgroundColor: colors.card2 }]} onPress={() => setShowPersonalModal(false)}><Text style={styles.modalBtnText}>{t.cancel}</Text></GlassButton><GlassButton glass={theme.glass} intensity={theme.blur} style={[styles.modalBtn, { backgroundColor: colors.primary }]} onPress={createPersonalChat}><Text style={styles.modalBtnText}>{t.save}</Text></GlassButton></View></View></GlassCard></View></Modal>
      <Modal visible={showGroupModal} transparent animationType="fade"><View style={styles.modalBg}><GlassCard style={styles.modalCard} glass={theme.glass} intensity={theme.blur}><View style={{ padding: 22, alignItems: 'center', width: '100%' }}><Text style={styles.modalTitle}>{t.createGroup}</Text><TextInput style={styles.modalInput} placeholder={t.groupName} placeholderTextColor={colors.muted} value={groupName} onChangeText={setGroupName} autoFocus /><View style={styles.modalButtons}><GlassButton glass={theme.glass} intensity={theme.blur} style={[styles.modalBtn, { backgroundColor: colors.card2 }]} onPress={() => setShowGroupModal(false)}><Text style={styles.modalBtnText}>{t.cancel}</Text></GlassButton><GlassButton glass={theme.glass} intensity={theme.blur} style={[styles.modalBtn, { backgroundColor: colors.primary }]} onPress={() => { Alert.alert(t.createGroup, 'В разработке'); setShowGroupModal(false); }}><Text style={styles.modalBtnText}>{t.create}</Text></GlassButton></View></View></GlassCard></View></Modal>
      {callPillEl}
    </SafeAreaView>
  );
}

function makeStyles(c) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.bg },
    topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10 },
    logo: { fontSize: 19, fontWeight: '800', color: c.text },
    iconBtn: { width: 44, height: 44, borderRadius: 14 },
    sectionTitle: { color: c.text, fontSize: 16, fontWeight: '700' },
    sectionLabel: { color: c.muted, fontSize: 12, fontWeight: '600', marginBottom: 8, marginLeft: 2 },
    sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 20, marginBottom: 10, gap: 6 },
    friendsRow: { flexDirection: 'row', gap: 14, marginTop: 12 },
    friendCard: { alignItems: 'center', width: 68 },
    friendAvatar: { width: 60, height: 60, borderRadius: 30 },
    placeholderAvatar: { backgroundColor: c.card2, justifyContent: 'center', alignItems: 'center' },
    friendName: { color: c.text, fontSize: 11, marginTop: 5, textAlign: 'center' },
    addFriendBtn: { width: 68, height: 68, borderWidth: 1.5, borderColor: c.primary, borderStyle: 'dashed', backgroundColor: 'transparent', borderRadius: 34 },
    createBtn: { flexDirection: 'row', backgroundColor: c.primary, paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center', borderRadius: 999 },
    lobbyRow: { marginBottom: 10 },
    lobbyCard: { flex: 1, padding: 0 },
    lobbyIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: c.card2, justifyContent: 'center', alignItems: 'center' },
    lobbyTitle: { color: c.text, fontSize: 15, fontWeight: '600' },
    lobbySub: { color: c.muted, fontSize: 12, marginTop: 1 },
    deleteBtn: { width: 42, height: 42, borderRadius: 14, backgroundColor: c.red, justifyContent: 'center', alignItems: 'center', marginLeft: 8 },
    searchRow: { flexDirection: 'row', paddingHorizontal: 16, gap: 8, marginBottom: 8 },
    searchBox: { flex: 1, height: 44, padding: 0, borderRadius: 999 },
    searchInput: { flex: 1, color: c.text, paddingVertical: 0, fontSize: 15, height: 44 },
    addBtn: { width: 44, height: 44, backgroundColor: c.primary, borderRadius: 22 },
    chatItem: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 11, gap: 12 },
    chatAvatar: { width: 48, height: 48, borderRadius: 24, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
    chatAvatarImg: { width: 48, height: 48 },
    onlineDot: { position: 'absolute', bottom: 0, right: 0, width: 12, height: 12, borderRadius: 6, backgroundColor: c.green, borderWidth: 2, borderColor: c.bg },
    chatName: { color: c.text, fontSize: 15, fontWeight: '600' },
    chatLast: { color: c.muted, fontSize: 13, marginTop: 1 },
    profileAvatarWrap: { position: 'relative' },
    profileAvatar: { width: 100, height: 100, borderRadius: 50 },
    cameraBadge: { position: 'absolute', bottom: 0, right: 0, backgroundColor: c.primary, width: 28, height: 28, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
    profileName: { color: c.text, fontSize: 22, fontWeight: '800', marginTop: 12 },
    profileId: { color: c.text, fontSize: 14, fontWeight: '600' },
    profileIdLabel: { color: c.muted, fontSize: 12, fontWeight: '600' },
    profileIdRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, paddingVertical: 8, paddingHorizontal: 14 },
    profileCallsign: { color: c.green, fontSize: 14, fontWeight: '600' },
    profileCallsignLabel: { color: c.muted, fontSize: 12, fontWeight: '600' },
    profileCallsignRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, paddingVertical: 8, paddingHorizontal: 14 },
    card: { padding: 0 },
    settingsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 15 },
    settingsText: { color: c.text, fontSize: 15 },
    tabBarWrapper: { position: 'absolute', bottom: 20, left: 16, right: 16, zIndex: 100 },
    tabBar: { height: 72, borderRadius: 999, borderWidth: 1, borderColor: c.border, overflow: 'hidden', paddingHorizontal: 10 },
    tabBarInner: { flexDirection: 'row', height: '100%', alignItems: 'center', justifyContent: 'space-around' },
    tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center', height: '100%', position: 'relative' },
    activePill: { position: 'absolute', width: 76, height: 52, borderRadius: 26, top: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
    tabLabel: { fontSize: 10, fontWeight: '600', marginTop: 4 },
    settingsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: c.border },
    closeBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: c.card2, justifyContent: 'center', alignItems: 'center' },
    header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingTop: 18, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: c.border },
    headerTitle: { color: c.text, fontSize: 17, fontWeight: '700' },
    chatHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.border },
    chatHeaderAvatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: c.card2, justifyContent: 'center', alignItems: 'center', overflow: 'hidden', position: 'relative' },
    chatHeaderAvatarImg: { width: 36, height: 36 },
    chatHeaderOnline: { position: 'absolute', bottom: -1, right: -1, width: 10, height: 10, borderRadius: 5, backgroundColor: c.green, borderWidth: 2, borderColor: c.bg },
    chatHeaderName: { color: c.text, fontSize: 15, fontWeight: '700' },
    chatHeaderStatus: { color: c.muted, fontSize: 11, marginTop: 1 },
    roomHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14 },
    roomTitle: { color: c.text, fontSize: 18, fontWeight: '700' },
    roomIdText: { color: c.muted, fontSize: 11, flexDirection: 'row', alignItems: 'center' },
    exitBtn: { backgroundColor: c.red, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 999 },
    minBtn: { width: 44, height: 44, borderRadius: 22, marginRight: 8 },
    roomPill: { position: 'absolute', left: 16, right: 16, bottom: 104, height: 56, paddingHorizontal: 16, paddingVertical: 0, elevation: 6, zIndex: 40, borderRadius: 999, justifyContent: 'space-between' },
    roomPillText: { color: c.text, fontWeight: '700', fontSize: 15, flex: 1, marginLeft: 10 },
    bigCard: { padding: 0 },
    actionBtn: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 999 },
    callArea: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 10, padding: 20 },
    callCard: { width: '44%', aspectRatio: 0.9, padding: 0, borderColor: c.primary },
    callName: { color: c.text, fontSize: 15, fontWeight: '700' },
    callSub: { color: c.muted, fontSize: 12 },
    endCallBtn: { width: 60, height: 60, backgroundColor: c.red, borderRadius: 30 },
    empty: { color: c.muted, textAlign: 'center', marginTop: 36, fontSize: 14 },
    primaryBtn: { paddingVertical: 13, paddingHorizontal: 16, borderRadius: 999 },
    primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
    modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'center', alignItems: 'center' },
    modalCard: { width: width - 48, padding: 0 },
    modalTitle: { color: c.text, fontSize: 17, fontWeight: '700', marginBottom: 14, textAlign: 'center' },
    modalInput: { backgroundColor: c.card2, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, color: c.text, fontSize: 14, borderWidth: 1, borderColor: c.border, marginBottom: 14, minHeight: 44, width: '100%' },
    modalButtons: { flexDirection: 'row', gap: 8, width: '100%' },
    modalBtn: { flex: 1, paddingVertical: 12, minHeight: 44, borderRadius: 999 },
    modalBtnText: { color: '#fff', fontWeight: '700', fontSize: 14, textAlign: 'center' },
    connectionToast: { position: 'absolute', top: 12, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', padding: 14, elevation: 10, zIndex: 100, borderRadius: 999 },
    chatMenuBtn: { paddingVertical: 14, paddingHorizontal: 16, marginBottom: 8, width: '100%', borderRadius: 14 },
    chatMenuText: { color: '#fff', fontSize: 16, fontWeight: '600' },
    chatInputBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: c.border, gap: 10 },
    chatTextInput: { flex: 1, backgroundColor: c.card2, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10, color: c.text, fontSize: 14, maxHeight: 100, borderWidth: 1, borderColor: c.border },
    micBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.red, justifyContent: 'center', alignItems: 'center' },
    sendBtn: { width: 44, height: 44, borderRadius: 22 },
    msgBubble: { maxWidth: '75%', padding: 10, borderRadius: 16, marginBottom: 6 },
    roomMsgBubble: { maxWidth: '80%', padding: 8, borderRadius: 12, marginBottom: 4 },
    msgMe: { backgroundColor: c.bubbleMe, alignSelf: 'flex-end', borderBottomRightRadius: 4 },
    msgOther: { backgroundColor: c.bubbleOther, alignSelf: 'flex-start', borderBottomLeftRadius: 4 },
    msgText: { color: c.text, fontSize: 13 },
    msgTime: { color: c.muted, fontSize: 9, alignSelf: 'flex-end', marginTop: 2 },
    recordingIndicator: { position: 'absolute', bottom: 90, right: 20, backgroundColor: c.red, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, zIndex: 70, borderRadius: 999 },
    profAvatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: c.card2, justifyContent: 'center', alignItems: 'center', overflow: 'hidden', marginBottom: 8 },
    profAvatarImg: { width: 64, height: 64 },
    profName: { color: c.text, fontSize: 18, fontWeight: '800', marginTop: 2 },
    profId: { color: c.text, fontSize: 13, fontWeight: '600' },
    profIdLabel: { color: c.muted, fontSize: 11, fontWeight: '600' },
    profIdRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6, paddingVertical: 6, paddingHorizontal: 12, backgroundColor: c.card2, borderRadius: 999 },
    profCallsign: { color: c.green, marginTop: 6, fontSize: 12 },
    profStatus: { color: c.muted, marginTop: 4, fontSize: 11 },
    profActions: { flexDirection: 'row', gap: 10, marginTop: 14, width: '100%', justifyContent: 'center' },
    profActionBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999 },
    profActionText: { fontWeight: '600', marginLeft: 5, fontSize: 13 },
    profileModal: { width: width - 64, padding: 0 },
    blockedBanner: { paddingVertical: 12, paddingHorizontal: 20, borderTopWidth: 1, borderTopColor: c.border, alignItems: 'center', gap: 8 },
    blockedBannerText: { color: c.red, fontWeight: '700', fontSize: 14 },
    unblockBtn: { paddingHorizontal: 18, paddingVertical: 7, backgroundColor: c.primary, borderRadius: 999 },
    unblockBtnText: { color: '#fff', fontWeight: '600', fontSize: 12 },
    scrollDownBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: c.primary, justifyContent: 'center', alignItems: 'center', elevation: 4 },
    expandHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, paddingVertical: 6 },
    roomChatContainer: { paddingHorizontal: 14, paddingBottom: 14, backgroundColor: c.bg },
    roomChatTitle: { color: c.text, fontSize: 15, fontWeight: '700', marginBottom: 8 },
    roomChatBox: { height: 160, padding: 0 },
    roomChatInputRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
    participantsGrid: { gap: 10 },
    participantCard: { width: '100%', padding: 0, borderColor: c.primary },
    participantAvatar: { width: 44, height: 44, borderRadius: 14, backgroundColor: c.primary, justifyContent: 'center', alignItems: 'center', position: 'relative' },
    participantAvatarImg: { width: 44, height: 44, borderRadius: 14 },
    participantOnlineDot: { position: 'absolute', bottom: -1, right: -1, width: 11, height: 11, borderRadius: 6, backgroundColor: c.green, borderWidth: 2, borderColor: c.bg },
    participantInfo: { flex: 1 },
    participantName: { color: c.text, fontSize: 15, fontWeight: '700' },
    participantStatus: { color: c.green, fontSize: 11, marginTop: 2 },
    participantDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.08)', marginVertical: 12 },
    participantIpChip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.green, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, alignSelf: 'flex-start' },
    participantIpText: { color: '#fff', fontWeight: '700', fontSize: 13 },
    participantYouBadge: { backgroundColor: c.primary, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
    bottomSheet: { width: '100%', padding: 0, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 30 },
    bottomSheetHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: c.border, alignSelf: 'center', marginTop: 12, marginBottom: 16 },
    bottomSheetRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 16, paddingHorizontal: 20, gap: 14 },
    bottomSheetText: { fontSize: 16, fontWeight: '600', flex: 1 },
    bottomSheetDivider: { height: 1, backgroundColor: c.border, marginHorizontal: 20 },
  });
}
