import {
  Meter,
  Reports,
  measure,
  recordAmount,
  clockUnit,
  isStudy,
} from "./Progress";
import { Groups, initial, ordered } from "./Groups";
import { CircleUserRound } from "lucide-react";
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
  id: string;
  group: string;
  once?: string;
  goal?: string;
  study?: boolean;
  amounts?: Record<
    string,
    {
      value: number;
      unit: string;
      studyMinutes: number;
      previous?: number | null;
      history?: number[];
    }
  >;
  emoji?: string;
  name: string;
  icon: number;
  days: number[];
  done: string[];
  start: string;
};
const fresh = (name = "", icon = 0): Habit => ({
  id: crypto.randomUUID(),
  group: initial.id,
  name,
  icon,
  days: week,
  done: [],
  start: key(new Date()),
});
const units = [
  ["", "Check-off only"],
  ["min", "Time · minutes"],
  ["hours", "Time · hours"],
  ["clock", "Time of day"],
  ["count", "Number"],
  ["questions", "Questions"],
  ["g", "Grams"],
  ["litres", "Litres"],
  ["ml", "Millilitres"],
  ["days/week", "Days per week"],
  ["times/week", "Times per week"],
  ["custom", "Custom text"],
];
function parseGoal(goal = "") {
  const blank = { unit: "", amount: "", upper: "" };
  if (!goal || goal === "Daily") return blank;
  if (/^([01]\d|2[0-3]):[0-5]\d$/.test(goal))
    return { ...blank, unit: "clock", amount: goal };
  if (["Once/week", "Twice/week"].includes(goal))
    return {
      ...blank,
      unit: "times/week",
      amount: goal === "Once/week" ? "1" : "2",
    };
  const m = goal.match(
    /^(\d+(?:\.\d+)?)(?:[–-](\d+(?:\.\d+)?))? (min|hours?|questions?|g|litres?|ml|days?\/week|times?\/week)$/,
  );
  if (m)
    return {
      amount: m[1],
      upper: m[2] || "",
      unit:
        (
          {
            hour: "hours",
            question: "questions",
            litre: "litres",
            "day/week": "days/week",
            "time/week": "times/week",
          } as Record<string, string>
        )[m[3]] || m[3],
    };
  if (/^\d+$/.test(goal)) return { ...blank, unit: "count", amount: goal };
  return { ...blank, unit: "custom", amount: goal };
}
function goalText({ amount, unit, upper }: ReturnType<typeof parseGoal>) {
  if (!unit) return "";
  if (["custom", "clock", "count"].includes(unit)) return amount.trim();
  const suffix =
    Number(amount) === 1 && !upper
      ? (
          {
            hours: "hour",
            questions: "question",
            litres: "litre",
            "days/week": "day/week",
            "times/week": "time/week",
          } as Record<string, string>
        )[unit] || unit
      : unit;
  return amount + (upper ? "–" + upper : "") + " " + suffix;
}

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
  const [groups, setGroups] = useState([initial]);
  const [repeat, changeRepeat] = useState("daily");
  const [target, changeTarget] = useState(parseGoal());
  const weekly = target.unit.endsWith("/week");
  const whole = weekly || ["count", "questions"].includes(target.unit);
  const valid =
    !!draft.name.trim() &&
    (repeat === "once" ? !!draft.once : draft.days.length > 0) &&
    (!target.unit || !!target.amount.trim()) &&
    (!weekly || Number(target.amount) === draft.days.length);
  const [month, period] = useState(false);
  const account = useRef<HTMLDialogElement>(null);
  const dialog = useRef<HTMLDialogElement>(null),
    version = useRef(0),
    lock = useRef(false),
    seq = useRef(0);
  async function read() {
    if (lock.current) return;
    if (error && !items.length) load(true);
    const n = ++seq.current;
    try {
      const r = await request("/api", { cache: "no-store" });
      if (!r.ok) throw Error();
      const data = (await r.json()) as {
        items: Habit[] | null;
        headings?: typeof groups;
        version: number;
      };
      if (n !== seq.current) return;
      version.current = data.version;
      const heads = data.headings?.length ? data.headings : [initial];
      setGroups(heads);
      set(
        data.items?.map((h) => ({
          ...h,
          id: h.id || crypto.randomUUID(),
          group: heads.some((g) => g.id === h.group) ? h.group : heads[0].id,
        })) ??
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
      if (n === seq.current) load(false);
    }
  }
  useEffect(() => {
    read();
    function sync() {
      if (!document.querySelector("dialog[open],.moving")) read();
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
    items.filter((h) =>
      h.once
        ? h.once === key(d)
        : h.start <= key(d) && h.days.includes(index(d)),
    );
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
  async function save(next: Habit[], heads = groups) {
    if (lock.current) return;
    lock.current = true;
    seq.current++;
    busy(true);
    setGroups(heads);
    set(next);
    warn("");
    try {
      const r = await request("/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: next,
          headings: heads,
          version: version.current,
        }),
      });
      if (!r.ok) throw Error(String(r.status));
      version.current++;
      hint(false);
      dialog.current?.close();
    } catch (e) {
      setGroups(groups);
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
  function open(i = -1, group = groups[0].id) {
    select(i);
    changeRepeat(
      items[i]?.once
        ? "once"
        : items[i]?.days.length < 7
          ? "selected"
          : "daily",
    );
    changeTarget(parseGoal(items[i]?.goal));
    edit(items[i] ?? { ...fresh(), group });
    ask(false);
    dialog.current?.showModal();
  }
  function tab(v: boolean) {
    view(v);
    if (!v) period(false);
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
          </nav>
          <div className="actions">
            <Theme />
            <button
              aria-label="Account settings"
              onClick={() => account.current?.showModal()}
            >
              <CircleUserRound />
            </button>
            <button
              className="primary"
              disabled={loading || saving || !!error}
              onClick={() => open()}
            >
              <Plus />
              New habit
            </button>
          </div>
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
          <section className="waiting" role="status">
            Loading your habits…
          </section>
        ) : error && !items.length ? null : (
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
                    {num} <span>of</span> {total}{" "}
                    {stats ? "check-ins" : total === 1 ? "habit" : "habits"}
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
                        ? " · Monthly total"
                        : " · Weekly total"
                      : offset
                        ? ""
                        : " today")
                  : items.length
                    ? "No habits scheduled"
                    : "Choose New habit to begin"}
              </p>
            </Cover>
            <div className="heading toolbar">
              <div className="switch">
                <button aria-pressed={!month} onClick={() => period(false)}>
                  Week
                </button>
                <button aria-pressed={month} onClick={() => period(true)}>
                  Month
                </button>
              </div>
              {controls}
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
            </div>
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
                <Reports db={db} owner={owner} />
                <p className="guide">
                  {total
                    ? "Daily completion · Select a day for details"
                    : "No scheduled habits in this period."}
                </p>
                <div
                  className={month ? "plot monthly" : "plot"}
                  role="group"
                  aria-label="Daily completion percentages"
                  style={{ "--start": index(first) + 1 } as React.CSSProperties}
                >
                  {month &&
                    names.map((n) => (
                      <span className="dow" key={n}>
                        {n}
                      </span>
                    ))}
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
                        <div
                          className="column"
                          style={
                            { "--amount": pct + "%" } as React.CSSProperties
                          }
                          data-unused={!n || future}
                        >
                          <div style={{ height: pct + "%" }} />
                        </div>
                        <span>{month ? d.getDate() : names[index(d)]}</span>
                      </button>
                    );
                  })}
                </div>
                <h2>{month ? "Monthly" : "Weekly"} breakdown</h2>
                {groups.map((g) => (
                  <React.Fragment key={g.id}>
                    <h3 className="statsHead">{g.name}</h3>
                    {items.map((h, i) => {
                      if (h.group !== g.id) return null;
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
                          {h.emoji ? (
                            <span
                              className="glyph customEmoji"
                              aria-hidden="true"
                            >
                              {h.emoji}
                            </span>
                          ) : (
                            <Glyph i={h.icon} />
                          )}
                          <b>
                            {h.name}
                            <progress
                              aria-label={h.name + " completion"}
                              value={
                                due.filter((d) => h.done.includes(key(d)))
                                  .length
                              }
                              max={due.length || 1}
                            />
                          </b>
                          <span>
                            {due.filter((d) => h.done.includes(key(d))).length}{" "}
                            / {due.length}
                          </span>
                        </div>
                      );
                    })}
                  </React.Fragment>
                ))}
              </>
            ) : (
              <>
                <Groups
                  {...{ items, groups, rows, save, open, fresh, template }}
                  disabled={saving || !!error}
                  day={k}
                >
                  {(h, organizing) => {
                    const i = items.indexOf(h),
                      done = h.done.includes(k);
                    const m =
                      !organizing &&
                      measure(h, k, parseGoal(h.goal), isStudy(h, groups));
                    const update = (value: number, previous: number | null) =>
                      save(
                        items.map((x) =>
                          x === h ? recordAmount(h, k, m, value, previous) : x,
                        ),
                      );
                    const row = (
                      <div key={i} className={"row " + (done ? "done" : "")}>
                        <button
                          className="toggle"
                          title={
                            m
                              ? done
                                ? "Reset amount"
                                : "Fill to target"
                              : done
                                ? "Undo completion"
                                : "Mark complete"
                          }
                          aria-pressed={done}
                          disabled={saving || !!error || organizing}
                          onClick={() =>
                            m
                              ? update(done ? 0 : m.target, m.value)
                              : save(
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
                          {h.emoji ? (
                            <span
                              className="glyph customEmoji"
                              aria-hidden="true"
                            >
                              {h.emoji}
                            </span>
                          ) : (
                            <Glyph i={h.icon} />
                          )}
                          <b>
                            {h.name}
                            <small
                              className={
                                m &&
                                !h.once &&
                                h.days.length === 7 &&
                                !parseGoal(h.goal).upper
                                  ? "dailyLabel"
                                  : undefined
                              }
                            >
                              {(!m || parseGoal(h.goal).upper) &&
                              h.goal &&
                              h.goal !== "Daily"
                                ? h.goal + " · "
                                : ""}
                              {h.once
                                ? "Once · " +
                                  new Date(
                                    h.once + "T12:00:00",
                                  ).toLocaleDateString("en-GB", {
                                    day: "numeric",
                                    month: "short",
                                    year: "numeric",
                                  })
                                : h.days.length === 7
                                  ? "Every day"
                                  : names
                                      .filter((_, j) => h.days.includes(j))
                                      .join(", ")}
                            </small>
                          </b>
                          {!organizing && (
                            <span className="check">
                              {done && <Check size={18} />}
                            </span>
                          )}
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
                    return m ? (
                      <div className="measured">
                        {row}
                        <Meter
                          key={k}
                          h={h}
                          date={k}
                          m={m}
                          disabled={saving || !!error}
                          update={update}
                        />
                      </div>
                    ) : (
                      row
                    );
                  }}
                </Groups>
                {!items.length && (
                  <button
                    className="primary"
                    disabled={saving || !!error}
                    onClick={() => open()}
                  >
                    Create your first habit
                  </button>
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
        <dialog ref={account} aria-label="Account settings">
          <div className="heading">
            <h2>Account</h2>
            <button aria-label="Close" onClick={() => account.current?.close()}>
              <X />
            </button>
          </div>
          <Password db={db} />
          <button className="exit" onClick={logout}>
            Sign out
          </button>
        </dialog>
      </main>
      <dialog ref={dialog} aria-labelledby="title">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const updated = { ...draft, goal: goalText(target) };
            if (remove || valid)
              save(
                remove
                  ? items.filter((_, i) => i !== id)
                  : id < 0
                    ? ordered([...items, updated], groups)
                    : ordered(
                        items.map((h, i) => (i === id ? updated : h)),
                        groups,
                      ),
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
              <label>
                Heading
                <select
                  value={draft.group}
                  onChange={(e) => edit({ ...draft, group: e.target.value })}
                >
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Repeat
                <select
                  value={repeat}
                  onChange={(e) => {
                    const mode = e.target.value;
                    changeRepeat(mode);
                    if (mode !== "selected" && weekly)
                      changeTarget(parseGoal());
                    edit({
                      ...draft,
                      once:
                        mode === "once"
                          ? draft.once || key(new Date())
                          : undefined,
                      days:
                        mode === "selected"
                          ? items[id]?.days.length < 7
                            ? items[id].days
                            : []
                          : week,
                    });
                  }}
                >
                  <option value="daily">Every day</option>
                  <option value="selected">Selected weekdays</option>
                  <option value="once">One time</option>
                </select>
              </label>
              {repeat === "once" && (
                <label>
                  Date
                  <input
                    type="date"
                    required
                    value={draft.once || ""}
                    onChange={(e) => edit({ ...draft, once: e.target.value })}
                  />
                </label>
              )}
              {repeat === "selected" && (
                <>
                  {" "}
                  <div
                    className="choices"
                    role="group"
                    aria-label="Repeat days"
                  >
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
                  {!draft.days.length && (
                    <p role="status">Select at least one day.</p>
                  )}
                </>
              )}
              {items[id]?.done.length > 0 && (
                <p>Changing the schedule can change past totals.</p>
              )}
              <label>
                Target
                <select
                  value={target.unit}
                  onChange={(e) => {
                    const unit = e.target.value;
                    if (unit.endsWith("/week") && repeat === "daily") {
                      changeRepeat("selected");
                      edit({ ...draft, days: [] });
                    }
                    changeTarget({ ...parseGoal(), unit });
                  }}
                >
                  {units
                    .filter(([v]) => repeat !== "once" || !v.endsWith("/week"))
                    .map(([v, label]) => (
                      <option value={v} key={v}>
                        {label}
                      </option>
                    ))}
                </select>
              </label>
              {target.unit && (
                <div style={{ display: "flex", gap: 12 }}>
                  <label style={{ flex: 1, minWidth: 0 }}>
                    {target.unit === "clock"
                      ? "Time"
                      : target.unit === "custom"
                        ? "Target text"
                        : "Amount"}
                    <input
                      key={target.unit}
                      required
                      type={
                        target.unit === "clock"
                          ? "time"
                          : target.unit === "custom"
                            ? "text"
                            : "number"
                      }
                      min={whole ? 1 : 0.001}
                      max={weekly ? 7 : undefined}
                      step={whole ? 1 : "any"}
                      maxLength={45}
                      value={target.amount}
                      onChange={(e) =>
                        changeTarget({ ...target, amount: e.target.value })
                      }
                    />
                  </label>
                  {target.unit === "hours" && (
                    <label style={{ flex: 1, minWidth: 0 }}>
                      Max (optional)
                      <input
                        type="number"
                        step="any"
                        min={Number(target.amount) || 0.001}
                        value={target.upper}
                        placeholder="e.g. 9"
                        onChange={(e) =>
                          changeTarget({ ...target, upper: e.target.value })
                        }
                      />
                    </label>
                  )}
                </div>
              )}
              {clockUnit(target.unit) && (
                <label className="studyFlag">
                  <input
                    type="checkbox"
                    checked={isStudy(draft, groups)}
                    onChange={(e) =>
                      edit({ ...draft, study: e.target.checked })
                    }
                  />
                  Include in weekly study time
                </label>
              )}
              {weekly && (
                <p role="status">
                  Choose {target.amount || "the matching number of"} repeat days
                  above. Each day counts once.
                </p>
              )}
              Icon {draft.emoji}
              <div className="choices" role="group" aria-label="Icon">
                {labels.map((l, i) => (
                  <button
                    type="button"
                    key={l}
                    aria-label={l}
                    aria-pressed={!draft.emoji && draft.icon === i}
                    onClick={() =>
                      edit({ ...draft, icon: i, emoji: undefined })
                    }
                  >
                    <Glyph i={i} />
                  </button>
                ))}
              </div>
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
              disabled={saving || (!remove && !valid)}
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
