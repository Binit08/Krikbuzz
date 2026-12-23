// Compare server delivery timestamps with the test host clock. Keep both synchronized.
import assert from "node:assert/strict";
import { once } from "node:events";
import { WebSocket } from "ws";
import { setTimeout as delay } from "node:timers/promises";
const { origin } = new URL(process.env.TEST_ORIGIN || "http://127.0.0.1:3103");
async function read(path) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(origin + path, {
        signal: AbortSignal.timeout(5000),
      });
      assert.ok(response.ok);
      return await response.json();
    } catch (error) {
      if (attempt >= 3 || error instanceof assert.AssertionError) throw error;
      console.warn("Retrying HTTP setup", path, error.message);
    }
  }
}
assert.deepEqual(await read("/api/health"), {
  status: "ok",
});
const { match } = await read("/api/matches/demo");
const clients = [];
const count = Number(process.env.TEST_BALL_COUNT ?? 5);
assert.ok(Number.isInteger(count) && count >= 1 && count <= 100);
function connect(since) {
  const socket = new WebSocket(
    origin.replace(/^http/, "ws") + "/ws?matchId=demo&since=" + since,
    {
      family: Number(process.env.TEST_IP_FAMILY || 0),
      finishRequest(req) {
        req.on("socket", (socket) => {
          socket.once("lookup", () => (state.stage = "TCP"));
          socket.once("connect", () => (state.stage = "TLS"));
          socket.once("secureConnect", () => (state.stage = "upgrade"));
        });
        req.end();
      },
    },
  );
  const state = {
    stage: "DNS",
    socket,
    seq: since,
    snapshot: null,
    timings: new Map(),
    dispatch: new Map(),
  };
  socket.on("open", () => (state.stage = "snapshot"));
  clients.push(state);
  socket.on("error", (error) =>
    console.error("WebSocket error", error.message),
  );
  socket.on("close", (code, reason) => {
    state.closeCode = code;
    if (state.snapshot === null)
      console.error("Closed before snapshot", code, reason.toString());
  });
  socket.on("message", (raw) => {
    const event = JSON.parse(raw);
    if (event.type === "ball") {
      assert.equal(event.seq, state.seq + 1);
      state.seq = event.seq;
      const receivedAt = Date.now();
      state.timings.set(event.seq, receivedAt - Date.parse(event.at));
      if (Number.isSafeInteger(event.dispatchAtMs))
        state.dispatch.set(event.seq, {
          serverMs: event.dispatchAtMs - Date.parse(event.at),
          afterMs: receivedAt - event.dispatchAtMs,
        });
    }
    if (event.type === "score_update") {
      assert.equal(event.match.seq, state.seq);
      state.snapshot = state.seq;
    }
  });
  return state;
}
async function until(condition, timeout = 25000) {
  const deadline = Date.now() + timeout;
  while (!condition()) {
    if (Date.now() > deadline) {
      console.error(
        "Closed sockets",
        clients.filter((c) => c.closeCode).map((c) => [c.closeCode, c.seq]),
        "Waiting on",
        clients
          .filter((c) => c.snapshot === null && !c.closeCode)
          .map((c) => c.stage),
      );
      throw new Error(
        "Live delivery timeout. Snapshots received by " +
          clients.filter((c) => c.snapshot !== null).length +
          "/" +
          clients.length +
          " clients, open sockets " +
          clients.filter((c) => c.socket.readyState === WebSocket.OPEN).length,
      );
    }
    await delay(25);
  }
}
async function establish(fans, since) {
  if (process.env.TEST_RETRY_HANDSHAKE === "1") {
    // Only retry sockets that have never opened. Once connected, every
    // sequence and timestamp is checked without replacement or retry.
    const deadlines = fans.map(() => Date.now() + 4000);
    const attempts = fans.map(() => 0);
    await until(() => {
      for (const [index, fan] of fans.entries()) {
        if (
          fan.socket.readyState !== WebSocket.CONNECTING ||
          Date.now() < deadlines[index] ||
          attempts[index] >= 3
        )
          continue;
        console.log("Retrying unopened viewer", index, "at", fan.stage);
        fan.socket.terminate();
        const wait = 500 * 2 ** attempts[index]++ + Math.random() * 500;
        setTimeout(() => {
          fans[index] = connect(since);
          deadlines[index] = Date.now() + 4000;
        }, wait).unref();
      }
      return fans.every((c) => c.snapshot !== null);
    });
    console.log(
      "Handshake retries",
      attempts.reduce((n, v) => n + v, 0),
    );
  } else await until(() => fans.every((c) => c.snapshot !== null));
}
try {
  const fans = [];
  for (let i = 0; i < 50; i++) {
    fans.push(connect(match.seq));
    if (process.env.TEST_CONNECT_INTERVAL_MS)
      await delay(Number(process.env.TEST_CONNECT_INTERVAL_MS));
  }
  await establish(fans, match.seq);
  const start = Math.max(...clients.map((c) => c.seq));
  console.log("All viewers connected at", start);
  await until(
    () => fans.every((c) => c.snapshot >= start + count),
    Math.max(25000, count * 3000 + 10000),
  );
  const times = fans.flatMap((c) =>
    Array.from({ length: count }, (_, i) => c.timings.get(start + i + 1)),
  );
  console.log(
    "Ordered receives",
    times.filter(Number.isFinite).length,
    "receives >= 1s",
    times.filter((ms) => ms >= 1000).length,
  );
  for (let seq = start + 1; seq <= start + count; seq++) {
    const sample = fans.map((c) => c.timings.get(seq));
    const split = fans.map((c) => c.dispatch.get(seq));
    if (split.every(Boolean))
      console.log(
        "Seq",
        seq,
        "max to dispatch ms",
        Math.max(...split.map((t) => t.serverMs)),
        "max dispatch to receive ms",
        Math.max(...split.map((t) => t.afterMs)),
      );
    console.log(
      "Ball",
      seq,
      "min/max ms",
      Math.min(...sample),
      Math.max(...sample),
      "late",
      sample.filter((ms) => ms >= 1000).length,
    );
  }
  times.sort((a, b) => a - b);
  console.log(
    origin,
    "minimum",
    times[0],
    "ms, p95",
    times[Math.ceil(times.length * 0.95) - 1],
    "ms, maximum",
    times.at(-1),
    "ms",
  );
  // Keep the peak at exactly 50 connections, including the reconnect.
  const extra = fans.pop();
  const closed = once(extra.socket, "close");
  extra.socket.close();
  await closed;
  const missedThrough = extra.seq + 3;
  await until(() => fans.every((c) => c.seq >= missedThrough));
  const returning = [connect(extra.seq)];
  await establish(returning, extra.seq);
  const [replay] = returning;
  await until(() => replay.snapshot >= missedThrough);
  assert.ok(replay.timings.size >= 3);
  const caughtUp = replay.snapshot;
  await until(() => replay.snapshot > caughtUp);
  console.log("Reconnect replay and subsequent live delivery passed.");
  assert.ok(times.every((ms) => Number.isFinite(ms) && ms >= 0 && ms < 1000));
  console.log(
    "50 clients,",
    times.length,
    "ordered deliveries, maximum observed delay",
    Math.max(...times),
    "ms.",
  );
} finally {
  for (const c of clients) c.socket.terminate();
}
