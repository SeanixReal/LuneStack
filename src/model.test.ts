import { describe, it, expect, vi } from "vitest";
import { filterAccounts, reconcile, parsePlace, startQueue } from "./model";
const accounts = ["Blue", "Azure", "Sky"].map((label, i) => ({
  id: String(i),
  label,
  group: i === 2 ? "" : "Team",
  favorite: i === 0,
}));
describe("Offline Multi", () => {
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
