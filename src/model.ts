export type Account = {
  id: string;
  label: string;
  group: string;
  favorite: boolean;
  embedded: boolean;
};
export type Game = { id: string; name: string };
export type Library = { accounts: Account[]; games: Game[] };
export type Player = { pid: number; window: number; minimized: boolean };
export type Session = Player & {
  number: number;
  alias: string;
  requestedBy?: string;
};
export type Snapshot = {
  players: Player[];
  active: boolean;
  background: number[];
};
export const key = (p: Player) => p.pid + "-" + p.window;
export function reconcile(rows: Session[], players: Player[]) {
  const fresh = new Map(players.map((p) => [key(p), p]));
  const result = rows
    .filter((r) => fresh.has(key(r)))
    .map((r) => ({ ...r, ...fresh.get(key(r))! }));
  let number = Math.max(0, ...result.map((s) => s.number));
  const found = new Set(result.map(key));
  for (const p of players)
    if (!found.has(key(p))) result.push({ ...p, number: ++number, alias: "" });
  return result;
}
// A request is associated with a window only for this dashboard lifetime.
// No account identity is inferred from a nickname, PID alone or window title.
export function markRequest(
  rows: Session[],
  player: Player,
  accountId: string,
) {
  const updated = rows.some((r) => key(r) === key(player))
    ? rows
    : reconcile(rows, [...rows, player]);
  return updated.map((r) =>
    key(r) === key(player) ? { ...r, requestedBy: accountId } : r,
  );
}
export function existingRequest(
  rows: Session[],
  current: Player[],
  list: Account[],
) {
  const live = new Set(current.map(key));
  return list.find((a) =>
    rows.some((r) => r.requestedBy === a.id && live.has(key(r))),
  );
}
export function parsePlace(text: string) {
  const match = text
    .trim()
    .match(
      /^(?:https:\/\/(?:www\.)?roblox\.com\/games\/([0-9]+)(?:[/?#].*)?|([0-9]+))$/i,
    );
  if (!match)
    throw Error("Enter a place ID or a public roblox.com/games link.");
  const n = BigInt(match[1] || match[2]);
  if (n <= 0n || n > 9223372036854775807n)
    throw Error("That place ID is out of range.");
  return String(n);
}
export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => Array.from(w)[0])
    .join("")
    .toUpperCase();
export function filterAccounts(
  list: Account[],
  search: string,
  group: string,
  stars: boolean,
) {
  const q = search.toLowerCase().trim();
  return list.filter(
    (a) =>
      (!stars || a.favorite) &&
      (!group || a.group === group) &&
      [a.label, a.group].some((s) => s.toLowerCase().includes(q)),
  );
}
export type Queue = { accounts: Account[]; game: string | null };
// Require a new player PID to survive several polls before dispatching another
// account. A new window is evidence of a launch, not proof of an in-game login.
export async function waitForPlayer(
  before: Player[],
  poll: () => Promise<Player[]>,
  signal: AbortSignal,
  paused: () => boolean = () => false,
) {
  const original = new Set(before.map((p) => p.pid));
  let candidate = "",
    consecutive = 0;
  for (let i = 0; i < 90 && !signal.aborted;) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    if (signal.aborted) return;
    if (paused()) {
      consecutive = 0;
      continue;
    }
    const players = await poll();
    if (signal.aborted) return;
    if (paused()) {
      consecutive = 0;
      continue;
    }
    i++;
    if (before.some((p) => !players.some((x) => key(x) === key(p))))
      throw Error("An earlier player closed. Queue stopped.");
    const fresh = players.filter((p) => !original.has(p.pid));
    if (fresh.length > 1)
      throw Error(
        "Multiple new players appeared. Check Sessions before retrying.",
      );
    const identity = fresh.length ? key(fresh[0]) : "";
    consecutive = identity && candidate === identity ? consecutive + 1 : 1;
    candidate = identity;
    if (identity && consecutive >= 4) return fresh[0];
  }
  if (!signal.aborted)
    throw Error(
      "No new player detected. Check the Roblox window for a prompt, or open the regular game page.",
    );
}
export function startQueue(
  queue: Queue,
  run: (a: Account, g: string | null) => Promise<void>,
  progress: (n: number) => void,
  fail: (msg: string) => void,
  paused: () => boolean = () => false,
) {
  let cancelled = false,
    i = 0,
    t: ReturnType<typeof setTimeout>;
  async function next() {
    if (cancelled) return;
    if (paused()) {
      t = setTimeout(next, 250);
      return;
    }
    try {
      await run(queue.accounts[i++], queue.game);
    } catch (e) {
      if (!cancelled) {
        fail(String(e));
        progress(0);
      }
      return;
    }
    if (cancelled) return;
    progress(queue.accounts.length - i);
    if (i < queue.accounts.length) t = setTimeout(next, 1500);
  }
  if (queue.accounts.length) {
    progress(queue.accounts.length);
    void next();
  }
  return () => {
    cancelled = true;
    clearTimeout(t);
  };
}
