import React, { useRef, useState, useEffect } from "react";
import { ChevronDown, X, ChartNoAxesColumn } from "lucide-react";
import "./progress.css";

const options = {
  litres: ["L", 0.25, 0.5],
  ml: ["ml", 250, 500],
  hours: ["h", 0.25, 0.5],
  min: ["min", 15, 30],
  questions: ["questions", 1, 5],
  count: ["", 1, 5],
  g: ["g", 10, 25],
};
export const clockUnit = (unit) => unit === "min" || unit === "hours";
export function isStudy(h, groups) {
  return (
    h.study ??
    /\b(study|revision|revise|gate|maths?|mathematics|aptitude|pyqs?|syllabus|mock test)\b/i.test(
      h.name + " " + (groups.find((g) => g.id === h.group)?.name || ""),
    )
  );
}
const round = (x) => Math.round(x * 1e6) / 1e6;
export function measure(h, date, goal, study) {
  const record = h.amounts?.[date];
  const { unit, amount } = goal;
  if (!options[unit] || !(+amount > 0)) return null;
  const target = +amount;
  const value =
    record?.unit === unit ? record.value : h.done.includes(date) ? target : 0;
  const [label, ...steps] = options[unit];
  // Older entries retained only one prior total.
  const history =
    record?.unit === unit && Array.isArray(record.history)
      ? record.history
      : record?.unit === unit && record.previous != null
        ? record.previous
          ? [0, record.previous]
          : [0]
        : value
          ? [0]
          : [];
  return {
    history,
    unit,
    target,
    value,
    label,
    steps,
    study: study && clockUnit(unit),
  };
}
export function recordAmount(h, date, m, value, previous) {
  value = round(value);
  const done = h.done.filter((d) => d !== date);
  if (value >= m.target) done.push(date);
  const entry = {
    value,
    unit: m.unit,
    history:
      previous === null
        ? m.history.slice(0, -1)
        : value === m.value
          ? m.history
          : [...m.history, m.value],
    studyMinutes: m.study ? round(value * (m.unit === "hours" ? 60 : 1)) : 0,
  };
  return { ...h, done, amounts: { ...h.amounts, [date]: entry } };
}
function display(step, unit, label) {
  if (unit === "litres") return "+" + step * 1000 + " ml";
  if (unit === "hours") return "+" + step * 60 + " min";
  return "+" + step + (label && unit !== "questions" ? " " + label : "");
}
export function Meter({ h, date, m, disabled, update }) {
  const ref = useRef(null);
  const [mode, choose] = useState("add"),
    [input, type] = useState("");
  const { value, target, unit, label, steps } = m;
  const pct =
    value >= target ? 100 : Math.min(99, Math.round((value / target) * 100));
  const previous = m.history.at(-1);
  const [expanded, expand] = useState(false);
  const whole = unit === "questions" || unit === "count";
  const text = value + " / " + target + (label ? " " + label : "");
  return (
    <div className="meter" role="group" aria-label={"Progress for " + h.name}>
      <button
        className="reading"
        aria-expanded={expanded}
        onClick={() => expand(!expanded)}
      >
        <span aria-live="polite" className="amountLine">
          <span>{text}</span>
          <strong>{pct}%</strong>
        </span>
        <progress
          value={Math.min(value, target)}
          max={target}
          aria-label={h.name + " progress"}
        />
        <ChevronDown aria-hidden="true" />
      </button>
      {expanded && (
        <div className="increments">
          {steps.map((step) => (
            <button
              key={step}
              disabled={disabled}
              onClick={() => update(round(value + step), value)}
            >
              {display(step, unit, label)}
            </button>
          ))}
          <button
            disabled={disabled}
            onClick={() => {
              type("");
              choose("add");
              ref.current.showModal();
            }}
          >
            Custom
          </button>
          {previous != null && (
            <button disabled={disabled} onClick={() => update(previous, null)}>
              Undo
            </button>
          )}
        </div>
      )}
      <dialog ref={ref} aria-label={"Log " + h.name}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (disabled || !input) return;
            ref.current.close();
            update(round((mode === "add" ? value : 0) + Number(input)), value);
          }}
        >
          <div className="heading">
            <h2>{h.name}</h2>
            <button
              type="button"
              aria-label="Close"
              onClick={() => ref.current.close()}
            >
              <X />
            </button>
          </div>
          <p>
            {date} · {text}
          </p>
          <div className="switch">
            {["add", "set"].map((action) => (
              <button
                type="button"
                key={action}
                aria-pressed={mode === action}
                onClick={() => {
                  choose(action);
                  type("");
                }}
              >
                {action === "add" ? "Add amount" : "Set total"}
              </button>
            ))}
          </div>
          <label>
            {mode === "add" ? "Amount to add" : "New total"}{" "}
            {label && "(" + label + ")"}
            <input
              autoFocus
              required
              type="number"
              inputMode={whole ? "numeric" : "decimal"}
              min={mode === "set" ? 0 : whole ? 1 : 0.000001}
              step={whole ? 1 : 0.000001}
              max={100000000}
              value={input}
              onChange={(e) => type(e.target.value)}
            />
          </label>
          <button className="primary" disabled={disabled || !input}>
            Save progress
          </button>
        </form>
      </dialog>
    </div>
  );
}
function duration(mins) {
  const hours = Math.floor(mins / 60),
    rest = round(mins % 60);
  return [hours ? hours + " h" : "", rest || !hours ? rest + " min" : ""]
    .filter(Boolean)
    .join(" ");
}
export function Reports({ db, owner }) {
  const [reports, set] = useState([]),
    [error, warn] = useState(false),
    [loading, busy] = useState(true),
    [pick, choose] = useState(""),
    [retry, refresh] = useState(0);
  useEffect(() => {
    let live = true;
    async function read() {
      const { data, error } = await db
        .from("ritual_reports")
        .select("ending,summary")
        .eq("owner", owner)
        .order("ending", { ascending: false })
        .limit(52);
      if (live) {
        warn(!!error);
        set(data || []);
        busy(false);
      }
    }
    read();
    const timer = setInterval(read, 300000);
    window.addEventListener("focus", read);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("focus", read);
    };
  }, [db, owner, retry]);
  const row = reports.find((r) => r.ending === pick) || reports[0],
    s = row?.summary;
  return (
    <details className="report" open>
      <summary>
        <ChartNoAxesColumn size={19} /> Sunday report
      </summary>
      {loading ? (
        <p role="status">Loading reports…</p>
      ) : error ? (
        <button onClick={() => refresh(retry + 1)}>
          Couldn’t load reports · Retry
        </button>
      ) : !s ? (
        <p>
          Your first report appears on Sunday at 8 PM IST after you save a
          habit.
        </p>
      ) : (
        <>
          <select
            aria-label="Week ending"
            value={row.ending}
            onChange={(e) => choose(e.target.value)}
          >
            {reports.map((r) => (
              <option value={r.ending} key={r.ending}>
                Week ending{" "}
                {new Date(r.ending + "T12:00:00").toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </option>
            ))}
          </select>
          {!s.scheduled ? (
            <p>No habits were scheduled this week.</p>
          ) : (
            <dl>
              {Object.entries({
                Consistency:
                  s.consistency + "% · " + s.completed + " of " + s.scheduled,
                "Change vs last week":
                  s.change == null
                    ? "No previous baseline"
                    : (s.change > 0 ? "+" : "") +
                      s.change +
                      " percentage points",
                "Study time logged": duration(s.studyMinutes),
                "Most consistent": s.best || "No completions",
                "Most neglected": s.lowest || "No single low point",
                "Best day": s.days || "No completions",
              }).map(([key, value]) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </>
      )}
      <p>
        Monday–Sunday · Published at 8 PM IST and finalized at midnight. Study
        time includes partial entries logged with study tracking enabled.
      </p>
    </details>
  );
}
