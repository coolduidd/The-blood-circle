export class Matchmaker {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }

  async fetch(request) {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("The Blood Circle matchmaker is running.", {
        headers: { "content-type": "text/plain; charset=utf-8" }
      });
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    const sockets = this.state.getWebSockets();
    const rooms = new Map();

    for (const socket of sockets) {
      const data = socket.deserializeAttachment() || {};
      if (!data.room) continue;
      rooms.set(data.room, (rooms.get(data.room) || 0) + 1);
    }

    // Prefer the most populated lobby that still has room. Four players
    // keeps the existing four personal plot arenas one-to-one.
    let room = [...rooms.entries()]
      .filter(([, count]) => count < 4)
      .sort((a, b) => b[1] - a[1])[0]?.[0];

    if (!room) room = "BC-" + crypto.randomUUID().slice(0, 6).toUpperCase();

    const usedPlots = new Set();
    for (const socket of sockets) {
      const data = socket.deserializeAttachment() || {};
      if (data.room === room) usedPlots.add(data.plot);
    }
    let plot = 0;
    while (usedPlots.has(plot)) plot++;

    const playerId = crypto.randomUUID();
    server.serializeAttachment({ room, plot, playerId });
    this.state.acceptWebSocket(server);

    const roster = this.state.getWebSockets()
      .map(ws => ws.deserializeAttachment() || {})
      .filter(p => p.room === room && p.playerId !== playerId)
      .map(p => ({ id: p.playerId, plot: p.plot }));

    server.send(JSON.stringify({
      type: "welcome", room, plot, playerId, roster,
      count: roster.length + 1, capacity: 4
    }));

    this.broadcast(room, {
      type: "playerJoined", from: playerId, plot
    }, server);

    return new Response(null, { status: 101, webSocket: client });
  }

  broadcast(room, message, except) {
    const payload = JSON.stringify(message);
    for (const socket of this.state.getWebSockets()) {
      if (socket === except) continue;
      const data = socket.deserializeAttachment() || {};
      if (data.room === room) {
        try { socket.send(payload); } catch {}
      }
    }
  }

  webSocketMessage(socket, message) {
    const data = socket.deserializeAttachment() || {};
    if (!data.room) return;
    let parsed;
    try { parsed = JSON.parse(message); } catch { return; }
    if (!parsed || typeof parsed !== "object") return;
    // Only relay small, known gameplay messages; never trust a client-supplied
    // room or sender identity.
    const allowed = new Set(["pos", "boss", "bossHit", "plot"]);
    if (!allowed.has(parsed.type)) return;
    const safe = { ...parsed, from: data.playerId, plot: data.plot };
    if (safe.type === "pos") {
      safe.x = Math.max(-30, Math.min(30, Number(safe.x) || 0));
      safe.y = Math.max(-2, Math.min(5, Number(safe.y) || 0));
      safe.z = Math.max(-30, Math.min(30, Number(safe.z) || 0));
      safe.yaw = Number(safe.yaw) || 0;
      for (const key of ["hx","hy","hz","lx","ly","lz","rx","ry","rz"]) {
        const value = Number(safe[key]);
        safe[key] = Number.isFinite(value) ? Math.max(-30, Math.min(30, value)) : 0;
      }
      for (const key of ["lrx","lry","lrz","rrx","rry","rrz"]) {
        const value = Number(safe[key]);
        safe[key] = Number.isFinite(value) ? Math.max(-Math.PI, Math.min(Math.PI, value)) : 0;
      }
      for (const key of ["hyaw","hpitch"]) {
        const value = Number(safe[key]);
        safe[key] = Number.isFinite(value) ? Math.max(-Math.PI, Math.min(Math.PI, value)) : 0;
      }
      safe.lv = safe.lv === 1 ? 1 : 0;
      safe.rv = safe.rv === 1 ? 1 : 0;
    }
    if (safe.type === "bossHit") safe.damage = Math.max(0, Math.min(90, Number(safe.damage) || 0));
    this.broadcast(data.room, safe, socket);
  }

  webSocketClose(socket) {
    const data = socket.deserializeAttachment() || {};
    if (data.room) this.broadcast(data.room, { type: "playerLeft", from: data.playerId });
  }

  webSocketError(socket) {
    this.webSocketClose(socket);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/match") {
      return new Response("The Blood Circle matchmaker is online.", {
        headers: { "content-type": "text/plain; charset=utf-8" }
      });
    }
    const id = env.MATCHMAKER.idFromName("public-lobbies");
    return env.MATCHMAKER.get(id).fetch(request);
  }
};
