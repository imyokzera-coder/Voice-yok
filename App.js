import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  StyleSheet, Text, View, TextInput, SafeAreaView, ScrollView,
  KeyboardAvoidingView, Platform, Clipboard, Alert, Animated,
  TouchableOpacity, Vibration, Image, Modal, Dimensions, Pressable,
  StatusBar, FlatList, PanResponder, Switch, AppState,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Audio } from 'expo-av';
import { RTCPeerConnection, mediaDevices, RTCIceCandidate, RTCSessionDescription } from 'react-native-webrtc';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { BlurView } from 'expo-blur';
import { SignalingClient } from './src/signalingClient';
import {
  normalizeSignalUrl,
  resolveBestSignalUrl,
  saveManualOverride,
  loadManualOverride,
} from './src/signalRegistry';
import {
  createRoom as fbCreateRoom,
  joinRoom as fbJoinRoom,
  leaveRoom as fbLeaveRoom,
  onParticipants,
  sendRoomMessage,
  onRoomMessages,
  sendSignal,
  onSignal,
  clearSignals,
  registerUser,
  updateUser,
  onUser,
  sendPrivateMessage,
  onPrivateMessages,
  getUser,
  loadSignalUrl,
  setSignalUrl,
  getSignalUrl,
} from './src/signalCore';

globalThis.__WEBRTC__ = { RTCPeerConnection, RTCSessionDescription, RTCIceCandidate };
globalThis.__MEDIA_DEVICES__ = mediaDevices;

const DEFAULT_SIGNALING_URL = 'https://voice-yok-proxy-production.up.railway.app';

const { width, height } = Dimensions.get('window');
const CLICK_SOUND = require('./assets/click.mp3');
const REQUEST_PREFIX = '__CHAT_REQUEST__:';

const STORAGE_KEYS = {
  theme: '@vy_theme_v2',
  callsign: '@vy_callsign',
  code: '@vy_code',
  name: '@vy_name',
  avatar: '@vy_avatar',
  contacts: '@vy_contacts',
  lobbies: '@vy_lobbies',
  language: '@vy_language',
  blocked: '@vy_blocked',
  privateMessages: '@vy_private_messages',
};

const LANG = {
  ru: {
    settings: 'Настройки', design: 'ОФОРМЛЕНИЕ', designDesc: 'Настрой акцент под себя',
    hue: 'Оттенок', sat: 'Насыщенность', bright: 'Яркость', reset: 'Сбросить',
    glass: 'МАТОВОЕ СТЕКЛО', glassDesc: 'Размытие фона', glassBlur: 'Сила размытия',
    glassBlurHint: '0 — выкл, 100 — макс', micTest: 'ПРОВЕРКА МИКРОФОНА',
    micTestDesc: 'Нажмите — запишется 3 секунды', recording: 'Запись',
    language: 'ЯЗЫК', signalUrl: 'Адрес узла сигналинга',
    signalUrlHint: 'HTTP/HTTPS-адрес без / на конце (пусто — локальный режим)',
    saveUrl: 'Сохранить адрес', autoRefreshNode: 'Автообновить узел', signalStatus: 'Статус сигналинга',
    friends: 'Друзья', rooms: 'Комнаты', create: 'Создать', noRooms: 'Нет комнат',
    addFriend: 'Добавь друга по ID', call: 'Звонок', participants: 'Участники',
    invite: 'Пригласить', copyId: 'Копировать ID', copied: 'Скопировано',
    saved: 'Сохранено',
    enterId: 'Введите ID', cannotAddSelf: 'Нельзя добавить себя',
    roomName: 'Название комнаты', changeNick: 'Сменить ник', newNick: 'Новый ник',
    callsign: 'Позывной', peer: 'Собеседник', waiting: 'Ожидание...',
    cancel: 'Отмена', save: 'Сохранить', nameTaken: 'Название занято',
    micErr: 'Нет доступа к микрофону', galErr: 'Нужен доступ к галерее',
    noContacts: 'Нет друзей', search: 'Поиск по ID...', writeMsg: 'Сообщение...',
    roomFull: 'Комната заполнена (15/15)', joinRoom: 'Войти', roomCode: 'Код комнаты',
    leaveRoom: 'Выйти', typeMsg: 'Введите сообщение...', close: 'Закрыть',
    inviteSent: 'Приглашение отправлено', createGroup: 'Создать группу',
    groupName: 'Название группы', was: 'был(а) рядом в', online: 'в сети',
    block: 'Заблокировать', unblock: 'Разблокировать', blockErr: 'Пользователь заблокирован',
    startChat: 'Начните переписку', now: 'сейчас', requestSent: 'Запрос отправлен',
    micOn: 'Мик вкл', micOff: 'Мик выкл',
    meshNote: 'Внешний mesh (EasyTier / ZeroTier) остаётся отдельным переключателем для игры',
    you: 'ВЫ', connected: 'Подключено',
  },
  en: {
    settings: 'Settings', design: 'STYLE', designDesc: 'Tune the accent',
    hue: 'Hue', sat: 'Saturation', bright: 'Brightness', reset: 'Reset',
    glass: 'GLASS EFFECT', glassDesc: 'Blur background', glassBlur: 'Blur strength',
    glassBlurHint: '0 — off, 100 — max', micTest: 'MIC TEST',
    micTestDesc: 'Tap — 3s recording', recording: 'Recording',
    language: 'LANGUAGE', signalUrl: 'Signal node URL',
    signalUrlHint: 'HTTP/HTTPS URL without trailing slash (empty for local mode)',
    saveUrl: 'Save URL', autoRefreshNode: 'Auto-refresh node', signalStatus: 'Signal status',
    friends: 'Friends', rooms: 'Rooms', create: 'Create', noRooms: 'No rooms',
    addFriend: 'Add friend by ID', call: 'Call', participants: 'Participants',
    invite: 'Invite', copyId: 'Copy ID', copied: 'Copied',
    saved: 'Saved',
    enterId: 'Enter ID', cannotAddSelf: 'Cannot add yourself',
    roomName: 'Room name', changeNick: 'Change nick', newNick: 'New nick',
    callsign: 'Callsign', peer: 'Peer', waiting: 'Waiting...',
    cancel: 'Cancel', save: 'Save', nameTaken: 'Name taken',
    micErr: 'No mic', galErr: 'Need gallery',
    noContacts: 'No friends', search: 'Search by ID...', writeMsg: 'Message...',
    roomFull: 'Room full (15/15)', joinRoom: 'Join', roomCode: 'Room code',
    leaveRoom: 'Leave', typeMsg: 'Type...', close: 'Close',
    inviteSent: 'Invite sent', createGroup: 'Create group',
    groupName: 'Group name', was: 'was around at', online: 'online',
    block: 'Block', unblock: 'Unblock', blockErr: 'User blocked',
    startChat: 'Start chat', now: 'now', requestSent: 'Request sent',
    micOn: 'Mic on', micOff: 'Mic off',
    meshNote: 'External mesh (EasyTier / ZeroTier) stays separate for game traffic',
    you: 'YOU', connected: 'Connected',
  },
};

const DEFAULT_THEME = { h: 224, s: 0.76, l: 0.62, glass: false, blur: 36 };

function normalizeTheme(raw) {
  if (!raw || typeof raw !== 'object') return DEFAULT_THEME;
  const h = Number.isFinite(Number(raw.h)) ? Math.max(0, Math.min(360, Number(raw.h))) : DEFAULT_THEME.h;
  const s = Number.isFinite(Number(raw.s)) ? Math.max(0, Math.min(1, Number(raw.s))) : DEFAULT_THEME.s;
  const l = Number.isFinite(Number(raw.l)) ? Math.max(0.2, Math.min(0.85, Number(raw.l))) : DEFAULT_THEME.l;
  const blur = Number.isFinite(Number(raw.blur)) ? Math.max(0, Math.min(100, Number(raw.blur))) : DEFAULT_THEME.blur;
  const glass = typeof raw.glass === 'boolean' ? raw.glass : DEFAULT_THEME.glass;
  return { h, s, l, glass, blur };
}

function hslToRgba(h, s, l, a) {
  h /= 360;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const r = Math.round(f(h + 1 / 3) * 255);
  const g = Math.round(f(h) * 255);
  const b = Math.round(f(h - 1 / 3) * 255);
  return `rgba(${r},${g},${b},${a})`;
}

function themeToColors(th) {
  const { h, s, l } = normalizeTheme(th);
  return {
    bg: '#121214',
    surface: '#1c1c1f',
    card: '#202024',
    card2: '#2a2a30',
    border: 'rgba(255,255,255,0.08)',
    primary: hslToRgba(h, s, l, 1),
    primarySoft: hslToRgba(h, s, l, 0.22),
    green: '#2fbf71',
    greenSoft: 'rgba(47,191,113,0.18)',
    red: '#e5484d',
    redSoft: 'rgba(229,72,77,0.18)',
    text: '#f2f2f5',
    muted: '#9b9da6',
    bubbleMe: hslToRgba(h, s, l, 0.28),
    bubbleOther: '#242429',
  };
}

const genCallsign = () =>
  `10.${Math.floor(Math.random() * 90) + 10}.${Math.floor(Math.random() * 90) + 10}.${Math.floor(Math.random() * 9) + 1}`;
const genUserId = () => {
  const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 8; i++) s += c[Math.floor(Math.random() * c.length)];
  return s;
};
const genRoomId = () => Math.random().toString(36).substring(2, 8).toUpperCase();
const fmtTime = (s) => `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;
const fmtLastSeen = (ts) => {
  if (!ts) return '';
  const d = new Date(ts);
  if (Date.now() - ts < 60000) return 'online';
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
};

const DEFAULT_ICE_SERVERS = [
  { urls: 'stun:stun.yandex.ru:3478' },
  { urls: 'stun:stun.mail.ru:3478' },
  { urls: 'stun:stun.vk.com:3478' },
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turn:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turn:openrelay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' },
];

function useAudioPlayer() {
  const s = useRef(null);
  const v = useRef(1);
  return useMemo(() => ({
    async replace(src) {
      if (s.current) { try { await s.current.unloadAsync(); } catch (e) {} }
      const { sound } = await Audio.Sound.createAsync(src, { shouldPlay: false, volume: v.current });
      s.current = sound;
    },
    play() { if (s.current) s.current.playAsync(); },
    pause() { if (s.current) s.current.pauseAsync(); },
    seekTo(p) { if (s.current) s.current.setPositionAsync(p); },
    get volume() { return v.current; },
    set volume(x) { v.current = x; if (s.current) s.current.setVolumeAsync(x); },
  }), []);
}

function useAudioRecorder(opts) {
  const r = useRef(null);
  const u = useRef(null);
  return useMemo(() => ({
    get uri() { return u.current; },
    async prepareToRecordAsync() {
      if (r.current) { try { await r.current.stopAndUnloadAsync(); } catch (e) {} }
      const x = new Audio.Recording();
      await x.prepareToRecordAsync(opts);
      r.current = x;
    },
    record() { if (r.current) r.current.startRecordingAsync(); },
    async stop() {
      if (r.current) {
        await r.current.stopAndUnloadAsync();
        u.current = r.current.getURI();
        r.current = null;
      }
    },
  }), []);
}

const cardBaseStyle = {
  borderRadius: 20,
  overflow: 'hidden',
  borderWidth: 1,
  borderColor: 'rgba(255,255,255,0.08)',
  backgroundColor: '#1f1f23',
};

const SurfaceCard = ({ style, children, glass = false, intensity = 36 }) => (
  <View style={[cardBaseStyle, style]}>
    {glass && <BlurView intensity={intensity} tint="dark" style={StyleSheet.absoluteFill} />}
    <View style={{ position: 'relative', zIndex: 1, width: '100%' }}>{children}</View>
  </View>
);

const ActionButton = ({ onPress, style, wrapperStyle, children, disabled = false }) => {
  const scale = useRef(new Animated.Value(1)).current;
  return (
    <Animated.View style={[{ transform: [{ scale }] }, wrapperStyle]}>
      <Pressable
        disabled={disabled}
        onPressIn={() => {
          Vibration.vibrate(6);
          Animated.spring(scale, { toValue: 0.96, useNativeDriver: true, speed: 50, bounciness: 0 }).start();
        }}
        onPressOut={() => Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 24, bounciness: 6 }).start()}
        onPress={onPress}
        style={[
          {
            minHeight: 42,
            borderRadius: 14,
            paddingHorizontal: 14,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
          },
          style,
          disabled && { opacity: 0.5 },
        ]}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
};

const Slider = ({ value, onChange, min = 0, max = 1, step = 0, label, color, textColor, trackColor }) => {
  const trackRef = useRef(null);
  const trackPos = useRef({ x: 0, width: width - 80 });
  const pct = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const setFromPageX = (pageX) => {
    const local = Math.max(0, Math.min(trackPos.current.width, pageX - trackPos.current.x));
    let v = min + (local / trackPos.current.width) * (max - min);
    if (step) v = Math.round(v / step) * step;
    onChange(v);
  };
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (e) => setFromPageX(e.nativeEvent.pageX),
    onPanResponderMove: (e) => setFromPageX(e.nativeEvent.pageX),
  }), [min, max, step]);

  return (
    <View style={{ marginVertical: 10 }}>
      <Text style={{ color: textColor, fontSize: 12, fontWeight: '600', marginBottom: 8 }}>{label}</Text>
      <View
        ref={trackRef}
        onLayout={() => {
          trackRef.current?.measureInWindow((x, y, ww) => {
            trackPos.current = { x, width: ww || width - 80 };
          });
        }}
        style={{ height: 32, justifyContent: 'center' }}
        {...pan.panHandlers}
      >
        <View style={{ height: 6, borderRadius: 3, backgroundColor: trackColor }}>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: color, width: `${pct * 100}%` }} />
        </View>
        <View
          style={{
            position: 'absolute',
            left: `${pct * 100}%`,
            width: 20,
            height: 20,
            borderRadius: 10,
            backgroundColor: color,
            marginLeft: -10,
            borderWidth: 2,
            borderColor: '#fff',
          }}
        />
      </View>
    </View>
  );
};

export default function App() {
  const [theme, setTheme] = useState(DEFAULT_THEME);
  const [themeLoaded, setThemeLoaded] = useState(false);
  const [screen, setScreen] = useState('main');
  const [tab, setTab] = useState('home');
  const [profileTab, setProfileTab] = useState('main');
  const [name, setName] = useState('');
  const [userCode, setUserCode] = useState('');
  const [avatar, setAvatar] = useState(null);
  const [myLocalIp, setMyLocalIp] = useState('');
  const [signalUrlInput, setSignalUrlInput] = useState(DEFAULT_SIGNALING_URL);
  const [signalStatus, setSignalStatus] = useState('configured');
  const [contacts, setContacts] = useState([]);
  const [blocked, setBlocked] = useState([]);
  const [activeChat, setActiveChat] = useState(null);
  const [peerUser, setPeerUser] = useState(null);
  const [privateMessages, setPrivateMessages] = useState({});
  const [msg, setMsg] = useState('');
  const [lobbies, setLobbies] = useState([]);
  const [roomCode, setRoomCode] = useState('');
  const [roomName, setRoomName] = useState('');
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
  const [callPillPos, setCallPillPos] = useState({ x: 24, y: 235 });
  const [roomMinimized, setRoomMinimized] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const [myMicOn, setMyMicOn] = useState(true);
  const [connectionToast, setConnectionToast] = useState(null);
  const [chatVoiceRecording, setChatVoiceRecording] = useState(false);
  const [chatVoiceDuration, setChatVoiceDuration] = useState(0);
  const [language, setLanguage] = useState('ru');
  const [testRecording, setTestRecording] = useState(false);
  const [testDuration, setTestDuration] = useState(0);
  const [isInRoom, setIsInRoom] = useState(false);
  const [roomParticipants, setRoomParticipants] = useState([]);
  const [roomChatMessages, setRoomChatMessages] = useState([]);
  const [roomChatInput, setRoomChatInput] = useState('');
  const [pendingRequest, setPendingRequest] = useState(null);
  const [participantsExpanded, setParticipantsExpanded] = useState(true);
  const [remoteMicStates, setRemoteMicStates] = useState({});
  const [remoteStreams, setRemoteStreams] = useState({});
  const [connStates, setConnStates] = useState({});

  const colors = useMemo(() => themeToColors(theme), [theme]);
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const t = LANG[language] || LANG.ru;

  const signalingClientRef = useRef(null);
  const peerConnection = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const chatFlatListRef = useRef(null);
  const roomChatFlatListRef = useRef(null);
  const unsubParticipants = useRef(null);
  const unsubMessages = useRef(null);
  const unsubSignal = useRef(null);
  const unsubPeer = useRef(null);
  const unsubPriv = useRef(null);
  const clickPlayer = useAudioPlayer();
  const clickReady = useRef(false);
  const clickBusy = useRef(false);
  const lastClickAt = useRef(0);
  const chatVoiceRecorder = useAudioRecorder(Audio.RecordingOptionsPresets.HIGH_QUALITY);
  const chatVoiceTimer = useRef(null);
  const testRecorder = useAudioRecorder(Audio.RecordingOptionsPresets.HIGH_QUALITY);
  const testPlayer = useAudioPlayer();
  const testTimer = useRef(null);
  const callTimer = useRef(null);
  const isMounted = useRef(true);
  const isRecordingRef = useRef(false);
  const callPillDrag = useRef({ startX: 0, startY: 0, curX: 24, curY: 235 });

  const callPillPan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (e) => {
      callPillDrag.current = { startX: e.nativeEvent.pageX, startY: e.nativeEvent.pageY, curX: callPillPos.x, curY: callPillPos.y };
    },
    onPanResponderMove: (e) => {
      const dx = e.nativeEvent.pageX - callPillDrag.current.startX;
      const dy = e.nativeEvent.pageY - callPillDrag.current.startY;
      setCallPillPos({
        x: Math.max(0, Math.min(width - 170, callPillDrag.current.curX + dx)),
        y: Math.max(0, Math.min(height - 140, callPillDrag.current.curY + dy)),
      });
    },
  }), [callPillPos]);

  const updateTheme = useCallback((patchOrFn) => {
    setTheme((prev) => {
      const next = normalizeTheme(typeof patchOrFn === 'function' ? patchOrFn(prev) : { ...prev, ...patchOrFn });
      AsyncStorage.setItem(STORAGE_KEYS.theme, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const showConnectionToast = (message, type = 'success') => {
    setConnectionToast({ message, type });
    setTimeout(() => setConnectionToast(null), 2500);
  };

  const saveThemeExplicit = useCallback(async () => {
    playClick();
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.theme, JSON.stringify(normalizeTheme(theme)));
      showConnectionToast(`${t.saved}: ${t.design}`);
    } catch (e) {
      showConnectionToast('Ошибка', 'error');
    }
  }, [theme, t.saved, t.design]);

  useEffect(() => {
    isMounted.current = true;
    return () => { isMounted.current = false; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await clickPlayer.replace(CLICK_SOUND);
        clickPlayer.volume = 0;
        clickPlayer.play();
        setTimeout(() => {
          if (cancelled) return;
          try { clickPlayer.pause(); clickPlayer.volume = 1; clickReady.current = true; } catch (e) {}
        }, 180);
      } catch (e) {}
    })();
    return () => { cancelled = true; };
  }, [clickPlayer]);

  useEffect(() => {
    if (isInCall) callTimer.current = setInterval(() => setCallDuration((p) => p + 1), 1000);
    else { clearInterval(callTimer.current); setCallDuration(0); }
    return () => clearInterval(callTimer.current);
  }, [isInCall]);

  useEffect(() => {
    (async () => {
      try {
        setScreen('main');
        setIsInRoom(false);
        setRoomMinimized(false);
        setRoomCode('');
        setRoomName('');
        setIsInCall(false);
        setCallMinimized(false);
        setLobbies([]);
        await AsyncStorage.removeItem(STORAGE_KEYS.lobbies).catch(() => {});

        let sc = await AsyncStorage.getItem(STORAGE_KEYS.callsign);
        if (!sc) { sc = genCallsign(); await AsyncStorage.setItem(STORAGE_KEYS.callsign, sc); }
        setMyLocalIp(sc);

        let code = await AsyncStorage.getItem(STORAGE_KEYS.code);
        if (!code) { code = genUserId(); await AsyncStorage.setItem(STORAGE_KEYS.code, code); }
        setUserCode(code);

        const sn = await AsyncStorage.getItem(STORAGE_KEYS.name);
        if (sn) setName(sn); else setShowOnboarding(true);

        const sa = await AsyncStorage.getItem(STORAGE_KEYS.avatar);
        if (sa) setAvatar(sa);
        const sc2 = await AsyncStorage.getItem(STORAGE_KEYS.contacts);
        if (sc2) setContacts(JSON.parse(sc2));
        const sg = await AsyncStorage.getItem(STORAGE_KEYS.language);
        if (sg === 'ru' || sg === 'en') setLanguage(sg);
        const sb = await AsyncStorage.getItem(STORAGE_KEYS.blocked);
        if (sb) setBlocked(JSON.parse(sb));
        const spm = await AsyncStorage.getItem(STORAGE_KEYS.privateMessages);
        if (spm) setPrivateMessages(JSON.parse(spm));

        const rawTheme = await AsyncStorage.getItem(STORAGE_KEYS.theme);
        if (rawTheme) {
          setTheme(normalizeTheme(JSON.parse(rawTheme)));
        }
        setThemeLoaded(true);

        const manual = await loadManualOverride();
        const storedUrl = normalizeSignalUrl(await loadSignalUrl());
        const preferred = manual || storedUrl || DEFAULT_SIGNALING_URL;
        const resolved = await resolveBestSignalUrl({ manualOverride: preferred, preferManual: true });
        await setSignalUrl(resolved.url);
        setSignalUrlInput(resolved.url);
        setSignalStatus(resolved.online ? 'online' : 'timeout');
      } catch (e) {
        setThemeLoaded(true);
      }
    })();
  }, []);

  useEffect(() => {
    if (!themeLoaded) return;
    AsyncStorage.setItem(STORAGE_KEYS.theme, JSON.stringify(normalizeTheme(theme))).catch(() => {});
  }, [theme, themeLoaded]);

  useEffect(() => {
    if (!userCode || !name) return;
    registerUser(userCode, { name, avatar, callsign: myLocalIp }).catch(() => {});
    const iv = setInterval(() => updateUser(userCode, { lastSeen: Date.now() }).catch(() => {}), 30000);
    return () => clearInterval(iv);
  }, [userCode, name, avatar, myLocalIp]);

  const cleanupRoomListeners = useCallback(() => {
    if (signalingClientRef.current) {
      try { signalingClientRef.current.stopLoops(); } catch (e) {}
      signalingClientRef.current = null;
    }
    if (unsubParticipants.current) { try { unsubParticipants.current(); } catch (e) {} unsubParticipants.current = null; }
    if (unsubMessages.current) { try { unsubMessages.current(); } catch (e) {} unsubMessages.current = null; }
    if (unsubSignal.current) { try { unsubSignal.current(); } catch (e) {} unsubSignal.current = null; }
  }, []);

  const cleanupRoom = useCallback(async () => {
    cleanupRoomListeners();
    if (roomCode && userCode) {
      try { await fbLeaveRoom(roomCode, userCode); await clearSignals(roomCode, userCode); } catch (e) {}
    }
    if (peerConnection.current) { try { peerConnection.current.close(); } catch (e) {} peerConnection.current = null; }
    if (localStreamRef.current) { try { localStreamRef.current.getTracks().forEach((x) => x.stop()); } catch (e) {} localStreamRef.current = null; }
    if (remoteStreamRef.current) { try { remoteStreamRef.current.getTracks().forEach((x) => x.stop()); } catch (e) {} remoteStreamRef.current = null; }
    setRoomParticipants([]);
    setRoomChatMessages([]);
    setRemoteStreams({});
    setConnStates({});
    setIsInRoom(false);
    setIsInCall(false);
    setCallMinimized(false);
    setRoomCode('');
    setRoomName('');
    setRoomMinimized(false);
    setRemoteMicStates({});
    setLobbies([]);
    await AsyncStorage.removeItem(STORAGE_KEYS.lobbies).catch(() => {});
  }, [cleanupRoomListeners, roomCode, userCode]);

  const startRoomListeners = useCallback(async (roomId) => {
    cleanupRoomListeners();
    setRoomChatMessages([]);
    const baseUrl = normalizeSignalUrl(getSignalUrl() || signalUrlInput || DEFAULT_SIGNALING_URL);

    if (baseUrl) {
      const client = new SignalingClient({
        baseUrl,
        roomId,
        peerId: userCode,
        name: name || userCode,
        callsign: myLocalIp || '',
        iceServers: DEFAULT_ICE_SERVERS,
      });
      if (localStreamRef.current) {
        client.setLocalStream(localStreamRef.current);
      }
      signalingClientRef.current = client;
      client.startLoops({
        onStatusChange: (st) => {
          if (isMounted.current) setSignalStatus(st);
        },
        onPeers: (peers) => {
          if (!isMounted.current) return;
          const normalized = (Array.isArray(peers) ? peers : []).map((p) => ({
            ...p,
            peerId: p.peerId || p.id,
            name: p.name || p.peerId || p.id,
            callsign: p.callsign || '',
          }));
          setRoomParticipants(normalized);
        },
        onRemoteStream: (remoteId, stream) => {
          if (!isMounted.current) return;
          stream.getAudioTracks?.().forEach((tr) => { tr.enabled = true; });
          remoteStreamRef.current = stream;
          setRemoteStreams((prev) => ({ ...prev, [remoteId]: stream }));
        },
        onChatMessage: (m) => {
          if (!isMounted.current) return;
          setRoomChatMessages((prev) => {
            if (prev.some((x) => x.id === m.id)) return prev;
            const next = [...prev, {
              ...m,
              isMe: m.peerId === userCode,
              time: m.timestamp ? new Date(m.timestamp).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '',
            }];
            setTimeout(() => { try { roomChatFlatListRef.current?.scrollToEnd({ animated: false }); } catch (_) {} }, 60);
            return next;
          });
        },
        onMicState: (fromId, micOn) => {
          if (!isMounted.current) return;
          setRemoteMicStates((prev) => ({ ...prev, [fromId]: micOn }));
        },
        onConnState: (remoteId, st) => {
          if (!isMounted.current) return;
          setConnStates((prev) => ({ ...prev, [remoteId]: st }));
        },
      });
    } else {
      try {
        if (!peerConnection.current && localStreamRef.current) {
          peerConnection.current = new RTCPeerConnection({ iceServers: DEFAULT_ICE_SERVERS });
          localStreamRef.current.getTracks().forEach((x) => peerConnection.current.addTrack(x, localStreamRef.current));
          peerConnection.current.onicecandidate = (ev) => {
            if (ev.candidate && roomId) sendSignal(roomId, userCode, { candidate: ev.candidate });
          };
          peerConnection.current.ontrack = (ev) => {
            if (ev.streams && ev.streams[0]) remoteStreamRef.current = ev.streams[0];
          };
        }
      } catch (e) {}

      unsubParticipants.current = onParticipants(roomId, (l) => setRoomParticipants(l));
      unsubSignal.current = onSignal(roomId, userCode, async (sig) => {
        try {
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
            setRemoteMicStates((prev) => ({ ...prev, [sig.from]: sig.micOn }));
          }
        } catch (e) {}
      });
      unsubMessages.current = onRoomMessages(roomId, (l) => {
        setRoomChatMessages(l.map((m) => ({
          ...m,
          isMe: m.peerId === userCode,
          time: m.timestamp ? new Date(m.timestamp).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '',
        })));
        setTimeout(() => { try { roomChatFlatListRef.current?.scrollToEnd({ animated: false }); } catch (e) {} }, 100);
      });
    }
  }, [cleanupRoomListeners, myLocalIp, name, signalUrlInput, userCode]);

  useEffect(() => {
    if (signalStatus !== 'timeout' && signalStatus !== 'error') return;
    let cancelled = false;
    const tId = setTimeout(async () => {
      const current = normalizeSignalUrl(getSignalUrl() || signalUrlInput);
      const resolved = await resolveBestSignalUrl({ manualOverride: current, preferManual: false });
      if (cancelled || !resolved.online || resolved.url === current) return;
      await setSignalUrl(resolved.url);
      setSignalUrlInput(resolved.url);
      setSignalStatus('online');
      showConnectionToast(`Узел обновлён: ${resolved.url}`);
      if (isInRoom && roomCode) startRoomListeners(roomCode);
    }, 3000);
    return () => { cancelled = true; clearTimeout(tId); };
  }, [signalStatus, signalUrlInput, isInRoom, roomCode, startRoomListeners]);

  const startRoomCall = useCallback(async () => {
    setIsInCall(true);
    setCallMinimized(false);
    setScreen('call');
    try {
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        staysActiveInBackground: true,
        shouldDuckAndroid: false,
        playThroughEarpieceAndroid: false,
      });
      if (!localStreamRef.current) {
        localStreamRef.current = await mediaDevices.getUserMedia({ audio: true, video: false });
      }
      localStreamRef.current.getAudioTracks().forEach((t) => { t.enabled = myMicOn; });
      const client = signalingClientRef.current;
      if (client) {
        client.setLocalStream(localStreamRef.current);
        await client.sendMicState(myMicOn);
        for (const p of roomParticipants) {
          const remoteId = p.peerId || p.id;
          if (remoteId && remoteId !== userCode && String(userCode) < String(remoteId)) {
            await client.callPeer(remoteId, localStreamRef.current, RTCPeerConnection, RTCSessionDescription);
          }
        }
      }
    } catch (e) {}
  }, [myMicOn, roomParticipants, userCode]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background') {
        if (!isInCall) {
          cleanupRoomListeners();
          setSignalStatus('background');
        }
      } else if (nextState === 'active') {
        const curUrl = getSignalUrl();
        setSignalStatus(curUrl ? 'configured' : 'local');
        if (isInRoom && roomCode && !signalingClientRef.current) startRoomListeners(roomCode);
      }
    });
    return () => sub.remove();
  }, [cleanupRoomListeners, isInCall, isInRoom, roomCode, startRoomListeners]);

  const playClick = useCallback(() => {
    if (!clickReady.current) return;
    const n = Date.now();
    if (n - lastClickAt.current < 40 || clickBusy.current) return;
    lastClickAt.current = n;
    clickBusy.current = true;
    try { clickPlayer.seekTo(0); clickPlayer.play(); } catch (e) {}
    setTimeout(() => { clickBusy.current = false; }, 70);
  }, [clickPlayer]);

  const copyToClipboard = (text) => {
    playClick();
    Clipboard.setString(text);
    showConnectionToast(`${t.copied}: ${text}`);
  };

  const savePrivateMessages = async (nm) => {
    setPrivateMessages(nm);
    try { await AsyncStorage.setItem(STORAGE_KEYS.privateMessages, JSON.stringify(nm)); } catch (e) {}
  };

  const handleSaveSignalUrl = async () => {
    playClick();
    const clean = normalizeSignalUrl(signalUrlInput);
    await saveManualOverride(clean);
    await setSignalUrl(clean);
    setSignalUrlInput(clean);
    setSignalStatus(clean ? 'configured' : 'local');
    showConnectionToast(`${t.saved}: ${clean || 'local'}`);
    if (isInRoom && roomCode) startRoomListeners(roomCode);
  };

  const handleAutoRefreshNode = useCallback(async () => {
    playClick();
    const current = normalizeSignalUrl(getSignalUrl() || signalUrlInput);
    const resolved = await resolveBestSignalUrl({ manualOverride: current, preferManual: false });
    await saveManualOverride('');
    await setSignalUrl(resolved.url);
    setSignalUrlInput(resolved.url);
    setSignalStatus(resolved.online ? 'online' : 'timeout');
    showConnectionToast(
      resolved.online ? `Узел: ${resolved.url}` : 'Живой узел не найден',
      resolved.online ? 'success' : 'error'
    );
    if (isInRoom && roomCode) startRoomListeners(roomCode);
  }, [isInRoom, playClick, roomCode, signalUrlInput, startRoomListeners]);

  const renderToast = () => connectionToast ? (
    <View style={[styles.toast, { backgroundColor: connectionToast.type === 'success' ? colors.green : colors.red }]}>
      <Text style={{ color: '#fff', fontWeight: '700' }}>{connectionToast.message}</Text>
    </View>
  ) : null;

  const openLobby = (lobby) => {
    if (!lobby?.id || !isInRoom || roomCode !== lobby.id) return;
    playClick();
    setRoomMinimized(false);
    setScreen('room');
  };

  const createRoom = async () => {
    const title = newRoomName.trim();
    if (!title) return Alert.alert(t.enterId);
    playClick();
    const roomId = genRoomId();
    const user = { id: userCode, name, avatar, callsign: myLocalIp };
    try {
      const stream = await mediaDevices.getUserMedia({ audio: true, video: false });
      localStreamRef.current = stream;
      try { await fbCreateRoom(roomId, title, user); } catch (_) {}
      const nl = { id: roomId, title, ip: myLocalIp, players: 1, max: 15 };
      setLobbies([nl]);
      setRoomCode(roomId);
      setRoomName(title);
      setIsInRoom(true);
      setRoomMinimized(false);
      setShowCreateModal(false);
      setNewRoomName('');
      setScreen('room');
      await startRoomListeners(roomId);
      if (signalingClientRef.current) signalingClientRef.current.setLocalStream(stream);
    } catch (e) {
      Alert.alert('Ошибка', e.message || 'Не удалось создать');
      if (localStreamRef.current) { localStreamRef.current.getTracks().forEach((x) => x.stop()); localStreamRef.current = null; }
    }
  };

  const joinRoom = async () => {
    const code = joinRoomCode.trim().toUpperCase();
    if (!code) return Alert.alert(t.enterId);
    playClick();
    const user = { id: userCode, name, avatar, callsign: myLocalIp };
    try {
      const stream = await mediaDevices.getUserMedia({ audio: true, video: false });
      localStreamRef.current = stream;
      let info = { roomName: code };
      try { info = await fbJoinRoom(code, user); } catch (_) {}
      setRoomCode(code);
      setRoomName(info.roomName || code);
      setIsInRoom(true);
      setRoomMinimized(false);
      setShowJoinModal(false);
      setJoinRoomCode('');
      setScreen('room');
      await startRoomListeners(code);
      if (signalingClientRef.current) signalingClientRef.current.setLocalStream(stream);
      const nl = { id: code, title: info.roomName || code, ip: myLocalIp, players: 1, max: 15 };
      setLobbies([nl]);
    } catch (e) {
      Alert.alert('Ошибка', e.message || 'Не удалось войти');
      if (localStreamRef.current) { localStreamRef.current.getTracks().forEach((x) => x.stop()); localStreamRef.current = null; }
    }
  };

  const leaveRoom = async () => {
    playClick();
    await cleanupRoom();
    setScreen('main');
  };

  const sendRoomChatMessage = async () => {
    if (!roomChatInput.trim() || !roomCode) return;
    playClick();
    const text = roomChatInput.trim();
    setRoomChatInput('');
    try {
      if (signalingClientRef.current) {
        await signalingClientRef.current.sendChatMessage(text);
      } else {
        await sendRoomMessage(roomCode, { peerId: userCode, name, text });
      }
    } catch (e) {
      Alert.alert('Ошибка отправки');
    }
  };

  const toggleRoomMic = () => {
    playClick();
    const n = !myMicOn;
    setMyMicOn(n);
    if (localStreamRef.current) {
      try { localStreamRef.current.getAudioTracks().forEach((x) => { x.enabled = n; }); } catch (e) {}
    }
    if (signalingClientRef.current) {
      signalingClientRef.current.sendMicState(n);
    } else if (roomCode) {
      try { sendSignal(roomCode, userCode, { type: 'micState', from: userCode, micOn: n }); } catch (e) {}
    }
  };

  const testMic = async () => {
    playClick();
    if (testRecording) {
      clearInterval(testTimer.current);
      try { await testRecorder.stop(); } catch (e) {}
      setTestRecording(false);
      const d = testDuration;
      setTestDuration(0);
      if (d > 0 && testRecorder.uri) {
        try { await testPlayer.replace({ uri: testRecorder.uri }); await testPlayer.play(); } catch (e) {}
      }
    } else {
      const st = await Audio.requestPermissionsAsync();
      if (!st.granted) { Alert.alert(t.micErr); return; }
      await Audio.setAudioModeAsync({ playsInSilentMode: true, allowsRecordingIOS: true });
      try { await testRecorder.prepareToRecordAsync(); testRecorder.record(); } catch (e) {}
      setTestRecording(true);
      setTestDuration(0);
      testTimer.current = setInterval(() => setTestDuration((p) => p + 1), 1000);
      setTimeout(() => {
        setTestRecording((prev) => {
          if (prev) {
            clearInterval(testTimer.current);
            try { testRecorder.stop(); } catch (e) {}
            setTestDuration(0);
            if (testRecorder.uri) {
              setTimeout(async () => {
                try { await testPlayer.replace({ uri: testRecorder.uri }); await testPlayer.play(); } catch (e) {}
              }, 300);
            }
            return false;
          }
          return prev;
        });
      }, 3000);
    }
  };

  const saveLanguage = async (l) => { playClick(); setLanguage(l); await AsyncStorage.setItem(STORAGE_KEYS.language, l); };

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
      chatVoiceTimer.current = setInterval(() => setChatVoiceDuration((p) => p + 1), 1000);
    } catch (e) { isRecordingRef.current = false; }
  };

  const chatVoicePressOut = async () => {
    if (!isRecordingRef.current) return;
    isRecordingRef.current = false;
    try {
      clearInterval(chatVoiceTimer.current);
      await chatVoiceRecorder.stop();
      const d = chatVoiceDuration;
      setChatVoiceRecording(false);
      setChatVoiceDuration(0);
      if (d < 1 || !activeChat) return;
      const vm = { id: Date.now().toString(), text: `${fmtTime(d)}`, sender: 'me', time: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }), isVoice: true, duration: d };
      try { await sendPrivateMessage(userCode, activeChat.code, { name, text: `${fmtTime(d)}`, isVoice: true, duration: d }); } catch (e) {}
      const cm = privateMessages[activeChat.code] || [];
      savePrivateMessages({ ...privateMessages, [activeChat.code]: [...cm, vm] });
    } catch (e) { setChatVoiceRecording(false); }
  };

  const pickAvatar = async () => {
    playClick();
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') { Alert.alert(t.galErr); return; }
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (!r.canceled && r.assets?.[0]?.uri) {
      setAvatar(r.assets[0].uri);
      await AsyncStorage.setItem(STORAGE_KEYS.avatar, r.assets[0].uri);
      if (userCode) updateUser(userCode, { avatar: r.assets[0].uri }).catch(() => {});
    }
  };

  const isContact = (code) => contacts.some((c) => c.code === code);

  const openPrivateChat = async (c) => {
    playClick();
    if (blocked.includes(c.code)) { Alert.alert(t.blockErr); return; }
    setActiveChat(c);
    setScreen('privateChat');
    setShowChatOptions(false);
    if (unsubPeer.current) { try { unsubPeer.current(); } catch (e) {} unsubPeer.current = null; }
    if (unsubPriv.current) { try { unsubPriv.current(); } catch (e) {} unsubPriv.current = null; }
    unsubPeer.current = onUser(c.code, (u) => { if (isMounted.current && u) setPeerUser(u); });
    unsubPriv.current = onPrivateMessages(userCode, c.code, (list) => {
      if (!isMounted.current) return;
      const mapped = list.map((m) => {
        const isReq = m.text && m.text.startsWith(REQUEST_PREFIX);
        const cleanText = isReq ? m.text.slice(REQUEST_PREFIX.length) : m.text;
        return { ...m, sender: m.senderId === userCode ? 'me' : 'other', isMe: m.senderId === userCode, time: m.timestamp ? new Date(m.timestamp).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '', text: cleanText, isRequest: isReq && m.senderId !== userCode };
      });
      setPrivateMessages((prev) => ({ ...prev, [c.code]: mapped }));
      const req = mapped.find((m) => m.isRequest && !m.isMe);
      if (req && !pendingRequest) setPendingRequest({ from: c.code, name: req.name || c.code, text: req.text });
      setTimeout(() => { try { chatFlatListRef.current?.scrollToEnd({ animated: false }); } catch (e) {} }, 100);
    });
  };

  const closeChat = () => {
    try { unsubPeer.current?.(); } catch (e) {}
    try { unsubPriv.current?.(); } catch (e) {}
    unsubPeer.current = null;
    unsubPriv.current = null;
    setActiveChat(null);
    setPeerUser(null);
    setPendingRequest(null);
    setScreen('main');
  };

  const addContactByCode = (code, info) => {
    if (code === userCode) return Alert.alert(t.cannotAddSelf);
    if (contacts.some((c) => c.code === code)) return;
    const nc = { code, name: info?.name || code, lastMsg: t.startChat, time: t.now, online: true, avatar: info?.avatar || null };
    const u = [nc, ...contacts];
    setContacts(u);
    AsyncStorage.setItem(STORAGE_KEYS.contacts, JSON.stringify(u));
  };

  const blockUser = async (code) => {
    playClick();
    const tc = code || activeChat?.code;
    if (!tc) return;
    const u = [...new Set([...blocked, tc])];
    setBlocked(u);
    await AsyncStorage.setItem(STORAGE_KEYS.blocked, JSON.stringify(u));
    const uc = contacts.filter((c) => c.code !== tc);
    setContacts(uc);
    await AsyncStorage.setItem(STORAGE_KEYS.contacts, JSON.stringify(uc));
    if (activeChat?.code === tc) closeChat();
  };

  const sendChatMessage = async () => {
    if (!msg.trim() || !activeChat) return;
    playClick();
    const text = msg.trim();
    setMsg('');
    const isUnknown = !isContact(activeChat.code) && !blocked.includes(activeChat.code);
    const finalText = isUnknown ? REQUEST_PREFIX + text : text;
    try { await sendPrivateMessage(userCode, activeChat.code, { name, text: finalText, isVoice: false }); } catch (e) { Alert.alert('Ошибка'); }
    if (isUnknown) showConnectionToast(t.requestSent);
  };

  const activeLobbies = useMemo(
    () => (isInRoom && roomCode ? lobbies.filter((l) => l.id === roomCode) : []),
    [isInRoom, roomCode, lobbies]
  );

  const callPillEl = isInCall && callMinimized ? (
    <View style={[styles.callPill, { left: callPillPos.x, top: callPillPos.y }]} {...callPillPan.panHandlers}>
      <ActionButton style={{ width: 38, height: 38, borderRadius: 19, paddingHorizontal: 0 }} onPress={() => { setCallMinimized(false); setScreen('call'); }}>
        <Ionicons name="call" size={18} color={colors.green} />
      </ActionButton>
      <ActionButton style={{ width: 38, height: 38, borderRadius: 19, paddingHorizontal: 0, backgroundColor: myMicOn ? colors.greenSoft : colors.redSoft }} onPress={toggleRoomMic}>
        <Ionicons name={myMicOn ? 'mic' : 'mic-off'} size={18} color={myMicOn ? colors.green : colors.red} />
      </ActionButton>
      <ActionButton style={{ width: 38, height: 38, borderRadius: 19, paddingHorizontal: 0, backgroundColor: colors.redSoft }} onPress={() => { setIsInCall(false); setCallMinimized(false); }}>
        <Ionicons name="close" size={18} color={colors.red} />
      </ActionButton>
    </View>
  ) : null;

  if (showOnboarding) {
    return (
      <SafeAreaView style={styles.container}>
        {renderToast()}
        <View style={styles.centerBox}>
          <MaterialCommunityIcons name="skull" size={68} color={colors.green} />
          <Text style={styles.logoBig}>voice yok</Text>
          <Text style={styles.mutedCenter}>Придумай ник — его увидят в комнатах</Text>
          <TextInput
            style={styles.onboardingInput}
            placeholder="Твой ник"
            placeholderTextColor="#b6b8c2"
            value={newNameInput}
            onChangeText={setNewNameInput}
            maxLength={20}
          />
          <ActionButton
            wrapperStyle={{ width: '100%' }}
            style={[styles.primaryBtn, { width: '100%', backgroundColor: colors.primary }]}
            onPress={async () => {
              const tr = newNameInput.trim();
              if (!tr) return Alert.alert('Введите ник');
              playClick();
              setName(tr);
              await AsyncStorage.setItem(STORAGE_KEYS.name, tr);
              setShowOnboarding(false);
              setNewNameInput('');
            }}
          >
            <Text style={styles.primaryBtnText}>Продолжить</Text>
          </ActionButton>
        </View>
      </SafeAreaView>
    );
  }

  if (screen === 'settings') {
    return (
      <SafeAreaView style={styles.container}>
        {renderToast()}
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.backBtn} onPress={() => setScreen('main')}>
            <Ionicons name="arrow-back" size={22} color={colors.text} />
            <Text style={styles.headerTitle}>{t.settings}</Text>
          </TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 90, gap: 14 }}>
          <SurfaceCard glass={theme.glass} intensity={theme.blur} style={styles.flatGroup}>
            <View style={styles.rowItem}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{t.signalStatus}</Text>
                <Text style={styles.rowSub}>{signalStatus} {getSignalUrl() ? `· ${getSignalUrl()}` : ''}</Text>
              </View>
            </View>
            <View style={styles.divider} />
            <View style={{ padding: 14, gap: 10 }}>
              <Text style={styles.rowTitle}>{t.signalUrl}</Text>
              <TextInput
                style={styles.flatInput}
                placeholder={DEFAULT_SIGNALING_URL}
                placeholderTextColor={colors.muted}
                value={signalUrlInput}
                onChangeText={setSignalUrlInput}
                autoCapitalize="none"
              />
              <Text style={styles.rowSub}>{t.signalUrlHint}</Text>
              <ActionButton wrapperStyle={{ width: '100%' }} style={[styles.primaryBtn, { width: '100%', backgroundColor: colors.primary }]} onPress={handleSaveSignalUrl}>
                <Text style={styles.primaryBtnText}>{t.saveUrl}</Text>
              </ActionButton>
              <ActionButton wrapperStyle={{ width: '100%' }} style={[styles.primaryBtn, { width: '100%', backgroundColor: colors.card2 }]} onPress={handleAutoRefreshNode}>
                <Text style={styles.primaryBtnText}>{t.autoRefreshNode}</Text>
              </ActionButton>
            </View>
          </SurfaceCard>

          <SurfaceCard glass={theme.glass} intensity={theme.blur} style={styles.flatGroup}>
            <View style={styles.rowItem}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{t.glass}</Text>
                <Text style={styles.rowSub}>{t.glassDesc}</Text>
              </View>
              <Switch value={theme.glass} onValueChange={(v) => updateTheme({ glass: v })} trackColor={{ false: colors.card2, true: colors.primary }} />
            </View>
            <View style={styles.divider} />
            <View style={{ padding: 14 }}>
              <Slider label={`${t.glassBlur} (${theme.blur})`} value={theme.blur} min={0} max={100} step={1} onChange={(v) => updateTheme({ blur: v })} color={colors.primary} textColor={colors.muted} trackColor={colors.card2} />
            </View>
          </SurfaceCard>

          <SurfaceCard glass={theme.glass} intensity={theme.blur} style={styles.flatGroup}>
            <View style={{ padding: 14, gap: 10 }}>
              <Text style={styles.rowTitle}>{t.design}</Text>
              <Slider label={t.hue} value={theme.h} min={0} max={360} step={1} onChange={(v) => updateTheme({ h: v })} color={colors.primary} textColor={colors.muted} trackColor={colors.card2} />
              <Slider label={t.sat} value={theme.s} min={0} max={1} onChange={(v) => updateTheme({ s: v })} color={colors.primary} textColor={colors.muted} trackColor={colors.card2} />
              <Slider label={t.bright} value={theme.l} min={0.25} max={0.8} onChange={(v) => updateTheme({ l: v })} color={colors.primary} textColor={colors.muted} trackColor={colors.card2} />
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                <ActionButton wrapperStyle={{ flex: 1 }} style={[styles.primaryBtn, { width: '100%', backgroundColor: colors.card2 }]} onPress={() => updateTheme(DEFAULT_THEME)}>
                  <Text style={styles.primaryBtnText}>{t.reset}</Text>
                </ActionButton>
                <ActionButton wrapperStyle={{ flex: 1 }} style={[styles.primaryBtn, { width: '100%', backgroundColor: colors.primary }]} onPress={saveThemeExplicit}>
                  <Text style={styles.primaryBtnText}>{t.save}</Text>
                </ActionButton>
              </View>
            </View>
          </SurfaceCard>

          <SurfaceCard glass={theme.glass} intensity={theme.blur} style={styles.flatGroup}>
            <View style={{ padding: 14, gap: 10 }}>
              <Text style={styles.rowTitle}>{t.micTest}</Text>
              <Text style={styles.rowSub}>{t.micTestDesc}</Text>
              <ActionButton wrapperStyle={{ width: '100%' }} style={[styles.primaryBtn, { width: '100%', backgroundColor: testRecording ? colors.redSoft : colors.greenSoft }]} onPress={testMic}>
                <Text style={[styles.primaryBtnText, { color: testRecording ? colors.red : colors.green }]}>
                  {testRecording ? `${t.recording}... ${testDuration}s` : t.micTest}
                </Text>
              </ActionButton>
            </View>
          </SurfaceCard>

          <SurfaceCard glass={theme.glass} intensity={theme.blur} style={styles.flatGroup}>
            <TouchableOpacity style={styles.rowItem} onPress={() => saveLanguage('ru')}>
              <Text style={styles.rowTitle}>Русский</Text>
              {language === 'ru' && <Ionicons name="checkmark" size={20} color={colors.green} />}
            </TouchableOpacity>
            <View style={styles.divider} />
            <TouchableOpacity style={styles.rowItem} onPress={() => saveLanguage('en')}>
              <Text style={styles.rowTitle}>English</Text>
              {language === 'en' && <Ionicons name="checkmark" size={20} color={colors.green} />}
            </TouchableOpacity>
          </SurfaceCard>
        </ScrollView>
        {callPillEl}
      </SafeAreaView>
    );
  }

  if (screen === 'call') {
    const others = roomParticipants.filter((p) => (p.peerId || p.id) !== userCode);
    return (
      <SafeAreaView style={styles.container}>
        {renderToast()}
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.backBtn} onPress={() => { setCallMinimized(true); setScreen('room'); }}>
            <Ionicons name="chevron-back" size={24} color={colors.text} />
            <Text style={styles.headerTitle}>{t.call} · {fmtTime(callDuration)}</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.callArea}>
          <SurfaceCard glass={theme.glass} intensity={theme.blur} style={styles.callCard}>
            <View style={{ padding: 14, gap: 6 }}>
              <Text style={styles.rowTitle}>{name}</Text>
              <Text style={styles.rowSub}>{myLocalIp}</Text>
              <ActionButton style={{ backgroundColor: myMicOn ? colors.greenSoft : colors.redSoft, marginTop: 8 }} onPress={toggleRoomMic}>
                <Ionicons name={myMicOn ? 'mic' : 'mic-off'} size={22} color={myMicOn ? colors.green : colors.red} />
              </ActionButton>
            </View>
          </SurfaceCard>
          {others.map((p) => {
            const pid = p.peerId || p.id;
            const cs = connStates[pid]?.connectionState || 'new';
            return (
              <SurfaceCard key={pid} glass={theme.glass} intensity={theme.blur} style={styles.callCard}>
                <View style={{ padding: 14, gap: 6 }}>
                  <Text style={styles.rowTitle}>{p.name}</Text>
                  <Text style={styles.rowSub}>{p.callsign || '—'}</Text>
                  <Text style={{ color: cs === 'connected' ? colors.green : colors.muted, fontSize: 12 }}>
                    {cs} · {remoteStreams[pid] ? 'audio' : 'no-audio'} · {remoteMicStates[pid] !== false ? t.micOn : t.micOff}
                  </Text>
                </View>
              </SurfaceCard>
            );
          })}
          {others.length === 0 && (
            <SurfaceCard glass={theme.glass} intensity={theme.blur} style={styles.callCard}>
              <View style={{ padding: 14 }}>
                <Text style={styles.rowTitle}>{t.peer}</Text>
                <Text style={styles.rowSub}>{t.waiting}</Text>
              </View>
            </SurfaceCard>
          )}
        </View>
        <View style={{ alignItems: 'center', paddingBottom: 32 }}>
          <ActionButton style={{ width: 62, height: 62, borderRadius: 31, backgroundColor: colors.red, paddingHorizontal: 0 }} onPress={() => { setIsInCall(false); setCallMinimized(false); setScreen('room'); }}>
            <Ionicons name="call" size={26} color="#fff" style={{ transform: [{ rotate: '135deg' }] }} />
          </ActionButton>
        </View>
      </SafeAreaView>
    );
  }

  if (screen === 'privateChat' && activeChat) {
    const chatMsgs = (privateMessages[activeChat.code] || []).filter((m) => !m.isRequest || m.isMe);
    const ls = peerUser ? fmtLastSeen(peerUser.lastSeen) : '';
    const isBlocked = blocked.includes(activeChat.code);
    const chatAvatar = peerUser?.avatar || activeChat?.avatar;
    return (
      <SafeAreaView style={styles.container}>
        {renderToast()}
        <View style={styles.chatHeader}>
          <TouchableOpacity onPress={closeChat} style={{ padding: 6 }}>
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </TouchableOpacity>
          <TouchableOpacity style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }} onPress={() => setShowProfile(true)}>
            <View style={styles.smallAvatar}>
              {chatAvatar ? <Image source={{ uri: chatAvatar }} style={styles.fillImg} /> : <Text style={styles.avatarLetter}>{(activeChat.name || '?')[0]}</Text>}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle} numberOfLines={1}>{peerUser?.name || activeChat.name}</Text>
              <Text style={styles.rowSub}>{ls === 'online' ? t.online : ls ? `${t.was} ${ls}` : ''}</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => { setIsInCall(true); setCallMinimized(false); setScreen('call'); }} style={{ padding: 6 }}>
            <Ionicons name="call" size={20} color={colors.green} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setShowChatOptions(true)} style={{ padding: 6 }}>
            <Ionicons name="ellipsis-vertical" size={20} color={colors.muted} />
          </TouchableOpacity>
        </View>
        <FlatList
          ref={chatFlatListRef}
          data={chatMsgs}
          keyExtractor={(i) => i.id}
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 14, paddingBottom: 20 }}
          renderItem={({ item }) => (
            <View style={[styles.msgBubble, item.isMe ? styles.msgMe : styles.msgOther]}>
              <Text style={styles.msgText}>{item.text}</Text>
              <Text style={styles.msgTime}>{item.time}</Text>
            </View>
          )}
        />
        {chatVoiceRecording && (
          <View style={styles.recPill}><Text style={{ color: '#fff', fontWeight: '700' }}>{fmtTime(chatVoiceDuration)}</Text></View>
        )}
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={styles.chatInputBar}>
            <TextInput style={styles.chatInput} placeholder={t.writeMsg} placeholderTextColor={colors.muted} value={msg} onChangeText={setMsg} multiline />
            <TouchableOpacity style={styles.micCircle} onPressIn={chatVoicePressIn} onPressOut={chatVoicePressOut}>
              <Ionicons name="mic" size={20} color="#fff" />
            </TouchableOpacity>
            <ActionButton style={{ width: 44, height: 44, borderRadius: 22, paddingHorizontal: 0, backgroundColor: msg.trim() ? colors.primary : colors.card2 }} onPress={sendChatMessage}>
              <Ionicons name="send" size={18} color="#fff" />
            </ActionButton>
          </View>
        </KeyboardAvoidingView>
        <Modal visible={showChatOptions} transparent animationType="fade" onRequestClose={() => setShowChatOptions(false)}>
          <Pressable style={styles.modalBg} onPress={() => setShowChatOptions(false)}>
            <SurfaceCard style={styles.modalCard}>
              <View style={{ padding: 12, gap: 6 }}>
                <TouchableOpacity style={styles.rowItem} onPress={() => { setShowChatOptions(false); blockUser(activeChat.code); }}>
                  <Text style={[styles.rowTitle, { color: isBlocked ? colors.green : colors.red }]}>{isBlocked ? t.unblock : t.block}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.rowItem} onPress={() => setShowChatOptions(false)}>
                  <Text style={styles.rowSub}>{t.cancel}</Text>
                </TouchableOpacity>
              </View>
            </SurfaceCard>
          </Pressable>
        </Modal>
        <Modal visible={showProfile} transparent animationType="fade" onRequestClose={() => setShowProfile(false)}>
          <Pressable style={styles.modalBg} onPress={() => setShowProfile(false)}>
            <SurfaceCard style={styles.modalCard}>
              <View style={{ padding: 20, alignItems: 'center', gap: 8 }}>
                <Text style={styles.modalTitle}>{peerUser?.name || activeChat.name}</Text>
                <Text style={styles.rowSub}>ID: {activeChat.code}</Text>
                {peerUser?.callsign && <Text style={{ color: colors.green, fontSize: 12 }}>{t.callsign}: {peerUser.callsign}</Text>}
              </View>
            </SurfaceCard>
          </Pressable>
        </Modal>
      </SafeAreaView>
    );
  }

  if (screen === 'room' && isInRoom) {
    return (
      <SafeAreaView style={styles.container}>
        {renderToast()}
        <View style={styles.roomHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.roomTitle} numberOfLines={1}>{roomName || 'Room'}</Text>
            <TouchableOpacity onPress={() => copyToClipboard(roomCode)}>
              <Text style={styles.rowSub}>ID: {roomCode} · {signalStatus}</Text>
            </TouchableOpacity>
          </View>
          <ActionButton style={{ backgroundColor: colors.card2, marginRight: 8 }} onPress={() => { setRoomMinimized(true); setScreen('main'); }}>
            <Ionicons name="chevron-down" size={20} color={colors.text} />
          </ActionButton>
          <ActionButton style={{ backgroundColor: colors.red }} onPress={leaveRoom}>
            <Text style={styles.primaryBtnText}>{t.leaveRoom}</Text>
          </ActionButton>
        </View>
        <ScrollView contentContainerStyle={{ padding: 14, gap: 12 }}>
          <SurfaceCard glass={theme.glass} intensity={theme.blur} style={styles.flatGroup}>
            <View style={{ padding: 14, gap: 10 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.rowTitle}>{t.participants} · {roomParticipants.length} / 15</Text>
                <Text style={{ color: colors.green, fontSize: 12, fontWeight: '700' }}>WebRTC</Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <ActionButton wrapperStyle={{ flex: 1 }} style={{ backgroundColor: colors.greenSoft }} onPress={startRoomCall}>
                  <Text style={{ color: colors.green, fontWeight: '700' }}>{t.call}</Text>
                </ActionButton>
                <ActionButton wrapperStyle={{ flex: 1 }} style={{ backgroundColor: colors.card2 }} onPress={() => copyToClipboard(roomCode)}>
                  <Text style={{ color: colors.text, fontWeight: '600' }} numberOfLines={1}>{t.copyId}</Text>
                </ActionButton>
                <ActionButton wrapperStyle={{ flex: 1 }} style={{ backgroundColor: colors.primarySoft }} onPress={() => setShowInviteModal(true)}>
                  <Text style={{ color: colors.primary, fontWeight: '700' }}>{t.invite}</Text>
                </ActionButton>
              </View>
            </View>
          </SurfaceCard>
          <TouchableOpacity style={styles.expandRow} onPress={() => setParticipantsExpanded(!participantsExpanded)}>
            <Text style={styles.sectionTitle}>{t.participants}</Text>
            <Ionicons name={participantsExpanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
          </TouchableOpacity>
          {participantsExpanded && roomParticipants.map((p, idx) => {
            const pid = p.peerId || p.id;
            const isMe = pid === userCode;
            const ip = p.callsign || myLocalIp;
            const pAvatar = isMe ? avatar : p.avatar;
            return (
              <View key={(pid || 'peer') + idx} style={[styles.participantCard, { borderColor: isMe ? colors.primary : colors.border }]}>
                <View style={styles.participantTop}>
                  <View style={styles.participantAvatarWrap}>
                    <View style={[styles.participantAvatar, { backgroundColor: colors.primary }]}>
                      {pAvatar ? (
                        <Image source={{ uri: pAvatar }} style={styles.fillImg} />
                      ) : (
                        <Text style={styles.participantAvatarLetter}>{(p.name || '?')[0].toUpperCase()}</Text>
                      )}
                    </View>
                    <View style={[styles.onlineDot, { backgroundColor: colors.green }]} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.participantName} numberOfLines={1}>{p.name}</Text>
                    <Text style={[styles.participantStatus, { color: colors.green }]}>• {t.connected}</Text>
                  </View>
                </View>
                <View style={styles.participantDivider} />
                <View style={styles.participantBottom}>
                  <TouchableOpacity style={[styles.ipPillBtn, { backgroundColor: colors.green }]} onPress={() => copyToClipboard(ip)}>
                    <Text style={styles.ipPillText}>{ip}</Text>
                    <Ionicons name="copy-outline" size={15} color="#fff" />
                  </TouchableOpacity>
                  {isMe && (
                    <View style={[styles.youBadge, { backgroundColor: colors.primary }]}>
                      <Text style={styles.youBadgeText}>{t.you}</Text>
                    </View>
                  )}
                </View>
              </View>
            );
          })}
        </ScrollView>
        <View style={styles.roomChatBox}>
          <FlatList
            ref={roomChatFlatListRef}
            data={roomChatMessages}
            keyExtractor={(i) => i.id}
            style={{ height: 150 }}
            renderItem={({ item }) => (
              <View style={[styles.msgBubble, item.isMe ? styles.msgMe : styles.msgOther]}>
                <Text style={{ color: colors.muted, fontSize: 10 }}>{item.name} · {item.time}</Text>
                <Text style={styles.msgText}>{item.text}</Text>
              </View>
            )}
          />
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, alignItems: 'center' }}>
            <TextInput
              style={[styles.chatInput, { backgroundColor: colors.card2 }]}
              placeholder={t.typeMsg}
              placeholderTextColor={colors.muted}
              value={roomChatInput}
              onChangeText={setRoomChatInput}
              onSubmitEditing={sendRoomChatMessage}
            />
            <ActionButton style={{ width: 44, height: 44, borderRadius: 22, paddingHorizontal: 0, backgroundColor: roomChatInput.trim() ? colors.primary : colors.card2 }} onPress={sendRoomChatMessage}>
              <Ionicons name="send" size={18} color="#fff" />
            </ActionButton>
          </View>
        </View>
        <Modal visible={showInviteModal} transparent animationType="fade" onRequestClose={() => setShowInviteModal(false)}>
          <Pressable style={styles.modalBg} onPress={() => setShowInviteModal(false)}>
            <SurfaceCard style={styles.modalCard}>
              <View style={{ padding: 18, gap: 10 }}>
                <Text style={styles.modalTitle}>{t.invite}</Text>
                {contacts.length === 0 && <Text style={styles.rowSub}>{t.noContacts}</Text>}
                {contacts.map((c) => (
                  <View key={c.code} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={styles.rowTitle}>{c.name}</Text>
                    <ActionButton style={{ backgroundColor: colors.primary }} onPress={() => { setShowInviteModal(false); showConnectionToast(`${t.inviteSent}: ${c.name}`); }}>
                      <Text style={styles.primaryBtnText}>{t.invite}</Text>
                    </ActionButton>
                  </View>
                ))}
              </View>
            </SurfaceCard>
          </Pressable>
        </Modal>
        {callPillEl}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      {renderToast()}
      <View style={styles.topBar}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <MaterialCommunityIcons name="skull" size={24} color={colors.green} />
          <Text style={styles.logo}>voice yok</Text>
        </View>
      </View>

      <View style={{ flex: 1 }}>
        {tab === 'home' && (
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 115, gap: 16 }}>
            <Text style={styles.sectionTitle}>{t.friends}</Text>
            <View style={styles.friendsRow}>
              <View style={styles.friendCard}>
                {avatar ? (
                  <Image source={{ uri: avatar }} style={styles.friendAvatar} />
                ) : (
                  <View style={[styles.friendAvatar, styles.placeholderAvatar]}>
                    <Ionicons name="person" size={26} color={colors.muted} />
                  </View>
                )}
                <Text style={styles.friendName} numberOfLines={1}>{name || 'User'}</Text>
              </View>
              <View style={styles.friendCard}>
                <TouchableOpacity style={[styles.addFriendCircle, { borderColor: colors.primary }]} onPress={() => { playClick(); setTab('chat'); }}>
                  <Ionicons name="add" size={22} color={colors.primary} />
                  <Text style={{ color: colors.primary, fontWeight: '600', fontSize: 11 }}>Add</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.sectionRow}>
              <Text style={styles.sectionTitle}>{t.rooms}</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <ActionButton style={{ backgroundColor: colors.card2 }} onPress={() => setShowJoinModal(true)}>
                  <Ionicons name="log-in-outline" size={15} color={colors.text} style={{ marginRight: 5 }} />
                  <Text style={styles.primaryBtnText}>{t.joinRoom}</Text>
                </ActionButton>
                <ActionButton style={{ backgroundColor: colors.primary }} onPress={() => { setNewRoomName(''); setShowCreateModal(true); }}>
                  <Ionicons name="add" size={16} color="#fff" style={{ marginRight: 4 }} />
                  <Text style={styles.primaryBtnText}>{t.create}</Text>
                </ActionButton>
              </View>
            </View>
            {activeLobbies.length === 0 && <Text style={styles.empty}>{t.noRooms}</Text>}
            {activeLobbies.map((l) => (
              <SurfaceCard key={l.id} glass={theme.glass} intensity={theme.blur} style={styles.flatGroup}>
                <TouchableOpacity style={styles.rowItem} activeOpacity={0.75} onPress={() => openLobby(l)}>
                  <View style={styles.roomIconBox}>
                    <Ionicons name="game-controller" size={20} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>{l.title}</Text>
                    <Text style={styles.rowSub}>{roomParticipants.length || l.players}/{l.max} · {l.id}</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.delBtn}
                    onPress={(e) => {
                      e.stopPropagation?.();
                      leaveRoom();
                    }}
                  >
                    <Ionicons name="trash" size={18} color="#fff" />
                  </TouchableOpacity>
                </TouchableOpacity>
              </SurfaceCard>
            ))}
          </ScrollView>
        )}

        {tab === 'chat' && (
          <View style={{ flex: 1 }}>
            <View style={styles.searchRow}>
              <TextInput
                style={[styles.flatInput, { flex: 1, borderRadius: 999, backgroundColor: colors.card2, opacity: 1 }]}
                placeholder={t.search}
                placeholderTextColor={colors.muted}
                value={searchId}
                onChangeText={setSearchId}
                autoCapitalize="characters"
                onSubmitEditing={async () => {
                  const id = searchId.trim().toUpperCase();
                  if (!id) return;
                  const info = await getUser(id).catch(() => null);
                  if (info) { addContactByCode(id, info); setSearchId(''); openPrivateChat({ code: id, name: info.name, avatar: info.avatar }); }
                  else { addContactByCode(id, { name: id }); setSearchId(''); openPrivateChat({ code: id, name: id }); }
                }}
              />
              <ActionButton style={{ width: 44, height: 44, borderRadius: 22, paddingHorizontal: 0, backgroundColor: colors.primary }} onPress={() => setShowChatMenu(true)}>
                <Ionicons name="pencil" size={18} color="#fff" />
              </ActionButton>
            </View>
            <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 115, gap: 10 }}>
              {contacts.length === 0 && <Text style={styles.empty}>{t.addFriend}</Text>}
              {contacts.map((c) => (
                <SurfaceCard key={c.code} style={styles.flatGroup}>
                  <TouchableOpacity style={styles.rowItem} onPress={() => openPrivateChat(c)}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{c.name}</Text>
                      <Text style={styles.rowSub}>{c.lastMsg}</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                  </TouchableOpacity>
                </SurfaceCard>
              ))}
            </ScrollView>
          </View>
        )}

        {tab === 'profile' && (
          <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 48, paddingBottom: 120, gap: 16 }}>
            <View style={styles.profileTop}>
              <TouchableOpacity onPress={pickAvatar} style={styles.profileAvatarWrap}>
                <View style={styles.profileAvatarCircle}>
                  {avatar ? <Image source={{ uri: avatar }} style={styles.fillImg} /> : <Ionicons name="person" size={40} color={colors.muted} />}
                </View>
                <View style={[styles.avatarPencilBadge, { backgroundColor: colors.primary }]}>
                  <Ionicons name="pencil" size={14} color="#fff" />
                </View>
              </TouchableOpacity>
              <View style={{ flex: 1, gap: 6 }}>
                <TouchableOpacity onPress={() => { setNewNameInput(name); setShowNameModal(true); }}>
                  <Text style={styles.profileName}>{name || 'User'}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => copyToClipboard(userCode)}>
                  <Text style={styles.rowSub}>ID: {userCode}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => copyToClipboard(myLocalIp)}>
                  <Text style={{ color: colors.green, fontSize: 12, fontWeight: '700' }}>{t.callsign}: {myLocalIp}</Text>
                </TouchableOpacity>
              </View>
            </View>

            <ActionButton wrapperStyle={{ width: '100%' }} style={[styles.primaryBtn, { width: '100%', backgroundColor: colors.primary }]} onPress={() => { setNewNameInput(name); setShowNameModal(true); }}>
              <Text style={styles.primaryBtnText}>{t.changeNick}</Text>
            </ActionButton>

            <View style={styles.subTabs}>
              {['main', 'activity'].map((k) => (
                <TouchableOpacity key={k} style={[styles.subTab, profileTab === k && { borderBottomColor: colors.primary, borderBottomWidth: 2 }]} onPress={() => setProfileTab(k)}>
                  <Text style={{ color: profileTab === k ? colors.text : colors.muted, fontWeight: '700' }}>
                    {k === 'main' ? 'Главное' : 'Сеть'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {profileTab === 'main' && (
              <SurfaceCard style={styles.flatGroup}>
                <TouchableOpacity style={styles.rowItem} onPress={() => setScreen('settings')}>
                  <Text style={styles.rowTitle}>{t.settings}</Text>
                  <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                </TouchableOpacity>
              </SurfaceCard>
            )}

            {profileTab === 'activity' && (
              <SurfaceCard style={styles.flatGroup}>
                <View style={styles.rowItem}>
                  <View>
                    <Text style={styles.rowTitle}>{t.signalStatus}</Text>
                    <Text style={styles.rowSub}>{signalStatus} · {getSignalUrl() || 'local'}</Text>
                  </View>
                </View>
              </SurfaceCard>
            )}
          </ScrollView>
        )}
      </View>

      {isInRoom && roomMinimized && (
        <TouchableOpacity style={styles.roomPill} onPress={() => { setRoomMinimized(false); setScreen('room'); }}>
          <Ionicons name="game-controller" size={18} color={colors.primary} />
          <Text style={styles.rowTitle} numberOfLines={1}>{roomName || 'Room'}</Text>
          <Ionicons name="chevron-up" size={18} color={colors.muted} />
        </TouchableOpacity>
      )}

      <View style={styles.tabBarWrap}>
        <SurfaceCard glass={theme.glass} intensity={theme.blur} style={styles.tabBar}>
          <View style={styles.tabBarRow}>
            {['home', 'chat', 'profile'].map((k) => {
              const active = tab === k;
              const icon = k === 'home' ? (active ? 'home' : 'home-outline') : k === 'chat' ? (active ? 'chatbubbles' : 'chatbubbles-outline') : (active ? 'person' : 'person-outline');
              return (
                <TouchableOpacity key={k} style={styles.tabItem} onPress={() => { playClick(); setTab(k); }}>
                  <Ionicons name={icon} size={22} color={active ? colors.primary : colors.muted} />
                  <Text style={{ color: active ? colors.primary : colors.muted, fontSize: 11, fontWeight: '600', marginTop: 2 }}>
                    {k[0].toUpperCase() + k.slice(1)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </SurfaceCard>
      </View>

      <Modal visible={showCreateModal} transparent animationType="fade" onRequestClose={() => setShowCreateModal(false)}>
        <View style={styles.modalBg}>
          <SurfaceCard style={styles.modalCard}>
            <View style={{ padding: 20, paddingBottom: 24, gap: 14 }}>
              <Text style={styles.modalTitle}>{t.roomName}</Text>
              <TextInput style={styles.flatInput} placeholder="Например: Deathmatch" placeholderTextColor={colors.muted} value={newRoomName} onChangeText={setNewRoomName} />
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 4, alignItems: 'center' }}>
                <ActionButton wrapperStyle={{ flex: 1 }} style={{ width: '100%', backgroundColor: colors.card2 }} onPress={() => setShowCreateModal(false)}><Text style={styles.primaryBtnText}>{t.cancel}</Text></ActionButton>
                <ActionButton wrapperStyle={{ flex: 1 }} style={{ width: '100%', backgroundColor: colors.primary }} onPress={createRoom}><Text style={styles.primaryBtnText}>{t.create}</Text></ActionButton>
              </View>
            </View>
          </SurfaceCard>
        </View>
      </Modal>

      <Modal visible={showJoinModal} transparent animationType="fade" onRequestClose={() => setShowJoinModal(false)}>
        <View style={styles.modalBg}>
          <SurfaceCard style={styles.modalCard}>
            <View style={{ padding: 20, paddingBottom: 24, gap: 14 }}>
              <Text style={styles.modalTitle}>{t.joinRoom}</Text>
              <TextInput style={styles.flatInput} placeholder={t.roomCode} placeholderTextColor={colors.muted} value={joinRoomCode} onChangeText={setJoinRoomCode} autoCapitalize="characters" />
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 4, alignItems: 'center' }}>
                <ActionButton wrapperStyle={{ flex: 1 }} style={{ width: '100%', backgroundColor: colors.card2 }} onPress={() => setShowJoinModal(false)}><Text style={styles.primaryBtnText}>{t.cancel}</Text></ActionButton>
                <ActionButton wrapperStyle={{ flex: 1 }} style={{ width: '100%', backgroundColor: colors.green }} onPress={joinRoom}><Text style={styles.primaryBtnText}>{t.joinRoom}</Text></ActionButton>
              </View>
            </View>
          </SurfaceCard>
        </View>
      </Modal>

      <Modal visible={showNameModal} transparent animationType="fade" onRequestClose={() => setShowNameModal(false)}>
        <View style={styles.modalBg}>
          <SurfaceCard style={styles.modalCard}>
            <View style={{ padding: 20, paddingBottom: 24, gap: 14 }}>
              <Text style={styles.modalTitle}>{t.changeNick}</Text>
              <TextInput
                style={styles.flatInput}
                placeholder={t.newNick}
                placeholderTextColor={colors.muted}
                value={newNameInput}
                onChangeText={setNewNameInput}
                maxLength={20}
              />
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 4, alignItems: 'center' }}>
                <ActionButton wrapperStyle={{ flex: 1 }} style={{ width: '100%', backgroundColor: colors.card2 }} onPress={() => setShowNameModal(false)}><Text style={styles.primaryBtnText}>{t.cancel}</Text></ActionButton>
                <ActionButton wrapperStyle={{ flex: 1 }} style={{ width: '100%', backgroundColor: colors.primary }} onPress={async () => {
                  const tr = newNameInput.trim();
                  if (!tr) return;
                  playClick();
                  setName(tr);
                  await AsyncStorage.setItem(STORAGE_KEYS.name, tr);
                  if (userCode) await updateUser(userCode, { name: tr }).catch(() => {});
                  showConnectionToast(`${t.saved}: ${tr}`);
                  setShowNameModal(false);
                }}>
                  <Text style={styles.primaryBtnText}>{t.save}</Text>
                </ActionButton>
              </View>
            </View>
          </SurfaceCard>
        </View>
      </Modal>

      <Modal visible={showChatMenu} transparent animationType="fade" onRequestClose={() => setShowChatMenu(false)}>
        <View style={styles.modalBg}>
          <SurfaceCard style={styles.modalCard}>
            <View style={{ padding: 18, gap: 10 }}>
              <ActionButton wrapperStyle={{ width: '100%' }} style={{ width: '100%', backgroundColor: colors.primary }} onPress={() => { setShowChatMenu(false); setShowPersonalModal(true); }}><Text style={styles.primaryBtnText}>{t.addFriend}</Text></ActionButton>
              <ActionButton wrapperStyle={{ width: '100%' }} style={{ width: '100%', backgroundColor: colors.card2 }} onPress={() => { setShowChatMenu(false); setShowGroupModal(true); }}><Text style={styles.primaryBtnText}>{t.createGroup}</Text></ActionButton>
              <ActionButton wrapperStyle={{ width: '100%' }} style={{ width: '100%', backgroundColor: colors.redSoft }} onPress={() => setShowChatMenu(false)}><Text style={[styles.primaryBtnText, { color: colors.red }]}>{t.close}</Text></ActionButton>
            </View>
          </SurfaceCard>
        </View>
      </Modal>

      <Modal visible={showPersonalModal} transparent animationType="fade" onRequestClose={() => setShowPersonalModal(false)}>
        <View style={styles.modalBg}>
          <SurfaceCard style={styles.modalCard}>
            <View style={{ padding: 20, paddingBottom: 24, gap: 14 }}>
              <Text style={styles.modalTitle}>{t.addFriend}</Text>
              <TextInput
                style={styles.flatInput}
                placeholder="ID"
                placeholderTextColor={colors.muted}
                value={personalId}
                onChangeText={setPersonalId}
                autoCapitalize="characters"
              />
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 4, alignItems: 'center' }}>
                <ActionButton wrapperStyle={{ flex: 1 }} style={{ width: '100%', backgroundColor: colors.card2 }} onPress={() => setShowPersonalModal(false)}><Text style={styles.primaryBtnText}>{t.cancel}</Text></ActionButton>
                <ActionButton wrapperStyle={{ flex: 1 }} style={{ width: '100%', backgroundColor: colors.primary }} onPress={async () => {
                  const id = personalId.trim().toUpperCase();
                  if (!id) return;
                  playClick();
                  const info = await getUser(id).catch(() => null);
                  addContactByCode(id, info || { name: id });
                  showConnectionToast(`${t.saved}: ${info?.name || id}`);
                  setPersonalId('');
                  setShowPersonalModal(false);
                  openPrivateChat({ code: id, name: info?.name || id, avatar: info?.avatar || null });
                }}>
                  <Text style={styles.primaryBtnText}>{t.save}</Text>
                </ActionButton>
              </View>
            </View>
          </SurfaceCard>
        </View>
      </Modal>

      <Modal visible={showGroupModal} transparent animationType="fade" onRequestClose={() => setShowGroupModal(false)}>
        <View style={styles.modalBg}>
          <SurfaceCard style={styles.modalCard}>
            <View style={{ padding: 20, paddingBottom: 24, gap: 14 }}>
              <Text style={styles.modalTitle}>{t.createGroup}</Text>
              <TextInput style={styles.flatInput} placeholder={t.groupName} placeholderTextColor={colors.muted} value={groupName} onChangeText={setGroupName} />
              <ActionButton wrapperStyle={{ width: '100%' }} style={{ width: '100%', backgroundColor: colors.primary }} onPress={() => { Alert.alert(t.createGroup, 'В разработке'); setShowGroupModal(false); }}><Text style={styles.primaryBtnText}>{t.create}</Text></ActionButton>
            </View>
          </SurfaceCard>
        </View>
      </Modal>
      {callPillEl}
    </SafeAreaView>
  );
}

function makeStyles(c) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.bg },
    topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12 },
    backBtn: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    logo: { fontSize: 19, fontWeight: '800', color: c.text },
    logoBig: { fontSize: 26, fontWeight: '800', color: c.text, marginTop: 10 },
    headerTitle: { fontSize: 18, fontWeight: '700', color: c.text },
    friendsRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    friendCard: { alignItems: 'center', width: 74 },
    friendAvatar: { width: 64, height: 64, borderRadius: 32 },
    placeholderAvatar: { backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
    friendName: { color: c.text, fontSize: 12, marginTop: 6, textAlign: 'center' },
    addFriendCircle: { width: 64, height: 64, borderRadius: 32, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface },
    roomIconBox: { width: 42, height: 42, borderRadius: 12, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' },
    flatGroup: { backgroundColor: c.surface, borderRadius: 20 },
    rowItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, gap: 12 },
    rowTitle: { color: c.text, fontSize: 15, fontWeight: '600' },
    rowSub: { color: c.muted, fontSize: 12, marginTop: 2 },
    divider: { height: 1, backgroundColor: c.border, marginHorizontal: 14 },
    flatInput: { backgroundColor: c.bg, borderRadius: 14, borderWidth: 1, borderColor: c.border, paddingHorizontal: 14, paddingVertical: 11, color: c.text, fontSize: 14, width: '100%' },
    onboardingInput: { backgroundColor: c.card2, borderRadius: 14, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.22)', paddingHorizontal: 16, paddingVertical: 13, color: c.text, fontSize: 15, width: '100%' },
    primaryBtn: { minHeight: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
    primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 14, textAlign: 'center' },
    sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    sectionTitle: { color: c.text, fontSize: 17, fontWeight: '700' },
    empty: { color: c.muted, textAlign: 'center', marginTop: 28 },
    delBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: c.red, alignItems: 'center', justifyContent: 'center' },
    searchRow: { flexDirection: 'row', paddingHorizontal: 16, gap: 8, marginBottom: 4 },
    profileTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    profileAvatarWrap: { width: 84, height: 84, position: 'relative' },
    profileAvatarCircle: { width: 84, height: 84, borderRadius: 42, backgroundColor: c.surface, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
    avatarPencilBadge: { position: 'absolute', right: 0, bottom: 0, width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: c.bg },
    profileName: { color: c.text, fontSize: 22, fontWeight: '800' },
    fillImg: { width: '100%', height: '100%' },
    subTabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: c.border },
    subTab: { flex: 1, paddingVertical: 12, alignItems: 'center' },
    tabBarWrap: { position: 'absolute', left: 16, right: 16, bottom: 18 },
    tabBar: { borderRadius: 999, backgroundColor: c.surface },
    tabBarRow: { flexDirection: 'row', height: 64 },
    tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'center', alignItems: 'center', padding: 20 },
    modalCard: { width: '100%', maxWidth: 420, borderRadius: 24, backgroundColor: c.surface },
    modalTitle: { color: c.text, fontSize: 17, fontWeight: '700', textAlign: 'center' },
    centerBox: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 28, gap: 14 },
    mutedCenter: { color: c.muted, fontSize: 14, textAlign: 'center' },
    toast: { position: 'absolute', top: 12, left: 16, right: 16, padding: 12, borderRadius: 14, zIndex: 100, alignItems: 'center' },
    roomHeader: { flexDirection: 'row', alignItems: 'center', padding: 14, borderBottomWidth: 1, borderBottomColor: c.border },
    roomTitle: { color: c.text, fontSize: 18, fontWeight: '700' },
    expandRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
    participantCard: { backgroundColor: c.surface, borderRadius: 22, borderWidth: 1.5, padding: 16, gap: 12 },
    participantTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    participantAvatarWrap: { width: 56, height: 56, position: 'relative' },
    participantAvatar: { width: 56, height: 56, borderRadius: 18, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
    participantAvatarLetter: { color: '#fff', fontSize: 22, fontWeight: '800' },
    onlineDot: { position: 'absolute', right: -2, bottom: -2, width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: c.surface },
    participantName: { color: c.text, fontSize: 17, fontWeight: '700' },
    participantStatus: { fontSize: 13, fontWeight: '600', marginTop: 2 },
    participantDivider: { height: 1, backgroundColor: c.border },
    participantBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    ipPillBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999 },
    ipPillText: { color: '#fff', fontWeight: '700', fontSize: 14 },
    youBadge: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
    youBadgeText: { color: '#fff', fontWeight: '800', fontSize: 12 },
    roomChatBox: { padding: 12, borderTopWidth: 1, borderTopColor: c.border, backgroundColor: c.surface },
    chatHeader: { flexDirection: 'row', alignItems: 'center', padding: 10, gap: 8, borderBottomWidth: 1, borderBottomColor: c.border },
    smallAvatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: c.card2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
    avatarLetter: { color: '#fff', fontWeight: '700' },
    msgBubble: { maxWidth: '78%', padding: 10, borderRadius: 16, marginBottom: 6 },
    msgMe: { alignSelf: 'flex-end', backgroundColor: c.bubbleMe },
    msgOther: { alignSelf: 'flex-start', backgroundColor: c.bubbleOther },
    msgText: { color: c.text, fontSize: 14 },
    msgTime: { color: c.muted, fontSize: 10, alignSelf: 'flex-end', marginTop: 2 },
    chatInputBar: { flexDirection: 'row', alignItems: 'center', padding: 10, gap: 8, borderTopWidth: 1, borderTopColor: c.border },
    chatInput: { flex: 1, backgroundColor: c.surface, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 10, color: c.text, borderWidth: 1, borderColor: c.border },
    micCircle: { width: 42, height: 42, borderRadius: 21, backgroundColor: c.red, alignItems: 'center', justifyContent: 'center' },
    recPill: { position: 'absolute', right: 16, bottom: 76, backgroundColor: c.red, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
    callArea: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', padding: 14, gap: 12, alignContent: 'flex-start' },
    callCard: { width: '47%', backgroundColor: c.surface },
    callPill: { position: 'absolute', flexDirection: 'row', gap: 6, padding: 6, borderRadius: 999, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, zIndex: 80 },
    roomPill: { position: 'absolute', left: 16, right: 16, bottom: 96, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 999, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border },
  });
}
