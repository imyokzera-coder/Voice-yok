const DEFAULT_BASE_URL = 'https://Voice-yok-proxy-production.up.railway.app';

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
    this.pcs = new Map();
    this.pendingCandidates = new Map();
    this.localStream = null;
    this.onPeers = null;
    this.onRemoteStream = null;
    this.onChatMessage = null;
    this.onMicState = null;
    this._seenChatIds = new Set();
  }

  async join() {
    const res = await fetch(`${this.baseUrl}/room/${encodeURIComponent(this.roomId)}/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ peerId: this.peerId, name: this.name, callsign: this.callsign }),
    });
    if (!res.ok) throw new Error(`join failed: ${res.status}`);
    const data = await res.json();
    this.onPeers?.(data.peers || []);
    return data.peers || [];
  }

  async fetchState() {
    const res = await fetch(`${this.baseUrl}/room/${encodeURIComponent(this.roomId)}/state`);
    if (!res.ok) return;
    const data = await res.json();
    this.onPeers?.(data.peers || []);
  }

  async sendSignal(to, type, payload) {
    await fetch(`${this.baseUrl}/signal/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId: this.roomId, from: this.peerId, to, type, payload }),
    });
  }

  async sendChatMessage(text) {
    const res = await fetch(`${this.baseUrl}/room/${encodeURIComponent(this.roomId)}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ peerId: this.peerId, name: this.name, text }),
    });
    if (!res.ok) throw new Error(`chat failed: ${res.status}`);
  }

  async pollChat() {
    const q = new URLSearchParams({ since: String(this.chatSince) });
    const res = await fetch(`${this.baseUrl}/room/${encodeURIComponent(this.roomId)}/chat?${q.toString()}`);
    if (!res.ok) return;
    const data = await res.json();
    if (typeof data.ts === 'number' && data.ts > 0) this.chatSince = data.ts;
    for (const m of data.messages || []) {
      const id = String(m.id || `${m.peerId}-${m.timestamp}-${m.text}`);
      if (this._seenChatIds.has(id)) continue;
      this._seenChatIds.add(id);
      this.onChatMessage?.({ ...m, id });
    }
  }

  async pollSignals() {
    const q = new URLSearchParams({
      roomId: this.roomId,
      peerId: this.peerId,
      since: String(this.since),
    });
    const res = await fetch(`${this.baseUrl}/signal/poll?${q.toString()}`);
    if (!res.ok) return;
    const data = await res.json();
    if (typeof data.ts === 'number' && data.ts > 0) this.since = data.ts;
    for (const sig of data.signals || []) {
      await this.handleSignal(sig);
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

  startLoops({ onPeers, onRemoteStream, onChatMessage, onMicState } = {}) {
    this.onPeers = onPeers || this.onPeers;
    this.onRemoteStream = onRemoteStream || this.onRemoteStream;
    this.onChatMessage = onChatMessage || this.onChatMessage;
    this.onMicState = onMicState || this.onMicState;

    this.join().catch(() => {});
    this.fetchState().catch(() => {});
    this.pollSignals().catch(() => {});
    this.pollChat().catch(() => {});

    this.heartbeatTimer = setInterval(() => this.join().catch(() => {}), 6000);
    this.stateTimer = setInterval(() => this.fetchState().catch(() => {}), 2500);
    this.pollTimer = setInterval(() => this.pollSignals().catch(() => {}), 900);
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
      this.onMicState?.(payload?.from || from, payload?.micOn);
      return;
    }

    const { RTCPeerConnection, RTCSessionDescription, RTCIceCandidate } = globalThis.__WEBRTC__ || {};
    if (!RTCPeerConnection) return;

    const pc = this.getOrCreatePC(from, RTCPeerConnection);

    if (type === 'offer') {
      if (pc.signalingState !== 'stable') return;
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
