import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:3103", { waitUntil: "networkidle" });
  for (const width of [360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const size = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    console.log(width, size);
    assert.equal(size, width);
  }
  await page.locator("aside .prediction button").first().click();
  await page.locator("aside .lock").click();
  await page.locator(".tabs button").last().click();
  assert.match(await page.locator("article .lock").innerText(), /locked/);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Ask", exact: true }).click();

  await page.locator(".flowTitle").waitFor();
  for (const width of [360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    for (const view of ["home", "scorecard", "stats", "fans"]) {
      await page.evaluate((v) => (location.hash = v), view);
      const sel = {
        home: ".hero",
        scorecard: ".tables:first-child",
        stats: ".insights:first-child",
        fans: ".fans",
      }[view];
      await page.waitForSelector(sel, { timeout: 3000 });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        width,
        view,
      );
      if (view === "scorecard") {
        await page.locator(".innings button").last().click();
        assert.match(await page.locator(".tables").innerText(), /185/);
      }
      if (view === "fans") {
        const fire = page.getByRole("button", { name: "Fire", exact: true });
        await fire.click();
        assert.match(await fire.innerText(), /5/);
        await fire.click();
        await page.getByLabel("Fan message").fill("Great six!");
        await page.getByLabel("Choose emoji").click();
        await page.locator(".emojiMenu button").first().click();
        assert.match(await page.getByLabel("Fan message").inputValue(), /🔥/);
        if (width === 390 || width === 1440)
          await page
            .locator(".fans")
            .screenshot({ path: "/private/tmp/kbchat" + width + ".png" });
        await page
          .locator('.fans form button[aria-label="Send message"]')
          .click();
        assert.match(await page.locator(".fans").innerText(), /Great six!/);
      }
    }
    for (const screen of [
      "me",
      "login",
      "signup",
      "settings",
      "achievements",
      "leaderboard",
      "picks",
      "ask",
      "voice",
      "radio",
      "rewind",
      "history",
      "results",
      "summary",
      "analytics",
      "scenario",
      "wheel",
      "notifications",
      "offline",
      "admin",
    ]) {
      await page.evaluate((v) => (location.hash = v), screen);
      await page.waitForFunction(
        (v) => document.querySelector(".flow")?.dataset.view === v,
        screen,
        { timeout: 3000 },
      );
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        width,
        screen,
      );
    }
    console.log(width, "all pages passed");
  }
  await page.goto("http://127.0.0.1:3103/#scenario");
  await page.locator("input[type=range]").press("Home");
  await page.getByText("16.29").waitFor({ timeout: 3000 });
  await page.goto("http://127.0.0.1:3103/#ask");
  await page.getByText("How fast must India score?").first().click();
  await page.getByText(/38 × 6/).waitFor({ timeout: 3000 });
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.context().setOffline(true);
  await page.reload();
  await page.locator(".snapshot table").first().waitFor({ timeout: 5000 });
  console.log("Scenario, Ask and offline reload passed");
} finally {
  await browser.close();
}
