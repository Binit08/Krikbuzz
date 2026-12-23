import { allowedOrigin } from "./http.mjs";
import { WebSocketServer, WebSocket } from "ws";
import { current, cursor, getBalls, getMatch } from "./matches.mjs";

export function realtime(server, pool, fallbackUpgrade) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 2048 });
  const clients = new Set();
  const metrics = {
    replays: 0,
    deliveries: 0,
    maxLatencyMs: 0,
    lastLatencyMs: null,
  };
  let pulling = false;
  let queued = false;
  let listener;
  let closed = false;

  function publish(body) {
    const data = JSON.stringify(body);
    for (const client of clients) {
      if (client.ready && client.socket.readyState === WebSocket.OPEN)
        client.socket.send(data);
    }
  }

  function pump() {
    if (pulling) {
      queued = true;
      return;
    }
    if (clients.size === 0) return;
    pulling = true;
    void (async () => {
      try {
        do {
          queued = false;
          const batch = [...clients].filter(
            ({ socket }) => socket.readyState === WebSocket.OPEN,
          );
          if (!batch.length) return;
          const row = await getMatch(pool);
          // Validate new cursors against the same read for the entire connecting batch.
          for (const client of batch) {
            if (client.seq > row.seq)
              client.socket.close(1008, "Cursor ahead of match");
            else if (
              !client.ready &&
              !client.replaying &&
              client.seq > 0 &&
              client.seq < row.seq
            ) {
              client.replaying = true;
              metrics.replays++;
            }
          }
          // A large historical replay must not hold current viewers behind it.
          const live = batch.filter((client) => client.seq >= row.seq - 250);
          const replay = batch.filter((client) => client.seq < row.seq - 250);
          // Encode each snapshot once per pump, including when a replay catches up.
          let snapshot;
          for (const group of [live, replay]) {
            if (!group.length) continue;
            const oldest = group.reduce(
              (min, client) => Math.min(min, client.seq),
              row.seq,
            );
            const balls =
              oldest < row.seq
                ? await getBalls(pool, "demo", oldest, 250, row.seq)
                : [];
            // One timestamp per batch, immediately before encoding and queuing.
            // Keep it off the durable ball and measure fan-out separately.
            const dispatchAtMs = Date.now();
            const dispatchStart = performance.now();
            let liveRecipients = 0;
            const frames = balls.map((ball) => ({
              seq: ball.seq,
              at: Date.parse(ball.at),
              data: JSON.stringify({ ...ball, dispatchAtMs }),
            }));
            for (const client of group) {
              if (client.socket.readyState !== WebSocket.OPEN) continue;
              for (const ball of frames) {
                if (ball.seq <= client.seq) continue;
                if (client.socket.bufferedAmount > 1_000_000) {
                  client.socket.close(1013);
                  break;
                }
                if (ball.seq !== client.seq + 1) {
                  client.socket.close(1011, "Replay gap");
                  break;
                }
                client.socket.send(ball.data);
                client.seq = ball.seq;
                metrics.deliveries++;
                if (client.ready) {
                  if (ball.seq === row.seq) liveRecipients++;
                  metrics.lastLatencyMs = Math.max(0, Date.now() - ball.at);
                  metrics.maxLatencyMs = Math.max(
                    metrics.maxLatencyMs,
                    metrics.lastLatencyMs,
                  );
                }
              }
            }
            if (liveRecipients)
              console.log(
                JSON.stringify({
                  event: "ball_broadcast",
                  seq: row.seq,
                  dispatchAtMs,
                  liveRecipients,
                  queueMs: performance.now() - dispatchStart,
                }),
              );
            // Queue every small delivery before the larger scorecards. Give
            // live sockets time to flush, preserving per-viewer frame order.
            if (group === live && frames.length && group.length > 1)
              await new Promise((resolve) => setTimeout(resolve, 25));
            for (const client of group) {
              if (client.socket.readyState !== WebSocket.OPEN) continue;
              if (
                client.seq === row.seq &&
                (!client.ready || client.snapshotSeq !== row.seq)
              ) {
                snapshot ??= JSON.stringify({
                  type: "score_update",
                  match: current(row),
                });
                client.socket.send(snapshot);
                client.snapshotSeq = row.seq;
                client.ready = true;
              } else if (
                client.seq < row.seq &&
                client.socket.readyState === WebSocket.OPEN
              )
                queued = true;
            }
          }
        } while (queued);
      } catch (error) {
        console.error("Could not read realtime deliveries", error.message);
      } finally {
        pulling = false;
      }
    })();
  }

  async function listen() {
    if (listener || closed) return;
    listener = true;
    let db;
    try {
      db = await pool.connect();
      db.once("error", () => {
        if (listener === db) {
          db.release(true);
          listener = null;
        }
      });
      await db.query(
        "LISTEN krikbuzz_balls; LISTEN krikbuzz_chat; LISTEN krikbuzz_commentary",
      );
      if (closed) {
        db.release(true);
        return;
      }
      listener = db;
      db.on("notification", ({ channel, payload }) => {
        if (channel === "krikbuzz_chat") publish({ type: "chat_message" });
        else if (channel === "krikbuzz_commentary") {
          if (!clients.size) return;
          const seq = Number(payload);
          void getBalls(pool, "demo", seq - 1, 1, seq)
            .then(([ball]) => {
              if (ball) publish({ type: "commentary", ball });
            })
            .catch(() => {});
        } else pump();
      });
    } catch {
      db?.release(true);
      listener = null;
    }
  }

  server.on("upgrade", (request, socket, head) => {
    let url;
    try {
      url = new URL(request.url, "http://localhost");
    } catch {
      socket.destroy();
      return;
    }
    if (url.pathname !== "/ws") {
      fallbackUpgrade(request, socket, head);
      return;
    }
    if (!allowedOrigin(request.headers)) {
      socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      return;
    }
    let since;
    try {
      if (url.searchParams.get("matchId") !== "demo") throw new Error();
      since = cursor(url.searchParams.get("since"));
    } catch {
      socket.end("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
      return;
    }
    sockets.handleUpgrade(request, socket, head, (ws) => {
      ws.on("error", () => ws.terminate());
      const client = { socket: ws, seq: since, ready: false, alive: true };
      clients.add(client);
      ws.on("pong", () => {
        client.alive = true;
      });
      ws.once("close", () => clients.delete(client));
      pump();
    });
  });
  void listen();
  const poll = setInterval(() => {
    pump();
    void listen();
  }, 500);
  const heartbeat = setInterval(() => {
    for (const client of clients) {
      if (!client.alive) client.socket.terminate();
      else {
        client.alive = false;
        client.socket.ping();
      }
    }
  }, 15000);
  poll.unref();
  heartbeat.unref();
  async function close() {
    closed = true;
    clearInterval(poll);
    clearInterval(heartbeat);
    for (const client of clients) client.socket.terminate();
    if (listener && listener !== true) listener.release(true);
  }
  return { pump, publish, metrics, clients, close };
}
