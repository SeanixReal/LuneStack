import { describe, it, expect, vi } from "vitest";
import {
  editSession,
  retryTarget,
  markRequest,
  recoveryTargets,
  closeForRecovery,
  closeAllPlayers,
  existingRequest,
  filterAccounts,
  reconcile,
  parsePlace,
  startQueue,
  waitForPlayer,
} from "./model";
const accounts = ["Blue", "Azure", "Sky"].map((label, i) => ({
  id: String(i),
  label,
  group: i === 2 ? "" : "Team",
  favorite: i === 0,
  embedded: true,
}));
describe("LuneStack", () => {
  it("retains aliases across status and order changes, never reuses a closed identity", () => {
    const a = { pid: 10, window: 40, minimized: false },
      b = { ...a, pid: 20 };
    const rows = reconcile([], [a, b]);
    rows[0].alias = "Demo";
    expect(reconcile(rows, [b, { ...a, minimized: true }])[0]).toMatchObject({
      alias: "Demo",
      minimized: true,
    });
    expect(reconcile(rows, [{ ...a, window: 42 }])[0].alias).toBe("");
  });
  it("keeps large place IDs exact, removes invites, rejects other hosts and flags", () => {
    expect(
      parsePlace(
        "https://www.roblox.com/games/92345678901234567/example?invite=abc",
      ),
    ).toBe("92345678901234567");
    for (const s of [
      "0",
      "-1",
      "https://roblox.com.example/games/6",
      "1 --flag",
      "9223372036854775808",
    ])
      expect(() => parsePlace(s)).toThrow();
  });
  it("combines label, group, and favorite filters", () => {
    expect(filterAccounts(accounts, "tea", "", true)).toEqual([accounts[0]]);
    expect(filterAccounts(accounts, "", "Team", false)).toHaveLength(2);
  });
  it("opens pages in order and cancels pending launches", async () => {
    vi.useFakeTimers();
    const run = vi.fn(async () => {}),
      progress = vi.fn();
    const cancel = startQueue(
      { accounts, game: "123" },
      run,
      progress,
      () => {},
    );
    await vi.advanceTimersByTimeAsync(1499);
    expect(run).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(run).toHaveBeenLastCalledWith(accounts[1], "123");
    cancel();
    await vi.runAllTimersAsync();
    expect(run).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });
  it("can pause between launches, then cancel without dispatching a pending profile", async () => {
    vi.useFakeTimers();
    try {
      let paused = false;
      const run = vi.fn(async () => {});
      const cancel = startQueue(
        { accounts, game: "1" },
        run,
        () => {},
        () => {},
        () => paused,
      );
      paused = true;
      await vi.advanceTimersByTimeAsync(5000);
      expect(run).toHaveBeenCalledTimes(1);
      paused = false;
      await vi.advanceTimersByTimeAsync(250);
      expect(run).toHaveBeenCalledTimes(2);
      paused = true;
      cancel();
      await vi.runAllTimersAsync();
      expect(run).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
  it("halts a failed queue", async () => {
    const fail = vi.fn(),
      progress = vi.fn();
    startQueue(
      { accounts, game: null },
      async () => {
        throw "Edge unavailable";
      },
      progress,
      fail,
    );
    await Promise.resolve();
    expect(fail).toHaveBeenCalledWith("Edge unavailable");
    expect(progress).toHaveBeenLastCalledWith(0);
  });
});

describe("Batch recovery", () => {
  const players = [1, 2, 3, 4].map((pid) => ({
    pid,
    window: 500 + pid,
    minimized: false,
  }));
  const rows = reconcile([], players).map((row, i) => ({
    ...row,
    requestedBy: accounts[i]?.id,
    alias: "Blue",
  }));
  it("drops a profile when Roblox replaces a window until someone explicitly links it", () => {
    const replaced = { ...players[0], window: 1234 };
    const next = reconcile(rows, [replaced]);
    expect(recoveryTargets(next, accounts)).toEqual([]);
    const linked = editSession(next, replaced, "New session", accounts[2].id);
    expect(recoveryTargets(linked, accounts)).toMatchObject([
      { window: 1234, manualLink: true, requestedBy: accounts[2].id },
    ]);
    expect(
      recoveryTargets(editSession(linked, replaced, "New session"), accounts),
    ).toEqual([]);
  });
  it("requests a normal close only for selected, linked windows", async () => {
    let current = players;
    const targets = recoveryTargets(rows, [accounts[0], accounts[2]]);
    const close = vi.fn(async (s: (typeof players)[number]) => {
      current = current.filter((p) => p.pid !== s.pid);
    });
    expect(
      await closeForRecovery(players, targets, close, async () => current),
    ).toEqual([players[1], players[3]]);
    expect(close.mock.calls.map(([s]) => s.pid)).toEqual([1, 3]);
  });
  it("refuses a replacement window or ambiguous profile", async () => {
    expect(() => recoveryTargets([...rows, rows[0]], accounts)).toThrow(
      "Several",
    );
    const close = vi.fn(async () => {});
    await expect(
      closeForRecovery(players, [rows[0]], close, async () => [
        { ...players[0], window: 999 },
        ...players.slice(1),
      ]),
    ).rejects.toThrow("changed");
    expect(close).not.toHaveBeenCalled();
  });
  it("does not retry a close or proceed while a selected window remains", async () => {
    vi.useFakeTimers();
    try {
      const close = vi.fn(async () => {});
      const result = expect(
        closeForRecovery(players, [rows[0]], close, async () => players),
      ).rejects.toThrow("Still waiting");
      await vi.runAllTimersAsync();
      await result;
      expect(close).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
describe("Close all", () => {
  const a = { pid: 1, window: 10, minimized: true };
  const b = { pid: 2, window: 20, minimized: false };
  const replacement = { ...a, window: 11 };
  it("rejects a changed window set before dispatch", async () => {
    const close = vi.fn(async () => {});
    await expect(
      closeAllPlayers([a], close, async () => [replacement]),
    ).rejects.toThrow("changed");
    expect(close).not.toHaveBeenCalled();
  });
  it("retries only original survivors, including minimized players", async () => {
    vi.useFakeTimers();
    try {
      const close = vi.fn(async (_player: typeof a) => {});
      const result = closeAllPlayers([a, b], close, async () => {
        if (!close.mock.calls.length) return [b, a];
        return close.mock.calls.length === 2 ? [b, replacement] : [replacement];
      });
      await vi.runAllTimersAsync();
      expect(await result).toBe(0);
      expect(close.mock.calls).toEqual([[a], [b], [b]]);
    } finally {
      vi.useRealTimers();
    }
  });
  it("reports survivors after two normal close attempts and continues past failures", async () => {
    vi.useFakeTimers();
    try {
      const close = vi.fn(async (p: typeof a) => {
        if (p.pid === a.pid) throw Error("blocked");
      });
      const result = closeAllPlayers([a, b], close, async () =>
        close.mock.calls.length ? [a] : [a, b],
      );
      await vi.runAllTimersAsync();
      expect(await result).toBe(1);
      expect(close.mock.calls).toEqual([[a], [b], [a]]);
    } finally {
      vi.useRealTimers();
    }
  });
});
describe("Launch detection", () => {
  const player = { pid: 1, window: 100, minimized: false };
  it("blocks only a repeat request tied to a still-open window", () => {
    const rows = markRequest([], player, accounts[0].id);
    rows[0].alias = accounts[1].label;
    const changed = reconcile(rows, [{ ...player, minimized: true }]);
    expect(existingRequest(changed, [player], accounts)).toEqual(accounts[0]);
    expect(existingRequest(changed, [player], [accounts[1]])).toBeUndefined();
    expect(
      existingRequest(changed, [{ ...player, window: 101 }], accounts),
    ).toBeUndefined();
    expect(
      existingRequest(reconcile(rows, []), [player], accounts),
    ).toBeUndefined();
  });
  it("gives a human challenge time without expiring or replaying the request", async () => {
    vi.useFakeTimers();
    try {
      let paused = true;
      const poll = vi.fn(async () => [player]);
      const result = waitForPlayer(
        [],
        poll,
        new AbortController().signal,
        () => paused,
      );
      await vi.advanceTimersByTimeAsync(120000);
      expect(poll).not.toHaveBeenCalled();
      paused = false;
      await vi.advanceTimersByTimeAsync(4000);
      expect(await result).toEqual(player);
    } finally {
      vi.useRealTimers();
    }
  });
  it("waits for four consecutive polls of a single new process", async () => {
    vi.useFakeTimers();
    try {
      const poll = vi
        .fn(async () => [player])
        .mockResolvedValueOnce([] as (typeof player)[]);
      const found = waitForPlayer([], poll, new AbortController().signal);
      await vi.advanceTimersByTimeAsync(5000);
      expect(await found).toEqual(player);
      expect(poll).toHaveBeenCalledTimes(5);
    } finally {
      vi.useRealTimers();
    }
  });
  it("stops on disappearance, ambiguity or timeout, and honors cancellation", async () => {
    vi.useFakeTimers();
    try {
      const ctl = new AbortController();
      const checks = [
        expect(
          waitForPlayer([player], async () => [], ctl.signal),
        ).rejects.toThrow("closed"),
        expect(
          waitForPlayer(
            [],
            async () => [player, { ...player, pid: 2 }],
            ctl.signal,
          ),
        ).rejects.toThrow("Multiple"),
        expect(waitForPlayer([], async () => [], ctl.signal)).rejects.toThrow(
          "No new player",
        ),
      ];
      const cancelled = new AbortController();
      const result = waitForPlayer([], async () => [player], cancelled.signal);
      cancelled.abort();
      await vi.runAllTimersAsync();
      await Promise.all(checks);
      expect(await result).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });
});

it("only retries a unique built-in launch after two consecutive network loss checks", () => {
  const player = { pid: 10, window: 40, minimized: false };
  const rows = markRequest([], player, "0", "123");
  const lib = { accounts, games: [{ id: "123", name: "Example" }] };
  const loss = new Set(["10-40"]);
  expect(retryTarget(rows, lib, loss, loss)?.game.id).toBe("123");
  expect(retryTarget(rows, lib, new Set(), loss)).toBeUndefined();
  expect(retryTarget(rows, lib, loss, new Set())).toBeUndefined();
  expect(retryTarget(rows, { ...lib, games: [] }, loss, loss)).toBeUndefined();
  expect(
    retryTarget(
      rows,
      { ...lib, accounts: [{ ...accounts[0], embedded: false }] },
      loss,
      loss,
    ),
  ).toBeUndefined();
  expect(retryTarget([...rows, ...rows], lib, loss, loss)).toBeUndefined();
  expect(
    retryTarget(editSession(rows, player, "", "1"), lib, loss, loss),
  ).toBeUndefined();
  expect(
    retryTarget(markRequest([], player, "0"), lib, loss, loss),
  ).toBeUndefined();
});
