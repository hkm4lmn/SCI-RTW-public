import React, { useEffect, useRef, useState } from "react";
import Icon from "./icons.jsx";

const DAY_MS = 24 * 60 * 60 * 1000;

export const PRESETS = [
  { key: "30d", label: "Last 30 days" },
  { key: "8w", label: "Last 8 weeks" },
  { key: "3m", label: "Last 3 months" },
  { key: "6m", label: "Last 6 months" },
  { key: "year", label: "This year" },
  { key: "all", label: "All time" },
];

const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const endOfDay = (d) => { const x = new Date(d); x.setHours(23, 59, 59, 999); return x; };
const toInput = (d) => {
  const x = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return x.toISOString().slice(0, 10);
};
const fromInput = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const longDate = (d) => d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/** The {from, to} dates a preset stands for, as of today. `earliest` is the
 *  first saved record, used by "All time". */
export function presetRange(key, earliest) {
  const today = new Date();
  const to = endOfDay(today);
  const back = (months) => startOfDay(new Date(today.getFullYear(), today.getMonth() - months, today.getDate() + 1));
  switch (key) {
    case "30d": return { from: startOfDay(new Date(to.getTime() - 29 * DAY_MS)), to };
    case "8w": return { from: startOfDay(new Date(to.getTime() - 55 * DAY_MS)), to };
    case "3m": return { from: back(3), to };
    case "6m": return { from: back(6), to };
    case "year": return { from: new Date(today.getFullYear(), 0, 1), to };
    default: return { from: startOfDay(earliest || today), to };
  }
}

/**
 * The dashboard's period: a button showing the dates, opening a small panel
 * with common periods and a custom from/to. Calls onChange({key, from, to}).
 */
export default function DateRangePicker({ value, earliest, onChange }) {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(toInput(value.from));
  const [to, setTo] = useState(toInput(value.to));
  const [error, setError] = useState(null);
  const box = useRef(null);
  const today = toInput(new Date());

  useEffect(() => {
    if (!open) return undefined;
    setFrom(toInput(value.from));
    setTo(toInput(value.to));
    setError(null);
    const close = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open, value]);

  function pick(key) {
    onChange({ key, ...presetRange(key, earliest) });
    setOpen(false);
  }

  function applyCustom(e) {
    e.preventDefault();
    if (!from || !to) { setError("Choose both dates."); return; }
    if (from > to) { setError("The start date must be on or before the end date."); return; }
    onChange({ key: "custom", from: startOfDay(fromInput(from)), to: endOfDay(fromInput(to)) });
    setOpen(false);
  }

  return (
    <div className="date-picker" ref={box}>
      <button className="date-chip" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="calendar" size={16} />
        <span>{longDate(value.from)} to {longDate(value.to)}</span>
        <Icon name="chevron" size={14} />
      </button>
      {open && (
        <div className="date-popover" role="dialog" aria-label="Choose the period shown">
          <div className="preset-list">
            {PRESETS.map((p) => (
              <button key={p.key} className={value.key === p.key ? "active" : ""}
                      aria-pressed={value.key === p.key} onClick={() => pick(p.key)}>
                {p.label}
              </button>
            ))}
          </div>
          <form className="custom-range" onSubmit={applyCustom}>
            <p>Custom period</p>
            <label>From<input type="date" value={from} max={today} onChange={(e) => setFrom(e.target.value)} /></label>
            <label>To<input type="date" value={to} max={today} onChange={(e) => setTo(e.target.value)} /></label>
            {error && <span className="range-error">{error}</span>}
            <button type="submit" className="btn primary">Apply</button>
          </form>
        </div>
      )}
    </div>
  );
}
