import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  StyleSheet, Text, View, TextInput, SafeAreaView, ScrollView, KeyboardAvoidingView,
  Platform, Clipboard, Alert, Animated, TouchableOpacity, Vibration,
  Image, Modal, Dimensions, Pressable, StatusBar, FlatList, PanResponder
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useAudioRecorder, AudioModule, RecordingPresets, useAudioPlayer } from 'expo-audio';
import { RTCPeerConnection, mediaDevices, RTCIceCandidate, RTCSessionDescription } from 'react-native-webrtc';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';

// Firebase Realtime Database (замена PeerJS)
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
} from './src/firebaseSignal';

const { width, height } = Dimensions.get('window');
const CLICK_SOUND = require('./assets/click.mp3');

const COLORS = {
  bg: '#0b0b0f',
  card: '#14141a',
  card2: '#1c1c24',
  border: '#2a2a35',
  primary: '#4f8cff',
  green: '#23a559',
  red: '#e74c3c',
  text: '#f0f0f5',
  muted: '#8b8b9a',
  pill: '#3f3f46',
  bubbleMe: '#1a3a6a',
  bubbleOther: '#1c1c24',
  speaking: '#23a559',
};

const LANG = {
  ru: {
    settings: 'Настройки',
    micTest: 'ПРОВЕРКА МИКРОФОНА',
    micTestDesc: 'Нажмите — запишется 3 секунды',
    recording: 'Запись',
    language: 'ЯЗЫК',
    connectionType: 'ТИП ПОДКЛЮЧЕНИЯ',
    p2p: 'Прямое подключение',
    relay: 'Через сервер',
    friends: 'Друзья',
    rooms: 'Комнаты',
    create: 'Создать',
    noRooms: 'Нет комнат',
    addFriend: 'Добавь друга по ID',
    home: 'Home',
    chat: 'Chat',
    profile: 'Profile',
    call: 'Звонок',
    exit: 'Выйти',
    participants: 'Участники',
    invite: 'Пригласить',
    copyId: 'Копировать ID',
    copied: 'Скопировано',
    enterId: 'Введите ID',
    alreadyAdded: 'Уже добавлен',
    cannotAddSelf: 'Нельзя добавить себя',
    roomName: 'Название комнаты',
    changeNick: 'Сменить ник',
    newNick: 'Новый ник',
    callsign: 'Позывной',
    connected: 'Подключено',
    you: 'ВЫ',
    peer: 'Собеседник',
    connectedShort: 'Подключён',
    waiting: 'Ожидание...',
    cancel: 'Отмена',
    save: 'Сохранить',
    deleteQ: 'Удалить?',
    deleteW: 'Удалить',
    sent: 'Отправлено',
    nameTaken: 'Название занято',
    micErr: 'Нет доступа к микрофону',
    galErr: 'Нужен доступ к галерее',
    callErr: 'Ошибка звонка',
    noContacts: 'Нет друзей',
    search: 'Поиск по ID...',
    writeMsg: 'Сообщение...',
    voiceMsg: 'Голосовое сообщение',
    noMessages: 'Нет сообщений',
    roomFull: 'Комната заполнена (15/15)',
    host: 'ХОСТ',
    joinRoom: 'Войти',
    roomCode: 'Код комнаты',
    leaveRoom: 'Выйти',
    chatRoom: 'Чат комнаты',
    typeMsg: 'Введите сообщение...',
    send: 'Отправить',
    speaking: 'говорит...',
    roomCreated: 'Комната создана',
    joinedRoom: 'Вы вошли в комнату',
    someoneJoined: 'присоединился',
    someoneLeft: 'покинул комнату',
    deleteChat: 'Удалить чат',
    deleteChatQ: 'Удалить этот чат?',
    personalChat: 'Личный чат',
    friendId: 'ID друга',
    settingsLabel: 'НАСТРОЙКИ',
  },
  en: {
    settings: 'Settings',
    micTest: 'MIC TEST',
    micTestDesc: 'Tap — 3 seconds recording',
    recording: 'Recording',
    language: 'LANGUAGE',
    connectionType: 'CONNECTION TYPE',
    p2p: 'Direct',
    relay: 'Via server',
    friends: 'Friends',
    rooms: 'Rooms',
    create: 'Create',
    noRooms: 'No rooms',
    addFriend: 'Add friend by ID',
    home: 'Home',
    chat: 'Chat',
    profile: 'Profile',
    call: 'Call',
    exit: 'Exit',
    participants: 'Participants',
    invite: 'Invite',
    copyId: 'Copy ID',
    copied: 'Copied',
    enterId: 'Enter ID',
    alreadyAdded: 'Already added',
    cannotAddSelf: 'Cannot add yourself',
    roomName: 'Room name',
    changeNick: 'Change nick',
    newNick: 'New nick',
    callsign: 'Callsign',
    connected: 'Connected',
    you: 'YOU',
    peer: 'Peer',
    connectedShort: 'Connected',
    waiting: 'Waiting...',
    cancel: 'Cancel',
    save: 'Save',
    deleteQ: 'Delete?',
    deleteW: 'Delete',
    sent: 'Sent',
    nameTaken: 'Name taken',
    micErr: 'No mic access',
    galErr: 'Need gallery access',
    callErr: 'Call error',
    noContacts: 'No friends',
    search: 'Search by ID...',
    writeMsg: 'Message...',
    voiceMsg: 'Voice message',
    noMessages: 'No messages',
    roomFull: 'Room full (15/15)',
    host: 'HOST',
    joinRoom: 'Join',
    roomCode: 'Room code',
    leaveRoom: 'Leave',
    chatRoom: 'Room chat',
    typeMsg: 'Type message...',
    send: 'Send',
    speaking: 'speaking...',
    roomCreated: 'Room created',
    joinedRoom: 'You joined',
    someoneJoined: 'joined',
    someoneLeft: 'left',
    deleteChat: 'Delete chat',
    deleteChatQ: 'Delete this chat?',
    personalChat: 'Personal chat',
    friendId: 'Friend ID',
    settingsLabel: 'SETTINGS',
  },
};

const generateCallsign = () => {
  const a = Math.floor(Math.random() * 90) + 10;
  const b = Math.floor(Math.random() * 90) + 10;
  const c = Math.floor(Math.random() * 9) + 1;
  return `10.${a}.${b}.${c}`;
};

const generateUserId = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let id = '';
  for (let i = 0; i < 8; i++) {
    id += chars[Math.floor(Math.random() * chars.length)];
  }
  return id;
};

const generateRoomId = () => {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
};

const SmoothButton = ({ onPress, style, children, activeScale = 0.94 }) => {
  const scale = useRef(new Animated.Value(1)).current;
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        onPressIn={() => {
          Vibration.vibrate(8);
          Animated.spring(scale, {
            toValue: activeScale,
            useNativeDriver: true,
            speed: 50,
            bounciness: 0,
          }).start();
        }}
        onPressOut={() =>
          Animated.spring(scale, {
            toValue: 1,
            useNativeDriver: true,
            speed: 20,
            bounciness: 8,
          }).start()
        }
        onPress={onPress}
      >
        <View style={style}>{children}</View>
      </Pressable>
    </Animated.View>
  );
};

const MiniCallPill = ({ duration, muted, onOpen, onToggleMute, onHide }) => {
  const pan = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const pos = useRef({ x: 0, y: 0 });
  const start = useRef({ x: 0, y: 0 });
  const moved = useRef(false);
  const minX = -(width - 170);
  const maxX = 10;
  const minY = -(height - 240);
  const maxY = 90;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 3 || Math.abs(g.dy) > 3,
      onPanResponderGrant: () => {
        start.current = { x: pos.current.x, y: pos.current.y };
        moved.current = false;
      },
      onPanResponderMove: (_, g) => {
        const nx = clamp(start.current.x + g.dx, minX, maxX);
        const ny = clamp(start.current.y + g.dy, minY, maxY);
        pos.current = { x: nx, y: ny };
        if (Math.abs(g.dx) > 5 || Math.abs(g.dy) > 5) moved.current = true;
        pan.setValue({ x: nx, y: ny });
      },
      onPanResponderRelease: () => {
        if (!moved.current) onOpen();
      },
    })
  ).current;

  return (
    <Animated.View
      style={[mcStyles.wrap, { transform: [{ translateX: pan.x }, { translateY: pan.y }] }]}
      {...panResponder.panHandlers}
    >
      <TouchableOpacity style={mcStyles.cell} onPress={onOpen} activeOpacity={0.7}>
        <Ionicons name="call" size={15} color="#fff" />
        <Text style={mcStyles.timer}>{duration}</Text>
      </TouchableOpacity>
      <View style={mcStyles.divider} />
      <TouchableOpacity style={mcStyles.cell} onPress={onToggleMute} activeOpacity={0.7}>
        <Ionicons name={muted ? 'mic-off' : 'mic'} size={15} color={muted ? '#fca5a5' : '#fff'} />
      </TouchableOpacity>
      <View style={mcStyles.divider} />
      <TouchableOpacity style={mcStyles.cell} onPress={onHide} activeOpacity={0.7}>
        <Ionicons name="close" size={15} color="#fff" />
      </TouchableOpacity>
    </Animated.View>
  );
};

const mcStyles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    right: 14,
    bottom: 170,
    flexDirection: 'row',
    backgroundColor: COLORS.pill,
    borderRadius: 14,
    overflow: 'hidden',
    elevation: 10,
    zIndex: 60,
  },
  cell: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    width: 1,
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  timer: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
    marginTop: 2,
  },
});

export default function App() {
  const [screen, setScreen] = useState('main');
  const [tab, setTab] = useState('home');

  const [name, setName] = useState('Yokzera');
  const [userCode, setUserCode] = useState('');
  const [avatar, setAvatar] = useState(null);
  const [myLocalIp, setMyLocalIp] = useState('');

  const [contacts, setContacts] = useState([]);
  const [searchId, setSearchId] = useState('');
  const [activeChat, setActiveChat] = useState(null);
  const [privateMessages, setPrivateMessages] = useState({});
  const [msg, setMsg] = useState('');

  const [lobbies, setLobbies] = useState([]);
  const [roomCode, setRoomCode] = useState('');
  const [roomName, setRoomName] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [joinRoomCode, setJoinRoomCode] = useState('');

  const [isInCall, setIsInCall] = useState(false);
  const [callMinimized, setCallMinimized] = useState(false);
  const [callPillHidden, setCallPillHidden] = useState(false);
  const [roomMinimized, setRoomMinimized] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const [myMicOn, setMyMicOn] = useState(true);

  const [showNameModal, setShowNameModal] = useState(false);
  const [newNameInput, setNewNameInput] = useState('');
  const [connectionToast, setConnectionToast] = useState(null);
  const [showChatMenu, setShowChatMenu] = useState(false);
  const [showPersonalModal, setShowPersonalModal] = useState(false);
  const [personalId, setPersonalId] = useState('');

  const [chatVoiceRecording, setChatVoiceRecording] = useState(false);
  const [chatVoiceDuration, setChatVoiceDuration] = useState(0);
  const [language, setLanguage] = useState('ru');
  const [connectionType, setConnectionType] = useState('p2p');
  const [testRecording, setTestRecording] = useState(false);
  const [testDuration, setTestDuration] = useState(0);

  // Firebase room state
  const [isInRoom, setIsInRoom] = useState(false);
  const [isHost, setIsHost] = useState(false);
  const [roomParticipants, setRoomParticipants] = useState([]);
  const [roomChatMessages, setRoomChatMessages] = useState([]);
  const [roomChatInput, setRoomChatInput] = useState('');
  const [speakingParticipants, setSpeakingParticipants] = useState([]);

  const t = LANG[language];

  // Refs
  const peerConnection = useRef(null);
  const localStreamRef = useRef(null);
  const chatFlatListRef = useRef(null);
  const roomChatFlatListRef = useRef(null);

  const unsubParticipants = useRef(null);
  const unsubMessages = useRef(null);
  const unsubSignal = useRef(null);

  const clickPlayer = useAudioPlayer();
  const clickReady = useRef(false);
  const clickBusy = useRef(false);
  const lastClickAt = useRef(0);

  const chatVoiceRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const chatVoiceTimer = useRef(null);
  const player = useAudioPlayer();
  const testRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const testPlayer = useAudioPlayer();
  const testTimer = useRef(null);
  const callTimer = useRef(null);

  // ====================== INIT ======================
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await clickPlayer.replace(CLICK_SOUND);
        clickPlayer.volume = 0;
        clickPlayer.play();
        setTimeout(() => {
          if (cancelled) return;
          try {
            clickPlayer.pause();
            clickPlayer.volume = 1;
            clickReady.current = true;
          } catch (e) {}
        }, 180);
      } catch (e) {}
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (isInCall) {
      callTimer.current = setInterval(() => setCallDuration((p) => p + 1), 1000);
    } else {
      clearInterval(callTimer.current);
      setCallDuration(0);
    }
    return () => clearInterval(callTimer.current);
  }, [isInCall]);

  useEffect(() => {
    (async () => {
      try {
        let savedCallsign = await AsyncStorage.getItem('@vy_callsign');
        if (!savedCallsign) {
          savedCallsign = generateCallsign();
          await AsyncStorage.setItem('@vy_callsign', savedCallsign);
        }
        setMyLocalIp(savedCallsign);

        let code = await AsyncStorage.getItem('@vy_code');
        if (!code) {
          code = generateUserId();
          await AsyncStorage.setItem('@vy_code', code);
        }
        setUserCode(code);

        const savedName = await AsyncStorage.getItem('@vy_name');
        if (savedName) setName(savedName);

        const savedAvatar = await AsyncStorage.getItem('@vy_avatar');
        if (savedAvatar) setAvatar(savedAvatar);

        const savedContacts = await AsyncStorage.getItem('@vy_contacts');
        if (savedContacts) setContacts(JSON.parse(savedContacts));

        const savedLobbies = await AsyncStorage.getItem('@vy_lobbies');
        if (savedLobbies) setLobbies(JSON.parse(savedLobbies));

        const savedLang = await AsyncStorage.getItem('@vy_language');
        if (savedLang) setLanguage(savedLang);

        const savedConn = await AsyncStorage.getItem('@vy_connection_type');
        if (savedConn) setConnectionType(savedConn);

        const savedMsgs = await AsyncStorage.getItem('@vy_private_messages');
        if (savedMsgs) setPrivateMessages(JSON.parse(savedMsgs));
      } catch (e) {}
    })();
  }, []);

  const playClick = useCallback(() => {
    if (!clickReady.current) return;
    const now = Date.now();
    if (now - lastClickAt.current < 40 || clickBusy.current) return;
    lastClickAt.current = now;
    clickBusy.current = true;
    try {
      clickPlayer.seekTo(0);
      clickPlayer.play();
    } catch (e) {}
    setTimeout(() => {
      clickBusy.current = false;
    }, 70);
  }, []);

  const formatTime = (s) =>
    `${Math.floor(s / 60)
      .toString()
      .padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;

  const showConnectionToast = (message, type = 'success') => {
    setConnectionToast({ message, type });
    setTimeout(() => setConnectionToast(null), 2500);
  };

  const copyToClipboard = (text) => {
    playClick();
    Clipboard.setString(text);
    showConnectionToast(t.copied);
  };

  const savePrivateMessages = async (newMsgs) => {
    setPrivateMessages(newMsgs);
    try {
      await AsyncStorage.setItem('@vy_private_messages', JSON.stringify(newMsgs));
    } catch (e) {}
  };

  const updateContactLastMsg = (code, lastMsg, time) => {
    setContacts((prev) => {
      const updated = prev.map((c) =>
        c.code === code ? { ...c, lastMsg, time } : c
      );
      AsyncStorage.setItem('@vy_contacts', JSON.stringify(updated));
      return updated;
    });
  };

  // ====================== FIREBASE ROOM ======================

  const cleanupRoomListeners = () => {
    if (unsubParticipants.current) {
      unsubParticipants.current();
      unsubParticipants.current = null;
    }
    if (unsubMessages.current) {
      unsubMessages.current();
      unsubMessages.current = null;
    }
    if (unsubSignal.current) {
      unsubSignal.current();
      unsubSignal.current = null;
    }
  };

  const cleanupRoom = async () => {
    cleanupRoomListeners();

    if (roomCode && userCode) {
      try {
        await fbLeaveRoom(roomCode, userCode);
        await clearSignals(roomCode, userCode);
      } catch (e) {}
    }

    if (peerConnection.current) {
      try {
        peerConnection.current.close();
      } catch (e) {}
      peerConnection.current = null;
    }

    if (localStreamRef.current) {
      try {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      } catch (e) {}
      localStreamRef.current = null;
    }

    setRoomParticipants([]);
    setRoomChatMessages([]);
    setSpeakingParticipants([]);
    setIsInRoom(false);
    setIsHost(false);
    setIsInCall(false);
    setRoomCode('');
    setRoomName('');
    setRoomMinimized(false);
  };

  const startRoomListeners = (roomId) => {
    cleanupRoomListeners();

    unsubParticipants.current = onParticipants(roomId, (list) => {
      setRoomParticipants(list);
    });

    unsubMessages.current = onRoomMessages(roomId, (list) => {
      setRoomChatMessages(
        list.map((m) => ({
          ...m,
          isMe: m.peerId === userCode,
          time: m.timestamp
            ? new Date(m.timestamp).toLocaleTimeString('ru-RU', {
                hour: '2-digit',
                minute: '2-digit',
              })
            : '',
        }))
      );
      setTimeout(() => {
        if (roomChatFlatListRef.current) {
          roomChatFlatListRef.current.scrollToEnd({ animated: true });
        }
      }, 80);
    });

    unsubSignal.current = onSignal(roomId, userCode, async (signal) => {
      try {
        if (!peerConnection.current) return;

        if (signal.type === 'offer') {
          await peerConnection.current.setRemoteDescription(
            new RTCSessionDescription(signal.signal)
          );
          const answer = await peerConnection.current.createAnswer();
          await peerConnection.current.setLocalDescription(answer);
          await sendSignal(roomId, userCode, { type: 'answer', signal: answer });
        } else if (signal.type === 'answer') {
          await peerConnection.current.setRemoteDescription(
            new RTCSessionDescription(signal.signal)
          );
        } else if (signal.candidate) {
          await peerConnection.current.addIceCandidate(
            new RTCIceCandidate(signal.candidate)
          );
        }
      } catch (e) {
        console.warn('Signal error:', e);
      }
    });
  };

  const createRoom = async () => {
    const title = newRoomName.trim();
    if (!title) return Alert.alert(t.enterId);

    playClick();
    const roomId = generateRoomId();
    const user = { id: userCode, name };

    try {
      const stream = await mediaDevices.getUserMedia({ audio: true, video: false });
      localStreamRef.current = stream;

      await fbCreateRoom(roomId, title, user);

      const newLobby = {
        id: roomId,
        title,
        ip: myLocalIp,
        players: 1,
        max: 15,
      };
      const updated = [newLobby, ...lobbies];
      setLobbies(updated);
      await AsyncStorage.setItem('@vy_lobbies', JSON.stringify(updated));

      setRoomCode(roomId);
      setRoomName(title);
      setIsHost(true);
      setIsInRoom(true);
      setIsInCall(true);
      setShowCreateModal(false);
      setNewRoomName('');
      setScreen('room');

      startRoomListeners(roomId);
      showConnectionToast(`${t.roomCreated}: ${roomId}`);
    } catch (e) {
      if (e.message === 'ROOM_EXISTS') {
        Alert.alert(t.nameTaken);
      } else {
        Alert.alert('Ошибка', e.message || 'Не удалось создать комнату');
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
    }
  };

  const joinRoom = async () => {
    const code = joinRoomCode.trim().toUpperCase();
    if (!code) return Alert.alert(t.enterId);

    playClick();
    const user = { id: userCode, name };

    try {
      const stream = await mediaDevices.getUserMedia({ audio: true, video: false });
      localStreamRef.current = stream;

      const info = await fbJoinRoom(code, user);

      setRoomCode(code);
      setRoomName(info.roomName || code);
      setIsHost(false);
      setIsInRoom(true);
      setIsInCall(true);
      setShowJoinModal(false);
      setJoinRoomCode('');
      setScreen('room');

      startRoomListeners(code);
      showConnectionToast(`${t.joinedRoom}: ${code}`);
    } catch (e) {
      if (e.message === 'ROOM_NOT_FOUND') {
        Alert.alert('Комната не найдена');
      } else if (e.message === 'ROOM_FULL') {
        Alert.alert(t.roomFull);
      } else {
        Alert.alert('Ошибка', e.message || 'Не удалось войти');
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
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
      await sendRoomMessage(roomCode, {
        peerId: userCode,
        name,
        text,
      });
    } catch (e) {
      Alert.alert('Ошибка отправки сообщения');
    }
  };

  const toggleRoomMic = () => {
    playClick();
    const next = !myMicOn;
    setMyMicOn(next);
    if (localStreamRef.current) {
      try {
        localStreamRef.current.getAudioTracks().forEach((t) => {
          t.enabled = next;
        });
      } catch (e) {}
    }
  };

  // ====================== WEBRTC ======================

  const createPeerConnection = async () => {
    const stream =
      localStreamRef.current ||
      (await mediaDevices.getUserMedia({ audio: true, video: false }));
    localStreamRef.current = stream;

    peerConnection.current = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });

    stream.getTracks().forEach((t) => peerConnection.current.addTrack(t, stream));

    peerConnection.current.onicecandidate = (ev) => {
      if (ev.candidate && roomCode) {
        sendSignal(roomCode, userCode, { candidate: ev.candidate });
      }
    };
  };

  const startCall = async () => {
    try {
      playClick();
      setIsInCall(true);
      setCallMinimized(false);
      setScreen('call');
      await createPeerConnection();
      const offer = await peerConnection.current.createOffer();
      await peerConnection.current.setLocalDescription(offer);
      await sendSignal(roomCode, userCode, { type: 'offer', signal: offer });
    } catch (e) {
      Alert.alert(t.callErr, e.message);
      setIsInCall(false);
      setScreen('room');
    }
  };

  const endCall = () => {
    playClick();
    if (peerConnection.current) {
      try {
        peerConnection.current.close();
      } catch (e) {}
      peerConnection.current = null;
    }
    setIsInCall(false);
    setCallMinimized(false);
    setScreen(roomCode ? 'room' : 'main');
  };

  // ====================== HELPERS ======================

  const testMic = async () => {
    playClick();
    if (testRecording) {
      clearInterval(testTimer.current);
      try {
        await testRecorder.stop();
      } catch (e) {}
      setTestRecording(false);
      const dur = testDuration;
      setTestDuration(0);
      if (dur > 0 && testRecorder.uri) {
        try {
          await testPlayer.replace({ uri: testRecorder.uri });
          await testPlayer.play();
        } catch (e) {}
      }
    } else {
      const status = await AudioModule.requestRecordingPermissionsAsync();
      if (!status.granted) {
        Alert.alert(t.micErr);
        return;
      }
      try {
        await testRecorder.stop();
      } catch (e) {}
      await AudioModule.setAudioModeAsync({
        playsInSilentMode: true,
        allowsRecording: true,
      });
      await testRecorder.prepareToRecordAsync();
      testRecorder.record();
      setTestRecording(true);
      setTestDuration(0);
      testTimer.current = setInterval(() => setTestDuration((p) => p + 1), 1000);
      setTimeout(() => {
        setTestRecording((prev) => {
          if (prev) {
            clearInterval(testTimer.current);
            try {
              testRecorder.stop();
            } catch (e) {}
            setTestDuration(0);
            if (testRecorder.uri) {
              setTimeout(async () => {
                try {
                  await testPlayer.replace({ uri: testRecorder.uri });
                  await testPlayer.play();
                } catch (e) {}
              }, 300);
            }
            return false;
          }
          return prev;
        });
      }, 3000);
    }
  };

  const saveLanguage = async (lang) => {
    playClick();
    setLanguage(lang);
    await AsyncStorage.setItem('@vy_language', lang);
  };

  const saveConnectionType = async (type) => {
    playClick();
    setConnectionType(type);
    await AsyncStorage.setItem('@vy_connection_type', type);
  };

  const requestPermission = async () => {
    const status = await AudioModule.requestRecordingPermissionsAsync();
    if (!status.granted) {
      Alert.alert(t.micErr);
      return false;
    }
    return true;
  };

  const chatVoicePressIn = async () => {
    Vibration.vibrate(10);
    if (!(await requestPermission())) return;
    try {
      await chatVoiceRecorder.stop();
    } catch (e) {}
    await AudioModule.setAudioModeAsync({
      playsInSilentMode: true,
      allowsRecording: true,
    });
    await chatVoiceRecorder.prepareToRecordAsync();
    chatVoiceRecorder.record();
    setChatVoiceRecording(true);
    setChatVoiceDuration(0);
    chatVoiceTimer.current = setInterval(
      () => setChatVoiceDuration((p) => p + 1),
      1000
    );
  };

  const chatVoicePressOut = async () => {
    if (!chatVoiceRecording) return;
    clearInterval(chatVoiceTimer.current);
    try {
      await chatVoiceRecorder.stop();
    } catch (e) {}
    const duration = chatVoiceDuration;
    setChatVoiceRecording(false);
    setChatVoiceDuration(0);
    if (duration < 1 || !activeChat) return;

    const time = new Date().toLocaleTimeString('ru-RU', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const voiceMsg = {
      id: Date.now().toString(),
      text: `${t.voiceMsg} ${formatTime(duration)}`,
      sender: 'me',
      time,
      isVoice: true,
      uri: chatVoiceRecorder.uri,
      duration,
    };
    const chatId = activeChat.code;
    const currentMsgs = privateMessages[chatId] || [];
    const newMsgs = {
      ...privateMessages,
      [chatId]: [...currentMsgs, voiceMsg],
    };
    savePrivateMessages(newMsgs);
    updateContactLastMsg(chatId, `🎤 ${formatTime(duration)}`, time);
    setTimeout(() => {
      try {
        player.replace({ uri: chatVoiceRecorder.uri });
        player.play();
      } catch (e) {}
    }, 300);
  };

  const playVoice = async (uri) => {
    try {
      await player.replace({ uri });
      await player.play();
    } catch (e) {}
  };

  const pickAvatar = async () => {
    playClick();
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(t.galErr);
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled && result.assets?.[0]?.uri) {
      setAvatar(result.assets[0].uri);
      await AsyncStorage.setItem('@vy_avatar', result.assets[0].uri);
    }
  };

  const addContact = async () => {
    playClick();
    const id = searchId.trim().toUpperCase();
    if (!id) return Alert.alert(t.enterId);
    if (id === userCode) return Alert.alert(t.cannotAddSelf);
    if (contacts.some((c) => c.code === id)) return Alert.alert(t.alreadyAdded);

    const newC = {
      code: id,
      name: id,
      lastMsg: language === 'ru' ? 'Контакт добавлен' : 'Contact added',
      time: language === 'ru' ? 'сейчас' : 'now',
      online: true,
    };
    const updated = [newC, ...contacts];
    setContacts(updated);
    await AsyncStorage.setItem('@vy_contacts', JSON.stringify(updated));
    setSearchId('');
  };

  const openPrivateChat = (contact) => {
    playClick();
    setActiveChat(contact);
    setScreen('privateChat');
  };

  const createPersonalChat = () => {
    const id = personalId.trim().toUpperCase();
    if (!id) return Alert.alert(t.enterId);
    if (id === userCode) return Alert.alert(t.cannotAddSelf);

    const newContact = {
      code: id,
      name: id,
      lastMsg: language === 'ru' ? 'Начните переписку' : 'Start chat',
      time: language === 'ru' ? 'сейчас' : 'now',
      online: true,
    };
    const updated = [newContact, ...contacts];
    setContacts(updated);
    AsyncStorage.setItem('@vy_contacts', JSON.stringify(updated));
    setShowPersonalModal(false);
    setPersonalId('');
    setShowChatMenu(false);
    openPrivateChat(newContact);
  };

  const openCreateModal = () => {
    playClick();
    setNewRoomName('');
    setShowCreateModal(true);
  };

  const deleteLobby = async (id) => {
    playClick();
    const updated = lobbies.filter((l) => l.id !== id);
    setLobbies(updated);
    await AsyncStorage.setItem('@vy_lobbies', JSON.stringify(updated));
  };

  const saveName = async () => {
    const trimmed = newNameInput.trim();
    if (!trimmed) return;
    playClick();
    setName(trimmed);
    await AsyncStorage.setItem('@vy_name', trimmed);
    setShowNameModal(false);
    setNewNameInput('');
  };

  const deleteChat = async () => {
    if (!activeChat) return;
    Alert.alert(t.deleteChat, t.deleteChatQ, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.deleteW,
        style: 'destructive',
        onPress: async () => {
          playClick();
          const newMsgs = { ...privateMessages };
          delete newMsgs[activeChat.code];
          savePrivateMessages(newMsgs);
          const updatedContacts = contacts.filter(
            (c) => c.code !== activeChat.code
          );
          setContacts(updatedContacts);
          await AsyncStorage.setItem(
            '@vy_contacts',
            JSON.stringify(updatedContacts)
          );
          setActiveChat(null);
          setScreen('main');
          setTab('chat');
        },
      },
    ]);
  };

  const sendChatMessage = () => {
    if (!msg.trim() || !activeChat) return;
    playClick();
    const time = new Date().toLocaleTimeString('ru-RU', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const textMsg = {
      id: Date.now().toString(),
      text: msg,
      sender: 'me',
      time,
      isVoice: false,
    };
    const chatId = activeChat.code;
    const currentMsgs = privateMessages[chatId] || [];
    const newMsgs = {
      ...privateMessages,
      [chatId]: [...currentMsgs, textMsg],
    };
    savePrivateMessages(newMsgs);
    updateContactLastMsg(chatId, msg, time);
    setMsg('');
    setTimeout(() => {
      if (chatFlatListRef.current) {
        chatFlatListRef.current.scrollToEnd({ animated: true });
      }
    }, 100);
  };

  // ====================== SCREENS ======================

  // SETTINGS
  if (screen === 'settings') {
    return (
      <SafeAreaView style={styles.container}>
        {connectionToast && (
          <View
            style={[
              styles.connectionToast,
              {
                backgroundColor:
                  connectionToast.type === 'success' ? COLORS.green : COLORS.red,
              },
            ]}
          >
            <Ionicons
              name={
                connectionToast.type === 'success'
                  ? 'checkmark-circle'
                  : 'alert-circle'
              }
              size={18}
              color="#fff"
            />
            <Text style={{ color: '#fff', fontWeight: '600', marginLeft: 8, flex: 1 }}>
              {connectionToast.message}
            </Text>
          </View>
        )}
        <View style={styles.settingsHeader}>
          <Text style={styles.headerTitle}>{t.settings}</Text>
          <TouchableOpacity style={styles.closeBtn} onPress={() => setScreen('main')}>
            <Ionicons name="close" size={22} color={COLORS.red} />
          </TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 120 }}>
          <Text style={styles.sectionLabel}>{t.micTest}</Text>
          <View style={styles.card}>
            <Text style={{ color: COLORS.muted, fontSize: 13, marginBottom: 12 }}>
              {t.micTestDesc}
            </Text>
            <SmoothButton
              style={[
                styles.primaryBtn,
                { backgroundColor: testRecording ? COLORS.red : COLORS.green },
              ]}
              onPress={testMic}
            >
              <Ionicons
                name={testRecording ? 'stop' : 'mic'}
                size={18}
                color="#fff"
                style={{ marginRight: 6 }}
              />
              <Text style={styles.primaryBtnText}>
                {testRecording
                  ? `${t.recording}... ${testDuration}s`
                  : t.micTest}
              </Text>
            </SmoothButton>
          </View>

          <Text style={[styles.sectionLabel, { marginTop: 24 }]}>{t.language}</Text>
          <View style={styles.card}>
            <TouchableOpacity
              style={[
                styles.settingsRow,
                language === 'ru' && { backgroundColor: COLORS.card2 },
              ]}
              onPress={() => saveLanguage('ru')}
            >
              <Text style={styles.settingsText}>🇷🇺 Русский</Text>
              {language === 'ru' && (
                <Ionicons name="checkmark" size={20} color={COLORS.green} />
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.settingsRow,
                language === 'en' && { backgroundColor: COLORS.card2 },
              ]}
              onPress={() => saveLanguage('en')}
            >
              <Text style={styles.settingsText}>🇬🇧 English</Text>
              {language === 'en' && (
                <Ionicons name="checkmark" size={20} color={COLORS.green} />
              )}
            </TouchableOpacity>
          </View>

          <Text style={[styles.sectionLabel, { marginTop: 24 }]}>
            {t.connectionType}
          </Text>
          <View style={styles.card}>
            <TouchableOpacity
              style={[
                styles.settingsRow,
                connectionType === 'p2p' && { backgroundColor: COLORS.card2 },
              ]}
              onPress={() => saveConnectionType('p2p')}
            >
              <View>
                <Text style={styles.settingsText}>P2P</Text>
                <Text style={{ color: COLORS.muted, fontSize: 11, marginTop: 2 }}>
                  {t.p2p}
                </Text>
              </View>
              {connectionType === 'p2p' && (
                <Ionicons name="checkmark" size={20} color={COLORS.green} />
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.settingsRow,
                connectionType === 'relay' && { backgroundColor: COLORS.card2 },
              ]}
              onPress={() => saveConnectionType('relay')}
            >
              <View>
                <Text style={styles.settingsText}>Relay</Text>
                <Text style={{ color: COLORS.muted, fontSize: 11, marginTop: 2 }}>
                  {t.relay}
                </Text>
              </View>
              {connectionType === 'relay' && (
                <Ionicons name="checkmark" size={20} color={COLORS.green} />
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // PRIVATE CHAT
  if (screen === 'privateChat' && activeChat) {
    const chatId = activeChat.code;
    const chatMsgs = privateMessages[chatId] || [];

    return (
      <SafeAreaView style={styles.container}>
        {connectionToast && (
          <View
            style={[
              styles.connectionToast,
              {
                backgroundColor:
                  connectionToast.type === 'success' ? COLORS.green : COLORS.red,
              },
            ]}
          >
            <Ionicons
              name={
                connectionToast.type === 'success'
                  ? 'checkmark-circle'
                  : 'alert-circle'
              }
              size={18}
              color="#fff"
            />
            <Text style={{ color: '#fff', fontWeight: '600', marginLeft: 8, flex: 1 }}>
              {connectionToast.message}
            </Text>
          </View>
        )}
        <View style={styles.chatHeader}>
          <SmoothButton
            onPress={() => {
              setScreen('main');
              setActiveChat(null);
            }}
          >
            <Ionicons name="chevron-back" size={24} color={COLORS.text} />
          </SmoothButton>
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={styles.headerTitle}>{activeChat.name}</Text>
            <Text style={{ color: COLORS.muted, fontSize: 11 }}>
              {activeChat.code}
            </Text>
          </View>
          <SmoothButton onPress={deleteChat}>
            <Ionicons name="trash-outline" size={20} color={COLORS.red} />
          </SmoothButton>
        </View>

        <FlatList
          ref={chatFlatListRef}
          data={chatMsgs}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
          ListEmptyComponent={
            <View
              style={{
                flex: 1,
                justifyContent: 'center',
                alignItems: 'center',
                paddingVertical: 60,
              }}
            >
              <Text style={{ color: COLORS.muted, fontSize: 14 }}>
                {t.noMessages}
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <View
              style={[
                styles.msgBubble,
                item.sender === 'me' ? styles.msgMe : styles.msgOther,
              ]}
            >
              {item.isVoice ? (
                <TouchableOpacity
                  onPress={() => playVoice(item.uri)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
                >
                  <View
                    style={{
                      backgroundColor: COLORS.primary,
                      width: 32,
                      height: 32,
                      borderRadius: 16,
                      justifyContent: 'center',
                      alignItems: 'center',
                    }}
                  >
                    <Ionicons name="play" size={14} color="#fff" />
                  </View>
                  <View>
                    <Text style={styles.msgText}>{t.voiceMsg}</Text>
                    <Text style={{ color: COLORS.muted, fontSize: 11 }}>
                      {item.duration ? formatTime(item.duration) : '00:00'}
                    </Text>
                  </View>
                </TouchableOpacity>
              ) : (
                <Text style={styles.msgText}>{item.text}</Text>
              )}
              <Text style={styles.msgTime}>{item.time}</Text>
            </View>
          )}
        />

        {chatVoiceRecording && (
          <View style={styles.recordingIndicator}>
            <Ionicons name="mic" size={16} color="#fff" />
            <Text
              style={{
                color: '#fff',
                fontWeight: '700',
                fontSize: 14,
                marginLeft: 6,
              }}
            >
              {formatTime(chatVoiceDuration)}
            </Text>
          </View>
        )}

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={0}
        >
          <View style={styles.chatInputBar}>
            <TextInput
              style={styles.chatTextInput}
              placeholder={t.writeMsg}
              placeholderTextColor={COLORS.muted}
              value={msg}
              onChangeText={setMsg}
              multiline
              maxLength={500}
            />
            <SmoothButton
              style={styles.micBtn}
              onPressIn={chatVoicePressIn}
              onPressOut={chatVoicePressOut}
            >
              <Ionicons name="mic" size={22} color="#fff" />
            </SmoothButton>
            {msg.trim() ? (
              <SmoothButton style={styles.sendBtn} onPress={sendChatMessage}>
                <Ionicons name="send" size={22} color="#fff" />
              </SmoothButton>
            ) : null}
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // ROOM
  if (screen === 'room' && isInRoom) {
    return (
      <SafeAreaView style={styles.container}>
        {connectionToast && (
          <View
            style={[
              styles.connectionToast,
              {
                backgroundColor:
                  connectionToast.type === 'success' ? COLORS.green : COLORS.red,
              },
            ]}
          >
            <Ionicons
              name={
                connectionToast.type === 'success'
                  ? 'checkmark-circle'
                  : 'alert-circle'
              }
              size={18}
              color="#fff"
            />
            <Text style={{ color: '#fff', fontWeight: '600', marginLeft: 8, flex: 1 }}>
              {connectionToast.message}
            </Text>
          </View>
        )}
        <View style={styles.roomHeader}>
          <View style={{ flex: 1, marginRight: 10 }}>
            <Text style={styles.roomTitle} numberOfLines={1}>
              {roomName || 'Room'}
            </Text>
            <TouchableOpacity onPress={() => copyToClipboard(roomCode)}>
              <Text style={{ color: COLORS.muted, fontSize: 12 }}>
                ID: {roomCode} ⧉
              </Text>
            </TouchableOpacity>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <SmoothButton style={styles.micToggleBtn} onPress={toggleRoomMic}>
              <Ionicons
                name={myMicOn ? 'mic' : 'mic-off'}
                size={20}
                color={myMicOn ? COLORS.green : COLORS.red}
              />
            </SmoothButton>
            <SmoothButton style={styles.exitBtn} onPress={leaveRoom}>
              <Text style={{ color: '#fff', fontWeight: '600' }}>
                {t.leaveRoom}
              </Text>
            </SmoothButton>
          </View>
        </View>

        <View style={{ flex: 1 }}>
          <View
            style={{
              padding: 16,
              borderBottomWidth: 1,
              borderBottomColor: COLORS.border,
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 12,
              }}
            >
              <Text style={styles.sectionTitle}>
                {t.participants} ({roomParticipants.length}/15)
              </Text>
              <TouchableOpacity
                onPress={() => copyToClipboard(roomCode)}
                style={styles.copyIdBtn}
              >
                <Ionicons name="copy-outline" size={14} color={COLORS.primary} />
                <Text
                  style={{
                    color: COLORS.primary,
                    fontSize: 11,
                    fontWeight: '600',
                  }}
                >
                  {t.copyId}
                </Text>
              </TouchableOpacity>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {roomParticipants.map((p, idx) => {
                const isSpeaking = speakingParticipants.includes(p.peerId);
                const isMe = p.peerId === userCode;
                return (
                  <View
                    key={p.peerId + idx}
                    style={[
                      styles.participantChip,
                      isSpeaking && {
                        borderColor: COLORS.speaking,
                        borderWidth: 2,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.participantAvatar,
                        isSpeaking && { backgroundColor: COLORS.speaking },
                      ]}
                    >
                      <Text
                        style={{
                          color: '#fff',
                          fontWeight: '800',
                          fontSize: 14,
                        }}
                      >
                        {(p.name || '?')[0].toUpperCase()}
                      </Text>
                      {isSpeaking && <View style={styles.speakingIndicator} />}
                    </View>
                    <Text style={styles.participantName} numberOfLines={1}>
                      {isMe ? `${p.name} (${t.you})` : p.name}
                    </Text>
                    {p.isHost && (
                      <Text style={styles.hostBadge}>{t.host}</Text>
                    )}
                  </View>
                );
              })}
            </ScrollView>
          </View>

          <View style={{ flex: 1 }}>
            <View style={{ paddingHorizontal: 16, paddingVertical: 8 }}>
              <Text style={styles.sectionTitle}>{t.chatRoom}</Text>
            </View>
            <FlatList
              ref={roomChatFlatListRef}
              data={roomChatMessages}
              keyExtractor={(item) => item.id}
              contentContainerStyle={{ padding: 16, paddingBottom: 80 }}
              ListEmptyComponent={
                <View
                  style={{
                    flex: 1,
                    justifyContent: 'center',
                    alignItems: 'center',
                    paddingVertical: 40,
                  }}
                >
                  <Text style={{ color: COLORS.muted, fontSize: 13 }}>
                    {t.noMessages}
                  </Text>
                </View>
              }
              renderItem={({ item }) => (
                <View
                  style={[
                    styles.roomMsgBubble,
                    item.isMe ? styles.msgMe : styles.msgOther,
                  ]}
                >
                  {!item.isMe && (
                    <Text
                      style={{
                        color: COLORS.primary,
                        fontSize: 11,
                        fontWeight: '700',
                        marginBottom: 2,
                      }}
                    >
                      {item.name}
                    </Text>
                  )}
                  <Text style={styles.msgText}>{item.text}</Text>
                  <Text style={styles.msgTime}>{item.time}</Text>
                </View>
              )}
            />
          </View>
        </View>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={0}
        >
          <View style={styles.chatInputBar}>
            <TextInput
              style={styles.chatTextInput}
              placeholder={t.typeMsg}
              placeholderTextColor={COLORS.muted}
              value={roomChatInput}
              onChangeText={setRoomChatInput}
              multiline
              maxLength={500}
            />
            <SmoothButton style={styles.sendBtn} onPress={sendRoomChatMessage}>
              <Ionicons name="send" size={22} color="#fff" />
            </SmoothButton>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // ====================== MAIN ======================
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      {connectionToast && (
        <View
          style={[
            styles.connectionToast,
            {
              backgroundColor:
                connectionToast.type === 'success' ? COLORS.green : COLORS.red,
            },
          ]}
        >
          <Ionicons
            name={
              connectionToast.type === 'success'
                ? 'checkmark-circle'
                : 'alert-circle'
            }
            size={18}
            color="#fff"
          />
          <Text style={{ color: '#fff', fontWeight: '600', marginLeft: 8, flex: 1 }}>
            {connectionToast.message}
          </Text>
        </View>
      )}

      <View style={styles.topBar}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <MaterialCommunityIcons name="skull" size={26} color={COLORS.green} />
          <Text style={styles.logo}>voice yok</Text>
        </View>
        <SmoothButton style={styles.iconBtn} onPress={() => setScreen('settings')}>
          <Ionicons name="settings-outline" size={20} color={COLORS.muted} />
        </SmoothButton>
      </View>

      <View style={{ flex: 1 }}>
        {/* HOME */}
        {tab === 'home' && (
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 110 }}>
            <Text style={styles.sectionTitle}>{t.friends}</Text>
            <View style={styles.friendsRow}>
              <View style={styles.friendCard}>
                {avatar ? (
                  <Image source={{ uri: avatar }} style={styles.friendAvatar} />
                ) : (
                  <View style={[styles.friendAvatar, styles.placeholderAvatar]}>
                    <Ionicons name="person" size={26} color={COLORS.muted} />
                  </View>
                )}
                <Text style={styles.friendName} numberOfLines={1}>
                  {name}
                </Text>
              </View>
              <SmoothButton
                style={styles.addFriendBtn}
                onPress={() => {
                  playClick();
                  setTab('chat');
                }}
              >
                <Ionicons name="add" size={22} color={COLORS.primary} />
                <Text
                  style={{
                    color: COLORS.primary,
                    fontWeight: '600',
                    fontSize: 12,
                    marginTop: 2,
                  }}
                >
                  Add
                </Text>
              </SmoothButton>
            </View>

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>{t.rooms}</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <SmoothButton
                  style={[
                    styles.createBtn,
                    {
                      backgroundColor: COLORS.card,
                      borderWidth: 1,
                      borderColor: COLORS.border,
                    },
                  ]}
                  onPress={() => {
                    playClick();
                    setShowJoinModal(true);
                  }}
                >
                  <Ionicons name="log-in-outline" size={16} color={COLORS.text} />
                  <Text
                    style={{
                      color: COLORS.text,
                      fontWeight: '600',
                      marginLeft: 4,
                    }}
                  >
                    {t.joinRoom}
                  </Text>
                </SmoothButton>
                <SmoothButton style={styles.createBtn} onPress={openCreateModal}>
                  <Ionicons name="add" size={16} color="#fff" />
                  <Text
                    style={{
                      color: '#fff',
                      fontWeight: '600',
                      marginLeft: 4,
                    }}
                  >
                    {t.create}
                  </Text>
                </SmoothButton>
              </View>
            </View>

            {lobbies.length === 0 && (
              <Text style={styles.empty}>{t.noRooms}</Text>
            )}

            {lobbies.map((l) => (
              <View key={l.id} style={styles.lobbyRow}>
                <TouchableOpacity
                  style={styles.lobbyCard}
                  onPress={() => {
                    setJoinRoomCode(l.id);
                    setShowJoinModal(true);
                  }}
                  activeOpacity={0.8}
                >
                  <View style={styles.lobbyIcon}>
                    <Ionicons
                      name="game-controller"
                      size={22}
                      color={COLORS.primary}
                    />
                  </View>
                  <View style={{ flex: 1, marginRight: 10 }}>
                    <Text style={styles.lobbyTitle} numberOfLines={1}>
                      {l.title}
                    </Text>
                    <Text style={styles.lobbySub}>
                      {l.players}/{l.max} · {l.id}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.deleteBtn}
                    onPress={() => {
                      playClick();
                      Alert.alert(t.deleteQ, l.title, [
                        { text: t.cancel, style: 'cancel' },
                        {
                          text: t.deleteW,
                          style: 'destructive',
                          onPress: () => deleteLobby(l.id),
                        },
                      ]);
                    }}
                  >
                    <Ionicons name="trash" size={18} color="#fff" />
                  </TouchableOpacity>
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>
        )}

        {/* CHAT TAB */}
        {tab === 'chat' && (
          <View style={{ flex: 1 }}>
            <View style={styles.searchRow}>
              <View style={styles.searchBox}>
                <Ionicons name="search" size={18} color={COLORS.muted} />
                <TextInput
                  style={styles.searchInput}
                  placeholder={t.search}
                  placeholderTextColor={COLORS.muted}
                  value={searchId}
                  onChangeText={setSearchId}
                  autoCapitalize="characters"
                />
              </View>
              <SmoothButton
                style={styles.addBtn}
                onPress={() => {
                  playClick();
                  setShowChatMenu(true);
                }}
              >
                <Ionicons name="pencil" size={18} color="#fff" />
              </SmoothButton>
            </View>
            <ScrollView contentContainerStyle={{ paddingBottom: 110 }}>
              {contacts.length === 0 && (
                <Text style={styles.empty}>{t.addFriend}</Text>
              )}
              {contacts.map((c) => (
                <TouchableOpacity
                  key={c.code}
                  style={styles.chatItem}
                  onPress={() => openPrivateChat(c)}
                >
                  <View
                    style={[
                      styles.chatAvatar,
                      {
                        backgroundColor: c.online ? '#1a3a2a' : '#2a2a3a',
                      },
                    ]}
                  >
                    <Text style={{ color: '#fff', fontWeight: '700' }}>
                      {(c.name || '?')[0]}
                    </Text>
                    {c.online && <View style={styles.onlineDot} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.chatName}>{c.name}</Text>
                    <Text style={styles.chatLast} numberOfLines={1}>
                      {c.lastMsg}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* PROFILE */}
        {tab === 'profile' && (
          <ScrollView
            contentContainerStyle={{
              padding: 20,
              alignItems: 'center',
              paddingBottom: 120,
            }}
          >
            <TouchableOpacity onPress={pickAvatar}>
              <View style={styles.profileAvatarWrap}>
                {avatar ? (
                  <Image source={{ uri: avatar }} style={styles.profileAvatar} />
                ) : (
                  <View style={[styles.profileAvatar, styles.placeholderAvatar]}>
                    <Ionicons name="person" size={48} color={COLORS.muted} />
                  </View>
                )}
                <View style={styles.cameraBadge}>
                  <Ionicons name="camera" size={14} color="#fff" />
                </View>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                playClick();
                setNewNameInput(name);
                setShowNameModal(true);
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                marginTop: 12,
              }}
            >
              <Text style={styles.profileName}>{name}</Text>
              <Ionicons name="pencil" size={16} color={COLORS.muted} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => copyToClipboard(userCode)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                marginTop: 4,
              }}
            >
              <Text style={styles.profileId}>ID: {userCode}</Text>
              <Ionicons name="copy-outline" size={14} color={COLORS.muted} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => copyToClipboard(myLocalIp)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                marginTop: 6,
              }}
            >
              <Text style={[styles.profileId, { color: COLORS.green }]}>
                {t.callsign}: {myLocalIp}
              </Text>
              <Ionicons name="copy-outline" size={14} color={COLORS.green} />
            </TouchableOpacity>

            <View style={{ width: '100%', marginTop: 28 }}>
              <Text style={styles.sectionLabel}>{t.settingsLabel}</Text>
              <View style={styles.card}>
                <TouchableOpacity
                  style={styles.settingsRow}
                  onPress={() => {
                    playClick();
                    setScreen('settings');
                  }}
                >
                  <Text style={styles.settingsText}>{t.settings}</Text>
                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={COLORS.muted}
                  />
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        )}
      </View>

      {isInRoom && screen === 'main' && roomMinimized && (
        <TouchableOpacity
          style={styles.roomPill}
          onPress={() => {
            setRoomMinimized(false);
            setScreen('room');
          }}
        >
          <Ionicons name="game-controller" size={16} color={COLORS.primary} />
          <Text style={styles.roomPillText} numberOfLines={1}>
            {roomName || 'Room'}
          </Text>
          <Ionicons name="chevron-up" size={16} color={COLORS.muted} />
        </TouchableOpacity>
      )}

      {/* Bottom Tabs */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={styles.tabItem}
          onPress={() => {
            playClick();
            setTab('home');
          }}
          activeOpacity={0.7}
        >
          <Ionicons
            name={tab === 'home' ? 'home' : 'home-outline'}
            size={22}
            color={tab === 'home' ? COLORS.primary : COLORS.muted}
          />
          <Text
            style={[
              styles.tabLabel,
              tab === 'home' && { color: COLORS.primary },
            ]}
          >
            {t.home}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.tabItem}
          onPress={() => {
            playClick();
            setTab('chat');
          }}
          activeOpacity={0.7}
        >
          <Ionicons
            name={tab === 'chat' ? 'chatbubbles' : 'chatbubbles-outline'}
            size={22}
            color={tab === 'chat' ? COLORS.primary : COLORS.muted}
          />
          <Text
            style={[
              styles.tabLabel,
              tab === 'chat' && { color: COLORS.primary },
            ]}
          >
            {t.chat}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.tabItem}
          onPress={() => {
            playClick();
            setTab('profile');
          }}
          activeOpacity={0.7}
        >
          <Ionicons
            name={tab === 'profile' ? 'person' : 'person-outline'}
            size={22}
            color={tab === 'profile' ? COLORS.primary : COLORS.muted}
          />
          <Text
            style={[
              styles.tabLabel,
              tab === 'profile' && { color: COLORS.primary },
            ]}
          >
            {t.profile}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Create Room Modal */}
      <Modal visible={showCreateModal} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t.roomName}</Text>
            <TextInput
              style={styles.modalInput}
              placeholder={
                language === 'ru' ? 'Например: Deathmatch' : 'e.g. Deathmatch'
              }
              placeholderTextColor={COLORS.muted}
              value={newRoomName}
              onChangeText={setNewRoomName}
              autoFocus
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: COLORS.card2 }]}
                onPress={() => setShowCreateModal(false)}
              >
                <Text style={styles.modalBtnText}>{t.cancel}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: COLORS.primary }]}
                onPress={createRoom}
              >
                <Text style={styles.modalBtnText}>{t.create}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Join Room Modal */}
      <Modal visible={showJoinModal} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t.joinRoom}</Text>
            <TextInput
              style={styles.modalInput}
              placeholder={t.roomCode}
              placeholderTextColor={COLORS.muted}
              value={joinRoomCode}
              onChangeText={setJoinRoomCode}
              autoFocus
              autoCapitalize="characters"
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: COLORS.card2 }]}
                onPress={() => setShowJoinModal(false)}
              >
                <Text style={styles.modalBtnText}>{t.cancel}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: COLORS.green }]}
                onPress={joinRoom}
              >
                <Text style={styles.modalBtnText}>{t.joinRoom}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Change Name Modal */}
      <Modal visible={showNameModal} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t.changeNick}</Text>
            <TextInput
              style={styles.modalInput}
              placeholder={t.newNick}
              placeholderTextColor={COLORS.muted}
              value={newNameInput}
              onChangeText={setNewNameInput}
              autoFocus
              maxLength={20}
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: COLORS.card2 }]}
                onPress={() => setShowNameModal(false)}
              >
                <Text style={styles.modalBtnText}>{t.cancel}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: COLORS.primary }]}
                onPress={saveName}
              >
                <Text style={styles.modalBtnText}>{t.save}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Chat Menu */}
      <Modal visible={showChatMenu} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <SmoothButton
              style={styles.chatMenuBtn}
              onPress={() => {
                setShowChatMenu(false);
                setShowPersonalModal(true);
              }}
            >
              <Ionicons name="person" size={20} color={COLORS.text} />
              <Text style={styles.chatMenuText}>{t.addFriend}</Text>
            </SmoothButton>
            <SmoothButton
              style={[
                styles.modalBtn,
                { backgroundColor: COLORS.card2, marginTop: 16 },
              ]}
              onPress={() => setShowChatMenu(false)}
            >
              <Text style={styles.modalBtnText}>{t.cancel}</Text>
            </SmoothButton>
          </View>
        </View>
      </Modal>

      {/* Add Friend Modal */}
      <Modal visible={showPersonalModal} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t.addFriend}</Text>
            <TextInput
              style={styles.modalInput}
              placeholder={t.friendId}
              placeholderTextColor={COLORS.muted}
              value={personalId}
              onChangeText={setPersonalId}
              autoFocus
              autoCapitalize="characters"
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: COLORS.card2 }]}
                onPress={() => setShowPersonalModal(false)}
              >
                <Text style={styles.modalBtnText}>{t.cancel}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: COLORS.primary }]}
                onPress={createPersonalChat}
              >
                <Text style={styles.modalBtnText}>{t.save}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  logo: { fontSize: 19, fontWeight: '800', color: COLORS.text },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: COLORS.card,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sectionTitle: { color: COLORS.text, fontSize: 17, fontWeight: '700' },
  sectionLabel: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
    marginLeft: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 26,
    marginBottom: 12,
    flexWrap: 'wrap',
    gap: 8,
  },
  friendsRow: { flexDirection: 'row', gap: 14, marginTop: 12 },
  friendCard: { alignItems: 'center', width: 68 },
  friendAvatar: { width: 60, height: 60, borderRadius: 30 },
  placeholderAvatar: {
    backgroundColor: COLORS.card2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  friendName: {
    color: COLORS.text,
    fontSize: 11,
    marginTop: 5,
    textAlign: 'center',
  },
  addFriendBtn: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
  },
  createBtn: {
    flexDirection: 'row',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    alignItems: 'center',
  },
  lobbyRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  lobbyCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: 14,
    padding: 12,
    paddingRight: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  lobbyIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: COLORS.card2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  lobbyTitle: { color: COLORS.text, fontSize: 15, fontWeight: '600' },
  lobbySub: { color: COLORS.muted, fontSize: 12, marginTop: 1 },
  deleteBtn: {
    width: 42,
    height: 42,
    borderRadius: 11,
    backgroundColor: COLORS.red,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
  searchRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 8,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: 12,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    color: COLORS.text,
    paddingVertical: 11,
    fontSize: 15,
  },
  addBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chatItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 11,
    gap: 12,
  },
  chatAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  onlineDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: COLORS.green,
    borderWidth: 2,
    borderColor: COLORS.bg,
  },
  chatName: { color: COLORS.text, fontSize: 15, fontWeight: '600' },
  chatLast: { color: COLORS.muted, fontSize: 13, marginTop: 1 },
  profileAvatarWrap: { position: 'relative' },
  profileAvatar: { width: 100, height: 100, borderRadius: 50 },
  cameraBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: COLORS.primary,
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileName: {
    color: COLORS.text,
    fontSize: 22,
    fontWeight: '800',
    marginTop: 12,
  },
  profileId: { color: COLORS.muted, fontSize: 13, marginTop: 3 },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  settingsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 15,
  },
  settingsText: { color: COLORS.text, fontSize: 15 },
  tabBar: {
    position: 'absolute',
    bottom: 18,
    left: 16,
    right: 16,
    height: 62,
    flexDirection: 'row',
    backgroundColor: COLORS.card,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 8,
  },
  tabItem: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 2,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.muted,
  },
  settingsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.card2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: { color: COLORS.text, fontSize: 17, fontWeight: '700' },
  chatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  roomHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
  },
  roomTitle: { color: COLORS.text, fontSize: 19, fontWeight: '700' },
  exitBtn: {
    backgroundColor: COLORS.red,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 11,
  },
  micToggleBtn: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    width: 40,
    height: 40,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },
  roomPill: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 96,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    elevation: 6,
    zIndex: 40,
  },
  roomPillText: {
    color: COLORS.text,
    fontWeight: '700',
    fontSize: 14,
    flex: 1,
  },
  empty: {
    color: COLORS.muted,
    textAlign: 'center',
    marginTop: 36,
    fontSize: 14,
  },
  primaryBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalCard: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    padding: 22,
    width: width * 0.85,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalTitle: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 14,
    textAlign: 'center',
  },
  modalInput: {
    backgroundColor: COLORS.bg,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: COLORS.text,
    fontSize: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 18,
  },
  modalButtons: { flexDirection: 'row', gap: 10 },
  modalBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  modalBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  connectionToast: {
    position: 'absolute',
    top: 60,
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 12,
    elevation: 10,
    zIndex: 100,
  },
  chatMenuBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: COLORS.card2,
    borderRadius: 14,
    marginBottom: 10,
    gap: 10,
  },
  chatMenuText: { color: COLORS.text, fontSize: 16, fontWeight: '600' },
  chatInputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: COLORS.card,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 10,
  },
  chatTextInput: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingVertical: 12,
    color: COLORS.text,
    fontSize: 15,
    maxHeight: 100,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  micBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.red,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  msgBubble: {
    maxWidth: '75%',
    padding: 12,
    borderRadius: 16,
    marginBottom: 8,
  },
  roomMsgBubble: {
    maxWidth: '80%',
    padding: 10,
    borderRadius: 12,
    marginBottom: 6,
  },
  msgMe: {
    backgroundColor: COLORS.bubbleMe,
    alignSelf: 'flex-end',
    borderBottomRightRadius: 4,
  },
  msgOther: {
    backgroundColor: COLORS.bubbleOther,
    alignSelf: 'flex-start',
    borderBottomLeftRadius: 4,
  },
  msgText: { color: COLORS.text, fontSize: 14 },
  msgTime: {
    color: COLORS.muted,
    fontSize: 10,
    alignSelf: 'flex-end',
    marginTop: 4,
  },
  recordingIndicator: {
    position: 'absolute',
    bottom: 90,
    right: 20,
    backgroundColor: COLORS.red,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 24,
    zIndex: 70,
  },
  copyIdBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.card,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  participantChip: {
    alignItems: 'center',
    marginRight: 12,
    width: 70,
    padding: 8,
    borderRadius: 12,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  participantAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
    position: 'relative',
  },
  speakingIndicator: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: COLORS.speaking,
    borderWidth: 2,
    borderColor: COLORS.card,
  },
  participantName: {
    color: COLORS.text,
    fontSize: 11,
    textAlign: 'center',
    fontWeight: '600',
  },
  hostBadge: {
    color: COLORS.primary,
    fontSize: 9,
    fontWeight: '700',
    marginTop: 2,
  },
});
