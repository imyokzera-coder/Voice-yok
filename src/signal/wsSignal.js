const WS_URL = 'wss://voice-yok.im-yokzera.workers.dev/';

export class WsSignal {
  constructor(roomId, peerId) {
    this.roomId = roomId;
    this.peerId = peerId;
    this.ws = null;
    this.handlers = { signal: [], message: [] };
    this.closed = false;
  }

  start() {
    return new Promise((resolve, reject) => {
      try {
        this.ws = new WebSocket(WS_URL);
      } catch (e) { reject(e); return; }

      const timer = setTimeout(() => reject(new Error('timeout')), 8000);

      this.ws.onopen = () => {
        clearTimeout(timer);
        this.ws.send(JSON.stringify({ action: 'join', roomId: this.roomId, peerId: this.peerId }));
        resolve();
      };
      this.ws.onerror = (e) => { clearTimeout(timer); reject(e); };
      this.ws.onclose = () => { this.closed = true; };
      this.ws.onmessage = (ev) => {
        let m; try { m = JSON.parse(ev.data); } catch { return; }
        if (m.action === 'signal' || m.type) this.handlers.signal.forEach(fn => fn(m));
        if (m.action === 'message') this.handlers.message.forEach(fn => fn(m.message));
      };
    });
  }

  sendSignal(signal) {
    if (this.ws && this.ws.readyState === 1) {
      this.ws.send(JSON.stringify({ action: 'signal', signal, from: this.peerId }));
    }
  }

  sendMessage(message) {
    if (this.ws && this.ws.readyState === 1) {
      this.ws.send(JSON.stringify({ action: 'message', message, from: this.peerId }));
    }
  }

  on(ev, fn) { this.handlers[ev].push(fn); }
  close() { try { this.ws && this.ws.close(); } catch {} }
}
