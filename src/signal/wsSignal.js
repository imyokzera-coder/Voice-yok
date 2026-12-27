const WS_URL = 'wss://voice-yok.im-yokzera.workers.dev/';

export class WsSignal {
  constructor(roomId, peerId, meta = {}) {
    this.roomId = roomId;
    this.peerId = peerId;
    this.meta = meta;
    this.ws = null;
    this.handlers = {
      signal: [],
      message: [],
      status: [],
      peers: [],
      'peer-join': [],
      'peer-leave': [],
    };
    this.closed = false;
    this.reconnectAttempts = 0;
    this.reconnectTimer = null;
    this.pingTimer = null;
    this.queue = [];
  }

  emit(ev, payload) {
    (this.handlers[ev] || []).forEach((fn) => {
      try { fn(payload); } catch (_) {}
    });
  }

  start() {
    this.closed = false;
    return this._connectOnce(true);
  }

  _connectOnce(isInitial) {
    return new Promise((resolve, reject) => {
      let settled = false;
      this.emit('status', {
        state: isInitial ? 'connecting' : 'reconnecting',
        attempt: this.reconnectAttempts,
      });

      let ws;
      try {
        ws = new WebSocket(WS_URL);
      } catch (e) {
        this.emit('status', { state: 'error', error: e?.message || 'WebSocket init failed' });
        if (isInitial) reject(e);
        this._scheduleReconnect();
        return;
      }

      this.ws = ws;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        this.emit('status', { state: 'timeout', code: 0, reason: '8s timeout' });
        try { ws.close(); } catch (_) {}
        if (isInitial) reject(new Error('timeout'));
        this._scheduleReconnect();
      }, 8000);

      ws.onopen = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.reconnectAttempts = 0;
        this.emit('status', { state: 'connected' });

        this._rawSend({
          action: 'join',
          roomId: this.roomId,
          peerId: this.peerId,
          meta: this.meta,
        });

        while (this.queue.length > 0 && ws.readyState === 1) {
          ws.send(this.queue.shift());
        }

        this._startPing();
        resolve();
      };

      ws.onerror = (e) => {
        this.emit('status', { state: 'error', error: e?.message || 'ws error' });
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          if (isInitial) reject(e instanceof Error ? e : new Error('ws error'));
        }
      };

      ws.onclose = (ev) => {
        clearTimeout(timer);
        this._stopPing();
        this.emit('status', {
          state: 'closed',
          code: ev?.code,
          reason: ev?.reason || '',
          wasClean: !!ev?.wasClean,
        });
        if (!this.closed) {
          this._scheduleReconnect();
        }
      };

      ws.onmessage = (ev) => {
        let m;
        try { m = JSON.parse(ev.data); } catch { return; }

        if (m.action === 'pong') return;

        if (m.action === 'peer-join' && m.peerId) {
          this.emit('peer-join', { peerId: m.peerId, meta: m.meta || null });
          return;
        }
        if (m.action === 'peer-leave' && m.peerId) {
          this.emit('peer-leave', { peerId: m.peerId });
          return;
        }
        if (m.action === 'peers' && Array.isArray(m.peers)) {
          this.emit('peers', m.peers);
          return;
        }
        if (m.action === 'signal' || m.type === 'offer' || m.type === 'answer' || m.candidate) {
          this.emit('signal', m);
        }
        if (m.action === 'message' && m.message) {
          this.emit('message', m.message);
        }
      };
    });
  }

  _rawSend(obj) {
    const str = JSON.stringify(obj);
    if (this.ws && this.ws.readyState === 1) {
      this.ws.send(str);
    } else if (!this.closed) {
      this.queue.push(str);
      if (this.queue.length > 50) this.queue.shift();
    }
  }

  _startPing() {
    this._stopPing();
    this.pingTimer = setInterval(() => {
      if (this.ws && this.ws.readyState === 1) {
        try {
          this.ws.send(JSON.stringify({ action: 'ping', roomId: this.roomId, peerId: this.peerId }));
        } catch (_) {}
      }
    }, 20000);
  }

  _stopPing() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  _scheduleReconnect() {
    if (this.closed || this.reconnectTimer) return;
    const delay = Math.min(15000, 1000 * Math.pow(2, this.reconnectAttempts));
    this.reconnectAttempts += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.closed) this._connectOnce(false).catch(() => {});
    }, delay);
  }

  sendSignal(signal) {
    this._rawSend({ action: 'signal', roomId: this.roomId, signal, from: this.peerId });
  }

  sendMessage(message) {
    this._rawSend({ action: 'message', roomId: this.roomId, message, from: this.peerId });
  }

  on(ev, fn) {
    if (!this.handlers[ev]) this.handlers[ev] = [];
    this.handlers[ev].push(fn);
    return () => {
      this.handlers[ev] = this.handlers[ev].filter((x) => x !== fn);
    };
  }

  close() {
    this.closed = true;
    this._stopPing();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    try {
      if (this.ws && this.ws.readyState === 1) {
        this.ws.send(JSON.stringify({ action: 'leave', roomId: this.roomId, peerId: this.peerId }));
      }
    } catch (_) {}
    try { this.ws && this.ws.close(); } catch (_) {}
    this.ws = null;
  }
}
