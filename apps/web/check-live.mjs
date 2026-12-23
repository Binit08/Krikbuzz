// Local production server only. Use its normal simulator clock and real delivery timestamps.
import assert from "node:assert/strict";
import { once } from "node:events";
import { WebSocket } from "ws";
import { setTimeout as delay } from "node:timers/promises";
const origin = "http://127.0.0.1:3103";
const { match } = await (await fetch(origin + "/api/matches/demo")).json();
const clients = [];
function connect(since) {
  const socket = new WebSocket(
    origin.replace("http:", "ws:") + "/ws?matchId=demo&since=" + since,
  );
  const state = { socket, seq: since, snapshot: null, timings: new Map() };
  clients.push(state);
  socket.on("message", (raw) => {
    const event = JSON.parse(raw);
    if (event.type === "ball") {
      assert.equal(event.seq, state.seq + 1);
      state.seq = event.seq;
      state.timings.set(event.seq, Date.now() - Date.parse(event.at));
    }
    if (event.type === "score_update") {
      assert.equal(event.match.seq, state.seq);
      state.snapshot = state.seq;
    }
  });
  return state;
}
async function until(condition) {
  const deadline = Date.now() + 25000;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error("Live delivery timeout");
    await delay(25);
  }
}
try {
  const fans = Array.from({ length: 50 }, () => connect(match.seq));
  const extra = connect(match.seq);
  await until(() => clients.every((c) => c.snapshot !== null));
  const start = Math.max(...clients.map((c) => c.seq));
  const closed = once(extra.socket, "close");
  extra.socket.close();
  await closed;
  await until(() => fans.every((c) => c.seq >= start + 3));
  const replay = connect(extra.seq);
  await until(() => replay.snapshot >= start + 3);
  assert.ok(replay.timings.size >= 2);
  await until(
    () =>
      fans.every((c) => c.snapshot >= start + 5) &&
      replay.snapshot >= start + 5,
  );
  const times = fans.flatMap((c) =>
    Array.from({ length: 5 }, (_, i) => c.timings.get(start + i + 1)),
  );
  assert.ok(times.every((ms) => Number.isFinite(ms) && ms >= 0 && ms < 1000));
  console.log(
    "50 clients, 250 ordered deliveries, maximum local delay",
    Math.max(...times),
    "ms. Reconnect replay and subsequent live balls passed.",
  );
} finally {
  for (const c of clients) c.socket.terminate();
}
