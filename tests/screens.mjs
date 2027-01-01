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
    window.closedPlayers = [];
    window.finishedLaunches = [];
    window.playClicks = [];
    window.keys = [];
    window.focusCalls = [];
    const repeat = window.setInterval.bind(window);
    window.setInterval = (fn, ms, ...args) =>
      repeat(fn, ms === 600000 ? 100 : ms, ...args);
    let seq = 0;
    window.__TAURI_INTERNALS__ = {
      metadata: {
        currentWindow: { label: "main" },
        currentWebview: { windowLabel: "main", label: "main" },
      },
      transformCallback: () => 1,
      invoke: async (name, args) => {
        if (name === "join_status") {
          window.joinChecks = (window.joinChecks || 0) + 1;
          return window.joinState || "waiting";
        }
        if (name === "live_events") {
          if (!args.enabled) {
            window.logsClosed = true;
            return [];
          }
          window.logPolls = (window.logPolls || 0) + 1;
          return [
            "changed",
            "rejoined",
            "verification",
            "disconnected",
            "joined",
            "joined",
          ].map((kind, i) => ({
            ...players[i % 4],
            kind,
            time: new Date(Date.UTC(2026, 0, 1, 14, 23 - i, 16)).toISOString(),
            raw: "private test string",
          }));
        }
        if (name === "reconnect_player") {
          if (args.verify) {
            window.verifiedRetry = args.pid;
            return "joined";
          }
          const i = players.findIndex(
            (p) => p.pid === args.pid && p.window === args.window,
          );
          if (i < 0 || !window.networkDrop) return "cancelled";
          window.closedPlayers.push(players.splice(i, 1)[0].pid);
          window.networkDrop = false;
          return "closing";
        }
        if (name === "session_alerts" && args.enabled && window.networkDrop)
          return [{ ...players[4], reason: "disconnected", retry: true }];
        if (name === "session_alerts")
          return args.enabled
            ? [{ ...players[4], reason: window.alertType || "changed" }]
            : [];
        if (name === "focus_space") {
          window.focusCalls.push(args.players);
          return [1, ""];
        }
        if (name === "playing_windows") return [players[0]];
        if (name === "control" && args.action === "space") {
          window.keys.push(args);
          return;
        }
        if (name === "background_targets" && window.residual)
          return [{ pid: 654, created: "987" }];
        if (name === "snapshot")
          return {
            players: [...players],
            background: window.residual ? [654] : [],
            active,
          };
        if (name === "control" && args.action === "close") {
          const i = players.findIndex(
            (p) => p.pid === args.pid && p.window === args.window,
          );
          if (i < 0) throw Error("No matching window");
          window.closedPlayers.push(players.splice(i, 1)[0].pid);
          return;
        }
        if (name === "open_nvidia_panel") {
          window.panelOpened = true;
          return;
        }
        if (name === "end_auto_open") {
          if (args.launched) window.lastHandoff = args.id;
          window.finishedLaunches.push(args.id);
          return;
        }
        if (name === "open_account" || name === "try_profile_play") {
          if (name === "open_account") window.requests.push(args);
          else window.playClicks.push(args.id);
          if (name === "try_profile_play" || (args.play && !args.autoOpenId))
            players.push({
              pid: 30000 + ++seq,
              window: 9000 + seq,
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
  await click("Logs");
  await page.getByText("Account changed", { exact: true }).waitFor();
  assert.equal(await page.getByText("private test string").count(), 0);
  await shot("logs");
  await page.getByLabel("Filter log by session").selectOption("14160-6001");
  assert.equal(await page.locator(".logbook tbody tr").count(), 2);
  await click("Pause log");
  await button("Resume log").waitFor();
  await click("Resume log");
  await page.waitForFunction(() => window.logPolls >= 2);
  await page.getByRole("button", { name: /Sessions 4/ }).click();
  await page.waitForFunction(() => window.logsClosed);
  const idle = page.getByRole("switch", { name: "Anti-AFK" });
  assert.equal(await idle.isChecked(), false);
  assert.deepEqual(await page.evaluate(() => window.keys), []);
  await idle.check();
  await page.waitForFunction(() => window.keys.length > 0);
  await idle.uncheck();
  const sent = await page.evaluate(() => window.keys);
  assert.ok(
    sent.every(
      (k) => k.pid === 14160 && k.window === 6001 && k.action === "space",
    ),
  );
  await page.waitForTimeout(250);
  assert.deepEqual(await page.evaluate(() => window.keys), sent);
  await idle.check();
  const focusMode = page.getByRole("switch", { name: "Focus mode" });
  assert.equal(await focusMode.isChecked(), false);
  await focusMode.check();
  await page.waitForFunction(() => window.focusCalls.length === 1);
  assert.deepEqual(await page.evaluate(() => window.focusCalls), [
    [[14160, 6001]],
  ]);
  await page.getByText(/Last check: 1 sent/).waitFor();
  await shot("focus-mode");
  await idle.uncheck();
  await idle.check();
  assert.equal(await focusMode.isChecked(), false);
  await idle.uncheck();
  await page.setViewportSize({ width: 760, height: 540 });
  await shot("sessions-compact");
  await page.setViewportSize({ width: 1120, height: 760 });
  await click("Close all");
  await button("Close 4 windows").waitFor();
  await click("Cancel");
  assert.deepEqual(await page.evaluate(() => window.closedPlayers), []);
  await click("Edit nickname");
  await page.getByLabel("Recovery profile").selectOption("3");
  await click("Save");
  await page.getByText(/linked to Spare/).waitFor();
  await click("Edit nickname");
  await page.getByLabel("Recovery profile").selectOption("");
  await click("Save");
  await page.getByText(/linked to Spare/).waitFor({ state: "hidden" });
  await click("Recover");
  await page.getByLabel("Recover Main", { exact: true }).check();
  await page.getByLabel("Saved game").selectOption("13000");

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
  for (const [name, id] of [
    ["Main", "1"],
    ["Skyline", "2"],
  ]) {
    await page.getByTitle("Launch Alpine Valley via " + name).click();
    await page
      .getByRole("heading", { name: "Launch via " + name + "?" })
      .waitFor();
    await click("Check profile");
    await page.waitForFunction(() => window.requests.length === 1);
    assert.deepEqual(await page.evaluate(() => window.requests.splice(0)), [
      { id, game: null, play: false },
    ]);
    await click("Cancel");
  }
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
  const automatic = page.getByRole("switch", {
    name: "Automatically open Roblox",
  });
  assert.equal(await automatic.isChecked(), true);
  await click("Performance");
  const background = page.getByRole("switch", { name: "Background launch" });
  assert.equal(await background.isChecked(), false);
  await background.check();
  await shot("performance");
  await click("Open NVIDIA Control Panel");
  await page.waitForFunction(() => window.panelOpened === true);
  await page.getByRole("button", { name: /Games 4/ }).click();
  await click("Choose accounts");
  await page.getByLabel("Destination").waitFor();
  await click("Launch selected");
  await click("Launch 2");
  await page.waitForFunction(() => window.requests.length === 1);
  await click("Pause");
  await page.getByText(/Queue paused/).waitFor();
  await shot("verification");
  await click("Resume");
  await page.waitForFunction(() => window.joinChecks >= 1, null, {
    timeout: 12000,
  });
  // Stay past the ordinary 1.5s queue delay without approving the next account.
  await page.waitForTimeout(2000);
  assert.equal(await page.evaluate(() => window.requests.length), 1);
  await shot("joining");
  assert.equal(await page.evaluate(() => window.lastHandoff), 1);
  await page.evaluate(() => {
    window.joinState = "joined";
  });
  await page.waitForFunction(() => window.requests.length === 2, null, {
    timeout: 16000,
  });
  assert.deepEqual(await page.evaluate(() => window.requests), [
    { id: "0", game: "13000", play: true, background: true, autoOpenId: 1 },
    { id: "1", game: "13000", play: true },
  ]);
  assert.deepEqual(await page.evaluate(() => window.finishedLaunches), [1]);
  assert.deepEqual(await page.evaluate(() => window.playClicks), [1]);
  await button("Cancel queue").waitFor({ state: "hidden", timeout: 12000 });
  assert.equal(await page.getByText(/Requested via Main/).count(), 0);
  await click("Launch selected");
  await click("Launch 2");
  await page.getByText(/already has an open player/).waitFor();
  assert.equal(await page.evaluate(() => window.requests.length), 2);
  await click("Cancel");
  await page.getByRole("button", { name: /Sessions 6/ }).click();
  const monitor = page.getByRole("switch", { name: "Session alerts" });
  await monitor.check();
  await page.getByText(/Blue Moon \/ Account changed/).waitFor();
  await shot("account-change");
  await click("Recover Blue Moon");
  assert.equal(
    await page.getByLabel("Recover Blue Moon", { exact: true }).isChecked(),
    true,
  );
  assert.equal(
    await page.getByLabel("Recover Main", { exact: true }).isChecked(),
    false,
  );
  assert.deepEqual(await page.evaluate(() => window.closedPlayers), []);
  await click("Cancel");
  await monitor.uncheck();
  await page.evaluate(() => {
    window.alertType = "disconnected";
  });
  await monitor.check();
  await page.getByText(/Blue Moon \/ Disconnected/).waitFor();
  await click("Recover Blue Moon");
  assert.equal(
    await page.getByLabel("Recover Blue Moon", { exact: true }).isChecked(),
    true,
  );
  assert.deepEqual(await page.evaluate(() => window.closedPlayers), []);
  await click("Cancel");
  await monitor.uncheck();
  await click("Recover");
  for (const name of ["Blue Moon", "Main", "Skyline"])
    await page.getByLabel("Recover " + name, { exact: true }).check();
  await page.getByLabel("Saved game").selectOption("13000");
  await click("Relaunch");
  assert.deepEqual(await page.evaluate(() => window.closedPlayers), []);
  await page.getByLabel(/Close these 2 windows/).check();
  await page.getByLabel(/Launch next after Roblox logs/).uncheck();
  await shot("recover");
  await click("Relaunch");
  await page.getByText(/Check Blue Moon in Roblox/).waitFor({ timeout: 11000 });
  assert.deepEqual(
    await page.evaluate(() => window.closedPlayers),
    [30001, 30002],
  );
  assert.equal(await page.evaluate(() => window.requests.length), 3);
  await click("In game · Launch next");
  await page.getByText(/Check Main in Roblox/).waitFor({ timeout: 13000 });
  await click("In game · Launch next");
  await page.waitForFunction(() => window.requests.length === 5, null, {
    timeout: 9000,
  });
  assert.deepEqual(await page.evaluate(() => window.requests.slice(2)), [
    { id: "0", game: "13000", play: true, background: true, autoOpenId: 2 },
    { id: "1", game: "13000", play: true },
    { id: "2", game: "13000", play: true, background: true, autoOpenId: 3 },
  ]);
  await click("Cancel queue");
  await page.waitForFunction(() => window.finishedLaunches.includes(3));
  await page.evaluate(() => {
    window.networkDrop = true;
  });
  await monitor.check();
  const retry = page.getByRole("switch", { name: "Auto-reconnect" });
  assert.equal(await retry.isChecked(), false);
  await retry.check();
  await page.getByText(/Blue Moon \/ Disconnected/).waitFor();
  await page.getByText(/Blue Moon reconnected/).waitFor({ timeout: 42000 });
  assert.deepEqual(
    await page.evaluate(() => window.closedPlayers),
    [30001, 30002, 30003],
  );
  assert.deepEqual(await page.evaluate(() => window.requests[5]), {
    id: "0",
    game: "13000",
    play: true,
    background: true,
    autoOpenId: 4,
  });
  assert.ok(await page.evaluate(() => window.verifiedRetry > 30004));
  await monitor.uncheck();
  await page.getByRole("button", { name: /Games 4/ }).click();
  await automatic.uncheck();
  await page.reload();
  await page.getByRole("button", { name: /Games 4/ }).click();
  assert.equal(await automatic.isChecked(), false);
  await click("Performance");
  assert.equal(await background.isChecked(), true);
  assert.equal(await background.isDisabled(), true);
  await page.getByRole("button", { name: /Games 4/ }).click();
  await click("Launch all");
  await click("Launch 6");
  await page.waitForFunction(() => window.requests.length === 1);
  assert.deepEqual(await page.evaluate(() => window.requests[0]), {
    id: "0",
    game: "13000",
    play: true,
  });
  assert.equal(await automatic.isDisabled(), true);
  await button("Check manually").waitFor({ timeout: 12000 });
  await click("Check manually");
  await page.getByText(/Check Blue Moon in Roblox/).waitFor();
  await page
    .getByRole("button", { name: /Sessions/ })
    .first()
    .click();
  assert.equal(await button("Close all").isDisabled(), true);
  await click("Cancel queue");
  await page.getByRole("button", { name: /Sessions 5/ }).waitFor();
  await click("Close all");
  await page.evaluate(() => {
    window.residual = true;
  });
  await click("Close 5 windows");
  await page.getByText(/RobloxPlayerBeta.exe · PID 654/).waitFor();
  await page.evaluate(() => {
    window.residual = false;
  });
  await click("Cancel");
  await page.getByText("No open sessions").waitFor();
  assert.deepEqual(
    await page.evaluate(() => window.closedPlayers),
    [14160, 15280, 16400, 17520, 30001],
  );
  assert.equal(await button("Close all").isDisabled(), true);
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
  await page.evaluate(() => {
    const prev = window.__TAURI_INTERNALS__.invoke;
    window.attempts = 0;
    window.__TAURI_INTERNALS__.invoke = async (name, args) => {
      if (name === "snapshot")
        return {
          players: [],
          background: window.attempts < 3 ? [321] : [],
          active: window.attempts === 3,
        };
      if (name === "background_targets")
        return [{ pid: 321, created: "123456" }];
      if (name === "end_background") {
        window.confirmedTargets = args.targets;
        return 1;
      }
      if (name === "set_mode" && args.enabled) {
        if (++window.attempts < 3)
          throw "Roblox is still running in the background (PID 321). Wait for it to exit, then retry.";
        return;
      }
      return prev(name, args);
    };
  });
  await page
    .getByRole("heading", { name: "Roblox is still running" })
    .waitFor();
  await click("Close all");
  await page.getByText(/RobloxPlayerBeta.exe · PID 321/).waitFor();
  await click("Cancel");
  assert.equal(await page.evaluate(() => window.confirmedTargets), undefined);
  await click("Close all");
  await click("End 1 process");
  await page.waitForFunction(() => !!window.confirmedTargets);
  assert.deepEqual(await page.evaluate(() => window.confirmedTargets), [
    { pid: 321, created: "123456" },
  ]);
  const startWaiting = async () => {
    await click("Start multi-instance mode");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Start", exact: true })
      .click();
    await page.getByText(/Retrying every 3 seconds/).waitFor();
  };
  await startWaiting();
  await click("Cancel");
  await page.waitForTimeout(3300);
  assert.equal(await page.evaluate(() => window.attempts), 1);
  await startWaiting();
  await button("Stop").waitFor({ timeout: 8000 });
  assert.equal(await page.evaluate(() => window.attempts), 3);
  assert.deepEqual(errors, []);
  console.log(
    "Profile checks, selected launches, batch recovery, pause/resume and session controls passed",
  );
} finally {
  await browser.close();
}
