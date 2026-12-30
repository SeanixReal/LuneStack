import { chromium } from "playwright-core";

import assert from "node:assert/strict";
// Exercise the compiled frontend with synthetic IPC. No personal profile or live players.
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1120, height: 760 },
  });
  page.setDefaultTimeout(4000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (
      u.origin !== "http://tauri.localhost" ||
      !(u.pathname === "/" || /^\/assets\/[\w.-]+$/.test(u.pathname))
    ) {
      errors.push(u.origin);
      return route.abort();
    }
    await route.fulfill({
      path: "dist" + (u.pathname === "/" ? "/index.html" : u.pathname),
    });
  });
  await page.addInitScript(() => {
    const players = [1, 2, 3, 4].map((n) => ({
      pid: 13040 + 1120 * n,
      window: 6000 + n,
      minimized: n === 2,
    }));
    const library = {
      accounts: [
        "Blue Moon",
        "Main",
        "Skyline",
        "Spare",
        "Builder",
        "Scout",
      ].map((label, i) => ({
        label,
        group: ["Team A", "Team A", "Team B", "Reserve", "Studio", "Team B"][i],
        favorite: i < 2,
        embedded: i % 2 === 0,
        id: String(i),
      })),
      games: [
        "Alpine Valley",
        "Emerald Keep",
        "Canyon Run",
        "Winter Ridge",
      ].map((name, i) => ({ name, id: String(13000 + i) })),
    };
    let active = false;
    window.requests = [];
    window.__TAURI_INTERNALS__ = {
      metadata: {
        currentWindow: { label: "main" },
        currentWebview: { windowLabel: "main", label: "main" },
      },
      transformCallback: () => 1,
      invoke: async (name, args) => {
        if (name === "snapshot")
          return { players: [...players], background: [], active };
        if (name === "open_account") {
          window.requests.push(args);
          if (args.play)
            players.push({
              pid: 30000 + players.length,
              window: 9000 + players.length,
              minimized: false,
            });
          return;
        }
        if (name === "library") return library;
        if (name === "set_mode") {
          active = args.enabled;
          return;
        }
        if (name === "plugin:event|listen") return 1;
        throw Error("Unexpected command " + name);
      },
    };
  });
  await page.goto("http://tauri.localhost/");
  const button = (name) =>
    page.getByRole("button", { name, exact: true }).first();
  const click = async (name) => button(name).click();
  const shot = async (name) => {
    await page.waitForTimeout(250);
    assert.equal(
      await page.evaluate(
        () =>
          document.body.scrollWidth <= innerWidth &&
          document.querySelector("main").scrollWidth <=
            document.querySelector("main").clientWidth,
      ),
      true,
      name + " overflow",
    );
    await page.screenshot({ path: "docs/" + name + ".png" });
  };
  await button("Focus").waitFor();
  assert.equal(await page.locator(".privacy").count(), 0);
  for (const name of ["Blue Moon", "Main", "Skyline", "Spare"]) {
    await page
      .getByTitle("Edit nickname")
      .nth(["Blue Moon", "Main", "Skyline", "Spare"].indexOf(name))
      .click();
    await page.getByLabel("Window nickname").fill(name);
    if (name === "Main") await shot("nickname");
    await click("Save");
  }
  await shot("dashboard");
  await click("Recover");
  await page.getByLabel("Saved profile").selectOption("1");
  await page.getByLabel("Saved game").selectOption("13000");
  await shot("recover");
  await click("Check profile");
  await page.waitForFunction(() => window.requests.length === 1);
  assert.deepEqual(await page.evaluate(() => window.requests.splice(0)), [
    { id: "1", game: null, play: false },
  ]);
  await click("Cancel");
  await page.getByRole("button", { name: /Accounts 6/ }).click();
  await page.getByLabel("Select Blue Moon").check();
  await page.getByLabel("Select Main").check();
  await page.getByLabel("Destination").selectOption("13000");
  await shot("accounts");
  await click("Launch");
  await button("Launch 1").waitFor();
  await click("Cancel");
  await click("Add account");
  assert.equal(await page.getByLabel("Browser").inputValue(), "embedded");
  await page.getByLabel("After saving").selectOption("signup");
  await shot("profile");
  await click("Cancel");
  await page.getByTitle("Edit account or sign in").nth(1).click();
  assert.equal(await page.getByLabel("Browser").inputValue(), "edge");
  await click("Cancel");
  await click("Launch selected");
  await page.getByRole("button", { name: "Launch 2", exact: true }).waitFor();
  await click("Cancel");
  await click("Launch all");
  await page.getByRole("button", { name: "Launch 6", exact: true }).waitFor();
  await click("Cancel");
  await click("Pages only");
  await page.getByRole("dialog").getByText("Alpine Valley").waitFor();
  await click("Cancel");
  await page.setViewportSize({ width: 760, height: 540 });
  await shot("small");
  await page.setViewportSize({ width: 1120, height: 760 });
  await page.getByRole("button", { name: /Games 4/ }).click();
  await shot("games");
  await click("Choose accounts");
  await page.getByLabel("Destination").waitFor();
  await click("Launch selected");
  await click("Launch 2");
  await page.waitForFunction(() => window.requests.length === 1);
  await click("Pause");
  await page.getByText(/Queue paused/).waitFor();
  await shot("verification");
  await click("Resume");
  await page.waitForFunction(() => window.requests.length === 2, null, {
    timeout: 16000,
  });
  assert.deepEqual(
    await page.evaluate(() => window.requests),
    ["0", "1"].map((id) => ({ id, game: "13000", play: true })),
  );
  await page.getByText(/Requested via Main/).waitFor({ timeout: 10000 });
  await click("Launch selected");
  await click("Launch 2");
  await page.getByText(/already has an open player/).waitFor();
  assert.equal(await page.evaluate(() => window.requests.length), 2);
  await click("Cancel");
  await page.getByRole("button", { name: /Sessions 6/ }).click();
  await click("Recover");
  await page.getByLabel("Saved profile").selectOption("2");
  await page.getByLabel("Saved game").selectOption("13000");
  await click("Relaunch");
  await page.waitForFunction(() => window.requests.length === 3);
  assert.deepEqual(await page.evaluate(() => window.requests[2]), {
    id: "2",
    game: "13000",
    play: true,
  });
  await click("Cancel queue");
  await page.reload();
  await page.evaluate(() => {
    const old = window.__TAURI_INTERNALS__.invoke;
    window.__TAURI_INTERNALS__.invoke = (name, args) =>
      name === "snapshot"
        ? Promise.resolve({ players: [], background: [], active: false })
        : old(name, args);
  });
  await page.getByText("No open sessions").waitFor();
  await shot("empty");
  assert.deepEqual(errors, []);
  console.log(
    "Session rename, profile choice, account selection, game destination and empty state passed",
  );
} finally {
  await browser.close();
}
