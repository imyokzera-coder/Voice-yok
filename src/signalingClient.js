// signalingClient.js — клиент сигналинга и WebRTC под Railway-узел
const DEFAULT_BASE_URL = 'https://Voice-yok-proxy-production.up.railway.app';

export class SignalingClient {
  constructor({ baseUrl = DEFAULT_BASE_URL, roomId, peerId, name, callsign, iceServers }) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.roomId = roomId;
    this.peerId = peerId;
    this.name = name || peerId;
    this.callsign = callsign || '';
    this.iceServers = iceServers || [
      { urls: 'stun:stun.l.google.com:19302' },
      // Добавь свой TURN (urls, username, credential) для стабильного звонка через NAT/VPN
    ];

    this.since = 0;
    this.heartbeatTimer = null;
    this.pollTimer = null;
    this.stateTimer = null;
    this.pcs = new Map(); // remotePeerId -> RTCPeerConnection
    this.localStream = null;
    this.onPeers = null;
    this.onRemoteStream = null;
  }

  async join() {
    const res = await fetch(`${this.baseUrl}/room/${encodeURIComponent(this.roomId)}/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        peerId: this.peerId,
        name: this.name,
        callsign: this.callsign,
      }),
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
      body: JSON.stringify({
        roomId: this.roomId,
        from: this.peerId,
        to,
        type,
        payload,
      }),
    });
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

  startLoops({ onPeers, onRemoteStream } = {}) {
    this.onPeers = onPeers || this.onPeers;
    this.onRemoteStream = onRemoteStream || this.onRemoteStream;

    this.join().catch(() => {});
    this.fetchState().catch(() => {});
    this.pollSignals().catch(() => {});

    this.heartbeatTimer = setInterval(() => this.join().catch(() => {}), 7000);
    this.stateTimer = setInterval(() => this.fetchState().catch(() => {}), 3000);
    this.pollTimer = setInterval(() => this.pollSignals().catch(() => {}), 1200);
  }

  stopLoops() {
    clearInterval(this.heartbeatTimer);
    clearInterval(this.stateTimer);
    clearInterval(this.pollTimer);
    for (const pc of this.pcs.values()) pc.close();
    this.pcs.clear();
  }

  getOrCreatePC(remotePeerId, RTCPeerConnectionClass) {
    if (this.pcs.has(remotePeerId)) return this.pcs.get(remotePeerId);
    const pc = new RTCPeerConnectionClass({ iceServers: this.iceServers });

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        this.sendSignal(remotePeerId, 'ice', e.candidate).catch(() => {});
      }
    };

    pc.ontrack = (e) => {
      const stream = e.streams?.[0];
      if (stream) this.onRemoteStream?.(remotePeerId, stream);
    };

    this.pcs.set(remotePeerId, pc);
    return pc;
  }

  async callPeer(remotePeerId, localStream, RTCPeerConnectionClass, RTCSessionDescriptionClass) {
    this.localStream = localStream;
    const pc = this.getOrCreatePC(remotePeerId, RTCPeerConnectionClass);
    const offer = await pc.createOffer({ offerToReceiveAudio: true });
    await pc.setLocalDescription(new RTCSessionDescriptionClass(offer));
    await this.sendSignal(remotePeerId, 'offer', offer);
  }

  async handleSignal(sig) {
    const { from, type, payload } = sig;
    if (!from || from === this.peerId) return;

    const { RTCPeerConnection, RTCSessionDescription, RTCIceCandidate } = globalThis.__WEBRTC__ || {};
    if (!RTCPeerConnection) return;

    const pc = this.getOrCreatePC(from, RTCPeerConnection);

    if (type === 'offer') {
      await pc.setRemoteDescription(new RTCSessionDescription(payload));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(new RTCSessionDescription(answer));
      await this.sendSignal(from, 'answer', answer);
    } else if (type === 'answer') {
      await pc.setRemoteDescription(new RTCSessionDescription(payload));
    } else if (type === 'ice' && payload) {
      await pc.addIceCandidate(new RTCIceCandidate(payload)).catch(() => {});
    }
  }
}
