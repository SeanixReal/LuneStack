import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Pause, Play, Activity } from "lucide-react";
import { key, type Session, type Account } from "./model";
const descriptions = {
  joined: "Joined game",
  rejoined: "Rejoined game",
  changed: "Account changed",
  verification: "Verification requested",
  disconnected: "Disconnected",
};
type Event = {
  time: string;
  pid: number;
  window: number;
  kind: keyof typeof descriptions;
};
const stamp = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});
export function Logs({
  rows,
  accounts,
}: {
  rows: Session[];
  accounts: Account[];
}) {
  const [events, update] = useState<Event[]>([]);
  const [paused, pause] = useState(false);
  const [selected, select] = useState("");
  const [error, fail] = useState(false);
  useEffect(() => {
    if (paused) return;
    let stopped = false,
      timer: number;
    async function poll() {
      try {
        const recent = await invoke<Event[]>("live_events", { enabled: true });
        if (!stopped) {
          update(
            recent.filter(
              (e) =>
                Object.hasOwn(descriptions, e.kind) &&
                Number.isFinite(Date.parse(e.time)),
            ),
          );
          fail(false);
        }
      } catch {
        if (!stopped) fail(true);
      }
      if (!stopped) timer = window.setTimeout(poll, 2000);
    }
    void poll();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [paused]);
  useEffect(
    () => () => {
      void invoke("live_events", { enabled: false }).catch(() => {});
    },
    [],
  );
  const names = new Map(
    rows.map((s) => [
      key(s),
      s.alias ||
        accounts.find((a) => a.id === s.requestedBy)?.label ||
        "Session " + s.number,
    ]),
  );
  const id = (e: Event) => e.pid + "-" + e.window;
  const filter = names.has(selected) ? selected : "";
  const visible = events.filter((e) => !filter || id(e) === filter);
  return (
    <section className="logbook">
      <div className="log-tools">
        <span className={!paused && !error ? "green" : ""} role="status">
          <Activity />
          {paused ? "Paused" : error ? "Unavailable" : "Live"}
        </span>
        <select
          aria-label="Filter log by session"
          value={filter}
          onChange={(e) => select(e.currentTarget.value)}
        >
          <option value="">All sessions</option>
          {rows.map((s) => (
            <option key={key(s)} value={key(s)}>
              {names.get(key(s))} / PID {s.pid}
            </option>
          ))}
        </select>
        <button onClick={() => pause(!paused)}>
          {paused ? <Play /> : <Pause />}
          {paused ? "Resume log" : "Pause log"}
        </button>
      </div>
      {error && (
        <div className="warning" role="alert">
          Can't read Roblox logs. Showing the last available events.
        </div>
      )}
      {visible.length ? (
        <table>
          <thead>
            <tr>
              <th>Local time</th>
              <th>Session</th>
              <th>Event</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((e, i) => (
              <tr key={i}>
                <td>
                  <time title={new Date(e.time).toLocaleString()}>
                    {stamp.format(new Date(e.time))}
                  </time>
                </td>
                <td>
                  {names.get(id(e)) || "Player"} <small>PID {e.pid}</small>
                </td>
                <td>
                  <span className={"event " + e.kind}>
                    {descriptions[e.kind]}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>{paused ? "Log paused" : "No events for this selection yet."}</p>
      )}
      <p>
        Local profile labels only. The last 100 events for open players refresh
        every 2 seconds.
      </p>
    </section>
  );
}
