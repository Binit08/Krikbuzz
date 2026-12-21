import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:3101", { waitUntil: "networkidle" });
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
  assert.ok(await page.locator("dialog").isVisible());
  await page.keyboard.press("Escape");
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
        await page.getByLabel("Fan message").fill("Great six!");
        await page.locator(".fans form button").click();
        assert.match(await page.locator(".fans").innerText(), /Great six!/);
      }
    }
    console.log(width, "new pages passed");
  }
} finally {
  await browser.close();
}
