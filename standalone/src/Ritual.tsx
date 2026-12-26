import { Cover, Theme, Password } from "./Appearance";
import React from "react";
import { useState, useEffect, useRef } from "react";
import {
  Droplets,
  Dumbbell,
  BookOpen,
  Flower2,
  CodeXml,
  Footprints,
  Moon,
  PencilLine,
  Check,
  Plus,
  ChevronLeft,
  ChevronRight,
  ChartNoAxesColumn,
  CalendarDays,
  X,
  Trash2,
} from "lucide-react";
const icons = [
  Droplets,
  Dumbbell,
  BookOpen,
  Flower2,
  CodeXml,
  Footprints,
  Moon,
  PencilLine,
];
const labels = [
  "Water",
  "Workout",
  "Read",
  "Mindfulness",
  "Code",
  "Walk",
  "Sleep",
  "Journal",
];
const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const week = names.map((_, i) => i);
const key = (d: Date) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
function shift(d: Date, n: number) {
  let t = new Date(d);
  t.setDate(t.getDate() + n);
  return t;
}
const index = (d: Date) => (d.getDay() + 6) % 7;
type Habit = {
  name: string;
  icon: number;
  days: number[];
  done: string[];
  start: string;
};
const fresh = (name = "", icon = 0): Habit => ({
  name,
  icon,
  days: week,
  done: [],
  start: key(new Date()),
});
function Glyph({ i }: { i: number }) {
  const Icon = icons[i];
  return (
    <span className={"glyph c" + i}>
      <Icon size={21} />
    </span>
  );
}
export default function Ritual({ request, logout, owner, db }) {
  const [items, set] = useState<Habit[]>([]),
    [today, clock] = useState(new Date()),
    [offset, move] = useState(0),
    [stats, view] = useState(false),
    [loading, load] = useState(true),
    [error, warn] = useState(""),
    [saving, busy] = useState(false),
    [draft, edit] = useState(fresh()),
    [id, select] = useState(-1),
    [remove, ask] = useState(false),
    [template, hint] = useState(false);
  const [month, period] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null),
    version = useRef(0),
    lock = useRef(false),
    seq = useRef(0);
  async function read() {
    if (lock.current) return;
    const n = ++seq.current;
    try {
      const r = await request("/api", { cache: "no-store" });
      if (!r.ok) throw Error();
      const data = (await r.json()) as {
        items: Habit[] | null;
        version: number;
      };
      if (n !== seq.current) return;
      version.current = data.version;
      set(
        data.items ??
          [
            "Drink water",
            "Work out",
            "Read 10 pages",
            "Meditate for 5 minutes",
            "Practice coding",
          ].map((v, i) => fresh(v, i)),
      );
      hint(!data.items);
      warn("");
      clock(new Date());
    } catch {
      if (n === seq.current) warn("Couldn’t sync. Check your connection.");
    } finally {
      load(false);
    }
  }
  useEffect(() => {
    read();
    function sync() {
      if (!dialog.current?.open) read();
    }
    window.addEventListener("focus", sync);
    const t = setInterval(() => clock(new Date()), 30000);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", sync);
    };
  }, []);
  const date = shift(today, offset),
    k = key(date),
    first = new Date(date.getFullYear(), date.getMonth(), 1);
  const dates = month
    ? Array.from(
        {
          length: new Date(
            date.getFullYear(),
            date.getMonth() + 1,
            0,
          ).getDate(),
        },
        (_, i) => shift(first, i),
      )
    : week.map((i) => shift(date, i - index(date)));
  const list = (d: Date) =>
    items.filter((h) => h.start <= key(d) && h.days.includes(index(d)));
  const count = (d: Date) =>
    list(d).filter((h) => h.done.includes(key(d))).length;
  const rows = list(date),
    total = stats
      ? dates.reduce(
          (s, d) => s + (key(d) <= key(today) ? list(d).length : 0),
          0,
        )
      : rows.length,
    num = stats ? dates.reduce((s, d) => s + count(d), 0) : count(date);
  async function save(next: Habit[]) {
    if (lock.current) return;
    lock.current = true;
    seq.current++;
    busy(true);
    set(next);
    warn("");
    try {
      const r = await request("/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: next, version: version.current }),
      });
      if (!r.ok) throw Error(String(r.status));
      version.current++;
      hint(false);
      dialog.current?.close();
    } catch (e) {
      set(items);
      dialog.current?.close();
      warn(
        String(e).includes("409")
          ? "Another device made changes. Reload before editing."
          : "Couldn’t confirm your changes. Reload and try again.",
      );
    } finally {
      lock.current = false;
      busy(false);
    }
  }
  function open(i = -1) {
    select(i);
    edit(items[i] ?? fresh());
    ask(false);
    dialog.current?.showModal();
  }
  function tab(v: boolean) {
    view(v);
    move(0);
  }
  function jump(d: Date) {
    move(Math.min(0, Math.round((d.getTime() - today.getTime()) / 86400000)));
  }
  function step(n: number) {
    jump(
      month
        ? new Date(date.getFullYear(), date.getMonth() + n, 1)
        : shift(date, n * 7),
    );
  }
  const controls = (
    <div className="controls">
      <button
        aria-label={"Previous " + (month ? "month" : "week")}
        onClick={() => step(-1)}
      >
        <ChevronLeft />
      </button>
      <button onClick={() => move(0)}>Today</button>
      <button
        aria-label={"Next " + (month ? "month" : "week")}
        disabled={key(dates.at(-1)) >= key(today)}
        onClick={() => step(1)}
      >
        <ChevronRight />
      </button>
    </div>
  );
  return (
    <>
      <header>
        <div className="bar">
          <strong>
            <img src="/favicon.svg" alt="" width="36" />
            Ritual
          </strong>
          <nav>
            <button aria-pressed={!stats} onClick={() => tab(false)}>
              <CalendarDays />
              Today
            </button>
            <button aria-pressed={stats} onClick={() => tab(true)}>
              <ChartNoAxesColumn />
              Insights
            </button>
            <Theme />
            <button onClick={logout}>Sign out</button>
          </nav>
          <button
            className="primary"
            disabled={loading || saving || !!error}
            onClick={() => open()}
          >
            <Plus />
            New habit
          </button>
        </div>
      </header>
      <main>
        {error && (
          <div role="alert">
            {error}
            <button onClick={read}>Reload</button>
          </div>
        )}
        {loading ? (
          <p role="status">Loading your habits…</p>
        ) : (
          <>
            <Cover db={db} owner={owner}>
              <small>
                {stats
                  ? month
                    ? "Monthly insights"
                    : "Weekly insights"
                  : date.toLocaleDateString("en-US", {
                      weekday: "long",
                      month: "long",
                      day: "numeric",
                    })}
              </small>
              <h1 aria-live="polite">
                {total ? (
                  <>
                    {" "}
                    {num} <span>of</span> {total} habits
                  </>
                ) : items.length ? (
                  "Rest day"
                ) : (
                  "Start a ritual"
                )}
              </h1>
              <div className="track">
                <div
                  style={{ width: (total ? (100 * num) / total : 0) + "%" }}
                />
              </div>
              <p>
                {total
                  ? (num === total
                      ? "All done"
                      : Math.round((100 * num) / total) + "% complete") +
                    (stats
                      ? month
                        ? " · Selected month"
                        : " · Selected week"
                      : offset
                        ? ""
                        : " today")
                  : items.length
                    ? "No habits scheduled"
                    : "Add your first habit below"}
              </p>
            </Cover>
            <div className="heading">
              <div className="switch">
                <button aria-pressed={!month} onClick={() => period(false)}>
                  Week
                </button>
                <button aria-pressed={month} onClick={() => period(true)}>
                  Month
                </button>
              </div>
              {controls}
            </div>
            <h2 className="range">
              {month
                ? first.toLocaleDateString("en-US", {
                    month: "long",
                    year: "numeric",
                  })
                : dates[0].toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                  }) +
                  " – " +
                  dates[6].toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
            </h2>
            {!stats && (
              <div className={"week " + (month ? "month" : "")}>
                {month && names.map((n) => <span key={n}>{n}</span>)}
                {dates.map((d, i) => {
                  const n = list(d).length,
                    c = count(d),
                    future = key(d) > key(today);
                  return (
                    <button
                      key={i}
                      style={
                        month && !i
                          ? { gridColumnStart: index(d) + 1 }
                          : undefined
                      }
                      disabled={future}
                      aria-label={d.toDateString() + ", " + c + " of " + n}
                      aria-pressed={key(d) === k}
                      onClick={() => jump(d)}
                    >
                      {!month && names[i]}
                      <strong>{d.getDate()}</strong>
                      {month && (
                        <i
                          style={{
                            opacity: n && !future ? 1 : 0,
                            background:
                              "linear-gradient(to right,#39ad83 " +
                              (n ? (100 * c) / n : 0) +
                              "%,#89898955 0)",
                          }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
            {stats ? (
              <>
                <p>Daily completion · Select a bar to see that day.</p>
                <div className="plot">
                  {dates.map((d) => {
                    let n = list(d).length,
                      c = count(d),
                      future = key(d) > key(today),
                      pct = n ? Math.round((100 * c) / n) : 0;
                    return (
                      <button
                        key={key(d)}
                        disabled={future}
                        title={d.toDateString() + ": " + c + " / " + n}
                        aria-label={d.toDateString() + ", " + c + " of " + n}
                        onClick={() => {
                          jump(d);
                          view(false);
                        }}
                      >
                        <small>{future || !n ? "–" : pct + "%"}</small>
                        <div className="column">
                          <div style={{ height: pct + "%" }} />
                        </div>
                        <span>{month ? d.getDate() : names[index(d)]}</span>
                      </button>
                    );
                  })}
                </div>
                <h2>{month ? "Monthly" : "Weekly"} breakdown</h2>
                {items.map((h, i) => {
                  const due = dates.filter(
                    (d) => key(d) <= key(today) && list(d).includes(h),
                  );
                  return (
                    <div className="row" key={i}>
                      <button
                        disabled={saving || !!error}
                        aria-label={"Edit " + h.name}
                        onClick={() => open(i)}
                      >
                        <PencilLine />
                      </button>
                      <Glyph i={h.icon} />
                      <b>{h.name}</b>
                      <span>
                        {due.filter((d) => h.done.includes(key(d))).length} /{" "}
                        {due.length}
                      </span>
                    </div>
                  );
                })}
              </>
            ) : (
              <>
                {rows.map((h) => {
                  const i = items.indexOf(h),
                    done = h.done.includes(k);
                  return (
                    <div key={i} className={"row " + (done ? "done" : "")}>
                      <button
                        className="toggle"
                        aria-pressed={done}
                        disabled={saving || !!error}
                        onClick={() =>
                          save(
                            items.map((x) =>
                              x !== h
                                ? x
                                : {
                                    ...x,
                                    done: done
                                      ? h.done.filter((t) => t !== k)
                                      : [...h.done, k],
                                  },
                            ),
                          )
                        }
                      >
                        <Glyph i={h.icon} />
                        <b>
                          {h.name}
                          <small>
                            {h.days.length === 7
                              ? "Every day"
                              : names
                                  .filter((_, j) => h.days.includes(j))
                                  .join(", ")}
                          </small>
                        </b>
                        <span className="check">
                          {done && <Check size={18} />}
                        </span>
                      </button>
                      <button
                        aria-label={"Edit " + h.name}
                        disabled={saving || !!error}
                        onClick={() => open(i)}
                      >
                        <PencilLine />
                      </button>
                    </div>
                  );
                })}
                {!rows.length && (
                  <p>
                    {offset
                      ? "No habits scheduled for this date."
                      : "Use New habit to add a routine."}
                  </p>
                )}
                {template && (
                  <p>
                    These are starter habits. Use the pencil to personalize
                    them.
                  </p>
                )}
              </>
            )}
          </>
        )}
        <Password db={db} />
      </main>
      <dialog ref={dialog} aria-labelledby="title">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.name.trim() && draft.days.length)
              save(
                remove
                  ? items.filter((_, i) => i !== id)
                  : id < 0
                    ? [...items, draft]
                    : items.map((h, i) => (i === id ? draft : h)),
              );
          }}
        >
          <div className="heading">
            <h2 id="title">
              {remove ? "Delete habit?" : id < 0 ? "New habit" : "Edit habit"}
            </h2>
            <button
              type="button"
              aria-label="Close"
              onClick={() => dialog.current?.close()}
            >
              <X />
            </button>
          </div>
          {remove ? (
            <p>This permanently removes the habit and its history.</p>
          ) : (
            <>
              <label>
                Habit name
                <input
                  autoFocus
                  required
                  maxLength={60}
                  placeholder="e.g. Walk for 20 minutes"
                  value={draft.name}
                  onChange={(e) => edit({ ...draft, name: e.target.value })}
                />
              </label>
              Icon
              <div className="choices">
                {labels.map((l, i) => (
                  <button
                    type="button"
                    key={l}
                    aria-label={l}
                    aria-pressed={draft.icon === i}
                    onClick={() => edit({ ...draft, icon: i })}
                  >
                    <Glyph i={i} />
                  </button>
                ))}
              </div>
              Repeat
              <div className="choices">
                {names.map((l, i) => (
                  <button
                    key={l}
                    type="button"
                    aria-label={l}
                    aria-pressed={draft.days.includes(i)}
                    onClick={() =>
                      edit({
                        ...draft,
                        days: draft.days.includes(i)
                          ? draft.days.filter((x) => x !== i)
                          : [...draft.days, i],
                      })
                    }
                  >
                    {l[0]}
                  </button>
                ))}
              </div>
              {id >= 0 && <p>Changing days also updates past weekly totals.</p>}
            </>
          )}
          <div className="heading">
            {id >= 0 && (
              <button type="button" onClick={() => ask(!remove)}>
                <Trash2 />
                {remove ? "Cancel" : "Delete"}
              </button>
            )}
            <button
              className="primary"
              disabled={saving || !draft.days.length || !draft.name.trim()}
            >
              {saving
                ? "Saving…"
                : remove
                  ? "Confirm delete"
                  : id < 0
                    ? "Add habit"
                    : "Save changes"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
