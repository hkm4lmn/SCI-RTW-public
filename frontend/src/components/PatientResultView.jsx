import React from "react";

// Everyday names for the model's inputs, for patients reading their own result.
const PLAIN_FACTORS = {
  sex: "Your sex",
  age_at_injury: "Your age when you were injured",
  education_level: "Your education",
  marital_status: "Your marital status",
  veteran_status: "Military service",
  pre_injury_employment_status: "Your work before the injury",
  injury_cause: "How the injury happened",
  vertebral_injury_level: "Whether bones in the spine were broken or moved",
  associated_injury: "Other injuries at the same time",
  work_related_injury: "Whether the injury happened at work",
  neuro_level_discharge: "Where on the spine the injury is",
  aisgrade_discharge: "How much feeling and movement is kept below the injury",
  injury_completeness_discharge: "How much of the body the injury affects",
  asia_motor_total_discharge: "Muscle strength when you left hospital",
};

const PLAIN_TIMING = {
  "Year 1": "within the first year after the injury",
  "Year 5": "between one and five years after the injury",
  "By Year 10": "between five and ten years after the injury",
};

const PLAIN_CONFIDENCE = {
  High: "The estimate is well away from 50%, so the model is fairly clear about it.",
  Moderate: "The estimate leans one way, but not strongly.",
  Low: "The estimate is close to 50%, so it could go either way.",
};

const longDate = (d) => new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

/**
 * A patient's own result in everyday words: "about 77 in 100", what helps and
 * what makes it harder, and what the estimate does and does not mean. The
 * detailed clinical report stays one click away.
 */
export default function PatientResultView({ record, onBack, onShowDetail, children }) {
  const result = record.result;
  const inHundred = Math.round(result.rtw_probability * 100);
  const likely = result.rtw_status === "RTW";
  const factors = result.patient_factors || [];
  const helps = factors.filter((f) => f.effect === "increases").map((f) => PLAIN_FACTORS[f.field] || f.field);
  const harder = factors.filter((f) => f.effect !== "increases").map((f) => PLAIN_FACTORS[f.field] || f.field);

  return (
    <div className="patient-view">
      <div className="page-header with-action">
        <div>
          <h2>Your return-to-work estimate</h2>
          <p>
            From your assessment on {longDate(record.timestamp)}
            {record.entered_by ? `, recorded by ${record.entered_by}` : ""}.
          </p>
        </div>
        <div className="header-actions no-print">
          <button className="btn ghost" onClick={onShowDetail}>See the detailed report</button>
          <button className="btn ghost" onClick={() => window.print()}>Print</button>
        </div>
      </div>

      <div className="panel plain-hero">
        <div className="icon-array" role="img" aria-label={`${inHundred} out of 100 people shown as returning to work`}>
          {Array.from({ length: 100 }, (_, i) => (
            <span key={i} className={i < inHundred ? "on" : ""} />
          ))}
        </div>
        <div className="plain-hero-text">
          <p className="big">About {inHundred} in 100</p>
          <p>
            Out of 100 people with injuries and backgrounds like yours, about {inHundred} were
            working again at one of their check-ups in the ten years after their injury.
          </p>
          <p className={`plain-outcome ${likely ? "likely" : "unlikely"}`}>
            {likely ? "You are in the group more likely to return to work." : "You are in the group less likely to return to work."}
          </p>
          {likely && result.rtw_timing && PLAIN_TIMING[result.rtw_timing] && (
            <p>If you return to work, it is most likely to be {PLAIN_TIMING[result.rtw_timing]}.</p>
          )}
        </div>
      </div>

      {(helps.length > 0 || harder.length > 0) && (
        <div className="panel">
          <h3>What the estimate was based on</h3>
          <p className="sub">The details from your assessment that moved the estimate the most.</p>
          <div className="plain-columns">
            <div>
              <h4 className="likely">Helped your outlook</h4>
              {helps.length ? <ul>{helps.map((h) => <li key={h}>{h}</li>)}</ul> : <p className="sub">None of the main details.</p>}
            </div>
            <div>
              <h4 className="unlikely">Made it harder</h4>
              {harder.length ? <ul>{harder.map((h) => <li key={h}>{h}</li>)}</ul> : <p className="sub">None of the main details.</p>}
            </div>
          </div>
        </div>
      )}

      <div className="panel">
        <h3>What this means for you</h3>
        {result.confidence && <p>{PLAIN_CONFIDENCE[result.confidence.level]}</p>}
        <ul className="plain-list">
          <li>This is an estimate from patterns in past patients' records. It is not a promise and not a diagnosis.</li>
          <li>Many things the estimate cannot see also matter, such as support at home, your workplace and your own goals.</li>
          <li>Your doctor or therapist can explain the result and plan the next steps with you.</li>
        </ul>
      </div>

      {children}

      <button className="btn primary no-print" onClick={onBack}>Back to my results</button>
    </div>
  );
}
