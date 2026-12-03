"""
SCI-RTW Predictor: how high can accuracy go on this dataset? (experiment)

experiment_extra_features.py tested seven unused NSCISC variables one at a
time and found less than one point of real gain. This script asks the wider
question: if the model were given every usable Form I variable at once, how
accurate could it become? The answer is an upper bound for any model built on
the NSCISC public data, whatever the features chosen.

Left out: identifiers and dates (they reveal the injury era, see
data_pipeline.py), and the blocks collected only from 2016 (literacy,
resilience, PHQ-9, anxiety, depression, family income, alcohol and substance
use, SCIM and related items), which would leak the outcome for the reason given
in experiment_extra_features.py. Everything else, 566 variables, is passed to
XGBoost as raw codes; XGBoost handles missing values itself.

Three runs per layer, 5-fold cross-validation on the training split only (the
test split is not touched):

  14 deployed fields         the inputs the app asks for (raw codes)
  + all extra fields         the 566 variables added
  + era-shuffled control     the same 566 variables shuffled together among
                             patients injured in the same 5-year period:
                             era information kept, patient information gone

The difference between the second and third run is the part of the gain that
describes the patient rather than the era. The first two runs are repeated on
patients injured up to 2010, whose 10-year outcome was observable whatever it
was.

Note: the raw-code baseline scores above the deployed model (67.2% in
cross-validation), because raw "unknown" codes also hint at the era; the
deployed pipeline removes that on purpose (docs/test_report.md, 3.3). The
runs are only compared with each other.

Run:  python src/experiment_ceiling.py   (a few minutes)
Writes docs/ceiling_results.json; changes nothing else.
"""

import json
import warnings

import numpy as np
import pandas as pd
from sklearn.model_selection import cross_val_score
from xgboost import XGBClassifier

import data_pipeline as dp
import experiment_splits as es
import train_models as tm

warnings.filterwarnings("ignore")

OUTPUT_PATH = tm.PROJECT_ROOT / "docs" / "ceiling_results.json"
LAST_FULL_FOLLOWUP_YEAR = 2010
DEPLOYED_SOURCE_COLUMNS = ["AASAImDs", "AASATotD", "AAsscInj", "AEducLvl", "AInjAge", "AMarStIj", "ANCatDis",
                           "ANurLvlD", "APrLvlSt", "ASex", "ATrmEtio", "AVertInj", "AVeteran", "AWrkRltd"]
COLLECTED_FROM_2016 = ("ALit", "ARs", "ABPHQ", "AAnxiety", "ADepress", "AFmIncLv", "AAlc", "ASA", "ASF",
                       "APregnan", "ALivBrth", "ADiabete", "AHypTen", "AHypLip", "AArthr", "ASpkEngl")
IDS_AND_DATES = {"UniID", "AInjDt", "ANSysAdD", "AAdmDt", "ARbAdmDt", "ADisDt", "ASFDate", "ARbAdDtM",
                 "ANSysAdM"}


def load_form1():
    f1 = pd.read_csv(str(dp.find_data_dir() / "f1_public_2021.csv"), low_memory=False).set_index("UniID")
    extra = [c for c in f1.columns if c not in IDS_AND_DATES and c not in DEPLOYED_SOURCE_COLUMNS
             and not c.startswith(COLLECTED_FROM_2016)]
    return f1.apply(pd.to_numeric, errors="coerce"), extra


def era_shuffle(frame, era, seed=0):
    rng = np.random.default_rng(seed)
    out = frame.copy()
    for e in np.unique(era):
        idx = np.where(era == e)[0]
        out.iloc[idx] = frame.iloc[rng.permutation(idx)].to_numpy()
    return out


def run_layer(layer, f1, extra_cols):
    _, y, _, _ = es.load_split(layer)
    ids = pd.read_csv(str(tm.PROCESSED_DIR / f"layer{layer}_train.csv"), usecols=["UniID"])["UniID"].to_numpy()
    rows = f1.reindex(ids)
    era = (rows["AInjDt"] // 5 * 5).fillna(0).to_numpy()
    early = (rows["AInjDt"] <= LAST_FULL_FOLLOWUP_YEAR).to_numpy()
    base = rows[DEPLOYED_SOURCE_COLUMNS].reset_index(drop=True)
    extra = rows[extra_cols].reset_index(drop=True)
    full = pd.concat([base, extra], axis=1)
    control = pd.concat([base, era_shuffle(extra, era)], axis=1)
    model = XGBClassifier(n_estimators=400, max_depth=4, learning_rate=0.05, subsample=0.8,
                          colsample_bytree=0.5, n_jobs=-1, random_state=tm.RANDOM_STATE)

    def cv(X, mask=None):
        Xm, ym = (X, y) if mask is None else (X[mask], y[mask])
        return es.mean_std(cross_val_score(model, Xm, ym, cv=tm.cv_splitter(), scoring="accuracy"))

    result = {
        "n_train": int(len(y)), "majority_class_share": round(float(np.bincount(y).max() / len(y)), 4),
        "deployed_fields": cv(base), "all_extra_fields": cv(full), "era_shuffled_control": cv(control),
        "injured_to_2010": {"n": int(early.sum()), "deployed_fields": cv(base, early),
                            "all_extra_fields": cv(full, early)},
    }
    print(f"\nLayer {layer}: {len(y):,} training patients (majority class {result['majority_class_share']:.1%})")
    for key in ("deployed_fields", "all_extra_fields", "era_shuffled_control"):
        print(f"  {key:24} {es.show(result[key])}")
    print(f"  injured up to {LAST_FULL_FOLLOWUP_YEAR} ({early.sum():,} patients):")
    for key in ("deployed_fields", "all_extra_fields"):
        print(f"    {key:22} {es.show(result['injured_to_2010'][key])}")
    return result


if __name__ == "__main__":
    f1, extra_cols = load_form1()
    print(f"{len(extra_cols)} extra Form I variables")
    results = {"n_extra_variables": len(extra_cols), "model": "XGBoost, raw codes, 5-fold CV on training split"}
    results.update({f"layer{layer}": run_layer(layer, f1, extra_cols) for layer in (1, 2)})
    OUTPUT_PATH.write_text(json.dumps(results, indent=2))
    print(f"\nSaved {OUTPUT_PATH}")
