const DEFAULT_BASE_URL = 'https://voiceyokproxy-22tuvse4.back4.app';

function fetchWithTimeout(url, options = {}, timeoutMs = 3500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { ...options, signal: controller.signal }).finally(() => clearTimeout(timer));
}

export class SignalingClient {
  constructor({ baseUrl = DEFAULT_BASE_URL, roomId, peerId, name, callsign, iceServers }) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.roomId = roomId;
    this.peerId = peerId;
    this.name = name || peerId;
    this.callsign = callsign || '';
    this.iceServers = iceServers || [{ urls: 'stun:stun.l.google.com:19302' }];

    this.since = 0;
    this.chatSince = 0;
    this.heartbeatTimer = null;
    this.pollTimer = null;
    this.stateTimer = null;
    this.chatTimer = null;

    this._busyJoin = false;
    this._busyState = false;
    this._busyPoll = false;
    this._busyChat = false;
    this._failCount = 0;

    this.pcs = new Map();
    this.pendingCandidates = new Map();
    this.localStream = null;
    this.onPeers = null;
    this.onRemoteStream = null;
    this.onChatMessage = null;
    this.onMicState = null;
    this.onStatusChange = null;
    this.onConnState = null;
    this._seenChatIds = new Set();
  }

  _setStatus(status) {
    this.onStatusChange?.(status);
  }

  async join() {
    if (this._busyJoin) return [];
    this._busyJoin = true;
    try {
      const res = await fetchWithTimeout(`${this.baseUrl}/room/${encodeURIComponent(this.roomId)}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ peerId: this.peerId, name: this.name, callsign: this.callsign }),
      });
      if (!res.ok) throw new Error(`join failed: ${res.status}`);
      const data = await res.json();
      this._failCount = 0;
      this._setStatus('online');
      this.onPeers?.(data.peers || []);
      return data.peers || [];
    } catch (e) {
      this._failCount += 1;
      this._setStatus(e?.name === 'AbortError' ? 'timeout' : 'offline');
      return [];
    } finally {
      this._busyJoin = false;
    }
  }

  async fetchState() {
    if (this._busyState) return;
    this._busyState = true;
    try {
      const res = await fetchWithTimeout(`${this.baseUrl}/room/${encodeURIComponent(this.roomId)}/state`);
      if (!res.ok) throw new Error(`state failed: ${res.status}`);
      const data = await res.json();
      this._failCount = 0;
      this._setStatus('online');
      this.onPeers?.(data.peers || []);
    } catch (e) {
      this._failCount += 1;
      this._setStatus(e?.name === 'AbortError' ? 'timeout' : 'offline');
    } finally {
      this._busyState = false;
    }
  }

  async sendSignal(to, type, payload) {
    await fetchWithTimeout(`${this.baseUrl}/signal/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId: this.roomId, from: this.peerId, to, type, payload }),
    });
  }

  async sendMicState(micOn) {
    try {
      await this.sendSignal(null, 'micState', { from: this.peerId, micOn: Boolean(micOn) });
    } catch (_) {}
  }

  async sendChatMessage(text) {
    const res = await fetchWithTimeout(`${this.baseUrl}/room/${encodeURIComponent(this.roomId)}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ peerId: this.peerId, name: this.name, text }),
    });
    if (!res.ok) throw new Error(`chat failed: ${res.status}`);
  }

  async pollChat() {
    if (this._busyChat) return;
    this._busyChat = true;
    try {
      const q = new URLSearchParams({ since: String(this.chatSince) });
      const res = await fetchWithTimeout(`${this.baseUrl}/room/${encodeURIComponent(this.roomId)}/chat?${q.toString()}`);
      if (!res.ok) return;
      const data = await res.json();
      if (typeof data.ts === 'number' && data.ts > 0) this.chatSince = data.ts;
      for (const m of data.messages || []) {
        const id = String(m.id || `${m.peerId}-${m.timestamp}-${m.text}`);
        if (this._seenChatIds.has(id)) continue;
        this._seenChatIds.add(id);
        this.onChatMessage?.({ ...m, id });
      }
    } catch (_) {
    } finally {
      this._busyChat = false;
    }
  }

  async pollSignals() {
    if (this._busyPoll) return;
    this._busyPoll = true;
    try {
      const q = new URLSearchParams({
        roomId: this.roomId,
        peerId: this.peerId,
        since: String(this.since),
      });
      const res = await fetchWithTimeout(`${this.baseUrl}/signal/poll?${q.toString()}`);
      if (!res.ok) return;
      const data = await res.json();
      if (typeof data.ts === 'number' && data.ts > 0) this.since = data.ts;
      for (const sig of data.signals || []) {
        await this.handleSignal(sig);
      }
    } catch (_) {
    } finally {
      this._busyPoll = false;
    }
  }

  setLocalStream(stream) {
    this.localStream = stream;
    if (!stream) return;
    for (const pc of this.pcs.values()) {
      const senders = pc.getSenders?.() || [];
      for (const track of stream.getAudioTracks()) {
        const exists = senders.some((s) => s.track && s.track.id === track.id);
        if (!exists) {
          try { pc.addTrack(track, stream); } catch (_) {}
        }
      }
    }
  }

  startLoops({ onPeers, onRemoteStream, onChatMessage, onMicState, onStatusChange, onConnState } = {}) {
    this.onPeers = onPeers || this.onPeers;
    this.onRemoteStream = onRemoteStream || this.onRemoteStream;
    this.onChatMessage = onChatMessage || this.onChatMessage;
    this.onMicState = onMicState || this.onMicState;
    this.onStatusChange = onStatusChange || this.onStatusChange;
    this.onConnState = onConnState || this.onConnState;

    this.join().catch(() => {});
    this.fetchState().catch(() => {});
    this.pollSignals().catch(() => {});
    this.pollChat().catch(() => {});

    this.heartbeatTimer = setInterval(() => this.join().catch(() => {}), 6000);
    this.stateTimer = setInterval(() => {
      if (this._failCount >= 3) return;
      this.fetchState().catch(() => {});
    }, 2500);
    this.pollTimer = setInterval(() => this.pollSignals().catch(() => {}), 800);
    this.chatTimer = setInterval(() => this.pollChat().catch(() => {}), 1000);
  }

  stopLoops() {
    clearInterval(this.heartbeatTimer);
    clearInterval(this.stateTimer);
    clearInterval(this.pollTimer);
    clearInterval(this.chatTimer);
    for (const pc of this.pcs.values()) {
      try { pc.close(); } catch (_) {}
    }
    this.pcs.clear();
    this.pendingCandidates.clear();
  }

  getOrCreatePC(remotePeerId, RTCPeerConnectionClass) {
    if (this.pcs.has(remotePeerId)) return this.pcs.get(remotePeerId);
    const pc = new RTCPeerConnectionClass({ iceServers: this.iceServers });

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        try { pc.addTrack(track, this.localStream); } catch (_) {}
      }
    }

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        this.sendSignal(remotePeerId, 'ice', e.candidate).catch(() => {});
      }
    };

    const reportState = () => {
      this.onConnState?.(remotePeerId, {
        connectionState: pc.connectionState || 'new',
        iceConnectionState: pc.iceConnectionState || 'new',
      });
    };

    pc.onconnectionstatechange = () => {
      reportState();
      if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        try { pc.close(); } catch (_) {}
        this.pcs.delete(remotePeerId);
      }
    };
    pc.oniceconnectionstatechange = reportState;

    pc.ontrack = (e) => {
      const stream = e.streams?.[0];
      if (stream) {
        stream.getAudioTracks?.().forEach((t) => { t.enabled = true; });
        this.onRemoteStream?.(remotePeerId, stream);
      }
    };

    this.pcs.set(remotePeerId, pc);
    return pc;
  }

  async flushCandidates(remotePeerId, pc, RTCIceCandidateClass) {
    const queue = this.pendingCandidates.get(remotePeerId) || [];
    this.pendingCandidates.delete(remotePeerId);
    for (const cand of queue) {
      try { await pc.addIceCandidate(new RTCIceCandidateClass(cand)); } catch (_) {}
    }
  }

  async callPeer(remotePeerId, localStream, RTCPeerConnectionClass, RTCSessionDescriptionClass) {
    if (localStream) this.setLocalStream(localStream);
    const pc = this.getOrCreatePC(remotePeerId, RTCPeerConnectionClass);
    if (pc.signalingState !== 'stable') return;
    const offer = await pc.createOffer({ offerToReceiveAudio: true });
    await pc.setLocalDescription(new RTCSessionDescriptionClass(offer));
    await this.sendSignal(remotePeerId, 'offer', offer);
  }

  async handleSignal(sig) {
    const { from, type, payload } = sig;
    if (!from || from === this.peerId) return;

    if (type === 'micState') {
      this.onMicState?.(payload?.from || from, Boolean(payload?.micOn));
      return;
    }

    const { RTCPeerConnection, RTCSessionDescription, RTCIceCandidate } = globalThis.__WEBRTC__ || {};
    if (!RTCPeerConnection) return;

    const pc = this.getOrCreatePC(from, RTCPeerConnection);
    const polite = String(this.peerId) > String(from);

    if (type === 'offer') {
      const offerCollision = pc.signalingState !== 'stable';
      if (offerCollision && !polite) return;
      if (offerCollision) {
        try { await pc.setLocalDescription({ type: 'rollback' }); } catch (_) {}
      }

      if (!this.localStream && globalThis.__MEDIA_DEVICES__) {
        try {
          const s = await globalThis.__MEDIA_DEVICES__.getUserMedia({ audio: true, video: false });
          this.setLocalStream(s);
        } catch (_) {}
      }

      await pc.setRemoteDescription(new RTCSessionDescription(payload));
      await this.flushCandidates(from, pc, RTCIceCandidate);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(new RTCSessionDescription(answer));
      await this.sendSignal(from, 'answer', answer);
    } else if (type === 'answer') {
      if (pc.signalingState === 'have-local-offer') {
        await pc.setRemoteDescription(new RTCSessionDescription(payload));
        await this.flushCandidates(from, pc, RTCIceCandidate);
      }
    } else if (type === 'ice' && payload) {
      if (pc.remoteDescription) {
        try { await pc.addIceCandidate(new RTCIceCandidate(payload)); } catch (_) {}
      } else {
        const arr = this.pendingCandidates.get(from) || [];
        arr.push(payload);
        this.pendingCandidates.set(from, arr);
      }
    }
  }
}
