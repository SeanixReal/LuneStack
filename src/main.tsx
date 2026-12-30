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
  ShieldCheck,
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
  existingRequest,
  parsePlace,
  filterAccounts,
  key,
  startQueue,
  waitForPlayer,
} from "./model";
import "./style.css";
const pages = [
  { name: "Sessions", icon: AppWindow },
  { name: "Accounts", icon: Users },
  { name: "Games", icon: Gamepad2 },
];
const win = getCurrentWindow();
type Prompt = {
  title: string;
  body: ReactNode;
  action: string;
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
        <div className="body">{prompt.body}</div>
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
        {error && <p role="alert">{error}</p>}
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
            {prompt.action}
          </button>
        </footer>
      </form>
    </dialog>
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
  const [paused, setPaused] = useState(false);
  const pauseRef = useRef(false);
  const pause = (value: boolean) => {
    pauseRef.current = value;
    setPaused(value);
  };
  const isPaused = () => pauseRef.current;
  const progress = (count: number) => {
    setRemaining(count);
    if (!count) pause(false);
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
      body: "Enter a nickname here. Sign in or sign up only on Roblox. Switching browsers uses separate storage and requires a fresh sign-in.",
      fields: [
        { name: "label", label: "Account label", value: a?.label },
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
            embedded: "Built-in window (WebView2)",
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
            fail("Label saved. " + String(err));
          }
        }
      },
    });
  }
  function saveGame(g?: Game) {
    ask({
      title: g ? "Rename game" : "Save game",
      action: "Save game",
      body: "Only the name and numeric place ID are stored. Private server codes and other link details are discarded.",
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
      body: "Choose a saved label or type a nickname. It lasts until this player or dashboard closes. Leave blank to reset.",
      action: "Save",
      fields: [
        {
          name: "alias",
          label: "Window nickname",
          optional: true,
          value: s.alias,
          choices: accounts.map((a) => a.label),
        },
      ],
      submit: (f) =>
        setRows((prev) =>
          prev.map((p) =>
            key(p) === key(s)
              ? { ...p, alias: String(f.get("alias")).trim() }
              : p,
          ),
        ),
    });
  }
  function mode() {
    ask({
      title: active
        ? "Stop multi-instance mode?"
        : "Start multi-instance mode?",
      body: active
        ? "Extra game windows may close. Finish playing before stopping."
        : "Close Roblox first. Roblox may restrict multi-instance tools and take action on your account. You can manage windows with this mode off.",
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
  function recover() {
    if (remaining) return;
    const resolve = (form: FormData) => {
      const a = accounts.find((item) => item.id === form.get("account"));
      if (!a) throw Error("Choose a saved profile.");
      return a;
    };
    const needsMode = rows.length > 0;
    ask({
      title: "Recover one session",
      body: (
        <>
          <strong>Same account launched elsewhere (276)?</strong>
          <p>
            Leave the disconnected player instead of pressing Reconnect. Keep
            any working windows open.
          </p>
          Choose the original profile and game. If unsure, use Check profile to
          verify the Roblox @username. Relaunch requests the game directly.
          {needsMode && !active && (
            <p>
              Multi-instance mode is off. Finish existing games and start the
              mode before opening another player.
            </p>
          )}
        </>
      ),
      fields: [
        {
          name: "account",
          label: "Saved profile",
          value: "",
          options: Object.fromEntries([
            ["", "Choose a profile"],
            ...accounts.map((a) => [
              a.id,
              a.label + " · " + (a.embedded ? "Built-in" : "Edge"),
            ]),
          ]),
        },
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
        await invoke("open_account", {
          id: resolve(form).id,
          game: null,
          play: false,
        });
      },
      submit: async (form) => {
        const a = resolve(form);
        const destination = games.find((g) => g.id === form.get("place"));
        if (!destination) throw Error("Save a game on the Games tab first.");
        if (needsMode && !active)
          throw Error(
            "Start multi-instance mode before opening another player.",
          );
        await beginLaunch([a], destination, needsMode, active);
      },
    });
  }
  function play(list: Account[], destination: Game, all = false) {
    if (!list.length || remaining) return;
    const needsMode = list.length > 1 || rows.length > 0;
    ask({
      title: all ? "Launch all accounts?" : "Launch selected accounts?",
      body: (
        <>
          <strong>{destination.name}</strong>
          <p>
            {list.length} account{list.length === 1 ? "" : "s"} ·{" "}
            {list.map((a) => a.label).join(" · ")}
          </p>
          Check the @username in each profile. Launching an account already
          playing can disconnect it. For error 276, use Sessions → Recover.
          {needsMode && !active && (
            <p>
              This will start multi-instance mode. Close Roblox first. Roblox
              may take action on your account.
            </p>
          )}
        </>
      ),
      action: "Launch " + list.length,
      submit: () => beginLaunch(list, destination, needsMode, active),
    });
  }
  async function beginLaunch(
    list: Account[],
    destination: Game,
    needsMode: boolean,
    expectedActive: boolean,
  ) {
    const initial = await invoke<Snapshot>("snapshot");
    const duplicate = existingRequest(rows, initial.players, list);
    if (duplicate)
      throw Error(
        duplicate.label +
          " already has an open player from this dashboard. Deselect it or close its disconnected player first.",
      );
    if (!initial.active && (needsMode || initial.players.length)) {
      if (!needsMode || expectedActive)
        throw Error("Player state changed. Review Sessions and try again.");
      await invoke("set_mode", { enabled: true });
      await refresh();
    }
    const abort = new AbortController();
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
        if ((needsMode || snapshot.players.length) && !snapshot.active)
          throw Error("Multi-instance mode is off. Queue stopped.");
        status(
          "Waiting for " + a.label + " · Check for an Open Roblox prompt.",
        );
        await invoke("open_account", { id: a.id, game: id, play: true });
        const found = await waitForPlayer(
          snapshot.players,
          async () => (await invoke<Snapshot>("snapshot")).players,
          abort.signal,
          isPaused,
        );
        if (found && !abort.signal.aborted) {
          setRows((prev) => markRequest(prev, found, a.id));
          status(
            "Requested via " +
              a.label +
              " · PID " +
              found.pid +
              " · Check the account in Roblox.",
          );
        }
      },
      progress,
      (err) => status("Launch stopped. " + err),
      isPaused,
    );
    cancel.current = () => {
      abort.abort();
      halt();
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
        <div className="eyebrow">Workspace</div>
        <nav>
          {pages.map(({ name, icon: Icon }, i) => (
            <button
              className={page === i ? "current" : ""}
              key={name}
              onClick={() => go(i)}
            >
              <Icon />
              {name}
              <small>{[rows.length, accounts.length, games.length][i]}</small>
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
          {active && <small>Keep this app open while playing.</small>}
        </div>
      </aside>
      <div className="content">
        <div className="bar" data-tauri-drag-region>
          <button
            className="privacy"
            onClick={() =>
              ask({
                title: "Local dashboard",
                body: (
                  <>
                    No app analytics or external backend. Labels, favorites,
                    groups and games stay on this PC. Microsoft WebView2 renders
                    this interface and may send diagnostics to Microsoft.
                    <p>
                      Roblox opens in a separate WebView2 or Edge profile per
                      label. The browser stores sign-in data. The dashboard
                      never asks for passwords or cookies. Forgetting a label
                      leaves browser data on disk.
                    </p>
                  </>
                ),
                action: "Got it",
                submit: () => {},
              })
            }
          >
            <ShieldCheck />
            Local dashboard
          </button>
          <button title="Minimize dashboard" onClick={() => win.minimize()}>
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
        <main>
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
          {bg.length > 0 && !active && (
            <div className="warning">
              <AlertTriangle />
              Roblox is running without a window (PID {bg.join(", ")}). Wait for
              it to exit before starting multi-instance mode.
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
                  {paused ? "Queue paused" : launchStatus || "Launch queue"} ·{" "}
                  {remaining} remaining
                </strong>
                <small>
                  {paused
                    ? "Complete verification on Roblox, then resume. Already sent requests may still open."
                    : "If Roblox asks you to press and hold, pause here and complete the check yourself."}
                </small>
              </div>
              <button onClick={() => pause(!paused)}>
                {paused ? "Resume" : "Pause"}
              </button>
              <button onClick={stopQueue}>Cancel queue</button>
            </div>
          )}
          <header>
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
                    ? "Local labels with separate Roblox sign-ins"
                    : "Your saved Roblox places"}
              </p>
            </div>
            {page === 0 ? (
              <div className="flex">
                <button
                  className="recover"
                  title={
                    accounts.length && games.length
                      ? "Recover one session"
                      : "Save a profile and game first"
                  }
                  aria-label="Recover"
                  disabled={!accounts.length || !games.length || !!remaining}
                  onClick={recover}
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
              </div>
            ) : (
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
          {page === 0 &&
            (!rows.length ? (
              empty(
                "No open sessions",
                "Open Roblox to see your windows here. Focus, rename or arrange them without leaving the dashboard.",
                "View accounts",
                () => go(1),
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
                                ? "Launch request only. Verify your username in Roblox."
                                : undefined
                            }
                          >
                            PID {s.pid}
                            {profile ? " · via " + profile.label : ""}
                          </small>
                        </div>
                        <button
                          className="icon"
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
                "Add a local label, then sign in or sign up on Roblox.",
                "Add your first label",
                () => edit(),
              )
            ) : (
              <>
                <div className="toolbar">
                  <label className="search">
                    <Search />
                    <input
                      value={q}
                      placeholder="Search labels or groups"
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
                              body: "Sign out of Roblox in each browser you used first. Forget removes the shortcut only. Browser data and signed-in sessions may remain on this PC.",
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
                "Save public links or place IDs, then choose which accounts to open them with.",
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
      {modal && <Modal prompt={modal} close={() => ask(null)} />}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
