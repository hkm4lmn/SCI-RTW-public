import React, { useEffect, useState } from "react";
import { api } from "../api.js";
import { FORM_FIELDS } from "../constants/formFields.js";
import { getLabel } from "../constants/labelMaps.js";

const pct = (v) => `${Math.round(v * 100)}%`;
const asText = (v) => (v === null || v === undefined ? "" : String(v));

/**
 * "What if?" on a result: the clinician changes one or more of the entered
 * details and sees how the estimate moves. Runs the stateless /predict, so
 * nothing is saved and the patient's record is unchanged.
 */
export default function WhatIf({ input, result }) {
  const [options, setOptions] = useState(null);
  const [form, setForm] = useState(() => Object.fromEntries(FORM_FIELDS.map((f) => [f.name, asText(input[f.name])])));
  const [answer, setAnswer] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => { api.categoryOptions().then(setOptions).catch((e) => setError(e.message)); }, []);

  const changed = FORM_FIELDS.filter((f) => form[f.name] !== asText(input[f.name]));
  const invalid = FORM_FIELDS.some((f) => f.type === "number" && form[f.name] !== ""
    && (Number.isNaN(Number(form[f.name])) || Number(form[f.name]) < f.min || Number(form[f.name]) > f.max))
    || FORM_FIELDS.some((f) => f.required && form[f.name] === "");

  async function recalculate() {
    setBusy(true);
    setError(null);
    try {
      const payload = { ...input };
      FORM_FIELDS.forEach((f) => {
        const v = form[f.name];
        payload[f.name] = v === "" ? null : f.type === "number" ? Number(v) : v;
      });
      const res = await api.predict(payload);
      setAnswer({ result: res, changed: changed.map((f) => f.label) });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setForm(Object.fromEntries(FORM_FIELDS.map((f) => [f.name, asText(input[f.name])])));
    setAnswer(null);
    setError(null);
  }

  const delta = answer ? Math.round(answer.result.rtw_probability * 100) - Math.round(result.rtw_probability * 100) : 0;

  return (
    <div className="panel no-print what-if">
      <h3>What if?</h3>
      <p className="sub">
        Change any of the details below to see how the estimate would move. This only explores
        the model: nothing is saved and this assessment stays as it is.
      </p>
      {!options ? (
        <p className="loading-note">{error ? `Couldn't load the form options: ${error}` : "Loading…"}</p>
      ) : (
        <>
          <div className="what-if-grid">
            {FORM_FIELDS.map((f) => (
              <div className={`field ${form[f.name] !== asText(input[f.name]) ? "changed" : ""}`} key={f.name}>
                <label htmlFor={`whatif_${f.name}`}>{f.label}</label>
                {f.type === "select" ? (
                  <select id={`whatif_${f.name}`} value={form[f.name]}
                          onChange={(e) => setForm({ ...form, [f.name]: e.target.value })}>
                    {!f.required && <option value="">Not assessed</option>}
                    {options[f.name].map((v) => <option key={v} value={v}>{getLabel(f.name, v)}</option>)}
                  </select>
                ) : (
                  <input id={`whatif_${f.name}`} type="number" min={f.min} max={f.max} value={form[f.name]}
                         placeholder={f.required ? "" : "Not assessed"}
                         onChange={(e) => setForm({ ...form, [f.name]: e.target.value })} />
                )}
              </div>
            ))}
          </div>
          <div className="what-if-actions">
            <button className="btn primary" disabled={busy || invalid || changed.length === 0} onClick={recalculate}>
              {busy ? "Recalculating…" : "Recalculate"}
            </button>
            <button className="btn ghost" disabled={changed.length === 0 && !answer} onClick={reset}>Reset</button>
            <span className="hint">
              {changed.length === 0 ? "No changes yet." : `${changed.length} detail${changed.length === 1 ? "" : "s"} changed.`}
            </span>
          </div>
          {error && <div className="error-banner" style={{ marginTop: 14 }}>{error}</div>}
          {answer && (
            <div className="what-if-answer" aria-live="polite">
              <div className="compare">
                <div>
                  <span className="label">This assessment</span>
                  <strong>{pct(result.rtw_probability)}</strong>
                  <span className={`pill ${result.rtw_status === "RTW" ? "rtw" : "non-rtw"}`}>{result.rtw_status}</span>
                </div>
                <span className="arrow" aria-hidden="true">→</span>
                <div>
                  <span className="label">With the changes</span>
                  <strong>{pct(answer.result.rtw_probability)}</strong>
                  <span className={`pill ${answer.result.rtw_status === "RTW" ? "rtw" : "non-rtw"}`}>{answer.result.rtw_status}</span>
                </div>
                <span className={`trend ${delta > 0 ? "up" : delta < 0 ? "down" : ""}`}>
                  {delta > 0 ? "+" : ""}{delta} points
                </span>
              </div>
              <p className="sub" style={{ margin: "10px 0 0" }}>
                Changed: {answer.changed.join(", ")}.
                {answer.result.rtw_timing && ` Most likely timing: ${answer.result.rtw_timing}.`}
                {" "}This shows what the model has learned from past patients, not the effect a treatment would have.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
