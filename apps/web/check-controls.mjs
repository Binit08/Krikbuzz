import assert from "node:assert/strict";

function sampleWav() {
  const size = 24000 * 2 * 3;
  const wav = Buffer.alloc(size + 44);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(size + 36, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(24000, 24);
  wav.writeUInt32LE(48000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(size, 40);
  return wav;
}

export async function checkControls(page, go, origin) {
  const button = (name) => page.getByRole("button", { name, exact: true });
  const wait = (label) => page.getByText(label, { exact: true }).waitFor();
  const expectPressed = async (name, value) =>
    page.getByRole("button", { name, exact: true, pressed: value }).waitFor();

  await page.setViewportSize({ width: 390, height: 844 });
  await go("live", ".score");
  await button("Match list").click();
  await page.locator(".hero").waitFor();
  await button("Watch live").click();
  await page.locator(".score").waitFor();
  await page.setViewportSize({ width: 1440, height: 900 });
  await button("Search commentary").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Search feed").fill(" to ");
  assert.ok((await dialog.locator("p").count()) > 0);
  const matchingDelivery = dialog.locator('a[href^="#ball-"]').first();
  const deliveryHash = await matchingDelivery.getAttribute("href");
  await dialog.getByLabel("Search feed").fill("no delivery matches this");
  assert.equal(await dialog.locator("p").count(), 0);
  await dialog.getByLabel("Search feed").fill(" to ");
  await matchingDelivery.click();
  await page.waitForURL("**/" + deliveryHash);
  await page.locator(deliveryHash).waitFor();
  assert.equal(await dialog.isVisible(), false);
  await button("Go live").click();
  await button("Krikbuzz").click();
  await page.locator(".hero").waitFor();
  await page
    .locator("header nav")
    .getByRole("button", { name: "Live" })
    .click();
  for (const [index, hash] of [
    "live",
    "scorecard",
    "stats",
    "fans",
  ].entries()) {
    await page.locator(".tabs button").nth(index).click();
    await page.waitForURL("**/#" + hash);
  }
  await go("scorecard", ".tables");
  for (const tab of await page.locator(".innings button").all()) {
    await tab.click();
    assert.equal(await tab.getAttribute("aria-pressed"), "true");
  }
  await page.setViewportSize({ width: 1036, height: 590 });
  await page.getByRole("button", { name: "Stats" }).click();
  await page.locator(".insights section").first().waitFor();
  const pageWidth = await page.locator("html").evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  assert.ok(pageWidth.scrollWidth <= pageWidth.clientWidth);
  for (const chart of await page.locator(".bars").all()) {
    assert.ok(
      await chart.evaluate((plot) =>
        Array.from(plot.children).every(
          (bar) =>
            bar.getBoundingClientRect().top >= plot.getBoundingClientRect().top,
        ),
      ),
    );
  }
  await page.setViewportSize({ width: 1440, height: 900 });

  await go("live", ".score");
  await page
    .locator("aside")
    .getByLabel("Your question")
    .fill("What is the score?");
  await page.getByRole("link", { name: "Open Ask" }).click();
  assert.equal(
    await page.locator("#ask-question").inputValue(),
    "What is the score?",
  );

  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("button", { name: "Profile", exact: true })
    .click();
  await page.locator(".flow[data-view=me]").waitFor();
  assert.equal(await page.locator(".flow details").count(), 0);
  const adminLogin = page.getByRole("link", { name: /Admin Login/ });
  await adminLogin.waitFor();
  await adminLogin.click();
  await page.locator(".flow[data-view=judge-login]").waitFor();
  await page.getByRole("heading", { name: "Admin Login" }).waitFor();
  await button("Notifications").click();
  await page.locator(".flow[data-view=notifications]").waitFor();
  await page.getByRole("heading", { name: "Match inbox" }).waitFor();
  await go("analytics", ".flow[data-view=analytics]");
  await button("Momentum").click();
  await expectPressed("Momentum", true);
  await button("Worm").click();
  await expectPressed("Worm", true);
  await go("scenario", ".flow[data-view=scenario]");
  if (await page.getByRole("slider").isVisible()) {
    const slider = page.getByRole("slider");
    await slider.fill("20");
    await button("Reset").click();
    assert.equal(await slider.inputValue(), "12");
  } else await wait("Available during a chase.");

  await go("history", ".flow[data-view=history]");
  const result = page.locator('a[href^="#result-"]').first();
  const completed = await page.request.get(
    origin + "/api/matches/demo/results",
  );
  if ((await completed.json()).results.length) {
    await result.waitFor();
    await result.click();
    await page.locator(".flow[data-view=results] .tables").waitFor();
    await page.getByRole("link", { name: /Innings 1 recap/ }).click();
    await page.locator(".flow[data-view=summary] .record").first().waitFor();
    assert.equal(
      await page.locator(".flow[data-view=summary] .record").count(),
      3,
    );
    await page.getByRole("link", { name: "See scorecard" }).click();
    await page.locator(".flow[data-view=results] .tables").waitFor();
    await page
      .locator(
        ".resultScorecard .innings button:first-child[aria-pressed=true]",
      )
      .waitFor();
  }
  await go("result-2147483647", ".flow[data-view=results]");
  await wait("No completed result is available for this match.");
  assert.equal(await page.locator(".resultScorecard").count(), 0);
  await go("summary", ".flow[data-view=summary]");
  await page.locator(".flow .record").first().waitFor();
  for (const choice of await page.locator(".flow .tile.lilac button").all()) {
    await choice.click();
    assert.equal(await choice.getAttribute("aria-pressed"), "true");
  }

  await page.evaluate(() => {
    window.SpeechRecognition = class {
      start() {
        this.timer = setTimeout(() => {
          this.onresult({ results: [[{ transcript: "What is the score?" }]] });
          this.onend();
        }, 800);
      }
      abort() {
        clearTimeout(this.timer);
        this.onend();
      }
    };
    window.speechSynthesis.speak = (speech) => {
      window.lastSpokenCheck = speech.text;
      setTimeout(() => speech.onend?.(), 600);
    };
    window.speechSynthesis.cancel = () => {};
  });
  await go("voice", ".flow[data-view=voice]");
  await button("Speak").click();
  await button("Stop").click();
  await button("Speak").click();
  await wait("Check your transcript before asking.");
  assert.equal(
    await page.getByLabel("Editable transcript").inputValue(),
    "What is the score?",
  );
  const clip = sampleWav();
  const answerAudio = "**/api/matches/demo/ask/audio";
  await page.route("**/api/matches/demo/ask", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...(await response.json()), speechToken: "test-speech-token" },
    });
  });
  await page.route(answerAudio, (route) => {
    assert.deepEqual(route.request().postDataJSON(), {
      token: "test-speech-token",
    });
    assert.match(route.request().headers().authorization, /^Bearer /);
    return route.fulfill({ contentType: "audio/wav", body: clip });
  });
  await page
    .locator(".flow form")
    .getByRole("button", { name: "Ask", exact: true })
    .click();
  await button("Read aloud").click();
  await page.waitForFunction(() => {
    const audio = document.querySelector(
      'audio[aria-label="Gemini answer audio"]',
    );
    return audio?.readyState >= 2 && audio.currentSrc.startsWith("blob:");
  });
  assert.equal(await page.evaluate(() => window.lastSpokenCheck), undefined);
  await page.unroute(answerAudio);
  await page.route(answerAudio, (route) =>
    route.fulfill({
      status: 503,
      json: { error: "Gemini voice is temporarily unavailable." },
    }),
  );
  await page
    .locator(".flow form")
    .getByRole("button", { name: "Ask", exact: true })
    .click();
  await button("Read aloud").click();
  await wait("Gemini voice is temporarily unavailable.");
  await button("Use browser voice").click();
  await page.waitForFunction(() => !!window.lastSpokenCheck);
  for (const name of [
    "What is the required run rate?",
    "Who is the top scorer?",
    "What happened on the last ball?",
  ]) {
    await button(name).click();
    await page.getByRole("heading", { name, exact: true }).waitFor();
    await button("Read aloud").waitFor();
  }

  await page.unroute(answerAudio);
  await page.unroute("**/api/matches/demo/ask");
  let mediaRequests = 0;
  await page.route("**/api/matches/demo/radio", (route) =>
    route.fulfill({ json: { streaming: true } }),
  );
  await page.route("**/api/matches/demo/radio/*", (route) => {
    mediaRequests++;
    return route.fulfill({
      status: 206,
      headers: {
        "Content-Type": "audio/wav",
        "Accept-Ranges": "bytes",
        "Content-Range": "bytes 0-" + (clip.length - 1) + "/" + clip.length,
      },
      body: clip,
    });
  });
  await go("radio", ".flow[data-view=radio]");
  await page.getByLabel("Commentary language").selectOption("1");
  await page.getByRole("slider").fill("35");
  await page.getByRole("button", { name: "Play commentary" }).click();
  await wait("Streaming commentary");
  await button("Stop").click();
  assert.ok(mediaRequests > 0);
  await go("settings", ".flow[data-view=settings]");
  assert.equal(await page.getByLabel("Commentary language").inputValue(), "1");
  assert.equal(await page.getByRole("slider").inputValue(), "35");
  await page.getByLabel("Commentary language").selectOption("2");
  await page.getByRole("slider").fill("0");
  await button("Play commentary").click();
  await wait("Streaming commentary");
  await button("Stop").click();

  await page.evaluate(() => {
    const NativeAudio = window.Audio;
    window.Audio = class extends NativeAudio {
      constructor() {
        super();
        window.testLiveAudio = this;
      }
    };
  });
  await go("live", ".score");
  const inline = page.locator("aside .radio");
  await inline.getByLabel("Commentary language").selectOption("1");
  await inline.getByRole("button", { name: "Start live commentary" }).click();
  await inline.getByText("Streaming commentary").waitFor();
  assert.equal(await page.evaluate(() => window.testLiveAudio.volume), 0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .locator(".mobile .radio")
    .getByRole("button", { name: "Stop commentary" })
    .click();
  assert.equal(await page.evaluate(() => window.testLiveAudio.paused), true);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.unroute("**/api/matches/demo/radio/*");
  await page.route("**/api/matches/demo/radio/*", (route) =>
    route.fulfill({ status: 503 }),
  );
  await inline.getByRole("button", { name: "Start live commentary" }).click();
  await inline.getByText("Gemini voice unavailable").waitFor();
  await inline.getByRole("button", { name: "Start live commentary" }).waitFor();
  await page.unroute("**/api/matches/demo/radio");
  await page.unroute("**/api/matches/demo/radio/*");

  await go("picks", ".flow[data-view=picks]");
  await page
    .getByText(/Over \d+/)
    .first()
    .waitFor();
  await page
    .getByRole("link", { name: "Leaderboard", exact: true })
    .first()
    .click();
  await page.locator(".flow[data-view=leaderboard]").waitFor();
  await go("achievements", ".flow[data-view=achievements]");
  await page.getByRole("heading", { name: "Prediction record" }).waitFor();
  await go("wheel", ".flow[data-view=wheel]");
  await wait("Shot coordinates are unavailable for this simulated match.");
  await page.evaluate(() => {
    const originalRegistration = navigator.serviceWorker.getRegistration;
    const permission = Notification.requestPermission;
    window.restorePushCheck = () => {
      navigator.serviceWorker.getRegistration = originalRegistration;
      Notification.requestPermission = permission;
    };
    let subscription;
    navigator.serviceWorker.getRegistration = async () => ({
      active: true,
      pushManager: {
        getSubscription: async () => subscription,
        subscribe: async () =>
          (subscription = {
            endpoint: "https://fcm.googleapis.com/fcm/send/test",
            unsubscribe: async () => {
              subscription = null;
              return true;
            },
          }),
      },
    });
    Notification.requestPermission = async () => "granted";
  });
  await page.route("**/api/notifications", (route) =>
    route.fulfill({
      json: { publicKey: Buffer.alloc(65).toString("base64url"), wickets: [] },
    }),
  );
  const pushMethods = [];
  await page.route("**/api/notifications/subscriptions", (route) => {
    pushMethods.push(route.request().method());
    return route.fulfill({ json: { status: "ok" } });
  });
  await go("notifications", ".flow[data-view=notifications]");
  await button("Allow alerts").click();
  await button("Disable alerts").click();
  await button("Allow alerts").waitFor();
  assert.deepEqual(pushMethods, ["POST", "DELETE"]);
  await page.evaluate(() => window.restorePushCheck());
  await page.unroute("**/api/notifications");
  await page.unroute("**/api/notifications/subscriptions");
  await go("offline", ".snapshot");
  await page.getByRole("link", { name: /Go live/ }).click();
  await page.waitForURL(origin + "/#live");

  let running = true;
  let seq = 15;
  const actions = [];
  await page.route("**/api/me", async (route) => {
    const response = await route.fetch();
    const result = await response.json();
    if (result.user) result.user.role = "admin";
    await route.fulfill({ response, json: result });
  });
  await page.route("**/api/admin/metrics", (route) =>
    route.fulfill({
      json: {
        instances: 2,
        clients: 1,
        replays: 0,
        latencyMs: 5,
        lastDelivery: new Date().toISOString(),
        seq,
        running,
        intervalMs: 2800,
        aiQueue: 0,
        pushQueue: 0,
        aiFailures: 0,
        aiLatencyMs: 24,
        aiConfigured: true,
        redisConfigured: true,
        redisReady: true,
      },
    }),
  );
  await page.route("**/api/matches/demo/simulate", (route) => {
    const { action } = route.request().postDataJSON();
    actions.push(action);
    if (action === "step") seq++;
    else running = action === "resume";
    return route.fulfill({ json: { status: "ok" } });
  });
  await go("admin", ".flow[data-view=admin]");
  await page.reload();
  await button("Pause").click();
  await button("Cancel").click();
  assert.deepEqual(actions, []);
  await button("Pause").click();
  await button("Confirm").click();
  await button("Resume").click();
  await button("Confirm").click();
  await button("Deliver a ball").click();
  await button("Confirm").click();
  await page.getByText(/#16 ·/).waitFor();
  assert.deepEqual(actions, ["pause", "resume", "step"]);
  for (const path of [
    "**/api/me",
    "**/api/admin/metrics",
    "**/api/matches/demo/simulate",
  ])
    await page.unroute(path);

  const first = await page.request.get(origin + "/api/matches/demo/balls/1");
  assert.equal(first.ok(), true);
  await go("ball-1", "#ball-1");
  assert.match(await page.locator("#ball-1").innerText(), / to /);
}
