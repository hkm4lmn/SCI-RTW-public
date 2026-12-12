import React from "react";

// Small hand-built SVG/HTML charts (no chart library). Colours come from the
// --viz-* custom properties in styles.css, which were checked together for
// colour-blind separation. Every chart labels its values directly, so
// nothing depends on colour alone, and marks carry a <title> for hover.

const pct = (v, digits = 0) => `${(v * 100).toFixed(digits)}%`;

/**
 * The 0-100% probability scale with the three confidence zones marked and
 * this patient's estimate placed on it. Low confidence is the middle of the
 * scale (near 50%); High is at either end.
 */
export function ProbabilityScale({ probability, bands, compact = false }) {
  const moderate = bands?.find((b) => b.level === "Moderate")?.min_distance ?? 0.15;
  const high = bands?.find((b) => b.level === "High")?.min_distance ?? 0.3;
  const zones = [
    { from: 0, to: 0.5 - high, level: "high" },
    { from: 0.5 - high, to: 0.5 - moderate, level: "moderate" },
    { from: 0.5 - moderate, to: 0.5 + moderate, level: "low" },
    { from: 0.5 + moderate, to: 0.5 + high, level: "moderate" },
    { from: 0.5 + high, to: 1, level: "high" },
  ];
  const side = probability >= 0.5 ? "likely" : "unlikely";
  return (
    <div className={`prob-scale ${compact ? "compact" : ""}`}
         role="img" aria-label={`Estimated probability of return to work ${pct(probability)}`}>
      <div className="prob-scale-track">
        {zones.map((z) => (
          <div key={z.from} className={`zone ${z.level} ${z.from < 0.5 ? "unlikely" : "likely"}`}
               style={{ left: `${z.from * 100}%`, width: `${(z.to - z.from) * 100}%` }} />
        ))}
        <div className="midline" />
        <div className={`marker ${side}`} style={{ left: `${probability * 100}%` }}>
          <span className="marker-label">{pct(probability)}</span>
        </div>
      </div>
      {!compact && (
        <>
          <div className="prob-scale-zones" aria-hidden="true">
            <span style={{ width: `${(0.5 - high) * 100}%` }}>High</span>
            <span style={{ width: `${(high - moderate) * 100}%` }}>Moderate</span>
            <span style={{ width: `${moderate * 200}%` }}>Low confidence</span>
            <span style={{ width: `${(high - moderate) * 100}%` }}>Moderate</span>
            <span style={{ width: `${(0.5 - high) * 100}%` }}>High</span>
          </div>
          <div className="prob-scale-ends" aria-hidden="true">
            <span>0% unlikely to return</span>
            <span>50%</span>
            <span>likely to return 100%</span>
          </div>
        </>
      )}
    </div>
  );
}

/** One bar split into labelled parts of a whole, e.g. RTW vs Non-RTW. */
export function SplitBar({ parts }) {
  const total = parts.reduce((sum, p) => sum + p.value, 0);
  if (!total) return null;
  return (
    <div className="split-bar-wrap">
      <div className="split-bar" role="img"
           aria-label={parts.map((p) => `${p.label} ${p.value}`).join(", ")}>
        {parts.filter((p) => p.value > 0).map((p) => (
          <div key={p.label} className={`seg ${p.tone}`} style={{ flexGrow: p.value }}
               title={`${p.label}: ${p.value} (${pct(p.value / total)})`} />
        ))}
      </div>
      <div className="split-legend">
        {parts.map((p) => (
          <div key={p.label} className="split-legend-item">
            <div className="split-figure">
              <span className={`swatch ${p.tone}`} />
              <span className="split-value">{p.value}</span>
            </div>
            <span className="split-label">{p.label}, {pct(p.value / total)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Horizontal bars for a few ordered or named categories, each labelled. */
export function BarList({ items }) {
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <div className="bar-list">
      {items.map((item) => (
        <div className="bar-list-row" key={item.label} title={`${item.label}: ${item.value}`}>
          <span className="bar-list-label">{item.label}</span>
          <div className="bar-list-track">
            <div className={`bar-list-fill ${item.tone || ""}`} style={{ width: `${(item.value / max) * 100}%` }} />
          </div>
          <span className="bar-list-value">{item.value}</span>
          {item.note && <span className="bar-list-note">{item.note}</span>}
        </div>
      ))}
    </div>
  );
}

/** Columns over time. `points` is [{label, value, title}] in time order. */
export function ColumnChart({ points, height = 132 }) {
  // Whole-number gridlines: at most four steps, with the top of the axis
  // rounded up to a multiple of the step so labels are evenly spaced.
  const peak = Math.max(...points.map((p) => p.value), 1);
  const step = Math.ceil(peak / 4);
  const ticks = Math.ceil(peak / step);
  const max = ticks * step;
  return (
    <div className="column-chart" style={{ "--plot-height": `${height}px` }}
         role="img" aria-label={points.map((p) => `${p.title}: ${p.value}`).join(", ")}>
      <div className="column-plot">
        {Array.from({ length: ticks + 1 }, (_, i) => (
          <div key={i} className="gridline" style={{ bottom: `${(i / ticks) * 100}%` }}>
            <span>{i * step}</span>
          </div>
        ))}
        <div className="columns">
          {points.map((p) => (
            <div className="column-slot" key={p.title} title={`${p.title}: ${p.value}`}>
              {p.value > 0 && <span className="column-value">{p.value}</span>}
              <div className="column" style={{ height: `${(p.value / max) * 100}%` }} />
            </div>
          ))}
        </div>
      </div>
      <div className="column-labels" aria-hidden="true">
        {points.map((p) => <span key={p.title}>{p.label}</span>)}
      </div>
    </div>
  );
}

/**
 * Dot-and-interval plot: each row's value with its 95% interval, against a
 * reference line. Used to show model accuracy against the majority-class
 * guess, where overlapping intervals mean "no real difference".
 */
export function IntervalPlot({ rows, reference, min, max }) {
  const x = (v) => `${((v - min) / (max - min)) * 100}%`;
  const ticks = [];
  for (let t = Math.ceil(min * 20) / 20; t <= max + 1e-9; t += 0.05) ticks.push(Number(t.toFixed(2)));
  return (
    <div className="interval-plot">
      {rows.map((row) => (
        <div className="interval-row" key={row.label}>
          <span className="interval-label">{row.label}</span>
          <div className="interval-track"
               title={`${row.label}: ${pct(row.value, 1)} (95% interval ${pct(row.low, 1)} to ${pct(row.high, 1)})`}>
            {ticks.map((t) => <div key={t} className="tick" style={{ left: x(t) }} />)}
            <div className="reference" style={{ left: x(reference.value) }} />
            <div className="interval" style={{ left: x(row.low), width: `calc(${x(row.high)} - ${x(row.low)})` }} />
            <div className="dot" style={{ left: x(row.value) }} />
          </div>
          <span className="interval-value">{pct(row.value, 1)}</span>
        </div>
      ))}
      <div className="interval-row axis" aria-hidden="true">
        <span className="interval-label" />
        <div className="interval-track">
          {ticks.map((t) => <span key={t} className="tick-label" style={{ left: x(t) }}>{pct(t)}</span>)}
        </div>
        <span className="interval-value" />
      </div>
      <p className="interval-key">
        <span className="key-dot" /> test accuracy
        <span className="key-line" /> 95% interval
        <span className="key-ref" /> {reference.label} ({pct(reference.value, 1)})
      </p>
    </div>
  );
}

/**
 * Half-ring gauge for one share of a whole (e.g. assessments predicted to
 * return to work). The figure itself is printed in the middle.
 */
export function Gauge({ value, label, detail }) {
  const share = Math.max(0, Math.min(1, value));
  return (
    <div className="gauge" role="img" aria-label={`${label}: ${pct(share)}${detail ? `, ${detail}` : ""}`}>
      <svg viewBox="0 0 240 132" aria-hidden="true">
        <defs>
          <linearGradient id="gauge-fill" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="var(--viz-ink-2)" />
            <stop offset="1" stopColor="var(--viz-ink-3)" />
          </linearGradient>
        </defs>
        <path className="gauge-track" d="M22 120 A98 98 0 0 1 218 120" pathLength="100" />
        <path className="gauge-value" d="M22 120 A98 98 0 0 1 218 120" pathLength="100"
              style={{ strokeDasharray: `${share * 100} 100` }} />
      </svg>
      <div className="gauge-text">
        <span className="gauge-figure">{Math.round(share * 100)}<small>%</small></span>
        <span className="gauge-label">{label}</span>
        {detail && <span className="gauge-detail">{detail}</span>}
      </div>
    </div>
  );
}

// Smooth line through points (Catmull-Rom turned into cubic Bezier curves),
// with control points kept inside the plot so the curve never dips below 0.
function smoothPath(pts, floor) {
  if (pts.length < 2) return "";
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, Math.min(floor, p1[1] + (p2[1] - p0[1]) / 6)];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, Math.min(floor, p2[1] - (p3[1] - p1[1]) / 6)];
    d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
  }
  return d;
}

/**
 * Activity over time: a column per period with a smoothed line for the
 * running average, and the latest period called out. `points` is
 * [{label, title, value}] oldest first.
 */
export function ActivityChart({ points, unit = "assessments", periodName = "period", window = 3 }) {
  const W = 640, H = 230, left = 34, right = 12, top = 40, bottom = 30;
  const plotW = W - left - right, plotH = H - top - bottom;
  const avg = points.map((_, i) => {
    const slice = points.slice(Math.max(0, i - window + 1), i + 1);
    return slice.reduce((s, p) => s + p.value, 0) / slice.length;
  });
  const peak = Math.max(...points.map((p) => p.value), 1);
  const step = Math.max(1, Math.ceil(peak / 4));
  const max = Math.ceil(peak / step) * step;
  const slot = plotW / points.length;
  const x = (i) => left + slot * (i + 0.5);
  const y = (v) => top + plotH - (v / max) * plotH;
  const line = smoothPath(avg.map((v, i) => [x(i), y(v)]), top + plotH);
  const last = points.length - 1;
  const labelEvery = Math.max(1, Math.ceil(54 / slot));
  const callout = { x: x(last), y: y(avg[last]) };
  const bubbleX = Math.min(Math.max(callout.x, left + 44), W - right - 44);
  return (
    <div className="activity-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img"
           aria-label={points.map((p) => `${p.title}: ${p.value} ${unit}`).join(", ")}>
        {Array.from({ length: max / step + 1 }, (_, i) => (
          <g key={i} className="grid">
            <line x1={left} x2={W - right} y1={y(i * step)} y2={y(i * step)} />
            <text x={left - 10} y={y(i * step) + 4} textAnchor="end">{i * step}</text>
          </g>
        ))}
        {points.map((p, i) => (
          <g key={p.title} className={`bar-slot ${i === last ? "current" : ""}`}>
            <title>{`${p.title}: ${p.value} ${unit}`}</title>
            <rect className="hit" x={x(i) - slot / 2} y={top} width={slot} height={plotH} />
            {p.value > 0 && (
              <rect className="bar" x={x(i) - Math.min(14, slot * 0.22)} y={y(p.value)}
                    width={Math.min(28, slot * 0.44)} height={y(0) - y(p.value)} rx="5" />
            )}
            {/* Thin the dates when they would run into each other, always keeping the latest. */}
            {(last - i) % labelEvery === 0 && (
              <text className="axis-label" x={x(i)} y={H - 8} textAnchor="middle">{p.label}</text>
            )}
          </g>
        ))}
        <path className="trend-line" d={line} pathLength="1" />
        <g className="callout">
          <line x1={callout.x} x2={callout.x} y1={callout.y} y2={y(0)} />
          <circle cx={callout.x} cy={callout.y} r="6" />
          <rect x={bubbleX - 42} y={callout.y - 44} width="84" height="32" rx="9" />
          <text className="callout-value" x={bubbleX} y={callout.y - 30} textAnchor="middle">
            {points[last].value}
          </text>
          <text className="callout-label" x={bubbleX} y={callout.y - 18} textAnchor="middle">
            latest {periodName}
          </text>
        </g>
      </svg>
      <p className="chart-key">
        <span className="key-bar" /> {unit} each {periodName}
        <span className="key-line" /> {window}-{periodName} average
      </p>
    </div>
  );
}

/**
 * One patient's estimated RTW probability across their saved assessments,
 * oldest on the left, with the 50% line that separates "likely" from
 * "unlikely". Each point is labelled with its value.
 */
export function TrendChart({ points }) {
  const W = 1000, H = 230, L = 44, R = 12, T = 26, B = 30, PAD = 36;
  const pw = W - L - R - 2 * PAD, ph = H - T - B;
  const n = points.length;
  const x = (i) => L + PAD + (n === 1 ? pw / 2 : (i / (n - 1)) * pw);
  const y = (v) => T + (1 - v) * ph;
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.value)}`).join(" ");
  const labelEvery = Math.max(1, Math.ceil(n / 8));
  return (
    <div className="trend-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img"
           aria-label={`Estimated RTW probability over ${n} assessments, from ${pct(points[0].value)} to ${pct(points[n - 1].value)}`}>
        <g className="grid">
          {[0, 0.25, 0.5, 0.75, 1].map((v) => (
            <g key={v}>
              <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className={v === 0.5 ? "midline" : ""} />
              <text x={L - 8} y={y(v) + 4} textAnchor="end">{pct(v)}</text>
            </g>
          ))}
        </g>
        <path className="trend-path" d={path} />
        {points.map((p, i) => (
          <g key={i} className={`trend-point ${p.value >= 0.5 ? "likely" : "unlikely"}`}>
            <title>{`${p.title}: ${pct(p.value)}`}</title>
            <circle cx={x(i)} cy={y(p.value)} r="5" />
            <text className="point-value" x={x(i)} y={p.value > 0.9 ? y(p.value) + 22 : y(p.value) - 11} textAnchor="middle">{pct(p.value)}</text>
            {(n - 1 - i) % labelEvery === 0 && (
              <text className="axis-label" x={x(i)} y={H - 8} textAnchor="middle">{p.label}</text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

/**
 * Reliability curve: for test patients grouped by their estimate, the mean
 * estimate (across) against the share that actually returned to work (up).
 * A well-calibrated model sits on the dashed diagonal.
 */
export function CalibrationChart({ curve }) {
  const S = 300, L = 46, B = 40, T = 12, R = 12;
  const pw = S - L - R, ph = S - T - B;
  const x = (v) => L + v * pw;
  const y = (v) => T + (1 - v) * ph;
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const path = curve.map((b, i) => `${i ? "L" : "M"}${x(b.mean_predicted)},${y(b.observed_rate)}`).join(" ");
  return (
    <div className="calibration-chart">
      <svg viewBox={`0 0 ${S} ${S}`} role="img" aria-label="Calibration curve: estimated probability against the observed share that returned to work">
        <g className="grid">
          {ticks.map((v) => (
            <g key={v}>
              <line x1={x(0)} x2={x(1)} y1={y(v)} y2={y(v)} />
              <line x1={x(v)} x2={x(v)} y1={y(0)} y2={y(1)} />
              <text x={L - 7} y={y(v) + 4} textAnchor="end">{pct(v)}</text>
              <text x={x(v)} y={S - B + 16} textAnchor="middle">{pct(v)}</text>
            </g>
          ))}
        </g>
        <line className="diagonal" x1={x(0)} y1={y(0)} x2={x(1)} y2={y(1)} />
        <path className="calibration-path" d={path} />
        {curve.map((b, i) => (
          <circle key={i} className="calibration-point" cx={x(b.mean_predicted)} cy={y(b.observed_rate)} r="4">
            <title>{`Estimated ${pct(b.mean_predicted)}, actually returned ${pct(b.observed_rate)}`}</title>
          </circle>
        ))}
        <text className="axis-title" x={L + pw / 2} y={S - 4} textAnchor="middle">estimated RTW probability</text>
        <text className="axis-title" transform={`translate(11 ${T + ph / 2}) rotate(-90)`} textAnchor="middle">actually returned to work</text>
      </svg>
    </div>
  );
}
