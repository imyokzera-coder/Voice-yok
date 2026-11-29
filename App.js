import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  StyleSheet, Text, View, TextInput, SafeAreaView, ScrollView, KeyboardAvoidingView,
  Platform, Clipboard, Alert, Animated, Easing, TouchableOpacity, Vibration,
  Image, Modal, Dimensions, Pressable, StatusBar, FlatList
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Animatable from 'react-native-animatable';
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

const PillTab = ({ icon, label, active, onPress }) => (
  <SmoothButton onPress={onPress} style={[styles.pill, active && styles.pillActive]} activeScale={0.9}>
    <Ionicons name={icon} size={22} color={active ? COLORS.primary : COLORS.muted} />
    <Text style={[styles.pillText, active && { color: COLORS.primary }]}>{label}</Text>
  </SmoothButton>
);

export default function App() {
  const [screen, setScreen] = useState('main');
  const [tab, setTab] = useState('home');

  const [name, setName] = useState('Yokzera');
  const [userCode, setUserCode] = useState('');
  const [avatar, setAvatar] = useState(null);
  const [showAvatarPicker, setShowAvatarPicker] = useState(false);

  const [serverIp, setServerIp] = useState('192.168.0.101');
  const [tempIp, setTempIp] = useState('192.168.0.101');
  const [myLocalIp, setMyLocalIp] = useState('192.168.0.101');

  const [contacts, setContacts] = useState([]);
  const [searchId, setSearchId] = useState('');
  const [activeChat, setActiveChat] = useState(null);
  const [privateMessages, setPrivateMessages] = useState({});
  const [msg, setMsg] = useState('');

  // Lobbies — начинаем с пустого массива
  const [lobbies, setLobbies] = useState([]);
  const [roomCode, setRoomCode] = useState('');
  const [roomName, setRoomName] = useState('');
  const [roomChat, setRoomChat] = useState([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');

  const [isInCall, setIsInCall] = useState(false);
  const [callMinimized, setCallMinimized] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const [myMicOn, setMyMicOn] = useState(true);
  const [remoteStream, setRemoteStream] = useState(null);

  const [isRecording, setIsRecording] = useState(false);
  const [recordDuration, setRecordDuration] = useState(0);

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

  // ====================== INIT ======================
  useEffect(() => {
    (async () => {
      try {
        const savedIp = await AsyncStorage.getItem('@vy_ip');
        if (savedIp) {
          setServerIp(savedIp);
          setTempIp(savedIp);
          setMyLocalIp(savedIp);
        }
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

  // click sound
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
    `\( {Math.floor(s / 60).toString().padStart(2, '0')}: \){(s % 60).toString().padStart(2, '0')}`;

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
          if (data.action === 'message') {
            if (screen === 'room') {
              setRoomChat(prev => [...prev, { id: Date.now(), ...data.payload }]);
            } else {
              setPrivateMessages(prev => ({
                ...prev,
                [activeChat.code]: [...(prev[activeChat.code] || []), { id: Date.now(), ...data.payload }],
              }));
            }
          } else if (data.action === 'signal') {
            handleSignal(data.payload);
          }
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
      setScreen('call');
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
    setScreen(roomCode ? 'room' : activeChat ? 'privateChat' : 'main');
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

    const voiceMsg = {
      user: name,
      text: `[Голосовое ${formatTime(duration)}]`,
      isVoice: true,
      uri: audioRecorder.uri,
    };

    if (screen === 'room') {
      ws.current?.send(JSON.stringify({ action: 'message', room: roomCode, payload: voiceMsg }));
      setRoomChat(prev => [...prev, { id: Date.now(), ...voiceMsg }]);
    } else if (activeChat) {
      ws.current?.send(JSON.stringify({
        action: 'message',
        room: `private_${activeChat.code}`,
        payload: voiceMsg,
      }));
      setPrivateMessages(prev => ({
        ...prev,
        [activeChat.code]: [...(prev[activeChat.code] || []), { id: Date.now(), ...voiceMsg }],
      }));
    }
  };

  const playVoice = async (uri) => {
    try {
      await player.replace({ uri });
      await player.play();
    } catch (e) {}
  };

  // ====================== AVATAR FROM GALLERY ======================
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
      setShowAvatarPicker(false);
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
    if (contacts.some(c => c.code === id)) return Alert.alert('Уже добавлен');
    const newC = {
      code: id,
      name: id,
      lastMsg: 'Контакт добавлен',
      time: 'сейчас',
      online: true,
    };
    const updated = [newC, ...contacts];
    setContacts(updated);
    await AsyncStorage.setItem('@vy_contacts', JSON.stringify(updated));
    setSearchId('');
    Alert.alert('Добавлено', id);
  };

  const openPrivateChat = (contact) => {
    playClick();
    setActiveChat(contact);
    setScreen('privateChat');
  };

  // ===== CREATE LOBBY WITH NAME =====
  const openCreateModal = () => {
    playClick();
    setNewRoomName('');
    setShowCreateModal(true);
  };

  const createLobby = async () => {
    const title = newRoomName.trim();
    if (!title) return Alert.alert('Введите название комнаты');
    if (lobbies.some(l => l.title.toLowerCase() === title.toLowerCase())) {
      return Alert.alert('Название уже занято', 'Выберите другое название');
    }

    const id = Math.random().toString(36).substring(2, 8).toUpperCase();
    const lobby = {
      id,
      title,
      ip: myLocalIp,
      players: 1,
      max: 8,
      createdAt: Date.now(),
    };

    const updated = [lobby, ...lobbies];
    setLobbies(updated);
    await AsyncStorage.setItem('@vy_lobbies', JSON.stringify(updated));

    setRoomCode(id);
    setRoomName(title);
    setRoomChat([]);
    setShowCreateModal(false);
    setScreen('room');
  };

  const joinLobby = (lobby) => {
    playClick();
    setRoomCode(lobby.id);
    setRoomName(lobby.title);
    setRoomChat([]);
    setScreen('room');
  };

  const deleteLobby = async (id) => {
    const updated = lobbies.filter(l => l.id !== id);
    setLobbies(updated);
    await AsyncStorage.setItem('@vy_lobbies', JSON.stringify(updated));
  };

  const sendText = () => {
    if (!msg.trim()) return;
    playClick();
    const payload = { user: name, text: msg.trim(), isVoice: false };
    if (screen === 'room') {
      ws.current?.send(JSON.stringify({ action: 'message', room: roomCode, payload }));
      setRoomChat(prev => [...prev, { id: Date.now(), ...payload }]);
    } else if (activeChat) {
      ws.current?.send(JSON.stringify({
        action: 'message',
        room: `private_${activeChat.code}`,
        payload,
      }));
      setPrivateMessages(prev => ({
        ...prev,
        [activeChat.code]: [...(prev[activeChat.code] || []), { id: Date.now(), ...payload }],
      }));
    }
    setMsg('');
  };

  // ====================== SCREENS ======================

  // ----- SETTINGS -----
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
            <Text style={{ color: COLORS.muted, fontSize: 13, marginBottom: 10 }}>
              Текущий IP: {serverIp}
            </Text>
            <View style={styles.inputRow}>
              <Ionicons name="server-outline" size={18} color={COLORS.muted} />
              <TextInput
                style={styles.input}
                value={tempIp}
                onChangeText={setTempIp}
                placeholder="192.168.x.x"
                placeholderTextColor={COLORS.muted}
                keyboardType="numbers-and-punctuation"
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

  // ----- CALL -----
  if (screen === 'call') {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={styles.headerTitle}>Звонок</Text>
            <Text style={{ color: COLORS.green, fontWeight: '700' }}>{formatTime(callDuration)}</Text>
          </View>
          <SmoothButton
            onPress={() => {
              setCallMinimized(true);
              setScreen(roomCode ? 'room' : 'privateChat');
            }}
          >
            <Ionicons name="chevron-down" size={28} color={COLORS.muted} />
          </SmoothButton>
        </View>

        <View style={styles.callArea}>
          <View style={styles.callCard}>
            <Text style={styles.callName}>{name}</Text>
            <Text style={styles.callSub}>{myLocalIp}</Text>
            <View style={{ marginTop: 20 }}>
              <SmoothButton onPress={() => setMyMicOn(!myMicOn)}>
                <Ionicons
                  name={myMicOn ? 'mic' : 'mic-off'}
                  size={32}
                  color={myMicOn ? COLORS.green : COLORS.red}
                />
              </SmoothButton>
            </View>
          </View>
          <View style={[styles.callCard, { borderColor: COLORS.border }]}>
            <Text style={styles.callName}>Собеседник</Text>
            <Text style={styles.callSub}>{remoteStream ? 'Подключён' : 'Ожидание...'}</Text>
            {remoteStream && (
              <RTCView streamURL={remoteStream.toURL()} style={{ flex: 1, marginTop: 10 }} />
            )}
          </View>
        </View>

        <View style={{ alignItems: 'center', paddingBottom: 40 }}>
          <SmoothButton style={styles.endCallBtn} onPress={endCall}>
            <Ionicons
              name="call"
              size={28}
              color="#fff"
              style={{ transform: [{ rotate: '135deg' }] }}
            />
          </SmoothButton>
        </View>
      </SafeAreaView>
    );
  }

  // ----- ROOM (LOBBY DASHBOARD) -----
  if (screen === 'room') {
    return (
      <SafeAreaView style={styles.container}>
        {/* Header */}
        <View style={styles.roomHeader}>
          <View>
            <Text style={styles.roomTitle}>{roomName || roomCode}</Text>
            <Text style={{ color: COLORS.muted, fontSize: 12, marginTop: 2 }}>
              ID: {roomCode}
            </Text>
          </View>
          <SmoothButton
            style={styles.exitBtn}
            onPress={() => {
              setScreen('main');
              setRoomCode('');
              setRoomName('');
            }}
          >
            <Text style={{ color: '#fff', fontWeight: '600', fontSize: 13 }}>Выйти</Text>
          </SmoothButton>
        </View>

        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
          {/* Info cards */}
          <View style={styles.infoGrid}>
            <View style={styles.infoCard}>
              <Ionicons name="wifi" size={22} color={COLORS.primary} />
              <Text style={styles.infoLabel}>Local IP</Text>
              <Text style={styles.infoValue}>{myLocalIp}</Text>
            </View>
            <View style={styles.infoCard}>
              <Ionicons name="globe-outline" size={22} color={COLORS.green} />
              <Text style={styles.infoLabel}>P2P</Text>
              <Text style={styles.infoValue}>Ready</Text>
            </View>
            <View style={styles.infoCard}>
              <MaterialCommunityIcons name="skull" size={22} color={COLORS.green} />
              <Text style={styles.infoLabel}>Ping</Text>
              <Text style={styles.infoValue}>12 ms</Text>
            </View>
            <View style={styles.infoCard}>
              <Ionicons name="people" size={22} color={COLORS.primary} />
              <Text style={styles.infoLabel}>Players</Text>
              <Text style={styles.infoValue}>1 / 8</Text>
            </View>
          </View>

          {/* Invite section */}
          <Text style={[styles.sectionTitle, { marginTop: 24, marginBottom: 12 }]}>
            Пригласить друзей
          </Text>

          {contacts.length === 0 ? (
            <Text style={{ color: COLORS.muted, marginBottom: 16 }}>
              Сначала добавь друзей во вкладке Chat
            </Text>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 16 }}>
              {contacts.map(c => (
                <SmoothButton
                  key={c.code}
                  style={styles.inviteChip}
                  onPress={() => Alert.alert('Приглашение', `Приглашение отправлено ${c.name}`)}
                >
                  <View style={styles.inviteAvatar}>
                    <Text style={{ color: '#fff', fontWeight: '700' }}>{c.name[0]}</Text>
                  </View>
                  <Text style={styles.inviteName} numberOfLines={1}>{c.name}</Text>
                </SmoothButton>
              ))}
            </ScrollView>
          )}

          {/* Quick actions */}
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
            <SmoothButton
              style={[styles.smallBtn, { flex: 1, backgroundColor: COLORS.green + '22' }]}
              onPress={startCall}
            >
              <Ionicons name="call" size={18} color={COLORS.green} />
              <Text style={{ color: COLORS.green, fontWeight: '600' }}>Звонок</Text>
            </SmoothButton>
            <SmoothButton
              style={[styles.smallBtn, { flex: 1 }]}
              onPress={() => {
                Clipboard.setString(roomCode);
                Alert.alert('Скопировано', roomCode);
              }}
            >
              <Ionicons name="copy-outline" size={18} color={COLORS.muted} />
              <Text style={{ color: COLORS.muted, fontWeight: '600' }}>Копировать ID</Text>
            </SmoothButton>
          </View>
        </ScrollView>

        {/* Mini call */}
        {isInCall && callMinimized && (
          <View style={styles.miniCall}>
            <TouchableOpacity
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}
              onPress={() => {
                setCallMinimized(false);
                setScreen('call');
              }}
            >
              <Ionicons name="call" size={18} color="#fff" />
              <Text style={{ color: '#fff', fontWeight: '600' }}>{formatTime(callDuration)}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setCallMinimized(false)} style={{ padding: 6 }}>
              <Ionicons name="close" size={18} color="#fff" />
            </TouchableOpacity>
          </View>
        )}
      </SafeAreaView>
    );
  }

  // ----- PRIVATE CHAT -----
  if (screen === 'privateChat' && activeChat) {
    const messages = privateMessages[activeChat.code] || [];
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

        <ScrollView style={{ flex: 1, padding: 16 }}>
          {messages.length === 0 && <Text style={styles.empty}>Начните переписку</Text>}
          {messages.map(m => (
            <View key={m.id} style={[styles.bubble, m.user === name && styles.bubbleMine]}>
              {m.isVoice ? (
                <TouchableOpacity
                  onPress={() => playVoice(m.uri)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
                >
                  <View style={styles.playBtn}>
                    <Ionicons name="play" size={14} color="#fff" />
                  </View>
                  <Text style={styles.bubbleText}>Голосовое</Text>
                </TouchableOpacity>
              ) : (
                <Text style={styles.bubbleText}>{m.text}</Text>
              )}
            </View>
          ))}
        </ScrollView>

        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.inputBar}>
            <TextInput
              style={styles.chatInput}
              placeholder="Сообщение..."
              placeholderTextColor={COLORS.muted}
              value={msg}
              onChangeText={setMsg}
            />
            <TouchableOpacity
              onPressIn={handlePressIn}
              onPressOut={handlePressOut}
              style={[styles.micBtn, isRecording && { backgroundColor: COLORS.red }]}
            >
              <Ionicons
                name={isRecording ? 'mic' : 'mic-outline'}
                size={20}
                color={isRecording ? '#fff' : COLORS.muted}
              />
            </TouchableOpacity>
            <SmoothButton style={styles.sendBtn} onPress={sendText}>
              <Ionicons name="send" size={18} color="#fff" />
            </SmoothButton>
          </View>
        </KeyboardAvoidingView>

        {isInCall && callMinimized && (
          <View style={styles.miniCall}>
            <TouchableOpacity
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}
              onPress={() => {
                setCallMinimized(false);
                setScreen('call');
              }}
            >
              <Ionicons name="call" size={18} color="#fff" />
              <Text style={{ color: '#fff', fontWeight: '600' }}>{formatTime(callDuration)}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setCallMinimized(false)}>
              <Ionicons name="close" size={18} color="#fff" />
            </TouchableOpacity>
          </View>
        )}
      </SafeAreaView>
    );
  }

  // ----- MAIN -----
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />

      {/* Top bar */}
      <View style={styles.topBar}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <MaterialCommunityIcons name="skull" size={28} color={COLORS.green} />
          <Text style={styles.logo}>voice yok</Text>
        </View>
        <SmoothButton style={styles.iconBtn} onPress={() => setScreen('settings')}>
          <Ionicons name="settings-outline" size={22} color={COLORS.muted} />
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
                  <View style={[styles.friendAvatar, { backgroundColor: COLORS.card2, justifyContent: 'center', alignItems: 'center' }]}>
                    <Ionicons name="person" size={28} color={COLORS.muted} />
                  </View>
                )}
                <Text style={styles.friendName} numberOfLines={1}>{name}</Text>
              </View>
              <SmoothButton style={styles.addFriendBtn} onPress={() => setTab('chat')}>
                <Ionicons name="add" size={24} color={COLORS.primary} />
                <Text style={{ color: COLORS.primary, fontWeight: '600', marginTop: 4 }}>Add</Text>
              </SmoothButton>
            </View>

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 28, marginBottom: 12 }}>
              <Text style={styles.sectionTitle}>Call rooms</Text>
              <SmoothButton style={styles.createBtn} onPress={openCreateModal}>
                <Ionicons name="add" size={16} color="#fff" />
                <Text style={{ color: '#fff', fontWeight: '600', marginLeft: 4 }}>Create</Text>
              </SmoothButton>
            </View>

            {lobbies.length === 0 && (
              <Text style={{ color: COLORS.muted, textAlign: 'center', marginTop: 30 }}>
                Нет комнат. Создай первую!
              </Text>
            )}

            {lobbies.map(l => (
              <View key={l.id} style={styles.lobbyCardWrapper}>
                <SmoothButton style={styles.lobbyCard} onPress={() => joinLobby(l)}>
                  <View style={styles.lobbyIcon}>
                    <Ionicons name="game-controller" size={22} color={COLORS.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lobbyTitle}>{l.title}</Text>
                    <Text style={styles.lobbySub}>{l.players}/{l.max} · {l.ip}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color={COLORS.muted} />
                </SmoothButton>

                {/* Delete button (swipe simulation) */}
                <TouchableOpacity
                  style={styles.deleteBtn}
                  onPress={() => {
                    Alert.alert(
                      'Удалить комнату?',
                      l.title,
                      [
                        { text: 'Отмена', style: 'cancel' },
                        { text: 'Удалить', style: 'destructive', onPress: () => deleteLobby(l.id) },
                      ]
                    );
                  }}
                >
                  <Ionicons name="trash" size={20} color="#fff" />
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
                  placeholder="ID друга..."
                  placeholderTextColor={COLORS.muted}
                  value={searchId}
                  onChangeText={setSearchId}
                  autoCapitalize="characters"
                />
              </View>
              <SmoothButton style={styles.addBtn} onPress={addContact}>
                <Ionicons name="person-add" size={20} color="#fff" />
              </SmoothButton>
            </View>

            <ScrollView contentContainerStyle={{ paddingBottom: 110 }}>
              {contacts.length === 0 && (
                <Text style={styles.empty}>Добавь друга по ID</Text>
              )}
              {contacts.map(c => (
                <TouchableOpacity
                  key={c.code}
                  style={styles.chatItem}
                  onPress={() => openPrivateChat(c)}
                >
                  <View style={[styles.chatAvatar, { backgroundColor: c.online ? '#1a3a2a' : '#2a2a3a' }]}>
                    <Text style={{ color: '#fff', fontWeight: '700', fontSize: 18 }}>{c.name[0]}</Text>
                    {c.online && <View style={styles.onlineDot} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={styles.chatName}>{c.name}</Text>
                      <Text style={styles.chatTime}>{c.time}</Text>
                    </View>
                    <Text style={styles.chatLast} numberOfLines={1}>{c.lastMsg}</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* PROFILE */}
        {tab === 'profile' && (
          <ScrollView contentContainerStyle={{ padding: 20, alignItems: 'center', paddingBottom: 120 }}>
            <TouchableOpacity onPress={() => setShowAvatarPicker(true)}>
              <View style={styles.profileAvatarWrap}>
                {avatar ? (
                  <Image source={{ uri: avatar }} style={styles.profileAvatar} />
                ) : (
                  <View style={[styles.profileAvatar, { backgroundColor: COLORS.card2, justifyContent: 'center', alignItems: 'center' }]}>
                    <Ionicons name="person" size={48} color={COLORS.muted} />
                  </View>
                )}
                <View style={styles.cameraBadge}>
                  <Ionicons name="camera" size={16} color="#fff" />
                </View>
              </View>
            </TouchableOpacity>
            <Text style={styles.profileName}>{name}</Text>
            <Text style={styles.profileId}>ID: {userCode}</Text>

            <View style={{ width: '100%', marginTop: 30 }}>
              <Text style={styles.sectionLabel}>НАСТРОЙКИ</Text>
              <View style={styles.card}>
                <TouchableOpacity
                  style={styles.settingsRow}
                  onPress={() => Alert.alert('Скоро', 'Смена имени будет позже')}
                >
                  <Text style={styles.settingsText}>Изменить имя</Text>
                  <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
                </TouchableOpacity>
                <TouchableOpacity style={styles.settingsRow} onPress={() => setScreen('settings')}>
                  <Text style={styles.settingsText}>Настройки сервера</Text>
                  <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        )}
      </View>

      {/* Mini call global */}
      {isInCall && callMinimized && screen === 'main' && (
        <View style={[styles.miniCall, { bottom: 100 }]}>
          <TouchableOpacity
            style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}
            onPress={() => {
              setCallMinimized(false);
              setScreen('call');
            }}
          >
            <Ionicons name="call" size={18} color="#fff" />
            <Text style={{ color: '#fff', fontWeight: '600' }}>{formatTime(callDuration)}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setCallMinimized(false)}>
            <Ionicons name="close" size={18} color="#fff" />
          </TouchableOpacity>
        </View>
      )}

      {/* Bottom tabs */}
      <View style={styles.tabBar}>
        <PillTab
          icon={tab === 'home' ? 'home' : 'home-outline'}
          label="Home"
          active={tab === 'home'}
          onPress={() => setTab('home')}
        />
        <PillTab
          icon={tab === 'chat' ? 'chatbubbles' : 'chatbubbles-outline'}
          label="Chat"
          active={tab === 'chat'}
          onPress={() => setTab('chat')}
        />
        <PillTab
          icon={tab === 'profile' ? 'person' : 'person-outline'}
          label="Profile"
          active={tab === 'profile'}
          onPress={() => setTab('profile')}
        />
      </View>

      {/* Create Room Modal */}
      <Modal visible={showCreateModal} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={{ color: COLORS.text, fontSize: 18, fontWeight: '700', marginBottom: 16 }}>
              Название комнаты
            </Text>
            <TextInput
              style={[styles.input, { backgroundColor: COLORS.bg, borderRadius: 12, paddingHorizontal: 14, marginBottom: 20 }]}
              placeholder="Например: Deathmatch"
              placeholderTextColor={COLORS.muted}
              value={newRoomName}
              onChangeText={setNewRoomName}
              autoFocus
            />
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <SmoothButton
                style={[styles.primaryBtn, { flex: 1, backgroundColor: COLORS.card2 }]}
                onPress={() => setShowCreateModal(false)}
              >
                <Text style={styles.primaryBtnText}>Отмена</Text>
              </SmoothButton>
              <SmoothButton style={[styles.primaryBtn, { flex: 1 }]} onPress={createLobby}>
                <Text style={styles.primaryBtnText}>Создать</Text>
              </SmoothButton>
            </View>
          </View>
        </View>
      </Modal>

      {/* Avatar picker */}
      <Modal visible={showAvatarPicker} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={{ color: COLORS.text, fontSize: 18, fontWeight: '700', marginBottom: 20 }}>
              Аватар
            </Text>
            <SmoothButton style={[styles.primaryBtn, { width: '100%' }]} onPress={pickAvatar}>
              <Text style={styles.primaryBtnText}>Выбрать из галереи</Text>
            </SmoothButton>
            <SmoothButton
              style={[styles.primaryBtn, { marginTop: 12, backgroundColor: COLORS.red, width: '100%' }]}
              onPress={() => setShowAvatarPicker(false)}
            >
              <Text style={styles.primaryBtnText}>Закрыть</Text>
            </SmoothButton>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// ====================== STYLES ======================
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
  },
  logo: { fontSize: 20, fontWeight: '800', color: COLORS.text },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.card,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sectionTitle: { color: COLORS.text, fontSize: 18, fontWeight: '700' },
  sectionLabel: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
    marginLeft: 4,
  },
  friendsRow: { flexDirection: 'row', gap: 14, marginTop: 12 },
  friendCard: { alignItems: 'center', width: 72 },
  friendAvatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: COLORS.card2 },
  friendName: { color: COLORS.text, fontSize: 12, marginTop: 6, textAlign: 'center' },
  addFriendBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
  },
  createBtn: {
    flexDirection: 'row',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    alignItems: 'center',
  },
  lobbyCardWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  lobbyCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 12,
  },
  lobbyIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: COLORS.card2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  lobbyTitle: { color: COLORS.text, fontSize: 16, fontWeight: '600' },
  lobbySub: { color: COLORS.muted, fontSize: 12, marginTop: 2 },
  deleteBtn: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: COLORS.red,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
  searchRow: { flexDirection: 'row', paddingHorizontal: 16, gap: 10, marginBottom: 8 },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: 14,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  searchInput: { flex: 1, color: COLORS.text, paddingVertical: 12, fontSize: 15 },
  addBtn: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: COLORS.green,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chatItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  chatAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    justifyContent: 'center',
    alignItems: 'center',
  },
  onlineDot: {
    position: 'absolute',
    bottom: 1,
    right: 1,
    width: 13,
    height: 13,
    borderRadius: 7,
    backgroundColor: COLORS.green,
    borderWidth: 2,
    borderColor: COLORS.bg,
  },
  chatName: { color: COLORS.text, fontSize: 16, fontWeight: '600' },
  chatTime: { color: COLORS.muted, fontSize: 12 },
  chatLast: { color: COLORS.muted, fontSize: 13, marginTop: 2 },
  profileAvatarWrap: { position: 'relative' },
  profileAvatar: { width: 110, height: 110, borderRadius: 55 },
  cameraBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: COLORS.primary,
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileName: { color: COLORS.text, fontSize: 24, fontWeight: '800', marginTop: 14 },
  profileId: { color: COLORS.muted, fontSize: 14, marginTop: 4 },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  settingsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  settingsText: { color: COLORS.text, fontSize: 15 },
  tabBar: {
    position: 'absolute',
    bottom: 20,
    left: 20,
    right: 20,
    flexDirection: 'row',
    backgroundColor: COLORS.card,
    borderRadius: 28,
    padding: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  pill: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 22,
    gap: 2,
  },
  pillActive: { backgroundColor: COLORS.card2 },
  pillText: { fontSize: 11, fontWeight: '600', color: COLORS.muted },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerTitle: { color: COLORS.text, fontSize: 18, fontWeight: '700' },
  roomHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
  },
  roomTitle: { color: COLORS.text, fontSize: 20, fontWeight: '700' },
  exitBtn: {
    backgroundColor: COLORS.red,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
  },
  infoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  infoCard: {
    width: (width - 42) / 2,
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'flex-start',
    gap: 6,
  },
  infoLabel: { color: COLORS.muted, fontSize: 12 },
  infoValue: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
  inviteChip: {
    alignItems: 'center',
    marginRight: 14,
    width: 64,
  },
  inviteAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: COLORS.card2,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  inviteName: { color: COLORS.text, fontSize: 12, textAlign: 'center' },
  smallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.card,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  bubble: {
    backgroundColor: COLORS.card,
    padding: 12,
    borderRadius: 14,
    marginBottom: 8,
    maxWidth: '80%',
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  bubbleMine: {
    alignSelf: 'flex-end',
    backgroundColor: COLORS.primary + '22',
    borderColor: COLORS.primary + '44',
  },
  bubbleText: { color: COLORS.text, fontSize: 15 },
  playBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.card,
  },
  chatInput: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 10,
    color: COLORS.text,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  micBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.card2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  callArea: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignContent: 'center',
    gap: 16,
    padding: 20,
  },
  callCard: {
    width: '42%',
    aspectRatio: 0.85,
    backgroundColor: COLORS.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.primary,
    padding: 16,
    justifyContent: 'space-between',
  },
  callName: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
  callSub: { color: COLORS.muted, fontSize: 12, marginTop: 2 },
  endCallBtn: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.red,
    justifyContent: 'center',
    alignItems: 'center',
  },
  miniCall: {
    position: 'absolute',
    right: 16,
    bottom: 100,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.green,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 8,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  empty: { color: COLORS.muted, textAlign: 'center', marginTop: 40, fontSize: 15 },
  primaryBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bg,
    borderRadius: 12,
    paddingHorizontal: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  input: { flex: 1, color: COLORS.text, paddingVertical: 12, fontSize: 15 },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalCard: {
    backgroundColor: COLORS.card,
    borderRadius: 20,
    padding: 24,
    width: width * 0.85,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
});
