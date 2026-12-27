import assert from "node:assert/strict";
import {
  match,
  nextState,
  simulatedDelivery,
  snapshot,
} from "./server/cricket.mjs";

// Start with a full window, then advance while the first history request is open.
export async function checkHistory(browser, origin) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    serviceWorkers: "block",
  });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const balls = [];
  let state = match();
  const at = new Date().toISOString();
  function advance() {
    const seq = balls.length + 1;
    const next = nextState(state, simulatedDelivery(seq), seq, at);
    state = next.state;
    balls.push(next.ball);
    return next.ball;
  }
  while (balls.length < 133) advance();
  let socket;
  function score() {
    socket.send(
      JSON.stringify({
        type: "score_update",
        match: snapshot(state, balls.length, at),
      }),
    );
  }
  await page.routeWebSocket("**/ws?*", (ws) => {
    socket = ws;
    score();
  });
  await page.route("**/demo/commentary", (route) =>
    route.fulfill({ json: { balls: balls.slice(-60) } }),
  );
  await page.route("**/demo/balls/1", (route) =>
    route.fulfill({ json: { ball: balls[0] } }),
  );
  const cursors = [];
  await page.route("**/demo/balls?*", async (route) => {
    const before = Number(
      new URL(route.request().url()).searchParams.get("before"),
    );
    cursors.push(before);
    if (cursors.length === 1) {
      score();
      await page.locator("#ball-134").waitFor();
      socket.send(JSON.stringify(advance()));
      score();
      await page.locator("#ball-135").waitFor();
    }
    await route.fulfill({
      json: { balls: balls.slice(Math.max(0, before - 26), before - 1) },
    });
  });
  const feed = page.locator(".liveFeed");
  const scrollBack = () =>
    feed.evaluate((el) => (el.scrollTop = el.scrollHeight));
  try {
    await page.goto(origin);
    await page.waitForFunction(
      () => document.querySelector("header .status")?.textContent === "Live",
    );
    // The socket can deliver a ball before the accompanying score snapshot.
    socket.send(JSON.stringify(advance()));
    await scrollBack();
    await page.locator("#ball-49").waitFor();
    for (let i = 0; i < 2; i++) socket.send(JSON.stringify(advance()));
    score();
    await page.locator("#ball-137").waitFor();
    const ids = await feed
      .locator(".delivery")
      .evaluateAll((rows) => rows.map((row) => row.id));
    assert.deepEqual(
      ids,
      Array.from({ length: 89 }, (_, i) => "ball-" + (137 - i)),
    );
    await page.evaluate(() => {
      location.hash = "ball-1";
    });
    await page.locator("#ball-1[aria-current=true]").waitFor();
    await page.waitForFunction(() => {
      const row = document.getElementById("ball-1").getBoundingClientRect();
      return (
        row.top >= document.querySelector("header").offsetHeight &&
        row.bottom <= innerHeight
      );
    });
    await scrollBack();
    await page.locator("#ball-24").waitFor();
    assert.deepEqual(cursors.slice(0, 2), [74, 49]);
    await page.getByRole("button", { name: "Go live" }).click();
    await page.waitForURL("**/#live");
    await page.waitForFunction(
      () => document.querySelector(".liveFeed").scrollTop === 0,
    );
    assert.equal(await feed.locator(".delivery").count(), 60);
    assert.equal(await page.locator("#ball-1").count(), 0);
    await page.evaluate(() => {
      location.hash = "me";
    });
    await page.locator('[data-view="me"]').waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}
