import React, { useEffect, useMemo, useState } from "react";
import { api } from "../api.js";
import { ActivityChart, BarList, Gauge } from "./charts.jsx";
import DateRangePicker, { presetRange } from "./DateRangePicker.jsx";
import Icon from "./icons.jsx";

const DAY_MS = 24 * 60 * 60 * 1000;
const REVIEW_WEEKS = 12;
const CONFIDENCE_LEVELS = ["High", "Moderate", "Low"];
const CONFIDENCE_TONES = { High: "strong", Moderate: "medium", Low: "light" };
const shortDate = (d) => d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
const longDate = (d) => d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const inRange = (h, r) => {
  const t = new Date(h.timestamp).getTime();
  return t >= r.from.getTime() && t <= r.to.getTime();
};

// Saved assessments per week (periods up to about 14 weeks) or per calendar
// month (longer periods) across the chosen range, oldest first.
function activity(history, range) {
  const span = (range.to - range.from) / DAY_MS;
  let buckets;
  if (span <= 100) {
    const n = Math.max(1, Math.ceil(span / 7));
    buckets = Array.from({ length: n }, (_, i) => {
      const to = new Date(range.to.getTime() - (n - 1 - i) * 7 * DAY_MS);
      const from = new Date(Math.max(range.from.getTime(), to.getTime() - 7 * DAY_MS + 1));
      return { from, to, label: shortDate(from), title: `${shortDate(from)} to ${shortDate(to)}` };
    });
  } else {
    buckets = [];
    let cursor = new Date(range.from.getFullYear(), range.from.getMonth(), 1);
    while (cursor <= range.to) {
      const next = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
      const multiYear = range.from.getFullYear() !== range.to.getFullYear();
      buckets.push({
        from: new Date(Math.max(cursor, range.from)), to: new Date(Math.min(next - 1, range.to)),
        label: cursor.toLocaleDateString(undefined, multiYear ? { month: "short", year: "2-digit" } : { month: "short" }),
        title: cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" }),
      });
      cursor = next;
    }
  }
  const points = buckets.map((b) => ({ ...b, value: 0 }));
  history.forEach((h) => {
    const t = new Date(h.timestamp).getTime();
    const bucket = points.find((b) => t >= b.from.getTime() && t <= b.to.getTime());
    if (bucket) bucket.value += 1;
  });
  return { points, periodName: span <= 100 ? "week" : "month" };
}
// One row per patient: their latest assessment and when a review falls due.
function reviewsDue(history) {
  const latest = new Map();
  history.forEach((h) => {
    const seen = latest.get(h.patient.id);
    if (!seen || new Date(h.timestamp) > new Date(seen.timestamp)) latest.set(h.patient.id, h);
  });
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const all = [...latest.values()].map((h) => {
    const last = new Date(h.timestamp);
    let due = new Date(last.getTime() + REVIEW_WEEKS * 7 * DAY_MS);
    // A date set by "Done" or "Snooze" after the latest assessment wins; a
    // newer assessment starts the twelve weeks again.
    const set = h.patient.next_review_at ? new Date(`${h.patient.next_review_at}T00:00:00`) : null;
    if (set && set > last) due = set;
    return { h, last, due, overdue: due < today };
  });
  const overdue = all.filter((r) => r.overdue && today - r.due <= 28 * DAY_MS).sort((a, b) => a.due - b.due);
  const upcoming = all.filter((r) => !r.overdue).sort((a, b) => a.due - b.due);
  return { list: [...overdue, ...upcoming].slice(0, 4), overdue: overdue.length };
}

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning," : hour < 18 ? "Good afternoon," : "Good evening,";
}

function initials(name) {
  return (name || "?").split(/\s+/).filter((w) => /^[A-Za-z]/.test(w) && !["bin", "binti"].includes(w))
    .slice(0, 2).map((w) => w[0].toUpperCase()).join("");
}

// A stable tint per patient, so the same patient keeps the same colour.
const TINTS = ["blue", "teal", "violet", "slate"];
const tint = (id) => TINTS[id % TINTS.length];

function StatCard({ icon, label, value, foot, trend, featured = false }) {
  return (
    <div className={`stat-card ${featured ? "featured" : ""}`}>
      <div className="stat-top">
        <span className="label">{label}</span>
        <span className="stat-icon" aria-hidden="true"><Icon name={icon} size={17} /></span>
      </div>
      <div className="value">{value}</div>
      <div className="stat-foot">
        <span className="foot">{foot}</span>
        {trend && <span className={`trend ${trend.tone || ""}`}>{trend.text}</span>}
      </div>
    </div>
  );
}

export default function Dashboard({ history, user, onNavigate, onViewHistory, onChanged }) {
  const [modelInfo, setModelInfo] = useState(null);
  const [error, setError] = useState(null);
  const [reviewBusy, setReviewBusy] = useState(null);
  const [reviewError, setReviewError] = useState(null);
  const earliest = useMemo(() => history.reduce((min, h) => {
    const t = new Date(h.timestamp);
    return !min || t < min ? t : min;
  }, null), [history]);
  const [range, setRange] = useState(() => ({ key: "3m", ...presetRange("3m") }));

  useEffect(() => {
    api.modelInfo().then(setModelInfo).catch((e) => setError(e.message));
  }, []);

  const shown = history.filter((h) => inRange(h, range));
  const total = shown.length;
  const rtwCount = shown.filter((h) => h.result.rtw_status === "RTW").length;
  const perPatient = new Map();
  shown.forEach((h) => perPatient.set(h.patient.id, (perPatient.get(h.patient.id) || 0) + 1));
  const patientCount = perPatient.size;
  const reassessed = [...perPatient.values()].filter((n) => n > 1).length;

  // The same length of time just before the chosen period, for the change figure.
  const length = range.to - range.from;
  const before = { from: new Date(range.from.getTime() - length - 1), to: new Date(range.from.getTime() - 1) };
  const previous = history.filter((h) => inRange(h, before)).length;
  const change = previous ? Math.round(((total - previous) / previous) * 100) : null;

  const l1 = modelInfo?.layer1?.models_compared?.xgboost;
  const nTest = modelInfo?.layer1?.evaluation?.n_test;
  const bands = modelInfo?.layer1?.evaluation?.confidence_bands || [];
  const confidenceItems = CONFIDENCE_LEVELS.map((level) => {
    const band = bands.find((b) => b.level === level);
    return {
      label: level,
      value: shown.filter((h) => h.result.confidence?.level === level).length,
      tone: CONFIDENCE_TONES[level],
      note: band ? `right ${Math.round(band.accuracy * 100)}% of the time in testing` : null,
    };
  });

  const { points, periodName } = activity(history, range);
  const reviews = reviewsDue(history);

  async function review(patientId, action) {
    setReviewBusy(patientId);
    setReviewError(null);
    try {
      await api.recordReview(patientId, action);
      await onChanged();
    } catch (e) {
      setReviewError(e.message);
    } finally {
      setReviewBusy(null);
    }
  }
  return (
    <div className="dashboard">
      <div className="greeting-row">
        <div>
          <p className="greeting">{greeting()}</p>
          <h2 className="greeting-name">{user.full_name}</h2>
        </div>
        <div className="greeting-actions">
          <DateRangePicker value={range} earliest={earliest} onChange={setRange} />
          <button className="btn primary" onClick={() => onNavigate("predict")}>New prediction</button>
        </div>
      </div>

      <p className="disclaimer">
        Predictions support clinical judgment and do not replace it. Read them alongside a full patient assessment.
      </p>

      <div className="stat-row">
        <StatCard icon="clipboard" label="Saved assessments" value={total}
                  foot={`${previous} in the period before`}
                  trend={change !== null ? { text: `${change >= 0 ? "+" : ""}${change}%`, tone: change >= 0 ? "up" : "down" } : null} />
        <StatCard icon="patients" label="Patients assessed" value={total ? patientCount : "–"} featured
                  foot={`${reassessed} assessed more than once`} />
        <StatCard icon="check" label="Likely to return" value={total ? rtwCount : "–"}
                  foot="predicted RTW within 10 years"
                  trend={total ? { text: `${Math.round((rtwCount / total) * 100)}%` } : null} />
        <StatCard icon="target" label="Model accuracy (Layer 1)"
                  value={l1 ? `${(l1.accuracy * 100).toFixed(1)}%` : "…"}
                  foot={nTest ? `on ${nTest.toLocaleString()} test patients` : "on held-out test patients"}
                  trend={l1?.roc_auc ? { text: `AUC ${l1.roc_auc.toFixed(2)}` } : null} />
      </div>

      {error && <div className="error-banner">Couldn't load model info: {error}</div>}

      {history.length === 0 ? (
        <div className="panel">
          <div className="empty-state">
            <p>No assessments have been saved yet.</p>
            <button className="btn primary" onClick={() => onNavigate("predict")}>Run the first prediction</button>
          </div>
        </div>
      ) : (
        <>
          <div className="dash-grid two">
            <section className="panel">
              <div className="panel-head">
                <h3>Predicted outcomes</h3>
                <button className="btn pill" onClick={() => onNavigate("history")}>
                  View details <Icon name="arrow" size={14} />
                </button>
              </div>
              {total === 0 ? (
                <p className="period-empty">No assessments were saved in this period.</p>
              ) : (
              <div className="outcome-body">
                <Gauge value={rtwCount / total} label="likely to return" detail={`${rtwCount} of ${total} assessments`} />
                <div className="outcome-legend">
                  <div className="legend-row">
                    <span className="dot likely" /> <span className="name">Likely to return</span>
                    <strong>{rtwCount}</strong><span className="share">{Math.round((rtwCount / total) * 100)}%</span>
                  </div>
                  <div className="legend-row">
                    <span className="dot unlikely" /> <span className="name">Unlikely to return</span>
                    <strong>{total - rtwCount}</strong>
                    <span className="share">{Math.round(((total - rtwCount) / total) * 100)}%</span>
                  </div>
                  <p className="legend-head">By confidence</p>
                  <BarList items={confidenceItems} />
                </div>
              </div>
              )}
            </section>

            <section className="panel">
              <div className="panel-head">
                <h3>Assessment activity</h3>
                <span className="panel-meta mono">per {periodName}</span>
              </div>
              <ActivityChart key={`${range.from.getTime()}-${range.to.getTime()}`} points={points} periodName={periodName} />
            </section>
          </div>

          <div className="dash-grid two">
            <section className="panel">
              <div className="panel-head">
                <h3>Recent assessments</h3>
                <button className="btn pill" onClick={() => onNavigate("history")}>
                  View all <Icon name="arrow" size={14} />
                </button>
              </div>
              {total === 0 && <p className="period-empty">No assessments were saved in this period.</p>}
              <ul className="recent-list">
                {shown.slice(0, 5).map((h) => (
                  <li key={h.id}>
                    <button className="recent-row" onClick={() => onViewHistory(h.patient.id)}>
                      <span className={`avatar-tile ${tint(h.patient.id)}`} aria-hidden="true">
                        {initials(h.patient.full_name)}
                      </span>
                      <span className="who">
                        <strong>{h.patient.full_name}</strong>
                        <span className="mono">{h.patient.patient_code}</span>
                      </span>
                      <span className={`pill ${h.result.rtw_status === "RTW" ? "rtw" : "non-rtw"}`}>
                        {h.result.rtw_status === "RTW" ? "Likely" : "Unlikely"}
                      </span>
                      <span className="figure">
                        <strong>{Math.round(h.result.rtw_probability * 100)}%</strong>
                        <span className="mono">{h.result.rtw_timing || "–"}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            <section className="panel panel-blue">
              <div className="panel-head">
                <h3>Reviews due</h3>
                <button className="btn pill light" onClick={() => onNavigate("patients")}>
                  View all <Icon name="arrow" size={14} />
                </button>
              </div>
              <p className="sub">
                Suggested {REVIEW_WEEKS} weeks after each patient's latest assessment. Done sets the
                next one {REVIEW_WEEKS} weeks from today; Snooze moves it two weeks later.
              </p>
              {reviewError && <p className="review-error">Couldn't record the review: {reviewError}</p>}
              {reviews.list.length === 0 ? (
                <p className="timeline-empty">No reviews due in the coming weeks.</p>
              ) : (
                <ol className="timeline">
                  {reviews.list.map((r) => (
                    <li key={r.h.patient.id} className={r.overdue ? "overdue" : ""}>
                      <span className="timeline-dot" aria-hidden="true" />
                      <div className="timeline-row">
                        <button className="timeline-item" onClick={() => onViewHistory(r.h.patient.id)}>
                          <strong className="mono">{r.overdue ? `Overdue since ${shortDate(r.due)}` : longDate(r.due)}</strong>
                          <span>{r.h.patient.full_name}, last assessed {shortDate(r.last)}</span>
                        </button>
                        <span className="review-actions">
                          <button disabled={reviewBusy === r.h.patient.id} onClick={() => review(r.h.patient.id, "done")}
                                  aria-label={`Mark ${r.h.patient.full_name}'s review done`}>Done</button>
                          <button disabled={reviewBusy === r.h.patient.id} onClick={() => review(r.h.patient.id, "snooze")}
                                  aria-label={`Snooze ${r.h.patient.full_name}'s review by two weeks`}>Snooze</button>
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
              <p className="review-summary">
                {reviews.overdue === 0
                  ? "No reviews overdue in the last 4 weeks."
                  : `${reviews.overdue} review${reviews.overdue === 1 ? "" : "s"} overdue in the last 4 weeks.`}
              </p>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
