import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  StyleSheet, Text, View, TextInput, SafeAreaView, ScrollView,
  Platform, Clipboard, Alert, Animated, TouchableOpacity, Vibration,
  Image, Modal, Dimensions, Pressable, StatusBar, PanResponder
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useAudioRecorder, AudioModule, RecordingPresets, useAudioPlayer } from 'expo-audio';
import { RTCPeerConnection, RTCView, mediaDevices, RTCIceCandidate, RTCSessionDescription } from 'react-native-webrtc';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';

const { width } = Dimensions.get('window');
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
};

// Генерация короткого позывного IP (как у MoleTun)
const generateCallsign = () => {
  const a = Math.floor(Math.random() * 90) + 10;
  const b = Math.floor(Math.random() * 90) + 10;
  const c = Math.floor(Math.random() * 9) + 1;
  return `10.${a}.${b}.${c}`;
};

// Цвет пинга: зелёный ≤69, жёлтый 70-119, красный 120+
const getPingColor = (ms) => {
  if (ms <= 69) return COLORS.green;
  if (ms <= 119) return '#fbbf24';
  return COLORS.red;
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

// Перетаскиваемая плашка звонка (серая)
const MiniCallPill = ({ duration, muted, onOpen, onToggleMute, onHide }) => {
  const pan = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 5 || Math.abs(g.dy) > 5,
      onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], { useNativeDriver: false }),
      onPanResponderRelease: (_, g) => {
        if (Math.abs(g.dx) < 5 && Math.abs(g.dy) < 5) {
          onOpen();
        }
        Animated.spring(pan, {
          toValue: { x: 0, y: 0 },
          useNativeDriver: false,
          speed: 20,
          bounciness: 10,
        }).start();
      },
    })
  ).current;

  return (
    <Animated.View
      style={[
        mcStyles.wrap,
        { transform: [{ translateX: pan.x }, { translateY: pan.y }] },
      ]}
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
    bottom: 96,
    flexDirection: 'row',
    backgroundColor: COLORS.pill,
    borderRadius: 14,
    overflow: 'hidden',
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
    zIndex: 50,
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
  timer: { color: '#fff', fontSize: 10, fontWeight: '700', marginTop: 2 },
});

export default function App() {
  const [screen, setScreen] = useState('main');
  const [tab, setTab] = useState('home');
  const [name, setName] = useState('Yokzera');
  const [userCode, setUserCode] = useState('');
  const [avatar, setAvatar] = useState(null);
  const [serverIp, setServerIp] = useState('192.168.0.101');
  const [tempIp, setTempIp] = useState('192.168.0.101');
  const [myLocalIp, setMyLocalIp] = useState('');
  const [contacts, setContacts] = useState([]);
  const [searchId, setSearchId] = useState('');
  const [activeChat, setActiveChat] = useState(null);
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
  const [isRecording, setIsRecording] = useState(false);
  const [recordDuration, setRecordDuration] = useState(0);
  const [showNameModal, setShowNameModal] = useState(false);
  const [newNameInput, setNewNameInput] = useState('');
  const [connectionToast, setConnectionToast] = useState(null);

  const ws = useRef(null);
  const peerConnection = useRef(null);
  const localStream = useRef(null);
  const recordTimer = useRef(null);
  const callTimer = useRef(null);
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const player = useAudioPlayer();
  const clickPlayer = useAudioPlayer();
  const clickReady = useRef(false);
  const clickBusy = useRef(false);
  const lastClickAt = useRef(0);

  // Имитация пинга (потом заменишь на реальный замер)
  const currentPing = 12;

  // ====================== INIT ======================
  useEffect(() => {
    (async () => {
      try {
        const savedIp = await AsyncStorage.getItem('@vy_ip');
        if (savedIp) {
          setServerIp(savedIp);
          setTempIp(savedIp);
        }

        // Генерация позывного IP (короткий, как у MoleTun)
        let savedCallsign = await AsyncStorage.getItem('@vy_callsign');
        if (!savedCallsign) {
          savedCallsign = generateCallsign();
          await AsyncStorage.setItem('@vy_callsign', savedCallsign);
        }
        setMyLocalIp(savedCallsign);

        let code = await AsyncStorage.getItem('@vy_code');
        if (!code) {
          code = 'YOK' + Math.random().toString(36).substring(2, 7).toUpperCase();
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
      } catch (e) {}
    })();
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
          try {
            clickPlayer.pause();
            clickPlayer.volume = 1;
            clickReady.current = true;
          } catch (e) {}
        }, 180);
      } catch (e) {}
    })();
    return () => { cancelled = true; };
  }, []);

  const playClick = useCallback(() => {
    if (!clickReady.current || isRecording) return;
    const now = Date.now();
    if (now - lastClickAt.current < 40 || clickBusy.current) return;
    lastClickAt.current = now;
    clickBusy.current = true;
    try {
      clickPlayer.seekTo(0);
      clickPlayer.play();
    } catch (e) {}
    setTimeout(() => { clickBusy.current = false; }, 70);
  }, [isRecording]);

  useEffect(() => {
    if (isInCall) {
      callTimer.current = setInterval(() => setCallDuration(p => p + 1), 1000);
    } else {
      clearInterval(callTimer.current);
      setCallDuration(0);
    }
    return () => clearInterval(callTimer.current);
  }, [isInCall]);

  const formatTime = (s) =>
    `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;

  // Уведомление о подключении (как в MoleTun/Tailscale)
  const showConnectionToast = (message, type = 'success') => {
    setConnectionToast({ message, type });
    setTimeout(() => setConnectionToast(null), 3000);
  };

  // ====================== WEBSOCKET + WEBRTC ======================
  useEffect(() => {
    if ((screen === 'room' || screen === 'privateChat') && (roomCode || activeChat?.code)) {
      const targetRoom = screen === 'room' ? roomCode : `private_${activeChat.code}`;
      ws.current = new WebSocket(`ws://${serverIp}:3000`);
      ws.current.onopen = () => {
        ws.current.send(JSON.stringify({ action: 'join', room: targetRoom, user: name }));
      };
      ws.current.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data);
          if (data.action === 'signal') handleSignal(data.payload);
        } catch (err) {}
      };
      return () => {
        if (ws.current) ws.current.close();
        if (peerConnection.current) peerConnection.current.close();
      };
    }
  }, [screen, roomCode, activeChat, serverIp]);

  const handleSignal = async (data) => {
    if (data.type === 'offer') {
      await createPeerConnection();
      await peerConnection.current.setRemoteDescription(new RTCSessionDescription(data.signal));
      const answer = await peerConnection.current.createAnswer();
      await peerConnection.current.setLocalDescription(answer);
      ws.current?.send(JSON.stringify({
        action: 'signal',
        room: roomCode || `private_${activeChat?.code}`,
        payload: answer,
      }));
    } else if (data.type === 'answer') {
      if (peerConnection.current) {
        await peerConnection.current.setRemoteDescription(new RTCSessionDescription(data.signal));
      }
    } else if (data.candidate) {
      if (peerConnection.current) {
        await peerConnection.current.addIceCandidate(new RTCIceCandidate(data.candidate));
      }
    }
  };

  const createPeerConnection = async () => {
    const stream = await mediaDevices.getUserMedia({ audio: true, video: false });
    localStream.current = stream;
    peerConnection.current = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });
    stream.getTracks().forEach(t => peerConnection.current.addTrack(t, stream));
    peerConnection.current.onicecandidate = (ev) => {
      if (ev.candidate && ws.current) {
        ws.current.send(JSON.stringify({
          action: 'signal',
          room: roomCode || `private_${activeChat?.code}`,
          payload: { candidate: ev.candidate },
        }));
      }
    };
    peerConnection.current.ontrack = (ev) => setRemoteStream(ev.streams[0]);
  };

  const startCall = async () => {
    try {
      playClick();
      setIsInCall(true);
      setCallMinimized(false);
      setCallPillHidden(false);
      setScreen('call');
      try { await AudioModule.setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }); } catch (e) {}
      await createPeerConnection();
      const offer = await peerConnection.current.createOffer();
      await peerConnection.current.setLocalDescription(offer);
      ws.current?.send(JSON.stringify({
        action: 'signal',
        room: roomCode || `private_${activeChat?.code}`,
        payload: { type: 'offer', signal: offer },
      }));
    } catch (e) {
      Alert.alert('Ошибка звонка', e.message);
      setIsInCall(false);
      setScreen(roomCode ? 'room' : 'privateChat');
    }
  };

  const endCall = () => {
    playClick();
    if (peerConnection.current) {
      peerConnection.current.close();
      peerConnection.current = null;
    }
    if (localStream.current) {
      localStream.current.getTracks().forEach(t => t.stop());
      localStream.current = null;
    }
    setRemoteStream(null);
    setIsInCall(false);
    setCallMinimized(false);
    setCallPillHidden(false);
    setScreen(roomCode ? 'room' : activeChat ? 'privateChat' : 'main');
  };

  const toggleMute = () => {
    playClick();
    const next = !myMicOn;
    setMyMicOn(next);
    try { localStream.current?.getAudioTracks().forEach(t => { t.enabled = next; }); } catch (e) {}
  };

  // ====================== VOICE ======================
  const requestPermission = async () => {
    const status = await AudioModule.requestRecordingPermissionsAsync();
    if (!status.granted) {
      Alert.alert('Нет доступа к микрофону');
      return false;
    }
    return true;
  };

  const handlePressIn = async () => {
    Vibration.vibrate(10);
    if (!(await requestPermission())) return;
    clearInterval(recordTimer.current);
    setRecordDuration(0);
    try { await audioRecorder.stop(); } catch (e) {}
    await AudioModule.setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
    await audioRecorder.prepareToRecordAsync();
    audioRecorder.record();
    setIsRecording(true);
    recordTimer.current = setInterval(() => setRecordDuration(p => p + 1), 1000);
  };

  const handlePressOut = async () => {
    if (!isRecording) return;
    playClick();
    clearInterval(recordTimer.current);
    try { await audioRecorder.stop(); } catch (e) {}
    const duration = recordDuration;
    setIsRecording(false);
    setRecordDuration(0);
    if (duration < 1) return;
  };

  // ====================== AVATAR ======================
  const pickAvatar = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Нужен доступ к галерее');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled && result.assets?.[0]?.uri) {
      const uri = result.assets[0].uri;
      setAvatar(uri);
      await AsyncStorage.setItem('@vy_avatar', uri);
    }
  };

  // ====================== ACTIONS ======================
  const saveIp = async () => {
    await AsyncStorage.setItem('@vy_ip', tempIp);
    setServerIp(tempIp);
    setMyLocalIp(tempIp);
    Alert.alert('Сохранено', tempIp);
  };

  const addContact = async () => {
    playClick();
    const id = searchId.trim().toUpperCase();
    if (!id) return Alert.alert('Введите ID');
    if (id === userCode) return Alert.alert('Ошибка', 'Нельзя добавить себя');
    if (contacts.some(c => c.code === id)) return Alert.alert('Уже добавлен');
    const newC = { code: id, name: id, lastMsg: 'Контакт добавлен', time: 'сейчас', online: true };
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

  const openCreateModal = () => {
    playClick();
    setNewRoomName('');
    setShowCreateModal(true);
  };

  const createLobby = async () => {
    const title = newRoomName.trim();
    if (!title) return Alert.alert('Введите название комнаты');
    if (lobbies.some(l => l.title.toLowerCase() === title.toLowerCase())) {
      return Alert.alert('Название уже занято');
    }
    const id = Math.random().toString(36).substring(2, 8).toUpperCase();
    const lobby = {
      id,
      title,
      ip: myLocalIp,
      players: 1,
      max: 8,
    };
    const updated = [lobby, ...lobbies];
    setLobbies(updated);
    await AsyncStorage.setItem('@vy_lobbies', JSON.stringify(updated));
    setRoomCode(id);
    setRoomName(title);
    setRoomMinimized(false);
    setShowCreateModal(false);
    setScreen('room');
    showConnectionToast(`Комната создана • Позывной: ${myLocalIp}`, 'success');
  };

  const joinLobby = (lobby) => {
    playClick();
    setRoomCode(lobby.id);
    setRoomName(lobby.title);
    setRoomMinimized(false);
    setScreen('room');
    showConnectionToast(`Подключено к ${lobby.title} • ${lobby.ip}`, 'success');
  };

  const deleteLobby = async (id) => {
    const updated = lobbies.filter(l => l.id !== id);
    setLobbies(updated);
    await AsyncStorage.setItem('@vy_lobbies', JSON.stringify(updated));
  };

  const saveName = async () => {
    const trimmed = newNameInput.trim();
    if (!trimmed) return;
    setName(trimmed);
    await AsyncStorage.setItem('@vy_name', trimmed);
    setShowNameModal(false);
    setNewNameInput('');
  };

  // ====================== SCREENS ======================

  // SETTINGS
  if (screen === 'settings') {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Настройки</Text>
          <SmoothButton onPress={() => setScreen('main')}>
            <Ionicons name="close" size={26} color={COLORS.red} />
          </SmoothButton>
        </View>
        <ScrollView contentContainerStyle={{ padding: 20 }}>
          <Text style={styles.sectionLabel}>СЕРВЕР</Text>
          <View style={styles.card}>
            <Text style={{ color: COLORS.muted, fontSize: 13, marginBottom: 10 }}>Текущий IP: {serverIp}</Text>
            <View style={styles.inputRow}>
              <Ionicons name="server-outline" size={18} color={COLORS.muted} />
              <TextInput
                style={styles.input}
                value={tempIp}
                onChangeText={setTempIp}
                placeholder="192.168.x.x"
                placeholderTextColor={COLORS.muted}
              />
            </View>
            <SmoothButton style={styles.primaryBtn} onPress={saveIp}>
              <Text style={styles.primaryBtnText}>Сохранить IP</Text>
            </SmoothButton>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // CALL SCREEN
  if (screen === 'call') {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <SmoothButton onPress={() => {
            setCallMinimized(true);
            setScreen(roomCode ? 'room' : activeChat ? 'privateChat' : 'main');
          }}>
            <Ionicons name="chevron-back" size={26} color={COLORS.text} />
          </SmoothButton>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.headerTitle}>Звонок</Text>
            <Text style={{ color: COLORS.green, fontWeight: '700' }}>{formatTime(callDuration)}</Text>
          </View>
        </View>
        <View style={styles.callArea}>
          <View style={styles.callCard}>
            <Text style={styles.callName}>{name}</Text>
            <Text style={styles.callSub}>{myLocalIp}</Text>
            <View style={{ marginTop: 16 }}>
              <SmoothButton onPress={toggleMute}>
                <Ionicons name={myMicOn ? 'mic' : 'mic-off'} size={28} color={myMicOn ? COLORS.green : COLORS.red} />
              </SmoothButton>
            </View>
          </View>
          <View style={[styles.callCard, { borderColor: COLORS.border }]}>
            <Text style={styles.callName}>Собеседник</Text>
            <Text style={styles.callSub}>{remoteStream ? 'Подключён' : 'Ожидание...'}</Text>
          </View>
        </View>
        <View style={{ alignItems: 'center', paddingBottom: 40 }}>
          <SmoothButton style={styles.endCallBtn} onPress={endCall}>
            <Ionicons name="call" size={28} color="#fff" style={{ transform: [{ rotate: '135deg' }] }} />
          </SmoothButton>
        </View>
      </SafeAreaView>
    );
  }

  // ROOM (LOBBY) — без таймера, с пингом и черепком
  if (screen === 'room') {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.roomHeader}>
          <View style={{ flex: 1, marginRight: 10 }}>
            <Text style={styles.roomTitle} numberOfLines={1}>{roomName || 'Комната'}</Text>
            <TouchableOpacity onPress={() => { Clipboard.setString(roomCode); Alert.alert('Скопировано', roomCode); }}>
              <Text style={{ color: COLORS.muted, fontSize: 12 }}>ID: {roomCode} ⧉</Text>
            </TouchableOpacity>
          </View>
          <SmoothButton style={styles.minBtn} onPress={() => {
            setRoomMinimized(true);
            setScreen('main');
          }}>
            <Ionicons name="chevron-down" size={22} color={COLORS.text} />
          </SmoothButton>
          <SmoothButton style={styles.exitBtn} onPress={() => {
            setRoomMinimized(false);
            setScreen('main');
            setRoomCode('');
            setRoomName('');
          }}>
            <Text style={{ color: '#fff', fontWeight: '600' }}>Выйти</Text>
          </SmoothButton>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 100 }}>
          {/* Big summary card — без таймера */}
          <View style={styles.bigCard}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View>
                <Text style={{ color: COLORS.muted, fontSize: 13 }}>Участники</Text>
                <Text style={{ color: COLORS.text, fontSize: 28, fontWeight: '800' }}>1 / 8</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ color: COLORS.muted, fontSize: 13 }}>Тип</Text>
                <Text style={{ color: COLORS.green, fontSize: 16, fontWeight: '700' }}>P2P Local</Text>
              </View>
            </View>
          </View>

          {/* Info cards */}
          <View style={styles.infoGrid}>
            <View style={styles.infoCard}>
              <Ionicons name="wifi" size={20} color={COLORS.primary} />
              <Text style={styles.infoLabel}>Local IP</Text>
              <Text style={styles.infoValue}>{myLocalIp}</Text>
            </View>
            <View style={styles.infoCard}>
              <MaterialCommunityIcons name="skull" size={20} color={getPingColor(currentPing)} />
              <Text style={styles.infoLabel}>Ping</Text>
              <Text style={[styles.infoValue, { color: getPingColor(currentPing) }]}>{currentPing} ms</Text>
            </View>
          </View>

          {/* Participants — черепок вместо короны, пинг с цветом */}
          <Text style={[styles.sectionTitle, { marginTop: 24, marginBottom: 12 }]}>Участники</Text>
          <View style={styles.participantCard}>
            <View style={styles.participantLeft}>
              <View style={styles.participantAvatar}>
                <Text style={{ color: '#fff', fontWeight: '700' }}>{name[0]}</Text>
              </View>
              <View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ color: COLORS.text, fontWeight: '600' }}>{name} (Вы)</Text>
                  <MaterialCommunityIcons name="skull" size={14} color={COLORS.green} />
                </View>
                <Text style={{ color: COLORS.muted, fontSize: 12 }}>{myLocalIp}</Text>
              </View>
            </View>
            <Text style={{ color: getPingColor(currentPing), fontWeight: '700' }}>{currentPing} ms</Text>
          </View>

          {/* Invite */}
          <Text style={[styles.sectionTitle, { marginTop: 24, marginBottom: 12 }]}>Пригласить</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {contacts.map(c => (
              <SmoothButton key={c.code} style={styles.inviteChip} onPress={() => Alert.alert('Приглашение', `Отправлено ${c.name}`)}>
                <View style={styles.inviteAvatar}>
                  <Text style={{ color: '#fff', fontWeight: '700' }}>{c.name[0]}</Text>
                </View>
                <Text style={styles.inviteName} numberOfLines={1}>{c.name}</Text>
              </SmoothButton>
            ))}
          </ScrollView>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 24 }}>
            <SmoothButton style={[styles.actionBtn, { backgroundColor: COLORS.green + '22' }]} onPress={startCall}>
              <Ionicons name="call" size={18} color={COLORS.green} />
              <Text style={{ color: COLORS.green, fontWeight: '600' }}>Звонок</Text>
            </SmoothButton>
            <SmoothButton style={styles.actionBtn} onPress={() => {
              Clipboard.setString(roomCode);
              Alert.alert('Скопировано');
            }}>
              <Ionicons name="copy-outline" size={18} color={COLORS.muted} />
              <Text style={{ color: COLORS.muted, fontWeight: '600' }}>Копировать ID</Text>
            </SmoothButton>
          </View>
        </ScrollView>

        {/* Mini call pill */}
        {isInCall && callMinimized && !callPillHidden && (
          <MiniCallPill
            duration={formatTime(callDuration)}
            muted={!myMicOn}
            onOpen={() => { setCallMinimized(false); setScreen('call'); }}
            onToggleMute={toggleMute}
            onHide={() => setCallPillHidden(true)}
          />
        )}
      </SafeAreaView>
    );
  }

  // PRIVATE CHAT
  if (screen === 'privateChat' && activeChat) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <SmoothButton onPress={() => { setScreen('main'); setActiveChat(null); }}>
            <Ionicons name="chevron-back" size={26} color={COLORS.text} />
          </SmoothButton>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.headerTitle}>{activeChat.name}</Text>
            <Text style={{ color: COLORS.muted, fontSize: 12 }}>{activeChat.code}</Text>
          </View>
          <SmoothButton onPress={startCall}>
            <Ionicons name="call" size={22} color={COLORS.green} />
          </SmoothButton>
        </View>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <Text style={{ color: COLORS.muted }}>Личный чат (в разработке)</Text>
        </View>
      </SafeAreaView>
    );
  }

  // ====================== MAIN ======================
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />

      {/* Уведомление о подключении (как в MoleTun/Tailscale) */}
      {connectionToast && (
        <View style={[
          styles.connectionToast,
          { backgroundColor: connectionToast.type === 'success' ? COLORS.green : COLORS.red }
        ]}>
          <Ionicons
            name={connectionToast.type === 'success' ? 'checkmark-circle' : 'alert-circle'}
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
            <Text style={styles.sectionTitle}>Друзья</Text>
            <View style={styles.friendsRow}>
              <View style={styles.friendCard}>
                {avatar ? (
                  <Image source={{ uri: avatar }} style={styles.friendAvatar} />
                ) : (
                  <View style={[styles.friendAvatar, styles.placeholderAvatar]}>
                    <Ionicons name="person" size={26} color={COLORS.muted} />
                  </View>
                )}
                <Text style={styles.friendName} numberOfLines={1}>{name}</Text>
              </View>
              <SmoothButton style={styles.addFriendBtn} onPress={() => setTab('chat')}>
                <Ionicons name="add" size={22} color={COLORS.primary} />
                <Text style={{ color: COLORS.primary, fontWeight: '600', fontSize: 12, marginTop: 2 }}>Add</Text>
              </SmoothButton>
            </View>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Комнаты</Text>
              <SmoothButton style={styles.createBtn} onPress={openCreateModal}>
                <Ionicons name="add" size={16} color="#fff" />
                <Text style={{ color: '#fff', fontWeight: '600', marginLeft: 4 }}>Create</Text>
              </SmoothButton>
            </View>
            {lobbies.length === 0 && (
              <Text style={styles.empty}>Нет комнат. Создай первую!</Text>
            )}
            {lobbies.map(l => (
              <View key={l.id} style={styles.lobbyRow}>
                <TouchableOpacity style={styles.lobbyCard} onPress={() => joinLobby(l)} activeOpacity={0.8}>
                  <View style={styles.lobbyIcon}>
                    <Ionicons name="game-controller" size={22} color={COLORS.primary} />
                  </View>
                  <View style={{ flex: 1, marginRight: 10 }}>
                    <Text style={styles.lobbyTitle} numberOfLines={1}>{l.title}</Text>
                    <Text style={styles.lobbySub}>{l.players}/{l.max} · {l.ip}</Text>
                  </View>
                  <TouchableOpacity style={styles.deleteBtn} onPress={() => {
                    Alert.alert('Удалить?', l.title, [
                      { text: 'Отмена', style: 'cancel' },
                      { text: 'Удалить', style: 'destructive', onPress: () => deleteLobby(l.id) }
                    ]);
                  }}>
                    <Ionicons name="trash" size={18} color="#fff" />
                  </TouchableOpacity>
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>
        )}

        {/* CHAT */}
        {tab === 'chat' && (
          <View style={{ flex: 1 }}>
            <View style={styles.searchRow}>
              <View style={styles.searchBox}>
                <Ionicons name="search" size={18} color={COLORS.muted} />
                <TextInput
                  style={styles.searchInput}
                  placeholder="ID друга..."
                  placeholderTextColor={COLORS.muted}
                  value={searchId}
                  onChangeText={setSearchId}
                  autoCapitalize="characters"
                />
              </View>
              <SmoothButton style={styles.addBtn} onPress={addContact}>
                <Ionicons name="person-add" size={18} color="#fff" />
              </SmoothButton>
            </View>
            <ScrollView contentContainerStyle={{ paddingBottom: 110 }}>
              {contacts.length === 0 && <Text style={styles.empty}>Добавь друга по ID</Text>}
              {contacts.map(c => (
                <TouchableOpacity key={c.code} style={styles.chatItem} onPress={() => openPrivateChat(c)}>
                  <View style={[styles.chatAvatar, { backgroundColor: c.online ? '#1a3a2a' : '#2a2a3a' }]}>
                    <Text style={{ color: '#fff', fontWeight: '700' }}>{c.name[0]}</Text>
                    {c.online && <View style={styles.onlineDot} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.chatName}>{c.name}</Text>
                    <Text style={styles.chatLast}>{c.lastMsg}</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* PROFILE */}
        {tab === 'profile' && (
          <ScrollView contentContainerStyle={{ padding: 20, alignItems: 'center', paddingBottom: 120 }}>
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

            {/* Имя — кликабельно, можно сменить */}
            <TouchableOpacity
              onPress={() => { setNewNameInput(name); setShowNameModal(true); }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 }}
            >
              <Text style={styles.profileName}>{name}</Text>
              <Ionicons name="pencil" size={16} color={COLORS.muted} />
            </TouchableOpacity>

            {/* ID — кликабельно, копируется */}
            <TouchableOpacity
              onPress={() => { Clipboard.setString(userCode); Alert.alert('Скопировано', `ID: ${userCode}`); }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}
            >
              <Text style={styles.profileId}>ID: {userCode}</Text>
              <Ionicons name="copy-outline" size={14} color={COLORS.muted} />
            </TouchableOpacity>

            {/* Позывной IP */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>
              <Ionicons name="wifi" size={14} color={COLORS.green} />
              <Text style={[styles.profileId, { color: COLORS.green }]}>Позывной: {myLocalIp}</Text>
            </View>

            <View style={{ width: '100%', marginTop: 28 }}>
              <Text style={styles.sectionLabel}>НАСТРОЙКИ</Text>
              <View style={styles.card}>
                <TouchableOpacity style={styles.settingsRow} onPress={() => setScreen('settings')}>
                  <Text style={styles.settingsText}>Настройки сервера</Text>
                  <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        )}
      </View>

      {/* Mini call pill на главной */}
      {isInCall && callMinimized && screen === 'main' && !callPillHidden && (
        <MiniCallPill
          duration={formatTime(callDuration)}
          muted={!myMicOn}
          onOpen={() => { setCallMinimized(false); setScreen('call'); }}
          onToggleMute={toggleMute}
          onHide={() => setCallPillHidden(true)}
        />
      )}

      {/* Плашка свёрнутой комнаты */}
      {roomMinimized && roomCode && screen === 'main' && (
        <TouchableOpacity style={styles.roomPill} onPress={() => { setRoomMinimized(false); setScreen('room'); }}>
          <Ionicons name="game-controller" size={16} color={COLORS.primary} />
          <Text style={styles.roomPillText} numberOfLines={1}>{roomName || 'Комната'}</Text>
          <Ionicons name="chevron-up" size={16} color={COLORS.muted} />
        </TouchableOpacity>
      )}

      {/* BOTTOM TAB BAR */}
      <View style={styles.tabBar}>
        <TouchableOpacity style={styles.tabItem} onPress={() => setTab('home')}>
          <Ionicons name={tab === 'home' ? 'home' : 'home-outline'} size={22} color={tab === 'home' ? COLORS.primary : COLORS.muted} />
          <Text style={[styles.tabLabel, tab === 'home' && { color: COLORS.primary }]}>Home</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.tabItem} onPress={() => setTab('chat')}>
          <Ionicons name={tab === 'chat' ? 'chatbubbles' : 'chatbubbles-outline'} size={22} color={tab === 'chat' ? COLORS.primary : COLORS.muted} />
          <Text style={[styles.tabLabel, tab === 'chat' && { color: COLORS.primary }]}>Chat</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.tabItem} onPress={() => setTab('profile')}>
          <Ionicons name={tab === 'profile' ? 'person' : 'person-outline'} size={22} color={tab === 'profile' ? COLORS.primary : COLORS.muted} />
          <Text style={[styles.tabLabel, tab === 'profile' && { color: COLORS.primary }]}>Profile</Text>
        </TouchableOpacity>
      </View>

      {/* CREATE ROOM MODAL */}
      <Modal visible={showCreateModal} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Название комнаты</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Например: Deathmatch"
              placeholderTextColor={COLORS.muted}
              value={newRoomName}
              onChangeText={setNewRoomName}
              autoFocus
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity style={[styles.modalBtn, { backgroundColor: COLORS.card2 }]} onPress={() => setShowCreateModal(false)}>
                <Text style={styles.modalBtnText}>Отмена</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalBtn, { backgroundColor: COLORS.primary }]} onPress={createLobby}>
                <Text style={styles.modalBtnText}>Создать</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* CHANGE NAME MODAL */}
      <Modal visible={showNameModal} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Сменить ник</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Новый ник"
              placeholderTextColor={COLORS.muted}
              value={newNameInput}
              onChangeText={setNewNameInput}
              autoFocus
              maxLength={20}
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity style={[styles.modalBtn, { backgroundColor: COLORS.card2 }]} onPress={() => setShowNameModal(false)}>
                <Text style={styles.modalBtnText}>Отмена</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalBtn, { backgroundColor: COLORS.primary }]} onPress={saveName}>
                <Text style={styles.modalBtnText}>Сохранить</Text>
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
  sectionLabel: { color: COLORS.muted, fontSize: 12, fontWeight: '600', marginBottom: 8, marginLeft: 2 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 26,
    marginBottom: 12,
  },
  friendsRow: { flexDirection: 'row', gap: 14, marginTop: 12 },
  friendCard: { alignItems: 'center', width: 68 },
  friendAvatar: { width: 60, height: 60, borderRadius: 30 },
  placeholderAvatar: { backgroundColor: COLORS.card2, justifyContent: 'center', alignItems: 'center' },
  friendName: { color: COLORS.text, fontSize: 11, marginTop: 5, textAlign: 'center' },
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
  searchRow: { flexDirection: 'row', paddingHorizontal: 16, gap: 8, marginBottom: 8 },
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
  searchInput: { flex: 1, color: COLORS.text, paddingVertical: 11, fontSize: 15 },
  addBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: COLORS.green,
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
  profileName: { color: COLORS.text, fontSize: 22, fontWeight: '800', marginTop: 12 },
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerTitle: { color: COLORS.text, fontSize: 17, fontWeight: '700' },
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
  minBtn: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    width: 40,
    height: 40,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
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
  roomPillText: { color: COLORS.text, fontWeight: '700', fontSize: 14, flex: 1 },
  bigCard: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
  },
  infoGrid: { flexDirection: 'row', gap: 10 },
  infoCard: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  infoLabel: { color: COLORS.muted, fontSize: 12 },
  infoValue: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  participantCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  participantLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  participantAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.card2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  inviteChip: { alignItems: 'center', marginRight: 14, width: 60 },
  inviteAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.card2,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  inviteName: { color: COLORS.text, fontSize: 11, textAlign: 'center' },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.card,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  callArea: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 14,
    padding: 20,
  },
  callCard: {
    width: '42%',
    aspectRatio: 0.9,
    backgroundColor: COLORS.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.primary,
    padding: 14,
    justifyContent: 'space-between',
  },
  callName: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  callSub: { color: COLORS.muted, fontSize: 12 },
  endCallBtn: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.red,
    justifyContent: 'center',
    alignItems: 'center',
  },
  empty: { color: COLORS.muted, textAlign: 'center', marginTop: 36, fontSize: 14 },
  primaryBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bg,
    borderRadius: 11,
    paddingHorizontal: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  input: { flex: 1, color: COLORS.text, paddingVertical: 11, fontSize: 15 },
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
  modalButtons: {
    flexDirection: 'row',
    gap: 10,
  },
  modalBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  modalBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 15,
  },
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
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    zIndex: 100,
  },
});
