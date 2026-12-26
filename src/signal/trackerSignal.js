// src/signal/trackerSignal.js
const TRACKERS = [
  'wss://tracker.openwebtorrent.com',
  'wss://tracker.btorrent.xyz',
  'wss://tracker.fastcast.nz',
  'wss://tracker.webtorrent.dev',
];

class TrackerConnection {
  constructor(url, roomId, peerId) {
    this.url = url;
    this.roomId = roomId;
    this.peerId = peerId;
    this.ws = null;
    this.handlers = { signal: [], peers: [], message: [] };
  }

  connect() {
    return new Promise((resolve, reject) => {
      try {
        this.ws = new WebSocket(this.url);
      } catch (e) { reject(e); return; }
      const timer = setTimeout(() => reject(new Error('timeout')), 6000);

      this.ws.onopen = () => {
        clearTimeout(timer);
        this.ws.send(JSON.stringify({
          action: 'announce',
          info_hash: this.roomId,
          peer_id: this.peerId,
          numwant: 20,
          compact: 0,
        }));
        resolve();
      };
      this.ws.onerror = (e) => { clearTimeout(timer); reject(e); };
      this.ws.onmessage = (ev) => {
        let m; try { m = JSON.parse(ev.data); } catch { return; }
        if (m.action === 'announce' && Array.isArray(m.peers)) {
          this.handlers.peers.forEach(fn => fn(m.peers));
        }
        if (m.action === 'signal') {
          this.handlers.signal.forEach(fn => fn(m.signal));
        }
        if (m.action === 'message') {
          this.handlers.message.forEach(fn => fn(m.message));
        }
      };
    });
  }

  send(obj) {
    if (this.ws && this.ws.readyState === 1) {
      this.ws.send(JSON.stringify(obj));
    }
  }

  on(event, fn) { this.handlers[event].push(fn); }
  close() { try { this.ws && this.ws.close(); } catch {} }
}

export class TrackerSignal {
  constructor(roomId, peerId) {
    this.roomId = roomId;
    this.peerId = peerId;
    this.conns = [];
    this.handlers = { signal: [], peers: [], message: [] };
  }

  async start() {
    for (const url of TRACKERS) {
      try {
        const c = new TrackerConnection(url, this.roomId, this.peerId);
        await c.connect();
        c.on('signal', (s) => this.handlers.signal.forEach(fn => fn(s)));
        c.on('peers', (p) => this.handlers.peers.forEach(fn => fn(p)));
        c.on('message', (m) => this.handlers.message.forEach(fn => fn(m)));
        this.conns.push(c);
        console.log('[Tracker] connected:', url);
        return c;
      } catch (e) {
        console.warn('[Tracker] fail:', url, e?.message);
      }
    }
    throw new Error('Все трекеры недоступны');
  }

  sendSignal(signal) {
    this.conns.forEach(c => c.send({
      action: 'signal',
      info_hash: this.roomId,
      peer_id: this.peerId,
      signal,
    }));
  }

  sendMessage(message) {
    this.conns.forEach(c => c.send({
      action: 'message',
      info_hash: this.roomId,
      peer_id: this.peerId,
      message,
    }));
  }

  on(event, fn) { this.handlers[event].push(fn); }
  close() { this.conns.forEach(c => c.close()); this.conns = []; }
}
