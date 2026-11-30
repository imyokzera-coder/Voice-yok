import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  StyleSheet, Text, View, TextInput, SafeAreaView, ScrollView, KeyboardAvoidingView,
  Platform, Clipboard, Alert, Animated, TouchableOpacity, Vibration,
  Image, Modal, Dimensions, Pressable, StatusBar, FlatList, PanResponder
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useAudioRecorder, AudioModule, RecordingPresets, useAudioPlayer } from 'expo-audio';
import { RTCPeerConnection, RTCView, mediaDevices, RTCIceCandidate, RTCSessionDescription } from 'react-native-webrtc';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import Peer from 'peerjs';

const { width, height } = Dimensions.get('window');
const CLICK_SOUND = require('./assets/click.mp3');

const COLORS = {
  bg: '#0b0b0f', card: '#14141a', card2: '#1c1c24', border: '#2a2a35',
  primary: '#4f8cff', green: '#23a559', red: '#e74c3c', text: '#f0f0f5',
  muted: '#8b8b9a', pill: '#3f3f46', bubbleMe: '#1a3a6a', bubbleOther: '#1c1c24',
};

const LANG = {
  ru: {
    settings: 'Настройки', server: 'СЕРВЕР', currentIp: 'Текущий IP', saveIp: 'Сохранить IP',
    micTest: 'ПРОВЕРКА МИКРОФОНА', micTestDesc: 'Нажмите — запишется 3 секунды, затем воспроизведётся',
    recording: 'Запись', language: 'ЯЗЫК', connectionType: 'ТИП ПОДКЛЮЧЕНИЯ',
    p2p: 'Прямое подключение', relay: 'Через сервер (нужен VPS)',
    friends: 'Друзья', rooms: 'Комнаты', create: 'Создать', noRooms: 'Нет комнат. Создай первую!',
    addFriend: 'Добавь друга по ID', settingsLabel: 'НАСТРОЙКИ', serverSettings: 'Настройки сервера',
    home: 'Home', chat: 'Chat', profile: 'Profile', call: 'Звонок', exit: 'Выйти',
    participants: 'Участники', type: 'Тип', invite: 'Пригласить', copyId: 'Копировать ID',
    copied: 'Скопировано', enterId: 'Введите ID', alreadyAdded: 'Уже добавлен',
    cannotAddSelf: 'Нельзя добавить себя', roomName: 'Название комнаты', changeNick: 'Сменить ник',
    newNick: 'Новый ник', callsign: 'Peer ID', connected: 'Подключено', you: 'ВЫ',
    peer: 'Собеседник', connectedShort: 'Подключён', waiting: 'Ожидание...', youShort: 'Вы',
    cancel: 'Отмена', save: 'Сохранить', deleteQ: 'Удалить?', deleteW: 'Удалить',
    privateWip: 'Личный чат', sent: 'Отправлено', nameTaken: 'Название уже занято',
    micErr: 'Нет доступа к микрофону', galErr: 'Нужен доступ к галерее', callErr: 'Ошибка звонка',
    noContacts: 'Нет друзей для приглашения', search: 'Поиск по ID...', writeMsg: 'Сообщение...',
    personalChat: 'Личный чат', createGroup: 'Создать группу', groupName: 'Название группы',
    friendId: 'ID друга', deleteChat: 'Удалить чат', deleteChatQ: 'Удалить этот чат?',
    voiceMsg: 'Голосовое сообщение', noMessages: 'Нет сообщений. Напишите первое!',
    chats: 'Чаты', games: 'Игры', peerId: 'Ваш Peer ID', connectToPeer: 'Подключиться',
    peerIdHint: 'Скопируйте этот ID и отправьте другу',
  },
  en: {
    settings: 'Settings', server: 'SERVER', currentIp: 'Current IP', saveIp: 'Save IP',
    micTest: 'MICROPHONE TEST', micTestDesc: 'Tap — 3 seconds recording, then playback',
    recording: 'Recording', language: 'LANGUAGE', connectionType: 'CONNECTION TYPE',
    p2p: 'Direct connection', relay: 'Via server (needs VPS)',
    friends: 'Friends', rooms: 'Rooms', create: 'Create', noRooms: 'No rooms. Create the first one!',
    addFriend: 'Add a friend by ID', settingsLabel: 'SETTINGS', serverSettings: 'Server settings',
    home: 'Home', chat: 'Chat', profile: 'Profile', call: 'Call', exit: 'Exit',
    participants: 'Participants', type: 'Type', invite: 'Invite', copyId: 'Copy ID',
    copied: 'Copied', enterId: 'Enter ID', alreadyAdded: 'Already added',
    cannotAddSelf: 'Cannot add yourself', roomName: 'Room name', changeNick: 'Change nick',
    newNick: 'New nick', callsign: 'Peer ID', connected: 'Connected', you: 'YOU',
    peer: 'Peer', connectedShort: 'Connected', waiting: 'Waiting...', youShort: 'You',
    cancel: 'Cancel', save: 'Save', deleteQ: 'Delete?', deleteW: 'Delete',
    privateWip: 'Private chat', sent: 'Sent', nameTaken: 'Name taken',
    micErr: 'No microphone access', galErr: 'Need gallery access', callErr: 'Call error',
    noContacts: 'No friends to invite', search: 'Search by ID...', writeMsg: 'Message...',
    personalChat: 'Personal chat', createGroup: 'Create group', groupName: 'Group name',
    friendId: 'Friend ID', deleteChat: 'Delete chat', deleteChatQ: 'Delete this chat?',
    voiceMsg: 'Voice message', noMessages: 'No messages. Send the first one!',
    chats: 'Chats', games: 'Games', peerId: 'Your Peer ID', connectToPeer: 'Connect',
    peerIdHint: 'Copy this ID and send to friend',
  },
};

const SmoothButton = ({ onPress, style, children, activeScale = 0.94 }) => {
  const scale = useRef(new Animated.Value(1)).current;
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        onPressIn={() => {
          Vibration.vibrate(8);
          Animated.spring(scale, { toValue: activeScale, useNativeDriver: true, speed: 50, bounciness: 0 }).start();
        }}
        onPressOut={() => Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 20, bounciness: 8 }).start()}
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
  const minX = -(width - 170); const maxX = 10; const minY = -(height - 240); const maxY = 90;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 3 || Math.abs(g.dy) > 3,
      onPanResponderGrant: () => { start.current = { x: pos.current.x, y: pos.current.y }; moved.current = false; },
      onPanResponderMove: (_, g) => {
        const nx = clamp(start.current.x + g.dx, minX, maxX);
        const ny = clamp(start.current.y + g.dy, minY, maxY);
        pos.current = { x: nx, y: ny };
        if (Math.abs(g.dx) > 5 || Math.abs(g.dy) > 5) moved.current = true;
        pan.setValue({ x: nx, y: ny });
      },
      onPanResponderRelease: () => { if (!moved.current) onOpen(); },
    })
  ).current;
  return (
    <Animated.View style={[mcStyles.wrap, { transform: [{ translateX: pan.x }, { translateY: pan.y }] }]} {...panResponder.panHandlers}>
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
  wrap: { position: 'absolute', right: 14, bottom: 170, flexDirection: 'row', backgroundColor: COLORS.pill, borderRadius: 14, overflow: 'hidden', elevation: 10, zIndex: 60 },
  cell: { paddingHorizontal: 14, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  divider: { width: 1, backgroundColor: 'rgba(255,255,255,0.15)' },
  timer: { color: '#fff', fontSize: 10, fontWeight: '700', marginTop: 2 },
});

export default function App() {
  const [screen, setScreen] = useState('main');
  const [tab, setTab] = useState('chats');
  const [name, setName] = useState('Yokzera');
  const [userCode, setUserCode] = useState('');
  const [avatar, setAvatar] = useState(null);
  const [serverIp, setServerIp] = useState('192.168.0.101');
  const [tempIp, setTempIp] = useState('192.168.0.101');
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
  const [isInCall, setIsInCall] = useState(false);
  const [callMinimized, setCallMinimized] = useState(false);
  const [callPillHidden, setCallPillHidden] = useState(false);
  const [roomMinimized, setRoomMinimized] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const [myMicOn, setMyMicOn] = useState(true);
  const [remoteStream, setRemoteStream] = useState(null);
  const [showNameModal, setShowNameModal] = useState(false);
  const [newNameInput, setNewNameInput] = useState('');
  const [connectionToast, setConnectionToast] = useState(null);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showChatMenu, setShowChatMenu] = useState(false);
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [showPersonalModal, setShowPersonalModal] = useState(false);
  const [personalId, setPersonalId] = useState('');
  const [chatVoiceRecording, setChatVoiceRecording] = useState(false);
  const [chatVoiceDuration, setChatVoiceDuration] = useState(0);
  const [language, setLanguage] = useState('ru');
  const [connectionType, setConnectionType] = useState('p2p');
  const [testRecording, setTestRecording] = useState(false);
  const [testDuration, setTestDuration] = useState(0);
  const [peerId, setPeerId] = useState('');
  const [peerConnected, setPeerConnected] = useState(false);
  const [connectPeerId, setConnectPeerId] = useState('');

  const t = LANG[language];
  const currentPing = 12;

  const ws = useRef(null);
  const peerConnection = useRef(null);
  const localStream = useRef(null);
  const recordTimer = useRef(null);
  const callTimer = useRef(null);
  const testTimer = useRef(null);
  const chatVoiceTimer = useRef(null);
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const chatVoiceRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const player = useAudioPlayer();
  const testRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const testPlayer = useAudioPlayer();
  const clickPlayer = useAudioPlayer();
  const clickReady = useRef(false);
  const clickBusy = useRef(false);
  const lastClickAt = useRef(0);
  const chatFlatListRef = useRef(null);
  const peerRef = useRef(null);

  const playClick = useCallback(() => {
    if (!clickReady.current) return;
    const now = Date.now();
    if (now - lastClickAt.current < 40 || clickBusy.current) return;
    lastClickAt.current = now;
    clickBusy.current = true;
    try { clickPlayer.seekTo(0); clickPlayer.play(); } catch (e) {}
    setTimeout(() => { clickBusy.current = false; }, 70);
  }, []);

  // Инициализация PeerJS
  useEffect(() => {
    const peer = new Peer();
    peerRef.current = peer;

    peer.on('open', (id) => {
      console.log('My Peer ID:', id);
      setPeerId(id);
      setPeerConnected(true);
      AsyncStorage.setItem('@vy_peer_id', id);
    });

    peer.on('error', (err) => {
      console.log('Peer error:', err);
      setPeerConnected(false);
    });

    peer.on('connection', (conn) => {
      console.log('Peer connected:', conn.peer);
      conn.on('data', (data) => {
        console.log('Received:', data);
      });
    });

    return () => {
      if (peer) peer.destroy();
    };
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const savedIp = await AsyncStorage.getItem('@vy_ip');
        if (savedIp) { setServerIp(savedIp); setTempIp(savedIp); }
        let savedCallsign = await AsyncStorage.getItem('@vy_callsign');
        if (!savedCallsign) { savedCallsign = generateCallsign(); await AsyncStorage.setItem('@vy_callsign', savedCallsign); }
        setMyLocalIp(savedCallsign);
        let code = await AsyncStorage.getItem('@vy_code');
        if (!code) { code = 'YOK' + Math.random().toString(36).substring(2, 7).toUpperCase(); await AsyncStorage.setItem('@vy_code', code); }
        setUserCode(code);
        const savedName = await AsyncStorage.getItem('@vy_name'); if (savedName) setName(savedName);
        const savedAvatar = await AsyncStorage.getItem('@vy_avatar'); if (savedAvatar) setAvatar(savedAvatar);
        const savedContacts = await AsyncStorage.getItem('@vy_contacts'); if (savedContacts) setContacts(JSON.parse(savedContacts));
        const savedLobbies = await AsyncStorage.getItem('@vy_lobbies'); if (savedLobbies) setLobbies(JSON.parse(savedLobbies));
        const savedLang = await AsyncStorage.getItem('@vy_language'); if (savedLang) setLanguage(savedLang);
        const savedConn = await AsyncStorage.getItem('@vy_connection_type'); if (savedConn) setConnectionType(savedConn);
        const savedMsgs = await AsyncStorage.getItem('@vy_private_messages'); if (savedMsgs) setPrivateMessages(JSON.parse(savedMsgs));
      } catch (e) {}
    })();
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await clickPlayer.replace(CLICK_SOUND);
        clickPlayer.volume = 0; clickPlayer.play();
        setTimeout(() => {
          if (cancelled) return;
          try { clickPlayer.pause(); clickPlayer.volume = 1; clickReady.current = true; } catch (e) {}
        }, 180);
      } catch (e) {}
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (isInCall) { callTimer.current = setInterval(() => setCallDuration(p => p + 1), 1000); }
    else { clearInterval(callTimer.current); setCallDuration(0); }
    return () => clearInterval(callTimer.current);
  }, [isInCall]);

  const generateCallsign = () => {
    const a = Math.floor(Math.random() * 90) + 10;
    const b = Math.floor(Math.random() * 90) + 10;
    const c = Math.floor(Math.random() * 9) + 1;
    return `10.${a}.${b}.${c}`;
  };

  const formatTime = (s) => `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;

  const showConnectionToast = (message, type = 'success') => {
    setConnectionToast({ message, type });
    setTimeout(() => setConnectionToast(null), 2500);
  };

  const copyToClipboard = (text) => { playClick(); Clipboard.setString(text); showConnectionToast(t.copied); };

  const savePrivateMessages = async (newMsgs) => {
    setPrivateMessages(newMsgs);
    try { await AsyncStorage.setItem('@vy_private_messages', JSON.stringify(newMsgs)); } catch (e) {}
  };

  const updateContactLastMsg = (code, lastMsg, time) => {
    setContacts(prev => {
      const updated = prev.map(c => c.code === code ? { ...c, lastMsg, time } : c);
      AsyncStorage.setItem('@vy_contacts', JSON.stringify(updated));
      return updated;
    });
  };

  const testMic = async () => {
    playClick();
    if (testRecording) {
      clearInterval(testTimer.current);
      try { await testRecorder.stop(); } catch (e) {}
      setTestRecording(false);
      const dur = testDuration; setTestDuration(0);
      if (dur > 0 && testRecorder.uri) { try { await testPlayer.replace({ uri: testRecorder.uri }); await testPlayer.play(); } catch (e) {} }
    } else {
      const status = await AudioModule.requestRecordingPermissionsAsync();
      if (!status.granted) { Alert.alert(t.micErr); return; }
      try { await testRecorder.stop(); } catch (e) {}
      await AudioModule.setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      await testRecorder.prepareToRecordAsync(); testRecorder.record();
      setTestRecording(true); setTestDuration(0);
      testTimer.current = setInterval(() => setTestDuration(p => p + 1), 1000);
      setTimeout(() => {
        setTestRecording(prev => {
          if (prev) {
            clearInterval(testTimer.current);
            try { testRecorder.stop(); } catch (e) {}
            setTestDuration(0);
            if (testRecorder.uri) { setTimeout(async () => { try { await testPlayer.replace({ uri: testRecorder.uri }); await testPlayer.play(); } catch (e) {} }, 300); }
            return false;
          }
          return prev;
        });
      }, 3000);
    }
  };

  const saveLanguage = async (lang) => { playClick(); setLanguage(lang); await AsyncStorage.setItem('@vy_language', lang); };
  const saveConnectionType = async (type) => { playClick(); setConnectionType(type); await AsyncStorage.setItem('@vy_connection_type', type); };

  const connectToPeer = () => {
    if (!connectPeerId.trim()) {
      Alert.alert(t.enterId);
      return;
    }
    if (connectPeerId.trim() === peerId) {
      Alert.alert(t.cannotAddSelf);
      return;
    }
    playClick();
    const conn = peerRef.current.connect(connectPeerId.trim());
    conn.on('open', () => {
      showConnectionToast(`Connected to ${connectPeerId}`);
      setConnectPeerId('');
    });
    conn.on('error', (err) => {
      Alert.alert('Connection error', err.message);
    });
  };

  useEffect(() => {
    if ((screen === 'room' || screen === 'privateChat') && (roomCode || activeChat?.code)) {
      const targetRoom = screen === 'room' ? roomCode : `private_${activeChat.code}`;
      ws.current = new WebSocket(`ws://${serverIp}:3000`);
      ws.current.onopen = () => ws.current.send(JSON.stringify({ action: 'join', room: targetRoom, user: name }));
      ws.current.onmessage = (e) => {
        try { const data = JSON.parse(e.data); if (data.action === 'signal') handleSignal(data.payload); } catch (err) {}
      };
      return () => { if (ws.current) ws.current.close(); if (peerConnection.current) peerConnection.current.close(); };
    }
  }, [screen, roomCode, activeChat, serverIp]);

  const handleSignal = async (data) => {
    if (data.type === 'offer') {
      await createPeerConnection();
      await peerConnection.current.setRemoteDescription(new RTCSessionDescription(data.signal));
      const answer = await peerConnection.current.createAnswer();
      await peerConnection.current.setLocalDescription(answer);
      ws.current?.send(JSON.stringify({ action: 'signal', room: roomCode || `private_${activeChat?.code}`, payload: answer }));
    } else if (data.type === 'answer') {
      if (peerConnection.current) await peerConnection.current.setRemoteDescription(new RTCSessionDescription(data.signal));
    } else if (data.candidate) {
      if (peerConnection.current) await peerConnection.current.addIceCandidate(new RTCIceCandidate(data.candidate));
    }
  };

  const createPeerConnection = async () => {
    const stream = await mediaDevices.getUserMedia({ audio: true, video: false });
    localStream.current = stream;
    peerConnection.current = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    stream.getTracks().forEach(t => peerConnection.current.addTrack(t, stream));
    peerConnection.current.onicecandidate = (ev) => {
      if (ev.candidate && ws.current) ws.current.send(JSON.stringify({ action: 'signal', room: roomCode || `private_${activeChat?.code}`, payload: { candidate: ev.candidate } }));
    };
    peerConnection.current.ontrack = (ev) => setRemoteStream(ev.streams[0]);
  };

  const startCall = async () => {
    try {
      playClick();
      setIsInCall(true); setCallMinimized(false); setCallPillHidden(false); setScreen('call');
      try { await AudioModule.setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }); } catch (e) {}
      await createPeerConnection();
      const offer = await peerConnection.current.createOffer();
      await peerConnection.current.setLocalDescription(offer);
      ws.current?.send(JSON.stringify({ action: 'signal', room: roomCode || `private_${activeChat?.code}`, payload: { type: 'offer', signal: offer } }));
    } catch (e) { Alert.alert(t.callErr, e.message); setIsInCall(false); setScreen(roomCode ? 'room' : 'privateChat'); }
  };

  const endCall = () => {
    playClick();
    if (peerConnection.current) { peerConnection.current.close(); peerConnection.current = null; }
    if (localStream.current) { localStream.current.getTracks().forEach(t => t.stop()); localStream.current = null; }
    setRemoteStream(null); setIsInCall(false); setCallMinimized(false); setCallPillHidden(false);
    setScreen(roomCode ? 'room' : activeChat ? 'privateChat' : 'main');
  };

  const toggleMute = () => {
    playClick();
    const next = !myMicOn; setMyMicOn(next);
    try { localStream.current?.getAudioTracks().forEach(t => { t.enabled = next; }); } catch (e) {}
  };

  const requestPermission = async () => {
    const status = await AudioModule.requestRecordingPermissionsAsync();
    if (!status.granted) { Alert.alert(t.micErr); return false; }
    return true;
  };

  const chatVoicePressIn = async () => {
    Vibration.vibrate(10);
    if (!(await requestPermission())) return;
    try { await chatVoiceRecorder.stop(); } catch (e) {}
    await AudioModule.setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
    await chatVoiceRecorder.prepareToRecordAsync();
    chatVoiceRecorder.record();
    setChatVoiceRecording(true);
    setChatVoiceDuration(0);
    chatVoiceTimer.current = setInterval(() => setChatVoiceDuration(p => p + 1), 1000);
  };

  const chatVoicePressOut = async () => {
    if (!chatVoiceRecording) return;
    clearInterval(chatVoiceTimer.current);
    try { await chatVoiceRecorder.stop(); } catch (e) {}
    const duration = chatVoiceDuration;
    setChatVoiceRecording(false); setChatVoiceDuration(0);
    if (duration < 1 || !activeChat) return;
    const time = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    const voiceMsg = { id: Date.now().toString(), text: `${t.voiceMsg} ${formatTime(duration)}`, sender: 'me', time, isVoice: true, uri: chatVoiceRecorder.uri, duration };
    const chatId = activeChat.code;
    const currentMsgs = privateMessages[chatId] || [];
    const newMsgs = { ...privateMessages, [chatId]: [...currentMsgs, voiceMsg] };
    savePrivateMessages(newMsgs);
    updateContactLastMsg(chatId, `🎤 ${formatTime(duration)}`, time);
    setTimeout(() => { try { player.replace({ uri: chatVoiceRecorder.uri }); player.play(); } catch (e) {} }, 300);
  };

  const playVoice = async (uri) => { try { await player.replace({ uri }); await player.play(); } catch (e) {} };

  const pickAvatar = async () => {
    playClick();
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') { Alert.alert(t.galErr); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (!result.canceled && result.assets?.[0]?.uri) { setAvatar(result.assets[0].uri); await AsyncStorage.setItem('@vy_avatar', result.assets[0].uri); }
  };

  const saveIp = async () => { playClick(); await AsyncStorage.setItem('@vy_ip', tempIp); setServerIp(tempIp); setMyLocalIp(tempIp); showConnectionToast(t.copied + ': ' + tempIp); };

  const addContact = async () => {
    playClick();
    const id = searchId.trim().toUpperCase();
    if (!id) return Alert.alert(t.enterId);
    if (id === userCode) return Alert.alert(t.cannotAddSelf);
    if (contacts.some(c => c.code === id)) return Alert.alert(t.alreadyAdded);
    const newC = { code: id, name: id, lastMsg: language === 'ru' ? 'Контакт добавлен' : 'Contact added', time: language === 'ru' ? 'сейчас' : 'now', online: true };
    const updated = [newC, ...contacts];
    setContacts(updated);
    await AsyncStorage.setItem('@vy_contacts', JSON.stringify(updated));
    setSearchId('');
  };

  const openPrivateChat = (contact) => { playClick(); setActiveChat(contact); setScreen('privateChat'); };

  const createPersonalChat = () => {
    const id = personalId.trim().toUpperCase();
    if (!id) return Alert.alert(t.enterId);
    if (id === userCode) return Alert.alert(t.cannotAddSelf);
    const newContact = { code: id, name: id, lastMsg: language === 'ru' ? 'Начните переписку' : 'Start chat', time: language === 'ru' ? 'сейчас' : 'now', online: true };
    const updated = [newContact, ...contacts];
    setContacts(updated);
    AsyncStorage.setItem('@vy_contacts', JSON.stringify(updated));
    setShowPersonalModal(false); setPersonalId(''); setShowChatMenu(false);
    openPrivateChat(newContact);
  };

  const openCreateModal = () => { playClick(); setNewRoomName(''); setShowCreateModal(true); };

  const createLobby = async () => {
    const title = newRoomName.trim();
    if (!title) return Alert.alert(t.enterId);
    if (lobbies.some(l => l.title.toLowerCase() === title.toLowerCase())) return Alert.alert(t.nameTaken);
    const id = Math.random().toString(36).substring(2, 8).toUpperCase();
    const lobby = { id, title, ip: myLocalIp, players: 1, max: 8 };
    const updated = [lobby, ...lobbies];
    setLobbies(updated);
    await AsyncStorage.setItem('@vy_lobbies', JSON.stringify(updated));
    setRoomCode(id); setRoomName(title); setRoomMinimized(false); setShowCreateModal(false); setScreen('room');
    showConnectionToast(`${title} • ${myLocalIp}`);
  };

  const joinLobby = (lobby) => { playClick(); setRoomCode(lobby.id); setRoomName(lobby.title); setRoomMinimized(false); setScreen('room'); showConnectionToast(`${lobby.title} • ${lobby.ip}`); };

  const deleteLobby = async (id) => { playClick(); const updated = lobbies.filter(l => l.id !== id); setLobbies(updated); await AsyncStorage.setItem('@vy_lobbies', JSON.stringify(updated)); };

  const saveName = async () => { const trimmed = newNameInput.trim(); if (!trimmed) return; playClick(); setName(trimmed); await AsyncStorage.setItem('@vy_name', trimmed); setShowNameModal(false); setNewNameInput(''); };

  const inviteFriend = (friend) => { playClick(); setShowInviteModal(false); showConnectionToast(`${t.sent}: ${friend.name}`); };

  const deleteChat = async () => {
    if (!activeChat) return;
    Alert.alert(t.deleteChat, t.deleteChatQ, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.deleteW, style: 'destructive',
        onPress: async () => {
          playClick();
          const newMsgs = { ...privateMessages };
          delete newMsgs[activeChat.code];
          savePrivateMessages(newMsgs);
          const updatedContacts = contacts.filter(c => c.code !== activeChat.code);
          setContacts(updatedContacts);
          await AsyncStorage.setItem('@vy_contacts', JSON.stringify(updatedContacts));
          setActiveChat(null); setScreen('main'); setTab('chats');
        }
      }
    ]);
  };

  const sendChatMessage = () => {
    if (!msg.trim() || !activeChat) return;
    playClick();
    const time = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    const textMsg = { id: Date.now().toString(), text: msg, sender: 'me', time, isVoice: false };
    const chatId = activeChat.code;
    const currentMsgs = privateMessages[chatId] || [];
    const newMsgs = { ...privateMessages, [chatId]: [...currentMsgs, textMsg] };
    savePrivateMessages(newMsgs);
    updateContactLastMsg(chatId, msg, time);
    setMsg('');
    setTimeout(() => { if (chatFlatListRef.current) chatFlatListRef.current.scrollToEnd({ animated: true }); }, 100);
  };

  // ====================== SCREENS ======================

  if (screen === 'settings') {
    return (
      <SafeAreaView style={styles.container}>
        {connectionToast && (
          <View style={[styles.connectionToast, { backgroundColor: connectionToast.type === 'success' ? COLORS.green : COLORS.red }]}>
            <Ionicons name={connectionToast.type === 'success' ? 'checkmark-circle' : 'alert-circle'} size={18} color="#fff" />
            <Text style={{ color: '#fff', fontWeight: '600', marginLeft: 8, flex: 1 }}>{connectionToast.message}</Text>
          </View>
        )}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>{t.settings}</Text>
          <SmoothButton onPress={() => setScreen('main')}><Ionicons name="close" size={26} color={COLORS.red} /></SmoothButton>
        </View>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 120 }}>
          <Text style={styles.sectionLabel}>{t.server}</Text>
          <View style={styles.card}>
            <Text style={{ color: COLORS.muted, fontSize: 13, marginBottom: 10 }}>{t.currentIp}: {serverIp}</Text>
            <View style={styles.inputRow}>
              <Ionicons name="server-outline" size={18} color={COLORS.muted} />
              <TextInput style={styles.input} value={tempIp} onChangeText={setTempIp} placeholder="192.168.x.x" placeholderTextColor={COLORS.muted} />
            </View>
            <SmoothButton style={styles.primaryBtn} onPress={saveIp}><Text style={styles.primaryBtnText}>{t.saveIp}</Text></SmoothButton>
          </View>
          <Text style={[styles.sectionLabel, { marginTop: 24 }]}>{t.micTest}</Text>
          <View style={styles.card}>
            <Text style={{ color: COLORS.muted, fontSize: 13, marginBottom: 12 }}>{t.micTestDesc}</Text>
            <SmoothButton style={[styles.primaryBtn, { backgroundColor: testRecording ? COLORS.red : COLORS.green }]} onPress={testMic}>
              <Ionicons name={testRecording ? 'stop' : 'mic'} size={18} color="#fff" style={{ marginRight: 6 }} />
              <Text style={styles.primaryBtnText}>{testRecording ? `${t.recording}... ${testDuration}s` : t.micTest}</Text>
            </SmoothButton>
          </View>
          <Text style={[styles.sectionLabel, { marginTop: 24 }]}>{t.language}</Text>
          <View style={styles.card}>
            <TouchableOpacity style={[styles.settingsRow, language === 'ru' && { backgroundColor: COLORS.card2 }]} onPress={() => saveLanguage('ru')}>
              <Text style={styles.settingsText}>🇷🇺 Русский</Text>
              {language === 'ru' && <Ionicons name="checkmark" size={20} color={COLORS.green} />}
            </TouchableOpacity>
            <TouchableOpacity style={[styles.settingsRow, language === 'en' && { backgroundColor: COLORS.card2 }]} onPress={() => saveLanguage('en')}>
              <Text style={styles.settingsText}>🇬🇧 English</Text>
              {language === 'en' && <Ionicons name="checkmark" size={20} color={COLORS.green} />}
            </TouchableOpacity>
          </View>
          <Text style={[styles.sectionLabel, { marginTop: 24 }]}>{t.connectionType}</Text>
          <View style={styles.card}>
            <TouchableOpacity style={[styles.settingsRow, connectionType === 'p2p' && { backgroundColor: COLORS.card2 }]} onPress={() => saveConnectionType('p2p')}>
              <View><Text style={styles.settingsText}>P2P</Text><Text style={{ color: COLORS.muted, fontSize: 11, marginTop: 2 }}>{t.p2p}</Text></View>
              {connectionType === 'p2p' && <Ionicons name="checkmark" size={20} color={COLORS.green} />}
            </TouchableOpacity>
            <TouchableOpacity style={[styles.settingsRow, connectionType === 'relay' && { backgroundColor: COLORS.card2 }]} onPress={() => saveConnectionType('relay')}>
              <View><Text style={styles.settingsText}>Relay</Text><Text style={{ color: COLORS.muted, fontSize: 11, marginTop: 2 }}>{t.relay}</Text></View>
              {connectionType === 'relay' && <Ionicons name="checkmark" size={20} color={COLORS.green} />}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (screen === 'call') {
    return (
      <SafeAreaView style={styles.container}>
        {connectionToast && (
          <View style={[styles.connectionToast, { backgroundColor: connectionToast.type === 'success' ? COLORS.green : COLORS.red }]}>
            <Ionicons name={connectionToast.type === 'success' ? 'checkmark-circle' : 'alert-circle'} size={18} color="#fff" />
            <Text style={{ color: '#fff', fontWeight: '600', marginLeft: 8, flex: 1 }}>{connectionToast.message}</Text>
          </View>
        )}
        <View style={styles.header}>
          <SmoothButton onPress={() => { setCallMinimized(true); setScreen(roomCode ? 'room' : activeChat ? 'privateChat' : 'main'); }}>
            <Ionicons name="chevron-back" size={26} color={COLORS.text} />
          </SmoothButton>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.headerTitle}>{t.call}</Text>
            <Text style={{ color: COLORS.green, fontWeight: '700' }}>{formatTime(callDuration)}</Text>
          </View>
        </View>
        <View style={styles.callArea}>
          <View style={styles.callCard}>
            <Text style={styles.callName}>{name}</Text>
            <Text style={styles.callSub}>{myLocalIp}</Text>
            <View style={{ marginTop: 16 }}>
              <SmoothButton onPress={toggleMute}><Ionicons name={myMicOn ? 'mic' : 'mic-off'} size={28} color={myMicOn ? COLORS.green : COLORS.red} /></SmoothButton>
            </View>
          </View>
          <View style={[styles.callCard, { borderColor: COLORS.border }]}>
            <Text style={styles.callName}>{t.peer}</Text>
            <Text style={styles.callSub}>{remoteStream ? t.connectedShort : t.waiting}</Text>
          </View>
        </View>
        <View style={{ alignItems: 'center', paddingBottom: 40 }}>
          <SmoothButton style={styles.endCallBtn} onPress={endCall}><Ionicons name="call" size={28} color="#fff" style={{ transform: [{ rotate: '135deg' }] }} /></SmoothButton>
        </View>
      </SafeAreaView>
    );
  }

  if (screen === 'privateChat' && activeChat) {
    const chatId = activeChat.code;
    const chatMsgs = privateMessages[chatId] || [];
    return (
      <SafeAreaView style={styles.container}>
        {connectionToast && (
          <View style={[styles.connectionToast, { backgroundColor: connectionToast.type === 'success' ? COLORS.green : COLORS.red }]}>
            <Ionicons name={connectionToast.type === 'success' ? 'checkmark-circle' : 'alert-circle'} size={18} color="#fff" />
            <Text style={{ color: '#fff', fontWeight: '600', marginLeft: 8, flex: 1 }}>{connectionToast.message}</Text>
          </View>
        )}
        <View style={styles.chatHeader}>
          <SmoothButton onPress={() => { setScreen('main'); setActiveChat(null); }}>
            <Ionicons name="chevron-back" size={24} color={COLORS.text} />
          </SmoothButton>
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={styles.headerTitle}>{activeChat.name}</Text>
            <Text style={{ color: COLORS.muted, fontSize: 11 }}>{activeChat.code}</Text>
          </View>
          <SmoothButton onPress={startCall} style={{ marginRight: 6 }}>
            <Ionicons name="call" size={20} color={COLORS.green} />
          </SmoothButton>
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
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 60 }}>
              <Text style={{ color: COLORS.muted, fontSize: 14 }}>{t.noMessages}</Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={[styles.msgBubble, item.sender === 'me' ? styles.msgMe : styles.msgOther]}>
              {item.isVoice ? (
                <TouchableOpacity onPress={() => playVoice(item.uri)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ backgroundColor: COLORS.primary, width: 32, height: 32, borderRadius: 16, justifyContent: 'center', alignItems: 'center' }}>
                    <Ionicons name="play" size={14} color="#fff" />
                  </View>
                  <View>
                    <Text style={styles.msgText}>{t.voiceMsg}</Text>
                    <Text style={{ color: COLORS.muted, fontSize: 11 }}>{item.duration ? formatTime(item.duration) : '00:00'}</Text>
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
            <Text style={{ color: '#fff', fontWeight: '700', fontSize: 14, marginLeft: 6 }}>{formatTime(chatVoiceDuration)}</Text>
          </View>
        )}

        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={0}>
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
            <SmoothButton style={styles.micBtn} onPressIn={chatVoicePressIn} onPressOut={chatVoicePressOut}>
              <Ionicons name="mic" size={22} color="#fff" />
            </SmoothButton>
            {msg.trim() && (
              <SmoothButton style={styles.sendBtn} onPress={sendChatMessage}>
                <Ionicons name="send" size={22} color="#fff" />
              </SmoothButton>
            )}
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  if (screen === 'room') {
    const participants = [{ name, ip: myLocalIp, isYou: true, ping: currentPing }];
    return (
      <SafeAreaView style={styles.container}>
        {connectionToast && (
          <View style={[styles.connectionToast, { backgroundColor: connectionToast.type === 'success' ? COLORS.green : COLORS.red }]}>
            <Ionicons name={connectionToast.type === 'success' ? 'checkmark-circle' : 'alert-circle'} size={18} color="#fff" />
            <Text style={{ color: '#fff', fontWeight: '600', marginLeft: 8, flex: 1 }}>{connectionToast.message}</Text>
          </View>
        )}
        <View style={styles.roomHeader}>
          <View style={{ flex: 1, marginRight: 10 }}>
            <Text style={styles.roomTitle} numberOfLines={1}>{roomName || 'Room'}</Text>
            <TouchableOpacity onPress={() => copyToClipboard(roomCode)}>
              <Text style={{ color: COLORS.muted, fontSize: 12 }}>ID: {roomCode} ⧉</Text>
            </TouchableOpacity>
          </View>
          <SmoothButton style={styles.minBtn} onPress={() => { setRoomMinimized(true); setScreen('main'); }}>
            <Ionicons name="chevron-down" size={22} color={COLORS.text} />
          </SmoothButton>
          <SmoothButton style={styles.exitBtn} onPress={() => { setRoomMinimized(false); setScreen('main'); setRoomCode(''); setRoomName(''); }}>
            <Text style={{ color: '#fff', fontWeight: '600' }}>{t.exit}</Text>
          </SmoothButton>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 100 }}>
          <View style={[styles.bigCard, { marginBottom: 16 }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                <Text style={{ color: COLORS.text, fontSize: 16, fontWeight: '700' }}>{t.participants}</Text>
                <Text style={{ color: COLORS.muted, fontSize: 14 }}>{participants.length} / 8</Text>
              </View>
              <Text style={{ color: COLORS.green, fontSize: 13, fontWeight: '700' }}>P2P Local</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <SmoothButton style={[styles.actionBtn, { backgroundColor: COLORS.green + '22', flex: 1 }]} onPress={startCall}>
                <Ionicons name="call" size={16} color={COLORS.green} />
                <Text style={{ color: COLORS.green, fontWeight: '600', fontSize: 13 }}>{t.call}</Text>
              </SmoothButton>
              <SmoothButton style={[styles.actionBtn, { flex: 1 }]} onPress={() => copyToClipboard(roomCode)}>
                <Ionicons name="copy-outline" size={16} color={COLORS.muted} />
                <Text style={{ color: COLORS.muted, fontWeight: '600', fontSize: 13 }}>{t.copyId}</Text>
              </SmoothButton>
              <SmoothButton style={[styles.actionBtn, { backgroundColor: COLORS.primary + '22', flex: 1 }]} onPress={() => { playClick(); setShowInviteModal(true); }}>
                <Ionicons name="person-add" size={16} color={COLORS.primary} />
                <Text style={{ color: COLORS.primary, fontWeight: '600', fontSize: 13 }}>{t.invite}</Text>
              </SmoothButton>
            </View>
          </View>
          <Text style={[styles.sectionTitle, { marginBottom: 12 }]}>{t.participants}</Text>
          {participants.map((p, idx) => (
            <View key={idx} style={styles.connectCard}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={styles.connectAvatar}>
                  <Text style={{ color: '#fff', fontWeight: '800', fontSize: 18 }}>{p.name[0]?.toUpperCase()}</Text>
                  <View style={styles.connectOnlineDot} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.connectName}>{p.name}</Text>
                    <MaterialCommunityIcons name="skull" size={16} color={COLORS.green} />
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                    <MaterialCommunityIcons name="skull" size={12} color={COLORS.green} />
                    <Text style={{ color: COLORS.green, fontSize: 13 }}>{t.connected}</Text>
                  </View>
                </View>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: COLORS.border }}>
                <TouchableOpacity onPress={() => copyToClipboard(p.ip)} style={styles.connectIpBadge}>
                  <Text style={{ color: '#fff', fontWeight: '700', fontSize: 14 }}>{p.ip}</Text>
                  <Ionicons name="copy-outline" size={12} color="#fff" style={{ marginLeft: 6 }} />
                </TouchableOpacity>
                {p.isYou && <View style={styles.connectYouBadge}><Text style={{ color: '#fff', fontWeight: '700', fontSize: 11 }}>{t.you}</Text></View>}
              </View>
            </View>
          ))}
          <Text style={[styles.sectionTitle, { marginTop: 24, marginBottom: 12 }]}>{t.invite}</Text>
          {contacts.length === 0 ? (
            <Text style={{ color: COLORS.muted, fontSize: 13 }}>{t.noContacts}</Text>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {contacts.map(c => (
                <SmoothButton key={c.code} style={styles.inviteChip} onPress={() => inviteFriend(c)}>
                  <View style={styles.inviteAvatar}><Text style={{ color: '#fff', fontWeight: '700' }}>{c.name[0]}</Text></View>
                  <Text style={styles.inviteName} numberOfLines={1}>{c.name}</Text>
                </SmoothButton>
              ))}
            </ScrollView>
          )}
        </ScrollView>
        {isInCall && callMinimized && !callPillHidden && (
          <MiniCallPill duration={formatTime(callDuration)} muted={!myMicOn} onOpen={() => { setCallMinimized(false); setScreen('call'); }} onToggleMute={toggleMute} onHide={() => setCallPillHidden(true)} />
        )}
        <Modal visible={showInviteModal} transparent animationType="slide">
          <View style={styles.modalBg}>
            <View style={[styles.modalCard, { maxHeight: '70%' }]}>
              <Text style={styles.modalTitle}>{t.invite}</Text>
              <ScrollView>
                {contacts.length === 0 && <Text style={{ color: COLORS.muted, textAlign: 'center', marginVertical: 20 }}>{t.noContacts}</Text>}
                {contacts.map((c) => (
                  <View key={c.code} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.border }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.card2, justifyContent: 'center', alignItems: 'center' }}>
                        <Text style={{ color: '#fff', fontWeight: '700' }}>{c.name[0]}</Text>
                      </View>
                      <Text style={{ color: COLORS.text, fontSize: 15 }}>{c.name}</Text>
                    </View>
                    <SmoothButton style={{ backgroundColor: COLORS.primary, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 10 }} onPress={() => inviteFriend(c)}>
                      <Text style={{ color: '#fff', fontWeight: '600', fontSize: 13 }}>{t.invite}</Text>
                    </SmoothButton>
                  </View>
                ))}
              </ScrollView>
              <SmoothButton style={[styles.primaryBtn, { marginTop: 16, backgroundColor: COLORS.red }]} onPress={() => setShowInviteModal(false)}>
                <Text style={styles.primaryBtnText}>{t.cancel}</Text>
              </SmoothButton>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    );
  }

  // ====================== MAIN ======================
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      {connectionToast && (
        <View style={[styles.connectionToast, { backgroundColor: connectionToast.type === 'success' ? COLORS.green : COLORS.red }]}>
          <Ionicons name={connectionToast.type === 'success' ? 'checkmark-circle' : 'alert-circle'} size={18} color="#fff" />
          <Text style={{ color: '#fff', fontWeight: '600', marginLeft: 8, flex: 1 }}>{connectionToast.message}</Text>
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
        {tab === 'home' && (
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 110 }}>
            <Text style={styles.sectionTitle}>{t.friends}</Text>
            <View style={styles.friendsRow}>
              <View style={styles.friendCard}>
                {avatar ? <Image source={{ uri: avatar }} style={styles.friendAvatar} /> : <View style={[styles.friendAvatar, styles.placeholderAvatar]}><Ionicons name="person" size={26} color={COLORS.muted} /></View>}
                <Text style={styles.friendName} numberOfLines={1}>{name}</Text>
              </View>
              <SmoothButton style={styles.addFriendBtn} onPress={() => { playClick(); setTab('chats'); }}>
                <Ionicons name="add" size={22} color={COLORS.primary} />
                <Text style={{ color: COLORS.primary, fontWeight: '600', fontSize: 12, marginTop: 2 }}>Add</Text>
              </SmoothButton>
            </View>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>{t.rooms}</Text>
              <SmoothButton style={styles.createBtn} onPress={openCreateModal}>
                <Ionicons name="add" size={16} color="#fff" />
                <Text style={{ color: '#fff', fontWeight: '600', marginLeft: 4 }}>{t.create}</Text>
              </SmoothButton>
            </View>
            {lobbies.length === 0 && <Text style={styles.empty}>{t.noRooms}</Text>}
            {lobbies.map(l => (
              <View key={l.id} style={styles.lobbyRow}>
                <TouchableOpacity style={styles.lobbyCard} onPress={() => joinLobby(l)} activeOpacity={0.8}>
                  <View style={styles.lobbyIcon}><Ionicons name="game-controller" size={22} color={COLORS.primary} /></View>
                  <View style={{ flex: 1, marginRight: 10 }}>
                    <Text style={styles.lobbyTitle} numberOfLines={1}>{l.title}</Text>
                    <Text style={styles.lobbySub}>{l.players}/{l.max} · {l.ip}</Text>
                  </View>
                  <TouchableOpacity style={styles.deleteBtn} onPress={() => { playClick(); Alert.alert(t.deleteQ, l.title, [{ text: t.cancel, style: 'cancel' }, { text: t.deleteW, style: 'destructive', onPress: () => deleteLobby(l.id) }]); }}>
                    <Ionicons name="trash" size={18} color="#fff" />
                  </TouchableOpacity>
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>
        )}

        {tab === 'chats' && (
          <View style={{ flex: 1 }}>
            <View style={styles.searchRow}>
              <View style={styles.searchBox}>
                <Ionicons name="search" size={18} color={COLORS.muted} />
                <TextInput style={styles.searchInput} placeholder={t.search} placeholderTextColor={COLORS.muted} value={searchId} onChangeText={setSearchId} autoCapitalize="characters" />
              </View>
            </View>
            <ScrollView contentContainerStyle={{ paddingBottom: 110 }}>
              {contacts.length === 0 && <Text style={styles.empty}>{t.addFriend}</Text>}
              {contacts.map(c => (
                <TouchableOpacity key={c.code} style={styles.chatItem} onPress={() => openPrivateChat(c)}>
                  <View style={[styles.chatAvatar, { backgroundColor: c.online ? '#1a3a2a' : '#2a2a3a' }]}>
                    <Text style={{ color: '#fff', fontWeight: '700' }}>{c.name[0]}</Text>
                    {c.online && <View style={styles.onlineDot} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.chatName}>{c.name}</Text>
                    <Text style={styles.chatLast} numberOfLines={1}>{c.lastMsg}</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity style={styles.fabBtn} onPress={() => { playClick(); setShowChatMenu(true); }} activeOpacity={0.8}>
              <Ionicons name="add" size={28} color="#fff" />
            </TouchableOpacity>
          </View>
        )}

        {tab === 'profile' && (
          <ScrollView contentContainerStyle={{ padding: 20, alignItems: 'center', paddingBottom: 120 }}>
            <TouchableOpacity onPress={pickAvatar}>
              <View style={styles.profileAvatarWrap}>
                {avatar ? <Image source={{ uri: avatar }} style={styles.profileAvatar} /> : <View style={[styles.profileAvatar, styles.placeholderAvatar]}><Ionicons name="person" size={48} color={COLORS.muted} /></View>}
                <View style={styles.cameraBadge}><Ionicons name="camera" size={14} color="#fff" /></View>
              </View>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => { playClick(); setNewNameInput(name); setShowNameModal(true); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 }}>
              <Text style={styles.profileName}>{name}</Text>
              <Ionicons name="pencil" size={16} color={COLORS.muted} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => copyToClipboard(userCode)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
              <Text style={styles.profileId}>ID: {userCode}</Text>
              <Ionicons name="copy-outline" size={14} color={COLORS.muted} />
            </TouchableOpacity>

            {/* Peer ID блок */}
            <View style={{
              width: '100%',
              marginTop: 16,
              padding: 14,
              backgroundColor: peerConnected ? '#0d2818' : '#2a1a1a',
              borderRadius: 14,
              borderWidth: 1,
              borderColor: peerConnected ? COLORS.green : COLORS.red,
            }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <Ionicons
                  name={peerConnected ? 'checkmark-circle' : 'close-circle'}
                  size={18}
                  color={peerConnected ? COLORS.green : COLORS.red}
                />
                <Text style={{
                  color: peerConnected ? COLORS.green : COLORS.red,
                  fontWeight: '700',
                  fontSize: 13,
                }}>
                  PeerJS: {peerConnected ? (language === 'ru' ? 'Подключён' : 'Connected') : (language === 'ru' ? 'Не подключён' : 'Not connected')}
                </Text>
              </View>
              {peerConnected && (
                <TouchableOpacity onPress={() => copyToClipboard(peerId)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ color: COLORS.text, fontSize: 12, fontFamily: 'monospace' }}>{peerId}</Text>
                  <Ionicons name="copy-outline" size={14} color={COLORS.muted} />
                </TouchableOpacity>
              )}
              <Text style={{ color: COLORS.muted, fontSize: 11, marginTop: 6 }}>
                {t.peerIdHint}
              </Text>
            </View>

            {/* Подключение к другу */}
            <View style={{ width: '100%', marginTop: 16 }}>
              <Text style={styles.sectionLabel}>{t.connectToPeer}</Text>
              <View style={styles.inputRow}>
                <Ionicons name="link" size={18} color={COLORS.muted} />
                <TextInput
                  style={styles.input}
                  placeholder="Peer ID друга..."
                  placeholderTextColor={COLORS.muted}
                  value={connectPeerId}
                  onChangeText={setConnectPeerId}
                />
              </View>
              <SmoothButton style={styles.primaryBtn} onPress={connectToPeer}>
                <Text style={styles.primaryBtnText}>{t.connectToPeer}</Text>
              </SmoothButton>
            </View>

            <View style={{ width: '100%', marginTop: 28 }}>
              <Text style={styles.sectionLabel}>{t.settingsLabel}</Text>
              <View style={styles.card}>
                <TouchableOpacity style={styles.settingsRow} onPress={() => { playClick(); setScreen('settings'); }}>
                  <Text style={styles.settingsText}>{t.serverSettings}</Text>
                  <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        )}
      </View>

      {isInCall && callMinimized && screen === 'main' && !callPillHidden && (
        <MiniCallPill duration={formatTime(callDuration)} muted={!myMicOn} onOpen={() => { setCallMinimized(false); setScreen('call'); }} onToggleMute={toggleMute} onHide={() => setCallPillHidden(true)} />
      )}

      {roomMinimized && roomCode && screen === 'main' && (
        <TouchableOpacity style={styles.roomPill} onPress={() => { setRoomMinimized(false); setScreen('room'); }}>
          <Ionicons name="game-controller" size={16} color={COLORS.primary} />
          <Text style={styles.roomPillText} numberOfLines={1}>{roomName || 'Room'}</Text>
          <Ionicons name="chevron-up" size={16} color={COLORS.muted} />
        </TouchableOpacity>
      )}

      <View style={styles.tabBar}>
        <TouchableOpacity style={styles.tabItem} onPress={() => { playClick(); setTab('chats'); }} activeOpacity={0.7}>
          <Ionicons name={tab === 'chats' ? 'chatbubbles' : 'chatbubbles-outline'} size={22} color={tab === 'chats' ? COLORS.primary : COLORS.muted} />
          <Text style={[styles.tabLabel, tab === 'chats' && { color: COLORS.primary }]}>{t.chats}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.tabItem} onPress={() => { playClick(); setTab('home'); }} activeOpacity={0.7}>
          <Ionicons name={tab === 'home' ? 'game-controller' : 'game-controller-outline'} size={22} color={tab === 'home' ? COLORS.primary : COLORS.muted} />
          <Text style={[styles.tabLabel, tab === 'home' && { color: COLORS.primary }]}>{t.games}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.tabItem} onPress={() => { playClick(); setTab('profile'); }} activeOpacity={0.7}>
          <Ionicons name={tab === 'profile' ? 'person' : 'person-outline'} size={22} color={tab === 'profile' ? COLORS.primary : COLORS.muted} />
          <Text style={[styles.tabLabel, tab === 'profile' && { color: COLORS.primary }]}>{t.profile}</Text>
        </TouchableOpacity>
      </View>

      <Modal visible={showCreateModal} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t.roomName}</Text>
            <TextInput style={styles.modalInput} placeholder={language === 'ru' ? 'Например: Deathmatch' : 'e.g. Deathmatch'} placeholderTextColor={COLORS.muted} value={newRoomName} onChangeText={setNewRoomName} autoFocus />
            <View style={styles.modalButtons}>
              <TouchableOpacity style={[styles.modalBtn, { backgroundColor: COLORS.card2 }]} onPress={() => setShowCreateModal(false)}><Text style={styles.modalBtnText}>{t.cancel}</Text></TouchableOpacity>
              <TouchableOpacity style={[styles.modalBtn, { backgroundColor: COLORS.primary }]} onPress={createLobby}><Text style={styles.modalBtnText}>{t.create}</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={showNameModal} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t.changeNick}</Text>
            <TextInput style={styles.modalInput} placeholder={t.newNick} placeholderTextColor={COLORS.muted} value={newNameInput} onChangeText={setNewNameInput} autoFocus maxLength={20} />
            <View style={styles.modalButtons}>
              <TouchableOpacity style={[styles.modalBtn, { backgroundColor: COLORS.card2 }]} onPress={() => setShowNameModal(false)}><Text style={styles.modalBtnText}>{t.cancel}</Text></TouchableOpacity>
              <TouchableOpacity style={[styles.modalBtn, { backgroundColor: COLORS.primary }]} onPress={saveName}><Text style={styles.modalBtnText}>{t.save}</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={showChatMenu} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <SmoothButton style={styles.chatMenuBtn} onPress={() => { setShowChatMenu(false); setShowPersonalModal(true); }}>
              <Ionicons name="person" size={20} color={COLORS.text} />
              <Text style={styles.chatMenuText}>{t.personalChat}</Text>
            </SmoothButton>
            <SmoothButton style={styles.chatMenuBtn} onPress={() => { setShowChatMenu(false); setShowGroupModal(true); }}>
              <Ionicons name="people" size={20} color={COLORS.text} />
              <Text style={styles.chatMenuText}>{t.createGroup}</Text>
            </SmoothButton>
            <SmoothButton style={[styles.modalBtn, { backgroundColor: COLORS.card2, marginTop: 16 }]} onPress={() => setShowChatMenu(false)}>
              <Text style={styles.modalBtnText}>{t.cancel}</Text>
            </SmoothButton>
          </View>
        </View>
      </Modal>

      <Modal visible={showPersonalModal} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t.personalChat}</Text>
            <TextInput style={styles.modalInput} placeholder={t.friendId} placeholderTextColor={COLORS.muted} value={personalId} onChangeText={setPersonalId} autoFocus autoCapitalize="characters" />
            <View style={styles.modalButtons}>
              <TouchableOpacity style={[styles.modalBtn, { backgroundColor: COLORS.card2 }]} onPress={() => setShowPersonalModal(false)}><Text style={styles.modalBtnText}>{t.cancel}</Text></TouchableOpacity>
              <TouchableOpacity style={[styles.modalBtn, { backgroundColor: COLORS.primary }]} onPress={createPersonalChat}><Text style={styles.modalBtnText}>{t.create}</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={showGroupModal} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t.createGroup}</Text>
            <TextInput style={styles.modalInput} placeholder={t.groupName} placeholderTextColor={COLORS.muted} value={groupName} onChangeText={setGroupName} autoFocus />
            <View style={styles.modalButtons}>
              <TouchableOpacity style={[styles.modalBtn, { backgroundColor: COLORS.card2 }]} onPress={() => setShowGroupModal(false)}><Text style={styles.modalBtnText}>{t.cancel}</Text></TouchableOpacity>
              <TouchableOpacity style={[styles.modalBtn, { backgroundColor: COLORS.primary }]} onPress={() => { Alert.alert(t.createGroup, t.privateWip); setShowGroupModal(false); }}><Text style={styles.modalBtnText}>{t.create}</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10 },
  logo: { fontSize: 19, fontWeight: '800', color: COLORS.text },
  iconBtn: { width: 38, height: 38, borderRadius: 11, backgroundColor: COLORS.card, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: COLORS.border },
  sectionTitle: { color: COLORS.text, fontSize: 17, fontWeight: '700' },
  sectionLabel: { color: COLORS.muted, fontSize: 12, fontWeight: '600', marginBottom: 8, marginLeft: 2 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 26, marginBottom: 12 },
  friendsRow: { flexDirection: 'row', gap: 14, marginTop: 12 },
  friendCard: { alignItems: 'center', width: 68 },
  friendAvatar: { width: 60, height: 60, borderRadius: 30 },
  placeholderAvatar: { backgroundColor: COLORS.card2, justifyContent: 'center', alignItems: 'center' },
  friendName: { color: COLORS.text, fontSize: 11, marginTop: 5, textAlign: 'center' },
  addFriendBtn: { width: 68, height: 68, borderRadius: 34, borderWidth: 1.5, borderColor: COLORS.primary, borderStyle: 'dashed', justifyContent: 'center', alignItems: 'center' },
  createBtn: { flexDirection: 'row', backgroundColor: COLORS.primary, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, alignItems: 'center' },
  lobbyRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  lobbyCard: { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.card, borderRadius: 14, padding: 12, paddingRight: 8, borderWidth: 1, borderColor: COLORS.border, gap: 10 },
  lobbyIcon: { width: 40, height: 40, borderRadius: 10, backgroundColor: COLORS.card2, justifyContent: 'center', alignItems: 'center' },
  lobbyTitle: { color: COLORS.text, fontSize: 15, fontWeight: '600' },
  lobbySub: { color: COLORS.muted, fontSize: 12, marginTop: 1 },
  deleteBtn: { width: 42, height: 42, borderRadius: 11, backgroundColor: COLORS.red, justifyContent: 'center', alignItems: 'center', marginLeft: 8 },
  searchRow: { flexDirection: 'row', paddingHorizontal: 16, gap: 8, marginBottom: 8 },
  searchBox: { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.card, borderRadius: 12, paddingHorizontal: 12, borderWidth: 1, borderColor: COLORS.border, gap: 8 },
  searchInput: { flex: 1, color: COLORS.text, paddingVertical: 11, fontSize: 15 },
  chatItem: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 11, gap: 12 },
  chatAvatar: { width: 48, height: 48, borderRadius: 24, justifyContent: 'center', alignItems: 'center' },
  onlineDot: { position: 'absolute', bottom: 0, right: 0, width: 12, height: 12, borderRadius: 6, backgroundColor: COLORS.green, borderWidth: 2, borderColor: COLORS.bg },
  chatName: { color: COLORS.text, fontSize: 15, fontWeight: '600' },
  chatLast: { color: COLORS.muted, fontSize: 13, marginTop: 1 },
  profileAvatarWrap: { position: 'relative' },
  profileAvatar: { width: 100, height: 100, borderRadius: 50 },
  cameraBadge: { position: 'absolute', bottom: 0, right: 0, backgroundColor: COLORS.primary, width: 28, height: 28, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  profileName: { color: COLORS.text, fontSize: 22, fontWeight: '800', marginTop: 12 },
  profileId: { color: COLORS.muted, fontSize: 13, marginTop: 3 },
  card: { backgroundColor: COLORS.card, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, overflow: 'hidden' },
  settingsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 15 },
  settingsText: { color: COLORS.text, fontSize: 15 },
  tabBar: { position: 'absolute', bottom: 18, left: 16, right: 16, height: 62, flexDirection: 'row', backgroundColor: COLORS.card, borderRadius: 24, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 8 },
  tabItem: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 2 },
  tabLabel: { fontSize: 11, fontWeight: '600', color: COLORS.muted },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  headerTitle: { color: COLORS.text, fontSize: 17, fontWeight: '700' },
  chatHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  roomHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16 },
  roomTitle: { color: COLORS.text, fontSize: 19, fontWeight: '700' },
  exitBtn: { backgroundColor: COLORS.red, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 11 },
  minBtn: { backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, width: 40, height: 40, borderRadius: 11, justifyContent: 'center', alignItems: 'center', marginRight: 8 },
  roomPill: { position: 'absolute', left: 16, right: 16, bottom: 96, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.card, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 14, paddingVertical: 12, elevation: 6, zIndex: 40 },
  roomPillText: { color: COLORS.text, fontWeight: '700', fontSize: 14, flex: 1 },
  bigCard: { backgroundColor: COLORS.card, borderRadius: 16, padding: 18, borderWidth: 1, borderColor: COLORS.border, marginBottom: 12 },
  connectCard: { backgroundColor: COLORS.card, borderRadius: 18, padding: 16, borderWidth: 1.5, borderColor: COLORS.primary, marginBottom: 12 },
  connectAvatar: { width: 52, height: 52, borderRadius: 16, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center', position: 'relative' },
  connectOnlineDot: { position: 'absolute', bottom: -2, right: -2, width: 12, height: 12, borderRadius: 6, backgroundColor: COLORS.green, borderWidth: 2, borderColor: COLORS.card },
  connectName: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
  connectIpBadge: { backgroundColor: '#0d9488', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, flexDirection: 'row', alignItems: 'center' },
  connectYouBadge: { backgroundColor: COLORS.primary, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  inviteChip: { alignItems: 'center', marginRight: 14, width: 60 },
  inviteAvatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: COLORS.card2, justifyContent: 'center', alignItems: 'center', marginBottom: 4 },
  inviteName: { color: COLORS.text, fontSize: 11, textAlign: 'center' },
  actionBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: COLORS.card, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border },
  callArea: { flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 14, padding: 20 },
  callCard: { width: '42%', aspectRatio: 0.9, backgroundColor: COLORS.card, borderRadius: 18, borderWidth: 1, borderColor: COLORS.primary, padding: 14, justifyContent: 'space-between' },
  callName: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  callSub: { color: COLORS.muted, fontSize: 12 },
  endCallBtn: { width: 60, height: 60, borderRadius: 30, backgroundColor: COLORS.red, justifyContent: 'center', alignItems: 'center' },
  empty: { color: COLORS.muted, textAlign: 'center', marginTop: 36, fontSize: 14 },
  primaryBtn: { backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 13, alignItems: 'center', flexDirection: 'row', justifyContent: 'center' },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  inputRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.bg, borderRadius: 11, paddingHorizontal: 12, marginBottom: 12, borderWidth: 1, borderColor: COLORS.border, gap: 8 },
  input: { flex: 1, color: COLORS.text, paddingVertical: 11, fontSize: 15 },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'center', alignItems: 'center' },
  modalCard: { backgroundColor: COLORS.card, borderRadius: 18, padding: 22, width: width * 0.85, borderWidth: 1, borderColor: COLORS.border },
  modalTitle: { color: COLORS.text, fontSize: 17, fontWeight: '700', marginBottom: 14, textAlign: 'center' },
  modalInput: { backgroundColor: COLORS.bg, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, color: COLORS.text, fontSize: 15, borderWidth: 1, borderColor: COLORS.border, marginBottom: 18 },
  modalButtons: { flexDirection: 'row', gap: 10 },
  modalBtn: { flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: 'center' },
  modalBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  connectionToast: { position: 'absolute', top: 60, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 12, elevation: 10, zIndex: 100 },
  chatMenuBtn: { flexDirection: 'row', alignItems: 'center', padding: 16, backgroundColor: COLORS.card2, borderRadius: 14, marginBottom: 10, gap: 10 },
  chatMenuText: { color: COLORS.text, fontSize: 16, fontWeight: '600' },
  chatInputBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, backgroundColor: COLORS.card, borderTopWidth: 1, borderTopColor: COLORS.border, gap: 10 },
  chatTextInput: { flex: 1, backgroundColor: COLORS.bg, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 12, color: COLORS.text, fontSize: 15, maxHeight: 100, borderWidth: 1, borderColor: COLORS.border },
  micBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: COLORS.red, justifyContent: 'center', alignItems: 'center' },
  sendBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center' },
  msgBubble: { maxWidth: '75%', padding: 12, borderRadius: 16, marginBottom: 8 },
  msgMe: { backgroundColor: COLORS.bubbleMe, alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  msgOther: { backgroundColor: COLORS.bubbleOther, alignSelf: 'flex-start', borderBottomLeftRadius: 4 },
  msgText: { color: COLORS.text, fontSize: 15 },
  msgTime: { color: COLORS.muted, fontSize: 10, alignSelf: 'flex-end', marginTop: 4 },
  recordingIndicator: { position: 'absolute', bottom: 90, right: 20, backgroundColor: COLORS.red, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 24, zIndex: 70 },
  fabBtn: { position: 'absolute', right: 20, bottom: 100, width: 56, height: 56, borderRadius: 28, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center', elevation: 8, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 6, zIndex: 30 },
});
