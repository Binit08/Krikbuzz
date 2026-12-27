import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { checkControls } from "./check-controls.mjs";
import { checkHistory } from "./check-history.mjs";
import { randomUUID } from "node:crypto";

const origin = process.env.TEST_ORIGIN ?? "http://127.0.0.1:3103";
const browser = await chromium.launch({ channel: "chrome" });
const issues = [];
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on("pageerror", (error) => issues.push(error.message));
  async function go(view, selector) {
    await page.evaluate((value) => {
      location.hash = value;
    }, view);
    await page.locator(selector).first().waitFor();
  }
  async function live() {
    await page.waitForFunction(
      () => document.querySelector("header .status")?.textContent === "Live",
    );
  }
  const initial = await page.goto(origin);
  assert.equal(initial.headers()["x-frame-options"], "DENY");
  assert.match(
    initial.headers()["content-security-policy"],
    /frame-ancestors 'none'/,
  );
  await live();
  await page.locator(".delivery").first().waitFor();
  await page.keyboard.press("Tab");
  assert.equal(
    await page
      .locator(".skipMatch")
      .evaluate((element) => element === document.activeElement),
    true,
  );
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.activeElement?.tagName === "MAIN");
  assert.match(
    await page.locator(".score h1").innerText(),
    /(?:AUS|IND) \d+\/\d+/,
  );

  await go("fans", "article .fans");
  await page.getByRole("button", { name: "Sign in to predict" }).click();
  await page.getByRole("heading", { name: "Log in", exact: true }).waitFor();
  await page.getByRole("link", { name: "New fan? Create an account" }).click();
  const email = "browser-" + randomUUID() + "@example.test";
  await page.getByLabel("Display name").fill("Browser Fan");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("Browser-test-1234");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await page.waitForURL("**/#fans");
  await live();
  const prediction = page.locator("article .prediction");
  await prediction.getByRole("button", { name: "0-5", exact: true }).click();
  await prediction.getByRole("button", { name: "Lock prediction" }).click();
  await page.getByRole("button", { name: /Pick saved/ }).waitFor();

  const fanMessage = page.getByLabel("Fan message");
  await fanMessage.fill("a".repeat(249));
  await page.getByLabel("Choose emoji").click();
  assert.equal(
    await page.locator(".emojiMenu button").first().isDisabled(),
    true,
  );
  await page.getByLabel("Choose emoji").click();
  await go("home", ".hero");
  await go("fans", "article .fans");
  assert.equal(await fanMessage.inputValue(), "a".repeat(249));

  const chatText = "Great over from the browser! " + randomUUID().slice(0, 8);
  await page.getByLabel("Fan message").fill(chatText);
  await page.getByLabel("Choose emoji").click();
  await page.locator(".emojiMenu button").first().click();
  await page.getByRole("button", { name: "Send message" }).click();
  const chat = page.locator(".chatLine").filter({ hasText: chatText });
  await chat.waitFor();
  assert.match(await chat.innerText(), /🔥/u);
  await chat.getByRole("button", { name: "Fire reaction" }).click();
  await chat
    .getByRole("button", { name: "Fire reaction", pressed: true })
    .waitFor();

  const guest = await browser.newPage({ serviceWorkers: "block" });
  try {
    await guest.goto(origin + "/#fans");
    const guestMessage = guest
      .locator(".chatLine")
      .filter({ hasText: chatText });
    await guestMessage.waitFor();
    assert.equal(
      await guestMessage
        .getByRole("button", { name: "Delete message" })
        .count(),
      0,
    );
    const deleteButton = chat.getByRole("button", { name: "Delete message" });
    page.once("dialog", (dialog) => dialog.dismiss());
    await deleteButton.click();
    assert.ok(await chat.isVisible());
    page.once("dialog", (dialog) => dialog.accept());
    await deleteButton.click();
    await chat.waitFor({ state: "detached" });
    await guestMessage.waitFor({ state: "detached" });
  } finally {
    await guest.close();
  }

  await page.getByLabel("Fan message").fill("Go die");
  await page.getByRole("button", { name: "Send message" }).click();
  await page
    .getByText("Message blocked. Please rephrase.", { exact: true })
    .waitFor();
  await go("ask", ".flow[data-view=ask]");
  await page.getByText("More scorecard questions").click();
  await page
    .getByRole("button", { name: "How many runs has Virat Kohli scored?" })
    .click();
  await page
    .locator("section[aria-live] p")
    .filter({ hasText: "Virat Kohli has" })
    .waitFor();
  await page.getByRole("button", { name: "Who is the top scorer?" }).click();
  await page
    .getByRole("link", { name: /View Scorecard/ })
    .first()
    .click();
  await page.getByRole("table", { name: /batting/ }).waitFor();

  await page.reload();
  await live();
  await go("me", ".flow[data-view=me]");
  await page
    .getByRole("heading", { name: "Browser Fan", exact: true })
    .waitFor();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await context.setOffline(true);
  await page.reload();
  await page.locator(".snapshot table").first().waitFor();
  await context.setOffline(false);
  await live();
  await go("me", ".flow[data-view=me]");
  const profile = page.getByRole("heading", {
    name: "Browser Fan",
    exact: true,
  });
  await profile.waitFor();
  await page.route(
    "**/api/me",
    (route) =>
      route.fulfill({ status: 503, json: { error: "Temporary outage" } }),
    { times: 1 },
  );
  await page.reload();
  await profile.waitFor();
  await page
    .locator(".numbers")
    .getByText("Accuracy", { exact: true })
    .waitFor();

  const views = {
    live: ".score",
    home: ".hero",
    scorecard: ".tables",
    stats: ".insights",
    fans: "article .fans",
    me: ".flow[data-view=me]",
    login: ".flow[data-view=login]",
    signup: ".flow[data-view=signup]",
    settings: ".flow[data-view=settings]",
    achievements: ".flow[data-view=achievements]",
    leaderboard: ".flow[data-view=leaderboard]",
    picks: ".flow[data-view=picks]",
    ask: ".flow[data-view=ask]",
    voice: ".flow[data-view=voice]",
    radio: ".flow[data-view=radio]",
    rewind: ".flow[data-view=rewind]",
    history: ".flow[data-view=history]",
    results: ".flow[data-view=results]",
    summary: ".flow[data-view=summary]",
    analytics: ".flow[data-view=analytics]",
    scenario: ".flow[data-view=scenario]",
    wheel: ".flow[data-view=wheel]",
    notifications: ".flow[data-view=notifications]",
    offline: ".flow[data-view=offline]",
    admin: ".flow[data-view=admin]",
  };
  for (const width of [360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    for (const [view, selector] of Object.entries(views)) {
      await go(view, selector);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        width,
        view + " at " + width,
      );
    }
    console.log(width + " px: " + Object.keys(views).length + " views fit");
  }

  await checkControls(page, go, origin);
  console.log(
    "Page navigation, match tabs, scorecard, charts, summary, voice, and streamed Radio controls passed",
  );
  await go("me", views.me);
  await page.getByRole("button", { name: "Log out" }).click();
  await page.getByRole("heading", { name: "Guest fan" }).waitFor();
  await go("login", views.login);
  const password = page.getByLabel("Password", { exact: true });
  await page.getByLabel("Email").fill(email);
  await password.fill("Wrong-password");
  await page.getByLabel("Show password").check();
  assert.equal(await password.getAttribute("type"), "text");
  await page.getByLabel("Show password").uncheck();
  assert.equal(await password.getAttribute("type"), "password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page.getByText("Email or password is incorrect.").waitFor();
  await password.fill("Browser-test-1234");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page
    .getByRole("heading", { name: "Browser Fan", exact: true })
    .waitFor();
  await page.route("**/api/auth/logout", (route) =>
    route.fulfill({ status: 503, json: { error: "Unavailable" } }),
  );
  await page.getByRole("button", { name: "Log out" }).click();
  await page.getByText(/Signed out on this device/).waitFor();
  assert.equal(
    await page.evaluate(() => sessionStorage.getItem("kb:session") === null),
    true,
  );
  await page.unroute("**/api/auth/logout");
  await go("admin", views.admin);
  await page
    .getByText("Administrator access required.", { exact: true })
    .waitFor();

  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await context.setOffline(true);
  await page.reload();
  await page
    .getByRole("heading", { name: "Offline scorecard", exact: true })
    .last()
    .waitFor();
  await page.locator(".snapshot table").first().waitFor();
  await page.getByText(/saved score may be stale/).waitFor();
  await new Promise((resolve) => setTimeout(resolve, 3500));
  await context.setOffline(false);
  await live();
  await go("rewind", views.rewind);
  await page
    .getByText(/deliveries missed/)
    .first()
    .waitFor();
  await checkHistory(browser, origin);
  await page.addInitScript(() => {
    for (const area of ["sessionStorage", "localStorage", "indexedDB"]) {
      Object.defineProperty(window, area, {
        get() {
          throw new DOMException("Blocked", "SecurityError");
        },
      });
    }
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(origin + "/#live");
  await page.reload();
  await live();
  await page
    .locator("aside")
    .getByLabel("Your question")
    .fill("Current run rate");
  await page.getByRole("link", { name: "Open Ask" }).click();
  await page.waitForFunction(
    () => document.querySelector("#ask-question")?.value === "Current run rate",
  );
  await go("settings", views.settings);
  await page.getByRole("slider").fill("35");
  await go("radio", views.radio);
  await page.waitForFunction(
    () => document.querySelector('input[type="range"]')?.value === "35",
  );
  assert.deepEqual(issues, []);
  console.log(
    "Guest access, auth, prediction, chat, reactions, Ask, admin denial, offline reload and rewind passed",
  );
} finally {
  await browser.close();
}
