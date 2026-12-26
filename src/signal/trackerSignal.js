// src/signal/trackerSignal.js
// Замена Firebase signaling на публичные WebTorrent-трекеры (WebSocket)

const TRACKERS = [
  'wss://tracker.openwebtorrent.com',
  'wss://tracker.btorrent.xyz',
  'wss://tracker.fastcast.nz',
  'wss://tracker.webtorrent.dev',
];

// Простейший WebSocket-клиент для announce
class TrackerClient {
  constructor(trackerUrl, infoHash, peerId) {
    this.url = trackerUrl;
    this.infoHash = infoHash;
    this.peerId = peerId;
    this.ws = null;
    this.handlers = { offer: [], answer: [], ice: [], peer: [] };
  }

  connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.url);
      this.ws.onopen = () => {
        // announce
        this.ws.send(JSON.stringify({
          action: 'announce',
          info_hash: this.infoHash,
          peer_id: this.peerId,
          numwant: 10,
          compact: 1,
        }));
        resolve();
      };
      this.ws.onerror = (e) => reject(e);
      this.ws.onmessage = (ev) => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch { return; }
        if (msg.action === 'announce') {
          (msg.peers || []).forEach(p => this.handlers.peer.forEach(fn => fn(p)));
        }
        if (msg.offer) this.handlers.offer.forEach(fn => fn(msg.offer));
        if (msg.answer) this.handlers.answer.forEach(fn => fn(msg.answer));
        if (msg.ice) this.handlers.ice.forEach(fn => fn(msg.ice));
      };
    });
  }

  sendOffer(offer, to) {
    this.ws.send(JSON.stringify({ action: 'offer', offer, to, info_hash: this.infoHash, peer_id: this.peerId }));
  }

  sendAnswer(answer, to) {
    this.ws.send(JSON.stringify({ action: 'answer', answer, to, info_hash: this.infoHash, peer_id: this.peerId }));
  }

  sendIce(ice, to) {
    this.ws.send(JSON.stringify({ action: 'ice', ice, to, info_hash: this.infoHash, peer_id: this.peerId }));
  }

  on(event, fn) { this.handlers[event].push(fn); }
  close() { if (this.ws) this.ws.close(); }
}

// Главный класс signaling
export class TrackerSignal {
  constructor() {
    this.clients = [];
    this.roomId = null;
    this.peerId = this._genPeerId();
    this.handlers = { peer: [], offer: [], answer: [], ice: [] };
  }

  _genPeerId() {
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }

  async createRoom(roomId) {
    this.roomId = roomId;
    // Пробуем все трекеры, пока не подключимся
    for (const url of TRACKERS) {
      try {
        const c = new TrackerClient(url, roomId, this.peerId);
        await c.connect();
        c.on('peer', (p) => this.handlers.peer.forEach(fn => fn(p)));
        c.on('offer', (o) => this.handlers.offer.forEach(fn => fn(o)));
        c.on('answer', (a) => this.handlers.answer.forEach(fn => fn(a)));
        c.on('ice', (i) => this.handlers.ice.forEach(fn => fn(i)));
        this.clients.push(c);
        console.log('[Tracker] connected to', url);
        return c;
      } catch (e) {
        console.warn('[Tracker] failed', url, e);
      }
    }
    throw new Error('Все трекеры недоступны');
  }

  async joinRoom(roomId) {
    return this.createRoom(roomId);
  }

  sendOffer(offer, to) { this.clients.forEach(c => c.sendOffer(offer, to)); }
  sendAnswer(answer, to) { this.clients.forEach(c => c.sendAnswer(answer, to)); }
  sendIce(ice, to) { this.clients.forEach(c => c.sendIce(ice, to)); }

  on(event, fn) { this.handlers[event].push(fn); }
  close() { this.clients.forEach(c => c.close()); this.clients = []; }
}
