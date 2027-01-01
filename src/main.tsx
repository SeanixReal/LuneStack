import { createRoot } from "react-dom/client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  AppWindow,
  LifeBuoy,
  Users,
  Gamepad2,
  Gauge,
  ScrollText,
  MemoryStick,
  Monitor,
  Square,
  Minus,
  X,
  Play,
  SquareStop,
  Grid2X2,
  Focus,
  Pencil,
  Maximize2,
  Minimize2,
  Plus,
  Search,
  Star,
  Trash2,
  ExternalLink,
  ArrowRight,
  AlertTriangle,
  LayoutGrid,
  ChevronDown,
} from "lucide-react";
import {
  type Library,
  type Account,
  type Game,
  type Snapshot,
  type Session,
  initials,
  reconcile,
  markRequest,
  retryTarget,
  editSession,
  existingRequest,
  recoveryTargets,
  closeAllPlayers,
  closeForRecovery,
  sameWindows,
  parsePlace,
  filterAccounts,
  key,
  startQueue,
  waitForPlayer,
} from "./model";
import { Logs } from "./Logs";
import "./style.css";
const pages = [
  { name: "Sessions", icon: AppWindow },
  { name: "Accounts", icon: Users },
  { name: "Games", icon: Gamepad2 },
  { name: "Performance", icon: Gauge },
  { name: "Logs", icon: ScrollText },
];
const win = getCurrentWindow();
const autoOpenKey = "automaticallyOpenRoblox";
function savedAutoOpen() {
  try {
    return localStorage.getItem(autoOpenKey) !== "off";
  } catch {
    return false;
  }
}
type Prompt = {
  title: string;
  body?: ReactNode;
  action: string;
  busyAction?: string;
  retryBackground?: boolean;
  danger?: boolean;
  preview?: (form: FormData) => Promise<void>;
  fields?: {
    name: string;
    label: string;
    value?: string;
    optional?: boolean;
    long?: boolean;
    choices?: string[];
    options?: Record<string, string>;
    locked?: boolean;
  }[];
  submit: (form: FormData) => Promise<void> | void;
};
function Modal({ prompt, close }: { prompt: Prompt; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const waiting =
    prompt.retryBackground &&
    error.startsWith("Roblox is still running in the background (PID ");
  useEffect(() => {
    if (!waiting || busy) return;
    const timer = window.setTimeout(
      () => dialog.current?.querySelector("form")?.requestSubmit(),
      3000,
    );
    return () => window.clearTimeout(timer);
  }, [busy, waiting]);
  return (
    <dialog
      ref={dialog}
      aria-labelledby="modal-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          try {
            await prompt.submit(new FormData(e.currentTarget));
            close();
          } catch (e) {
            setError(String(e));
            setBusy(false);
          }
        }}
      >
        <h2 id="modal-title">{prompt.title}</h2>
        {prompt.body && <div className="body">{prompt.body}</div>}
        {prompt.fields?.map((f) => (
          <label key={f.name}>
            {f.label}
            {f.options ? (
              <select
                required={!f.optional}
                name={f.name}
                defaultValue={f.value}
              >
                {Object.entries(f.options).map(([key, text]) => (
                  <option key={key} value={key}>
                    {text}
                  </option>
                ))}
              </select>
            ) : (
              <input
                autoComplete="off"
                placeholder={f.optional ? "Optional" : ""}
                required={!f.optional}
                name={f.name}
                maxLength={f.long ? 512 : 32}
                defaultValue={f.value}
                readOnly={f.locked}
                list={f.choices ? f.name + "-choices" : undefined}
              />
            )}
            {f.choices && (
              <datalist id={f.name + "-choices"}>
                {f.choices.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            )}
          </label>
        ))}
        {waiting ? (
          <p role="status">
            Roblox is still running without a game window. Retrying every 3
            seconds until it releases the locks. Cancel to stop waiting.
          </p>
        ) : (
          error && <p role="alert">{error}</p>
        )}
        <footer>
          {prompt.preview && (
            <button
              type="button"
              className="link"
              disabled={busy}
              onClick={async (e) => {
                const form = e.currentTarget.form!;
                setBusy(true);
                setError("");
                try {
                  await prompt.preview!(new FormData(form));
                } catch (err) {
                  setError(String(err));
                } finally {
                  setBusy(false);
                }
              }}
            >
              Check profile
            </button>
          )}
          <button disabled={busy} type="button" onClick={close}>
            Cancel
          </button>
          <button
            disabled={busy}
            className={prompt.danger ? "danger" : "primary"}
          >
            {busy && prompt.busyAction ? prompt.busyAction : prompt.action}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
function AutoAdvance() {
  return (
    <label className="tick">
      <input type="checkbox" name="advance" defaultChecked />
      Launch next after Roblox logs a game join
    </label>
  );
}
function RecoveryProfiles({
  initial,
  accounts,
  rows,
}: {
  initial?: string;
  accounts: Account[];
  rows: Session[];
}) {
  const [selected, select] = useState<string[]>(initial ? [initial] : []);
  const linked = rows.filter(
    (r) => r.requestedBy && selected.includes(r.requestedBy),
  );
  const [issue, report] = useState("");
  return (
    <>
      <p>Select only the profiles that need to rejoin.</p>
      <div className="recovery-list">
        {accounts.map((a) => {
          const row = rows.find((r) => r.requestedBy === a.id);
          return (
            <div className="recovery-entry" key={a.id}>
              <label className="tick">
                <input
                  type="checkbox"
                  name="account"
                  aria-label={"Recover " + a.label}
                  value={a.id}
                  checked={selected.includes(a.id)}
                  onChange={(e) =>
                    select(
                      e.target.checked
                        ? [...selected, a.id]
                        : selected.filter((id) => id !== a.id),
                    )
                  }
                />
                <span>
                  {a.label}
                  <small>
                    {a.embedded ? "Built-in" : "Edge"}
                    {row ? " · PID " + row.pid : ""}
                  </small>
                </span>
              </label>
              {row && (
                <button
                  type="button"
                  className="icon"
                  title={"Focus " + a.label}
                  onClick={() =>
                    invoke("control", {
                      pid: row.pid,
                      window: row.window,
                      action: "focus",
                    }).catch((err) => report(String(err)))
                  }
                >
                  <Focus />
                </button>
              )}
            </div>
          );
        })}
      </div>
      {issue && <p role="alert">{issue}</p>}
      {linked.length > 0 && (
        <label key={selected.join(",")} className="tick close-selected">
          <input type="checkbox" required name="closeLinked" />
          Close{" "}
          {linked.length === 1
            ? "this window"
            : "these " + linked.length + " windows"}{" "}
          first (PID {linked.map((r) => r.pid).join(", ")}). This ends those
          sessions.
        </label>
      )}
      {selected.length > 1 && <AutoAdvance />}
    </>
  );
}
function App() {
  const [page, go] = useState(0);
  const [lib, setLib] = useState<Library>({ accounts: [], games: [] }),
    { accounts, games } = lib;
  const [rows, setRows] = useState<Session[]>([]),
    [active, setActive] = useState(false),
    [bg, setBg] = useState<number[]>([]);
  const [layout, setLayout] = useState("grid"),
    [picked, pick] = useState<string[]>([]),
    [game, setGame] = useState("");
  const [q, search] = useState(""),
    [group, filter] = useState(""),
    [stars, favorites] = useState(false);
  const [notice, notify] = useState(""),
    [loadError, loadFailed] = useState(""),
    [scanError, scanFailed] = useState("");
  const [modal, ask] = useState<Prompt | null>(null),
    [remaining, setRemaining] = useState(0);
  const [retryOn, setRetryOn] = useState(false);
  const [closingRetry, setClosingRetry] = useState("");
  const previousLoss = useRef(new Set<string>());
  const onLoss = useRef((_loss: Set<string>) => {});
  const recovering = useRef(false);
  const [watch, setWatch] = useState(false);
  const [alerts, setAlerts] = useState<Record<string, string>>({});
  const blocked = useRef(new Set<string>());
  useEffect(() => {
    let stopped = false;
    let timer: number;
    if (!watch) {
      setAlerts({});
      setRetryOn(false);
      previousLoss.current.clear();
      blocked.current.clear();
      return;
    }
    async function inspect() {
      try {
        const notices = await invoke<
          (Snapshot["players"][number] & { reason: string; retry?: boolean })[]
        >("session_alerts", { enabled: true });
        if (stopped) return;
        const current = Object.fromEntries(
          notices.map((p) => [key(p), p.reason]),
        );
        blocked.current = new Set(Object.keys(current));
        setAlerts(current);
        onLoss.current(
          new Set(
            notices
              .filter((p) => p.retry && p.reason === "disconnected")
              .map(key),
          ),
        );
      } catch {
        if (!stopped) {
          notify("Session alerts unavailable.");
          setWatch(false);
        }
      }
      if (!stopped) timer = window.setTimeout(inspect, 10000);
    }
    void inspect();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      void invoke("session_alerts", { enabled: false }).catch(() => {});
    };
  }, [watch]);
  const [antiAfk, setAntiAfk] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [afkResult, setAfkResult] = useState("");
  const immediate = useRef(false);
  useEffect(() => {
    if (!antiAfk || remaining) return;
    let cancelled = false;
    async function check() {
      const players = await invoke<Snapshot["players"]>(
        "playing_windows",
      ).catch(() => []);
      if (cancelled) return;
      const candidates = players.filter((p) => !blocked.current.has(key(p)));
      let sent = 0,
        reason = "";
      if (focusMode) {
        try {
          [sent, reason] = await invoke<[number, string]>("focus_space", {
            players: candidates.map((p) => [p.pid, p.window]),
          });
        } catch {
          reason = "Focus mode unavailable";
        }
      } else {
        for (const { pid, window: handle } of candidates) {
          if (cancelled) return;
          if (
            await invoke("control", {
              pid,
              window: handle,
              action: "space",
            }).then(
              () => true,
              () => false,
            )
          )
            sent++;
        }
      }
      if (!cancelled)
        setAfkResult(
          "Last check: " + sent + " sent" + (reason ? " · " + reason : ""),
        );
    }
    const first =
      focusMode && immediate.current
        ? window.setTimeout(() => {
            immediate.current = false;
            void check();
          }, 350)
        : undefined;
    const timer = window.setInterval(check, (focusMode ? 15 : 10) * 60 * 1000);
    return () => {
      cancelled = true;
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [antiAfk, remaining, focusMode]);
  const [paused, setPaused] = useState(false);
  const [background, setBackground] = useState(() => {
    try {
      return localStorage.getItem("backgroundLaunch") === "on";
    } catch {
      return false;
    }
  });
  const [autoOpen, setAutoOpen] = useState(savedAutoOpen);
  const launchSequence = useRef(0);
  const [reviewing, review] = useState("");
  const manualCheck = useRef(false);
  const [checking, setChecking] = useState(false);
  const pauseRef = useRef(false);
  const pause = (value: boolean) => {
    if (!value) review("");
    pauseRef.current = value;
    setPaused(value);
  };
  const isPaused = () => pauseRef.current;
  const progress = (count: number) => {
    setRemaining(count);
    if (!count) {
      pause(false);
      setChecking(false);
    }
  };
  const [launchStatus, status] = useState("");
  const cancel = useRef(() => {}),
    scanNo = useRef(0);
  const groups = Array.from(
    new Set(accounts.map((a) => a.group).filter(Boolean)),
  ).sort();
  const shown = filterAccounts(
    accounts,
    q,
    groups.includes(group) ? group : "",
    stars,
  );
  const selected = accounts.filter((a) => picked.includes(a.id)),
    target = games.find((g) => g.id === game);
  const clearFilters = () => {
    search("");
    filter("");
    favorites(false);
  };
  const fail = (e: unknown) => notify(String(e));
  async function refresh() {
    const no = ++scanNo.current;
    try {
      const s = await invoke<Snapshot>("snapshot");
      if (no !== scanNo.current) return;
      setRows((prev) => reconcile(prev, s.players));
      setActive(s.active);
      setBg(s.background);
      scanFailed("");
    } catch (e) {
      scanFailed(String(e));
    }
  }
  async function load() {
    try {
      setLib(await invoke<Library>("library"));
      loadFailed("");
    } catch (e) {
      loadFailed(String(e));
    }
  }
  useEffect(() => {
    void refresh();
    void load();
    const handle = setInterval(refresh, 2000);
    const off = listen("confirm-exit", () =>
      ask({
        title: "Stop and exit?",
        body: "Extra Roblox windows may close. Pending launches will stop.",
        action: "Exit",
        danger: true,
        submit: async () => {
          cancel.current();
          await invoke("set_mode", { enabled: false });
          await win.destroy();
        },
      }),
    );
    return () => {
      clearInterval(handle);
      cancel.current();
      void off.then((f) => f());
    };
  }, []);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => notify(""), 6200);
    return () => clearTimeout(t);
  }, [notice]);
  const update = async (cmd: string, args: Record<string, unknown>) => {
    const data = await invoke<Library>(cmd, args);
    setLib(data);
    pick((prev) => prev.filter((id) => data.accounts.some((a) => a.id === id)));
  };
  function edit(a?: Account) {
    ask({
      title: a ? "Edit account" : "Add account",
      action: a ? "Save changes" : "Add account",
      body: a ? "Switching browsers requires a new sign-in." : undefined,
      fields: [
        { name: "label", label: "Nickname", value: a?.label },
        {
          name: "group",
          label: "Group",
          value: a?.group,
          optional: true,
          choices: groups,
        },
        {
          name: "profile",
          label: "Browser",
          value: a && !a.embedded ? "edge" : "embedded",
          options: {
            embedded: "Built-in",
            edge: "Microsoft Edge",
          },
        },
        {
          name: "entry",
          label: "After saving",
          value: a ? "save" : "login",
          options: {
            login: "Sign in on Roblox",
            signup: "Sign up on Roblox",
            save: "Save only",
          },
        },
      ],
      submit: async (f) => {
        const data = await invoke<Library>("save_account", {
          id: a?.id ?? null,
          label: f.get("label"),
          group: f.get("group"),
          favorite: a?.favorite ?? false,
          embedded: f.get("profile") === "embedded",
        });
        setLib(data);
        clearFilters();
        const entry = f.get("entry");
        const saved = data.accounts.find(
          (item) => item.label === String(f.get("label")).trim(),
        );
        if (saved && entry !== "save") {
          try {
            await invoke("open_account", { id: saved.id, entry });
          } catch (err) {
            fail("Account saved. " + String(err));
          }
        }
      },
    });
  }
  function saveGame(g?: Game) {
    ask({
      title: g ? "Rename game" : "Save game",
      action: "Save game",
      fields: [
        { name: "name", label: "Game name", value: g?.name },
        {
          name: "place",
          label: "Place ID or public game link",
          value: g?.id,
          long: true,
          locked: !!g,
        },
      ],
      submit: async (f) => {
        const id = parsePlace(String(f.get("place")));
        if (!g && games.some((x) => x.id === id))
          throw Error("That place is already saved.");
        await update("save_game", { id, name: f.get("name") });
        setGame(id);
      },
    });
  }
  function rename(s: Session) {
    ask({
      title: "Edit nickname",
      body: "A recovery link won’t change who’s signed in.",
      action: "Save",
      fields: [
        {
          name: "alias",
          label: "Window nickname",
          optional: true,
          value: s.alias,
          choices: accounts.map((a) => a.label),
        },
        {
          name: "link",
          label: "Recovery profile",
          optional: true,
          value: s.requestedBy ?? "",
          options: Object.fromEntries([
            ["", "Unlinked"],
            ...accounts
              .filter(
                (a) =>
                  !rows.some(
                    (other) =>
                      key(other) !== key(s) && other.requestedBy === a.id,
                  ),
              )
              .map((a) => [a.id, a.label]),
          ]),
        },
      ],
      submit: async (f) => {
        const current = await invoke<Snapshot>("snapshot");
        if (!current.players.some((p) => key(p) === key(s)))
          throw Error("Window closed. Check Sessions.");
        const id = String(f.get("link") || "") || undefined;
        setRows((prev) =>
          editSession(prev, s, String(f.get("alias")).trim(), id),
        );
      },
    });
  }
  function mode() {
    ask({
      title: active
        ? "Stop multi-instance mode?"
        : "Start multi-instance mode?",
      body: active
        ? "Other Roblox windows may close."
        : "Close Roblox first. Using multiple instances may put your account at risk.",
      retryBackground: !active,
      action: active ? "Stop" : "Start",
      danger: active,
      submit: async () => {
        await invoke("set_mode", { enabled: !active });
        await refresh();
      },
    });
  }
  function launch(list: Account[], batch = false) {
    const begin = () => {
      status("");
      cancel.current = startQueue(
        { accounts: list, game: target?.id ?? null },
        async (a, id) => {
          await invoke("open_account", { id: a.id, game: id });
          notify("Opening " + a.label + ". Verify the account before playing.");
        },
        progress,
        fail,
        isPaused,
      );
    };
    if (!batch) begin();
    else
      ask({
        title: "Open " + list.length + " profiles?",
        body: (
          <>
            <strong>{target?.name || "Roblox home"}</strong>
            <p>{list.map((a) => a.label).join(" · ")}</p>Pages open 1.5 seconds
            apart. Check the account and press Play on Roblox.
          </>
        ),
        action: "Open selected",
        submit: begin,
      });
  }
  async function offerBackground(afterClose = false) {
    const targets =
      await invoke<{ pid: number; created: string }[]>("background_targets");
    if (!targets.length) {
      if (!afterClose)
        notify(
          "No windowless Roblox players found. Check for a startup screen or dialog.",
        );
      await refresh();
      return;
    }
    ask({
      title: "End background Roblox players?",
      body: (
        <>
          <p>
            RobloxPlayerBeta.exe · PID {targets.map((t) => t.pid).join(", ")}
          </p>
          Force closing can interrupt startup or shutdown. Players with visible
          windows are skipped.
        </>
      ),
      danger: true,
      action:
        targets.length === 1
          ? "End 1 process"
          : "End " + targets.length + " processes",
      busyAction: "Ending…",
      submit: async () => {
        const count = await invoke<number>("end_background", { targets });
        await refresh();
        notify(
          "Ended " +
            count +
            " of " +
            targets.length +
            " background players." +
            (count < targets.length
              ? " Some changed, exited or couldn’t be closed."
              : ""),
        );
      },
    });
  }
  function closeAll() {
    if (remaining || scanError) return;
    if (!rows.length) {
      void offerBackground().catch(fail);
      return;
    }
    const count = rows.length;
    ask({
      title:
        count === 1
          ? "Close Roblox?"
          : "Close all " + count + " Roblox windows?",
      body: "This disconnects your games, including minimized sessions. LuneStack stays open.",
      action: count === 1 ? "Close window" : "Close " + count + " windows",
      busyAction: "Closing…",
      danger: true,
      submit: async () => {
        try {
          const left = await closeAllPlayers(
            rows,
            ({ pid, window }) =>
              invoke("control", { pid, window, action: "close" }),
            async () => (await invoke<Snapshot>("snapshot")).players,
          );
          notify(
            left
              ? left +
                  (left === 1 ? " window is" : " windows are") +
                  " still open. Check Roblox."
              : "Closed " +
                  count +
                  (count === 1 ? " Roblox window." : " Roblox windows."),
          );
          if (!left && (await invoke<Snapshot>("snapshot")).background.length)
            await offerBackground(true);
        } finally {
          await refresh();
        }
      },
    });
  }
  function recover(initialProfile?: string) {
    if (remaining) return;
    const resolve = (form: FormData) => {
      const ids = new Set(form.getAll("account"));
      const list = accounts.filter((a) => ids.has(a.id));
      if (!list.length) throw Error("Choose at least one profile.");
      return list;
    };
    ask({
      title: "Recover sessions",
      body: (
        <RecoveryProfiles
          initial={initialProfile}
          accounts={accounts}
          rows={rows}
        />
      ),
      fields: [
        {
          name: "place",
          label: "Saved game",
          value: target?.id ?? (games.length === 1 ? games[0].id : ""),
          options: Object.fromEntries([
            ["", "Choose a game"],
            ...games.map((g) => [g.id, g.name]),
          ]),
        },
      ],
      action: "Relaunch",
      preview: async (form) => {
        const list = resolve(form);
        if (list.length !== 1)
          throw Error("Select one profile to check its username.");
        await invoke("open_account", {
          id: list[0].id,
          game: null,
          play: false,
        });
      },
      submit: async (form) => {
        const list = resolve(form);
        const destination = games.find((g) => g.id === form.get("place"));
        if (!destination) throw Error("Save a game on the Games tab first.");
        const initial = await invoke<Snapshot>("snapshot");
        const needsMode = list.length > 1 || initial.players.length > 0;
        if (needsMode && !initial.active)
          throw Error("Start multi-instance mode first.");
        if (!sameWindows(rows, initial.players))
          throw Error("Windows changed. Reopen Recover.");
        const linked = recoveryTargets(rows, list);
        if (linked.length && !form.has("closeLinked"))
          throw Error("Confirm which windows to close first.");
        const keep = await closeForRecovery(
          initial.players,
          linked,
          (row) =>
            invoke("control", {
              pid: row.pid,
              window: row.window,
              action: "close",
            }),
          async () => (await invoke<Snapshot>("snapshot")).players,
        );
        await beginLaunch(
          list,
          destination,
          needsMode,
          initial.active,
          form.has("advance"),
          keep,
        );
      },
    });
  }
  function play(list: Account[], destination: Game, all = false) {
    if (!list.length || remaining) return;
    const needsMode = list.length > 1 || rows.length > 0;
    ask({
      title:
        list.length === 1
          ? "Launch via " + list[0].label + "?"
          : all
            ? "Launch all accounts?"
            : "Launch selected accounts?",
      preview:
        list.length === 1
          ? async () => {
              await invoke("open_account", {
                id: list[0].id,
                game: null,
                play: false,
              });
            }
          : undefined,
      body: (
        <>
          <strong>{destination.name}</strong>
          {list.length === 1 ? (
            <p>
              {list[0].embedded ? "Built-in" : "Edge"} profile · Check the
              Roblox username if unsure.
            </p>
          ) : (
            <p>
              {list.length} profiles · {list.map((a) => a.label).join(" · ")}
            </p>
          )}
          {list.length > 1 && <AutoAdvance />}
          Launching an active account can disconnect it.
          {needsMode && !active && (
            <p>This starts multi-instance mode. Your account may be at risk.</p>
          )}
        </>
      ),
      action: "Launch " + list.length,
      submit: (form) =>
        beginLaunch(list, destination, needsMode, active, form.has("advance")),
    });
  }
  onLoss.current = (loss) => {
    const previous = previousLoss.current;
    previousLoss.current = new Set();
    if (
      !retryOn ||
      !autoOpen ||
      !watch ||
      !active ||
      remaining ||
      modal ||
      scanError ||
      loadError ||
      recovering.current
    )
      return;
    previousLoss.current = loss;
    const target = retryTarget(rows, lib, previous, loss);
    if (!target) return;
    previousLoss.current = new Set();
    recovering.current = true;
    const { row, account, game } = target;
    setClosingRetry(account.label);
    void (async () => {
      const before = await invoke<Snapshot>("snapshot");
      if (!before.active || !sameWindows(rows, before.players))
        throw Error("Players changed. Check Sessions.");
      let closed = false;
      const keep = await closeForRecovery(
        before.players,
        [row],
        async (p) => {
          const state = await invoke<string>("reconnect_player", {
            pid: p.pid,
            window: p.window,
            game: game.id,
            verify: false,
          });
          if (state !== "closing")
            throw Error(
              "Couldn’t confirm a network drop for " +
                account.label +
                ". Check Sessions.",
            );
          closed = true;
        },
        async () => (await invoke<Snapshot>("snapshot")).players,
      );
      if (!closed) throw Error("Player closed. Check Sessions.");
      await beginLaunch([account], game, true, true, false, keep, true);
    })()
      .catch((e) => {
        setRetryOn(false);
        status("Auto-reconnect stopped. " + String(e));
      })
      .finally(() => {
        recovering.current = false;
        setClosingRetry("");
      });
  };
  async function beginLaunch(
    list: Account[],
    destination: Game,
    needsMode: boolean,
    expectedActive: boolean,
    advance: boolean,
    keep?: Snapshot["players"],
    retry = false,
  ) {
    const initial = await invoke<Snapshot>("snapshot");
    if (keep && !sameWindows(keep, initial.players))
      throw Error("Players changed. Check Sessions.");
    let expected = initial.players;
    const duplicate = existingRequest(rows, initial.players, list);
    if (duplicate)
      throw Error(duplicate.label + " already has an open player.");
    if (!initial.active && (needsMode || initial.players.length)) {
      if (!needsMode || expectedActive)
        throw Error("Player state changed. Review Sessions and try again.");
      await invoke("set_mode", { enabled: true });
      await refresh();
    }
    const abort = new AbortController();
    let pendingOpen: number | undefined;
    const halt = startQueue(
      { accounts: list, game: destination.id },
      async (a, id) => {
        let snapshot = await invoke<Snapshot>("snapshot");
        while (isPaused() && !abort.signal.aborted) {
          await new Promise((resolve) => setTimeout(resolve, 250));
          if (!isPaused() && !abort.signal.aborted)
            snapshot = await invoke<Snapshot>("snapshot");
        }
        if (abort.signal.aborted) return;
        if (!sameWindows(expected, snapshot.players))
          throw Error("Players changed. Review Sessions before continuing.");
        if ((needsMode || snapshot.players.length) && !snapshot.active)
          throw Error("Multi-instance mode is off. Queue stopped.");
        const automatic = a.embedded && autoOpen;
        status(
          "Waiting for " +
            a.label +
            (automatic ? "" : " · Press Play on the game page."),
        );
        pendingOpen = automatic ? ++launchSequence.current : undefined;
        let found;
        try {
          await invoke("open_account", {
            id: a.id,
            game: id,
            play: true,
            ...(pendingOpen && { autoOpenId: pendingOpen }),
            ...(automatic && background && { background: true }),
          });
          if (abort.signal.aborted) return;
          found = await waitForPlayer(
            snapshot.players,
            async () => {
              const players = (await invoke<Snapshot>("snapshot")).players;
              if (
                pendingOpen &&
                !abort.signal.aborted &&
                !isPaused() &&
                sameWindows(snapshot.players, players)
              )
                await invoke("try_profile_play", { id: pendingOpen });
              return players;
            },
            abort.signal,
            isPaused,
          );
        } finally {
          if (pendingOpen)
            await invoke("end_auto_open", {
              id: pendingOpen,
              launched: !!found && !abort.signal.aborted,
            });
          pendingOpen = undefined;
        }
        if (found && !abort.signal.aborted) {
          expected = [...snapshot.players, found];
          setRows((prev) =>
            markRequest(prev, found, a.id, retry ? undefined : destination.id),
          );
          if (retry) {
            status("Checking " + a.label + " after reconnect");
            for (let i = 0; i < 60; i++) {
              await new Promise((resolve) => setTimeout(resolve, 2000));
              if (abort.signal.aborted) return;
              if (isPaused()) continue;
              const result = await invoke<string>("reconnect_player", {
                pid: found.pid,
                window: found.window,
                game: destination.id,
                verify: true,
              });
              if (abort.signal.aborted) return;
              if (result === "conflict")
                throw Error("Account or game changed. Check Roblox.");
              if (result === "joined") {
                status(a.label + " reconnected.");
                return;
              }
            }
            throw Error(
              "Couldn’t verify the rejoin. Check Roblox for sign-in or verification.",
            );
          }

          if (a !== list[list.length - 1]) {
            if (advance) {
              manualCheck.current = false;
              setChecking(true);
              status("Waiting for " + a.label + " to join");
              let confirmations = 0;
              for (let attempts = 0; attempts < 120 && !manualCheck.current;) {
                await new Promise((resolve) => setTimeout(resolve, 1000));
                if (abort.signal.aborted) return;
                if (manualCheck.current) break;
                if (isPaused()) {
                  confirmations = 0;
                  continue;
                }
                attempts++;
                const result = await invoke<string>("join_status", {
                  pid: found.pid,
                  window: found.window,
                  game: destination.id,
                }).catch(() => "unavailable");
                if (abort.signal.aborted) return;
                if (result === "duplicate")
                  throw Error("The same account joined twice. Check Sessions.");
                if (result === "wrong")
                  throw Error("A different game opened. Check Sessions.");
                if (manualCheck.current || result === "unavailable") break;
                confirmations =
                  !isPaused() && result === "joined" ? confirmations + 1 : 0;
                if (confirmations >= 2) {
                  setChecking(false);
                  status("");
                  return;
                }
              }
              setChecking(false);
            }
            review("Check " + a.label + " in Roblox");
            pause(true);
            return;
          }
          status("");
        }
      },
      progress,
      (err) => {
        if (retry) setRetryOn(false);
        status("Launch stopped. " + err);
      },
      isPaused,
    );
    cancel.current = () => {
      abort.abort();
      halt();
      if (pendingOpen)
        void invoke("end_auto_open", { id: pendingOpen }).catch(fail);
    };
  }
  const stopQueue = () => {
    cancel.current();
    status("");
    progress(0);
    notify("Remaining launches canceled.");
  };
  const control = (s: Session, action: string) =>
    invoke("control", { pid: s.pid, window: s.window, action })
      .then(refresh)
      .catch(fail);
  const choose = (id: string) => {
    setGame(id);
    go(1);
  };
  const empty = (
    title: string,
    desc: string,
    button: string,
    action: () => void,
  ) => (
    <div className="empty">
      <div className="land" />
      <section>
        <h2>{title}</h2>
        <p>{desc}</p>
        <button className="primary" onClick={action}>
          {button}
          <ArrowRight />
        </button>
      </section>
    </div>
  );
  return (
    <div id="app">
      <aside>
        <div className="brand" data-tauri-drag-region>
          <span className="logo" aria-hidden="true" />
          LuneStack
        </div>
        <nav>
          {pages.map(({ name, icon: Icon }, i) => (
            <button
              className={page === i ? "current" : ""}
              key={name}
              onClick={() => go(i)}
            >
              <Icon />
              {name}
              {i < 3 && (
                <small>{[rows.length, accounts.length, games.length][i]}</small>
              )}
            </button>
          ))}
        </nav>
        <div className="spacer" />
        <div className="moonrise" aria-hidden="true" />
        <div className="mode">
          <strong>Multi-instance mode</strong>
          <div className="flex">
            <span className={active ? "green" : ""}>
              ● &nbsp;{active ? "Active" : "Off"}
            </span>
            <button className={active ? "" : "primary"} onClick={mode}>
              {active ? <SquareStop /> : <Play />}
              {active ? "Stop" : "Start"}
            </button>
          </div>
        </div>
      </aside>
      <div className="content">
        {closingRetry && (
          <div role="status" className="warning">
            Reconnecting {closingRetry}…
          </div>
        )}
        <div className="bar" data-tauri-drag-region>
          <button title="Minimize app" onClick={() => win.minimize()}>
            <Minus />
          </button>
          <button
            title="Maximize or restore"
            onClick={() => win.toggleMaximize()}
          >
            <Square />
          </button>
          <button title="Close" onClick={() => win.close()}>
            <X />
          </button>
        </div>
        <main inert={!!closingRetry}>
          {(loadError || scanError) && (
            <div className="warning" role="alert">
              {loadError || scanError}
              <button
                onClick={() => {
                  void load();
                  void refresh();
                }}
              >
                Retry
              </button>
            </div>
          )}
          {rows
            .filter((s) => alerts[key(s)])
            .map((s) => {
              const profile = accounts.find((a) => a.id === s.requestedBy);
              return (
                <div className="warning" role="alert" key={key(s)}>
                  <AlertTriangle />
                  <span>
                    <strong>
                      {profile?.label || s.alias || "PID " + s.pid} /{" "}
                      {alerts[key(s)] === "changed"
                        ? "Account changed"
                        : alerts[key(s)] === "disconnected"
                          ? "Disconnected"
                          : "Verification requested"}
                    </strong>
                    <br />
                    {retryOn && previousLoss.current.has(key(s)) && s.launchGame
                      ? "Checking the connection. Turn off Auto-reconnect to cancel."
                      : "Check the username before rejoining. Avoid Reconnect."}
                  </span>
                  <button
                    disabled={!!remaining}
                    onClick={() => (profile ? recover(profile.id) : rename(s))}
                  >
                    {profile ? "Recover " + profile.label : "Link profile"}
                  </button>
                </div>
              );
            })}
          {bg.length > 0 && (!active || !rows.length) && (
            <div className="warning">
              <AlertTriangle />
              Roblox is running in the background (PID {bg.join(", ")}).
            </div>
          )}
          {launchStatus && !remaining && (
            <div className="warning" role="status">
              {launchStatus}
              <button
                className="icon"
                title="Dismiss launch result"
                onClick={() => status("")}
              >
                <X />
              </button>
            </div>
          )}
          {remaining > 0 && (
            <div className="warning queue" role="status">
              <div className="grow">
                <strong>
                  {paused
                    ? reviewing || "Queue paused"
                    : launchStatus || "Launch queue"}{" "}
                  · {remaining} remaining
                </strong>
                <small>
                  {paused
                    ? reviewing
                      ? "Check the username in-game. Cancel if Roblox shows Home or the wrong account."
                      : "Resume after verification."
                    : checking
                      ? "Waiting for Roblox. Complete any verification in the player."
                      : "Pause for CAPTCHA or sign-in."}
                </small>
              </div>
              {checking && (
                <button
                  onClick={() => {
                    manualCheck.current = true;
                  }}
                >
                  Check manually
                </button>
              )}
              <button key={reviewing || "pause"} onClick={() => pause(!paused)}>
                {reviewing
                  ? "In game · Launch next"
                  : paused
                    ? "Resume"
                    : "Pause"}
              </button>
              <button onClick={stopQueue}>Cancel queue</button>
            </div>
          )}
          <header className={page === 0 ? "sessions-header" : undefined}>
            <div>
              <h1>{pages[page].name}</h1>
              <p>
                {page === 0
                  ? rows.length +
                    " Roblox window" +
                    (rows.length === 1 ? "" : "s") +
                    "  ·  " +
                    rows.filter((r) => r.minimized).length +
                    " minimized"
                  : page === 1
                    ? accounts.length +
                      (accounts.length === 1 ? " profile" : " profiles")
                    : page === 4
                      ? "Recent Roblox activity"
                      : page === 3
                        ? "Browser memory and frame rate"
                        : games.length +
                          (games.length === 1 ? " saved game" : " saved games")}
              </p>
            </div>
            {page === 0 ? (
              <div className="flex">
                <button
                  className="recover"
                  title={
                    accounts.length && games.length
                      ? "Recover sessions"
                      : "Save a profile and game first"
                  }
                  aria-label="Recover"
                  disabled={!accounts.length || !games.length || !!remaining}
                  onClick={() => recover()}
                >
                  <LifeBuoy />
                  <span>Recover</span>
                </button>
                <label className="drop">
                  <LayoutGrid />
                  <select
                    aria-label="Layout"
                    value={layout}
                    onChange={(e) => setLayout(e.target.value)}
                  >
                    <option value="grid">Grid</option>
                    <option value="side">Side by side</option>
                    <option value="stack">Stacked</option>
                  </select>
                  <ChevronDown />
                </label>
                <button
                  className="primary"
                  disabled={rows.length < 2}
                  onClick={() => invoke("tile", { layout }).catch(fail)}
                >
                  <Grid2X2 />
                  Tile all
                </button>
                <button
                  className="close-all"
                  disabled={
                    (!rows.length && !bg.length) || !!remaining || !!scanError
                  }
                  onClick={closeAll}
                >
                  <X /> Close all
                </button>
              </div>
            ) : page >= 3 ? null : (
              <button
                disabled={!!loadError}
                className="primary"
                onClick={() => (page === 1 ? edit() : saveGame())}
              >
                <Plus />
                {page === 1 ? "Add account" : "Save game"}
              </button>
            )}
          </header>
          {page === 4 && <Logs rows={rows} accounts={accounts} />}
          {page === 3 && (
            <div className="performance">
              <section>
                <h2>
                  <MemoryStick />
                  Browser memory
                </h2>
                <label className="auto-open">
                  <input
                    aria-label="Background launch"
                    type="checkbox"
                    role="switch"
                    checked={background}
                    disabled={!!remaining || !autoOpen}
                    onChange={(e) => {
                      const value = e.currentTarget.checked;
                      try {
                        localStorage.setItem(
                          "backgroundLaunch",
                          value ? "on" : "off",
                        );
                        setBackground(value);
                      } catch {
                        notify("Could not save launch preference.");
                      }
                    }}
                  />
                  Background launch
                </label>
                <p>
                  Open new built-in profiles behind your apps and close them
                  once Roblox opens. Saved sign-ins stay on this PC.
                </p>
                <p>
                  {autoOpen
                    ? "If Roblox needs your help, the browser comes forward after 15 seconds."
                    : "Turn on Automatically open Roblox in Games to use this setting."}
                </p>
              </section>
              <section>
                <h2>
                  <Monitor />
                  Background FPS
                </h2>
                <p>
                  On NVIDIA, limit background players while keeping the active
                  game smooth.
                </p>
                <ol>
                  <li>
                    Open <b>Manage 3D settings</b>, then <b>Program Settings</b>
                    .
                  </li>
                  <li>
                    Select or add <b>RobloxPlayerBeta.exe</b>.
                  </li>
                  <li>
                    Set <b>Background Application Max Frame Rate</b> to{" "}
                    <b>20 FPS</b> and click <b>Apply</b>.
                  </li>
                </ol>
                <button
                  className="primary"
                  onClick={() => invoke("open_nvidia_panel").catch(fail)}
                >
                  Open NVIDIA Control Panel <ExternalLink />
                </button>
                <p>Choose Off in the same menu to remove the cap.</p>
              </section>
            </div>
          )}
          {page === 2 && (
            <label className="auto-open">
              <input
                type="checkbox"
                role="switch"
                aria-label="Automatically open Roblox"
                checked={autoOpen}
                disabled={!!remaining}
                onChange={(event) => {
                  const enabled = event.currentTarget.checked;
                  try {
                    localStorage.setItem(autoOpenKey, enabled ? "on" : "off");
                    setAutoOpen(enabled);
                    if (!enabled) setRetryOn(false);
                  } catch {
                    notify("Couldn't save the launch setting.");
                  }
                }}
              />
              Automatically open Roblox
              <small>Built-in profiles only</small>
            </label>
          )}
          {page === 0 && (
            <label className="auto-open">
              <input
                type="checkbox"
                role="switch"
                aria-label="Session alerts"
                checked={watch}
                disabled={retryOn && !!remaining}
                onChange={(e) => setWatch(e.currentTarget.checked)}
              />
              Session alerts{" "}
              <small>
                Watch for disconnects, verification and account changes
              </small>
            </label>
          )}
          {page === 0 && watch && (
            <label className="auto-open">
              <input
                type="checkbox"
                role="switch"
                aria-label="Auto-reconnect"
                checked={retryOn}
                disabled={!autoOpen || !!remaining}
                onChange={(e) => {
                  previousLoss.current.clear();
                  setRetryOn(e.currentTarget.checked);
                }}
              />
              Auto-reconnect{" "}
              <small>
                {autoOpen
                  ? "Close and relaunch once after a network drop · Built-in profiles only"
                  : "Enable Automatically open Roblox in Games first"}
              </small>
            </label>
          )}
          {page === 0 && (
            <label
              className="auto-open"
              title="Uses local Roblox logs. Simulated input may be ignored or break game rules."
            >
              <input
                type="checkbox"
                role="switch"
                aria-label="Anti-AFK"
                checked={antiAfk}
                onChange={(e) => {
                  setAntiAfk(e.currentTarget.checked);
                  setFocusMode(false);
                  immediate.current = false;
                  setAfkResult("");
                }}
              />
              Anti-AFK{" "}
              <small>
                {focusMode
                  ? "Focus every 15 min"
                  : "Space every 10 min in background games"}
                {antiAfk &&
                  (remaining
                    ? " / Paused during launch"
                    : afkResult
                      ? " / " + afkResult
                      : "")}
              </small>
            </label>
          )}
          {page === 0 && antiAfk && (
            <label className="auto-open">
              <input
                type="checkbox"
                role="switch"
                aria-label="Focus mode"
                checked={focusMode}
                disabled={!!remaining}
                onChange={(e) => {
                  immediate.current = e.currentTarget.checked;
                  setFocusMode(e.currentTarget.checked);
                  setAfkResult("");
                }}
              />
              Focus mode{" "}
              <small>
                Switch to each game now and every 15 min, press Space, then
                switch back
              </small>
            </label>
          )}
          {page === 0 &&
            (!rows.length ? (
              empty(
                bg.length ? "Roblox is still running" : "No open sessions",
                bg.length
                  ? "Close all lets you review background players before ending them."
                  : "Open Roblox to see your sessions here.",
                bg.length && !active
                  ? "Start multi-instance mode"
                  : "View accounts",
                bg.length && !active ? mode : () => go(1),
              )
            ) : (
              <div className="cards">
                {rows.map((s) => {
                  const profile = accounts.find((a) => a.id === s.requestedBy);
                  const name =
                    s.alias || "Session " + String(s.number).padStart(2, "0");
                  return (
                    <article key={key(s)}>
                      <div className="land" data-art={(s.number - 1) % 4}>
                        <span
                          className={"status " + (s.minimized ? "" : "green")}
                        >
                          {s.minimized ? "–  Minimized" : "●  Open"}
                        </span>
                      </div>
                      <div className="info">
                        <b className="avatar" data-tint={(s.number - 1) % 4}>
                          {s.alias
                            ? initials(s.alias)
                            : String(s.number).padStart(2, "0")}
                        </b>
                        <div className="grow">
                          <h3 title={name}>{name}</h3>
                          <small
                            className="source"
                            title={
                              profile
                                ? "Recovery profile only. Verify the username in Roblox."
                                : "Use the pencil to link a recovery profile."
                            }
                          >
                            PID {s.pid}
                            {profile
                              ? (s.manualLink ? " · linked to " : " · via ") +
                                profile.label
                              : " · Unlinked"}
                          </small>
                        </div>
                        <button
                          className="icon"
                          disabled={!!remaining}
                          title="Edit nickname"
                          onClick={() => rename(s)}
                        >
                          <Pencil />
                        </button>
                      </div>
                      <div className="actions">
                        <button
                          className="soft"
                          onClick={() => control(s, "focus")}
                        >
                          <Focus />
                          Focus
                        </button>
                        <button
                          onClick={() =>
                            control(s, s.minimized ? "restore" : "minimize")
                          }
                        >
                          {s.minimized ? <Maximize2 /> : <Minimize2 />}
                          {s.minimized ? "Restore" : "Minimize"}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            ))}
          {page === 1 &&
            (!accounts.length ? (
              empty(
                "Set up your first account",
                "Sign in on Roblox to get started.",
                "Add account",
                () => edit(),
              )
            ) : (
              <>
                <div className="toolbar">
                  <label className="search">
                    <Search />
                    <input
                      value={q}
                      placeholder="Search accounts or groups"
                      onChange={(e) => search(e.target.value)}
                    />
                  </label>
                  <select
                    value={groups.includes(group) ? group : ""}
                    aria-label="Group"
                    onChange={(e) => filter(e.target.value)}
                  >
                    <option value="">All groups</option>
                    {groups.map((g) => (
                      <option key={g}>{g}</option>
                    ))}
                  </select>
                  <button
                    className={stars ? "soft" : ""}
                    aria-pressed={stars}
                    onClick={() => favorites(!stars)}
                  >
                    <Star />
                    Favorites
                  </button>
                </div>
                <div className="table">
                  <div className="row labels">
                    <input
                      type="checkbox"
                      aria-label="Select visible"
                      checked={
                        shown.length > 0 &&
                        shown.every((a) => picked.includes(a.id))
                      }
                      onChange={(e) =>
                        pick(
                          e.target.checked
                            ? [
                                ...new Set([
                                  ...picked,
                                  ...shown.map((a) => a.id),
                                ]),
                              ]
                            : picked.filter(
                                (id) => !shown.some((a) => a.id === id),
                              ),
                        )
                      }
                    />
                    <span />
                    <span>Account</span>
                    <span>Group</span>
                    <span>Actions</span>
                  </div>
                  {shown.map((a) => (
                    <div
                      key={a.id}
                      className={
                        "row " + (picked.includes(a.id) ? "picked" : "")
                      }
                    >
                      <input
                        type="checkbox"
                        checked={picked.includes(a.id)}
                        aria-label={"Select " + a.label}
                        onChange={(e) =>
                          pick(
                            e.target.checked
                              ? [...picked, a.id]
                              : picked.filter((id) => id !== a.id),
                          )
                        }
                      />
                      <button
                        className={"icon " + (a.favorite ? "gold" : "")}
                        title="Toggle favorite"
                        aria-pressed={a.favorite}
                        onClick={() =>
                          update("save_account", {
                            ...a,
                            favorite: !a.favorite,
                          }).catch(fail)
                        }
                      >
                        <Star fill={a.favorite ? "currentColor" : "none"} />
                      </button>
                      <div className="account">
                        <b
                          className="avatar"
                          data-tint={parseInt(a.id[0], 16) % 4}
                        >
                          {initials(a.label)}
                        </b>
                        <strong title={a.label}>{a.label}</strong>
                      </div>
                      <span className="tag" title={a.group}>
                        {a.group || "—"}
                      </span>
                      <div className="tools">
                        <button
                          className="soft"
                          disabled={remaining > 0}
                          title={
                            target
                              ? "Launch " + target.name + " via " + a.label
                              : a.embedded
                                ? "Open in built-in window"
                                : "Open in Edge"
                          }
                          onClick={() =>
                            target ? play([a], target) : launch([a])
                          }
                        >
                          {target ? (
                            <>
                              <Play />
                              Launch
                            </>
                          ) : (
                            <>
                              <ExternalLink />
                              Open
                            </>
                          )}
                        </button>
                        <button
                          disabled={remaining > 0}
                          title="Edit account or sign in"
                          className="icon"
                          onClick={() => edit(a)}
                        >
                          <Pencil />
                        </button>
                        <button
                          disabled={remaining > 0}
                          className="icon"
                          title="Forget account"
                          onClick={() =>
                            ask({
                              title: "Forget " + a.label + "?",
                              body: "This removes the shortcut. You’ll stay signed in unless you sign out on Roblox.",
                              action: "Forget",
                              danger: true,
                              submit: () => update("forget", { id: a.id }),
                            })
                          }
                        >
                          <Trash2 />
                        </button>
                      </div>
                    </div>
                  ))}
                  {!shown.length && (
                    <p className="none">
                      No matching labels.{" "}
                      <button onClick={clearFilters}>Reset filters</button>
                    </p>
                  )}
                </div>
                <div className="batch">
                  <label className="drop">
                    <Gamepad2 />
                    <select
                      aria-label="Destination"
                      value={target?.id || ""}
                      onChange={(e) =>
                        e.target.value === "add"
                          ? saveGame()
                          : setGame(e.target.value)
                      }
                    >
                      <option value="">Roblox home</option>
                      {games.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                      <option value="add">+ Save game</option>
                    </select>
                    <ChevronDown />
                  </label>
                  <span>{selected.length} selected</span>
                  <button
                    className="link"
                    disabled={!selected.length}
                    onClick={() => pick([])}
                  >
                    Clear
                  </button>
                  {remaining > 0 ? (
                    <button className="primary" onClick={stopQueue}>
                      Cancel ({remaining})
                    </button>
                  ) : (
                    <>
                      <button
                        className={target ? "link" : "primary"}
                        disabled={!selected.length}
                        onClick={() => launch(selected, true)}
                      >
                        <ExternalLink />
                        {target ? "Pages only" : "Open selected"}
                      </button>
                      {target && (
                        <>
                          <button
                            className="soft"
                            onClick={() => play(accounts, target, true)}
                          >
                            Launch all
                          </button>
                          <button
                            className="primary"
                            disabled={!selected.length}
                            onClick={() => play(selected, target)}
                          >
                            <Play /> Launch selected
                          </button>
                        </>
                      )}
                    </>
                  )}
                </div>
              </>
            ))}
          {page === 2 &&
            (!games.length ? (
              empty(
                "Build your game library",
                "Paste a Roblox link or place ID.",
                "Save your first game",
                () => saveGame(),
              )
            ) : (
              <div className="cards games">
                {games.map((g, i) => (
                  <article key={g.id}>
                    <div className="land" data-art={(i + 3) % 4} />
                    <div className="info">
                      <div className="grow">
                        <h3 title={g.name}>{g.name}</h3>
                        <small>Place {g.id}</small>
                      </div>
                      <button
                        title="Rename game"
                        className="icon"
                        onClick={() => saveGame(g)}
                      >
                        <Pencil />
                      </button>
                      <button
                        title="Remove game"
                        className="icon"
                        onClick={() =>
                          ask({
                            title: "Remove " + g.name + "?",
                            body: "Remove this game from the local list?",
                            action: "Remove",
                            danger: true,
                            submit: () =>
                              update("save_game", { id: g.id, name: null }),
                          })
                        }
                      >
                        <Trash2 />
                      </button>
                    </div>
                    <div className="actions game-actions">
                      <button className="soft" onClick={() => choose(g.id)}>
                        <Users />
                        Choose accounts
                      </button>
                      <button
                        className="primary"
                        disabled={!accounts.length || remaining > 0}
                        onClick={() => play(accounts, g, true)}
                      >
                        <Play />
                        Launch all
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ))}
        </main>
      </div>
      {notice && (
        <div className="toast" role="status">
          {notice}
          <button title="Dismiss" className="icon" onClick={() => notify("")}>
            <X />
          </button>
        </div>
      )}
      {modal && (
        <Modal
          key={modal.title}
          prompt={modal}
          close={() => ask((current) => (current === modal ? null : current))}
        />
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
