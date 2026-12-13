// 3 data-entry steps, matching exactly what the trained model uses (see
// docs/test_report.md: the proposal's Vocational and Psychosocial sections
// were dropped -- Psychosocial because its one usable field, PHQ-9, turned
// out to act as an injury-era proxy rather than a clinical signal, and
// Vocational because no NSCISC variables back it).
// The flow starts by choosing whose assessment this is (proposal Fig. 3.5:
// "create or select patient profile" comes before data entry), so every
// prediction is saved against a patient profile.
export const STEPS = [
  { key: "patient", label: "Patient", fields: [] },
  {
    key: "demographics",
    label: "Demographics",
    fields: [
      { name: "sex", label: "Biological sex", type: "select", required: true },
      { name: "age_at_injury", label: "Age at injury", type: "number", required: true, min: 15, max: 80,
        hint: "15–80. Few patients in the data were over 75, so any age above 75 is treated as 75." },
      { name: "education_level", label: "Highest education level", type: "select", required: true },
      { name: "marital_status", label: "Marital status", type: "select", required: true },
      // veteran_status (U.S. military) is a model input but is not asked:
      // it does not apply outside the U.S. and has no measurable effect on
      // the prediction, so the API fills in its usual value, "No".
      { name: "pre_injury_employment_status", label: "Pre-injury employment status", type: "select", required: true },
    ],
  },
  {
    key: "injury",
    label: "Injury Profile",
    fields: [
      { name: "injury_cause", label: "Cause of injury", type: "select", required: true },
      { name: "vertebral_injury_level", label: "Vertebral fracture/dislocation", type: "select" },
      { name: "associated_injury", label: "Associated injury", type: "select" },
      { name: "work_related_injury", label: "Work-related injury", type: "select" },
      { name: "neuro_level_discharge", label: "Neurologic level (at discharge)", type: "select", required: true },
      { name: "aisgrade_discharge", label: "AIS grade (at discharge)", type: "select", required: true },
      { name: "injury_completeness_discharge", label: "Injury completeness category", type: "select", required: true },
    ],
  },
  {
    key: "functional",
    label: "Functional Status",
    fields: [
      {
        name: "asia_motor_total_discharge", label: "ASIA motor total score (at discharge)",
        type: "number", min: 0, max: 100,
        hint: "0–100. Leave blank if not assessed: 50, the typical recorded score, is used instead.",
      },
    ],
  },
];

// Every field the clinician enters, in form order.
export const FORM_FIELDS = STEPS.flatMap((st) => st.fields);
