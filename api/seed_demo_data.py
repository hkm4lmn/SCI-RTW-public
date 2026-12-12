"""
SCI-RTW Predictor: fill the database with demonstration data.

Creates demo user accounts, 100 patient profiles and their saved
predictions in api/sci_rtw.db so the screens look like a clinic in use.
Patient profiles and predictions go through the real API, so every
prediction is genuine model output.

    python api/seed_demo_data.py

- Every patient is invented: names, record numbers and clinical inputs are
  generated here from a fixed random seed, so each run (and the hosted demo)
  produces the same records. No NSCISC row is used. The clinical inputs are
  kept consistent with each other: complete injuries match their AIS grade,
  cervical levels are tetraplegia, motor scores fit the level and grade, and
  the cause, job and education fit the patient's age.
- The hosted container runs this at every start when SCI_RTW_DEMO_DATA=1
  (see Dockerfile and render.yaml): the free plan's database is wiped on
  restart, so the demo accounts and records come back each time.
- Only adds records; anything already in the database is left as it is.
  Refuses to run a second time (it checks for the demo patient IDs), so it
  cannot create duplicates. To reseed from scratch: stop the API, delete
  api/sci_rtw.db, and run this again.
- Stop the API before running (or restart it afterwards) - not required,
  but it avoids two programs writing to the file at the same moment.
"""

import os
import random
import re
import sqlite3
import sys
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

API_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, API_DIR)

import auth  # noqa: E402
import db  # noqa: E402
from main import app  # noqa: E402

DEMO_PASSWORD = "demo12345"
N_PATIENTS = 100
SEED = 2026

USERS = [  # username, full name, role, active
    ("dr.aisyah", "Dr. Aisyah Rahman", "doctor", True),
    ("dr.kumar", "Dr. Kumar Selvam", "doctor", True),
    ("dr.wong", "Dr. Wong Li Ting", "doctor", True),
    ("therapist.lim", "Lim Wei Jie", "therapist", True),
    ("therapist.hidayah", "Nurul Hidayah Osman", "therapist", True),
    ("patient.farid", "Farid Hakimi", "patient", True),
    ("patient.mei", "Tan Mei Ling", "patient", True),
    ("dr.pending", "Dr. Nurul Izzah", "doctor", False),  # shows the approval queue
]
CLINICIANS = ("dr.aisyah", "therapist.lim", "dr.kumar", "therapist.hidayah", "dr.wong")
# The first two patients are linked to the demo patient accounts.
LINKED = [("Farid Hakimi", "1.0", "patient.farid"), ("Tan Mei Ling", "2.0", "patient.mei")]
# After those, every LINK_EVERY-th patient also has their own account.
LINK_EVERY = 4

# ----------------------------------------------------------------------------
# Invented names, in the mix of a Malaysian rehabilitation unit
# ----------------------------------------------------------------------------
MALAY_M = ["Muhammad Faiz", "Ahmad Syafiq", "Mohd Hafiz", "Amirul Hakim", "Azlan", "Khairul Anuar",
           "Mohd Rizal", "Zulkifli", "Haziq", "Shahrul Nizam", "Fadzli", "Ikhwan", "Aiman", "Saiful Bahri",
           "Hairi", "Nazrul", "Firdaus", "Kamarul Ariffin", "Hakimi", "Asyraf", "Danial", "Rosli",
           "Izzat", "Azri", "Syahmi"]
MALAY_F = ["Nur Aisyah", "Siti Nurhaliza", "Nurul Ain", "Farah Hanim", "Aina Sofea", "Noraini",
           "Siti Khadijah", "Atiqah", "Zarina", "Hidayah", "Syazwani", "Rohana", "Nadia", "Liyana"]
MALAY_FATHER = ["Abdullah", "Ismail", "Hassan", "Ibrahim", "Osman", "Yusof", "Rahman", "Ahmad", "Salleh",
                "Hamzah", "Rashid", "Jaafar", "Mansor", "Kassim", "Aziz", "Razak", "Mokhtar", "Sulaiman",
                "Zakaria", "Harun", "Bakar", "Daud", "Hussin", "Latif"]
CHINESE_SURNAME = ["Tan", "Lim", "Lee", "Wong", "Ng", "Chong", "Teh", "Ong", "Goh", "Chan", "Yap", "Low",
                   "Khoo", "Lau", "Chin", "Foo", "Ho", "Leong"]
CHINESE_M = ["Wei Ming", "Jun Hao", "Kah Keong", "Chee Wai", "Zhi Hao", "Boon Hock", "Kok Leong",
             "Yong Sheng", "Jia Wei", "Eng Soon", "Choon Kiat", "Wai Kit"]
CHINESE_F = ["Mei Ling", "Hui Min", "Xin Yi", "Siew Lan", "Pei Shan", "Li Ying", "Jia Hui", "Wen Qi",
             "Kai Xin", "Shu Fen"]
INDIAN_M = ["Rajesh", "Suresh", "Ganesh", "Arun", "Vikneswaran", "Karthik", "Prakash", "Sivakumar",
            "Murugan", "Thinesh", "Darren Raj", "Kavin"]
INDIAN_F = ["Priya", "Kavitha", "Lakshmi", "Shalini", "Thanuja", "Revathi", "Divya", "Malar"]
INDIAN_FATHER = ["Subramaniam", "Krishnan", "Muniandy", "Rajendran", "Ramasamy", "Selvaraj", "Nadarajah",
                 "Pillai", "Arumugam", "Govindasamy", "Chandran", "Perumal"]


def make_name(rng, sex, used, used_parts=set()):
    """An invented name that fits the patient's sex; never repeats, and
    reuses a given name or surname only when there is no other choice."""
    for attempt in range(400):
        roll = rng.random()
        male = sex == "1.0"
        if roll < 0.56:
            given = rng.choice(MALAY_M if male else MALAY_F)
            name = f"{given} {'bin' if male else 'binti'} {rng.choice(MALAY_FATHER)}"
        elif roll < 0.84:
            name = f"{rng.choice(CHINESE_SURNAME)} {rng.choice(CHINESE_M if male else CHINESE_F)}"
        else:
            given = rng.choice(INDIAN_M if male else INDIAN_F)
            name = f"{given} {'a/l' if male else 'a/p'} {rng.choice(INDIAN_FATHER)}"
        part = name.split(" bin")[0].split(" a/")[0] if " bin" in name or " a/" in name else name.split()[0]
        if name not in used and (part not in used_parts or attempt > 200):
            used.add(name)
            used_parts.add(part)
            return name
    raise RuntimeError("ran out of demo names")


# ----------------------------------------------------------------------------
# Invented, clinically consistent profiles
# ----------------------------------------------------------------------------
def pick(rng, weighted):
    values, weights = zip(*weighted)
    return rng.choices(values, weights=weights)[0]


def motor_score(rng, level, ais):
    """ASIA motor total (0-100) that fits the neurologic level and AIS grade:
    50 points for the arms (C5-T1) and 50 for the legs (L2-S1)."""
    region, seg = level[0], int(level[1:])
    if region == "C":
        arms = {1: 0, 2: 0, 3: 1, 4: 3, 5: 10, 6: 18, 7: 26, 8: 36}[seg] + rng.randint(-2, 4)
        legs = 0
    else:
        arms = 50
        legs = {"T": 0, "L": {1: 2, 2: 6, 3: 14, 4: 22, 5: 30}.get(seg, 0), "S": 42}[region]
        legs += rng.randint(0, 3)
    if ais == "B":
        legs += rng.randint(0, 2)
    elif ais == "C":
        arms += rng.randint(4, 14) if region == "C" else 0
        legs += rng.randint(6, 22)
    elif ais == "D":
        if region == "C":
            arms = rng.randint(36, 48)
        legs = max(legs, rng.randint(30, 47))
    return float(max(0, min(100, min(arms, 50) + min(legs, 50))))


def make_profile(rng, sex=None):
    sex = sex or pick(rng, [("1.0", 78), ("2.0", 22)])
    age = int(round(min(70, max(17, rng.gauss(40, 14)))))

    if age >= 55:
        cause = pick(rng, [("30.0", 45), ("1.0", 20), ("2.0", 10), ("40.0", 8), ("50.0", 10), ("31.0", 7)])
    elif age < 25:
        cause = pick(rng, [("2.0", 38), ("1.0", 22), ("20.0", 9), ("30.0", 10), ("74.0", 6), ("25.0", 5),
                           ("12.0", 4), ("8.0", 3), ("40.0", 3)])
    else:
        cause = pick(rng, [("2.0", 27), ("1.0", 24), ("30.0", 22), ("31.0", 8), ("40.0", 5), ("20.0", 3),
                           ("12.0", 3), ("50.0", 4), ("8.0", 2), ("10.0", 2)])

    if age < 23:
        employment = pick(rng, [("6.0", 50), ("1.0", 35), ("7.0", 15)])
    elif age >= 60:
        employment = pick(rng, [("5.0", 45), ("1.0", 45), ("2.0", 10 if sex == "2.0" else 0)])
    else:
        employment = pick(rng, [("1.0", 52), ("7.0", 30), ("2.0", 12 if sex == "2.0" else 1), ("5.0", 5),
                                 ("3.0", 2)])

    if employment == "6.0":
        education = pick(rng, [("3.0", 70), ("2.0", 20), ("4.0", 10)])
    else:
        education = pick(rng, [("1.0", 9), ("2.0", 26), ("3.0", 50), ("4.0", 4), ("5.0", 8), ("6.0", 2),
                               ("7.0", 1)])

    if age < 25:
        marital = pick(rng, [("1.0", 88), ("2.0", 7), ("7.0", 5)])
    else:
        marital = pick(rng, [("2.0", 58), ("1.0", 22), ("3.0", 8), ("7.0", 5), ("4.0", 3),
                             ("5.0", 4 if age > 50 else 1)])

    work_related = "1.0" if employment == "1.0" and cause in ("30.0", "31.0") and rng.random() < 0.45 \
        else "1.0" if employment == "1.0" and cause in ("1.0", "2.0") and rng.random() < 0.08 else "0.0"

    region = "C" if cause == "20.0" else pick(rng, [("C", 50), ("T", 33), ("L", 15), ("S", 2)])
    seg = {"C": rng.choice([3, 4, 4, 5, 5, 5, 6, 6, 7, 8]), "T": rng.choice([1, 4, 6, 8, 10, 11, 12, 12]),
           "L": rng.choice([1, 1, 2, 2, 3, 4, 5]), "S": rng.choice([1, 2])}[region]
    level = f"{region}{seg:02d}"
    ais = pick(rng, [("A", 34), ("B", 11), ("C", 17), ("D", 38)]) if region != "S" else "D"

    motor = motor_score(rng, level, ais)
    if region == "C":
        completeness = "5.0" if ais == "A" else "6.0" if ais == "D" and motor >= 90 else "4.0"
    else:
        completeness = "2.0" if ais == "A" else "3.0" if ais == "D" and motor >= 94 else "1.0"

    return {
        "sex": sex, "age_at_injury": float(age), "education_level": education, "marital_status": marital,
        "veteran_status": "0.0", "pre_injury_employment_status": employment, "injury_cause": cause,
        "vertebral_injury_level": "0.0" if cause == "50.0" or rng.random() < 0.15 else "1.0",
        "associated_injury": "1.0" if cause in ("1.0", "2.0", "30.0", "40.0") and rng.random() < 0.10
        else "0.0",
        "work_related_injury": work_related, "neuro_level_discharge": level, "aisgrade_discharge": ais,
        "injury_completeness_discharge": completeness, "asia_motor_total_discharge": motor,
    }


def build_patients(n=N_PATIENTS, seed=SEED):
    """n (name, profile, linked_username) tuples, the same on every run."""
    rng = random.Random(seed)
    used = {name for name, _, _ in LINKED}
    patients = []
    for i in range(n):
        if i < len(LINKED):
            name, sex, account = LINKED[i]
            patients.append((name, make_profile(rng, sex), account))
        else:
            profile = make_profile(rng)
            patients.append((make_name(rng, profile["sex"], used), profile, None))
    return patients


def account_name(name, taken):
    """A patient.<given name> username, made unique if needed."""
    if " bin" in name or " a/" in name:
        given = name.split(" bin")[0].split(" a/")[0].split()[0]
        family = name.split()[-1]
    else:  # Chinese name order: surname first
        given, family = "".join(name.split()[1:]), name.split()[0]
    base = "patient." + re.sub(r"[^a-z]", "", given.lower())
    for candidate in (base, f"{base}.{re.sub(r'[^a-z]', '', family.lower())}"):
        if candidate not in taken:
            return candidate
    n = 2
    while f"{base}{n}" in taken:
        n += 1
    return f"{base}{n}"


def link_more_accounts(patients, every=LINK_EVERY):
    """Give every `every`-th patient their own patient account, as a unit
    would once patients start using the system. Names and profiles stay the
    same; only the linked account is added."""
    taken = {u for u, _, _, _ in USERS}
    out = []
    for i, (name, profile, account) in enumerate(patients):
        if account is None and i % every == every - 1:
            account = account_name(name, taken)
            taken.add(account)
        out.append((name, profile, account))
    return out


PATIENTS = link_more_accounts(build_patients())
# Patient accounts beyond the two named demo ones above.
PATIENT_ACCOUNTS = [(account, name, "patient", True) for name, _, account in PATIENTS
                    if account and account not in {u for u, _, _, _ in USERS}]
PATIENT_NAMES = [name for name, _, _ in PATIENTS]
SYNTHETIC_PROFILES = [profile for _, profile, _ in PATIENTS]


def clinical_inputs(n):
    """n /predict payloads (the invented profiles above)."""
    return [dict(p) for p in SYNTHETIC_PROFILES[:n]]


# ----------------------------------------------------------------------------
# Free text
# ----------------------------------------------------------------------------
REFERRALS = ["Referred from the orthopaedic ward after spinal fixation.",
             "Transferred from neurosurgery for inpatient rehabilitation.",
             "Referred by the trauma team after stabilisation.",
             "Outpatient follow-up; discharged from the rehabilitation ward last month.",
             "Referred from the district hospital for specialist rehabilitation.",
             "Admitted to the spinal rehabilitation ward from the emergency department."]
SOCIAL = {"1.0": ["Employer has been informed and is keeping the post open.",
                  "Worried about returning to the same role; job involves heavy lifting.",
                  "Office-based job; employer open to flexible hours.",
                  "Self-employed; income stopped after the injury."],
          "6.0": ["University student; wants to resume studies next semester.",
                  "Was in the final year of college at the time of injury."],
          "7.0": ["Was looking for work before the injury.", "Between jobs at the time of injury."],
          "2.0": ["Main carer for two young children."],
          "5.0": ["Retired; lives with spouse."],
          "3.0": ["Was in on-the-job training as a technician."]}
NOTES_RTW = [
    "Good candidate for early vocational rehabilitation referral. Review at 3 months.",
    "Discussed result with patient and family. Employer contacted about workplace adjustments.",
    "Refer to occupational therapy for a work-readiness assessment.",
    "Patient keen to return to work. Started driving assessment and hand-function training.",
    "Plan graded return: half days for the first month once discharged.",
    "Liaise with SOCSO case manager about the return-to-work programme.",
]
NOTES_NON_RTW = [
    "Lower likelihood on current profile. Focus on functional goals first; reassess after rehabilitation block.",
    "Explained that this is an estimate, not a decision. Referred to social work for financial support options.",
    "Priority is wheelchair skills and independence at home. Revisit work goals at review.",
    "Family meeting held. Discussed home modifications and carer training.",
    "Referred to medical social worker for welfare and disability card application.",
]
NOTES_REVIEW = [
    "Reassessment after rehabilitation block: motor score improved.",
    "Review at clinic: steady gains in lower-limb strength.",
    "Follow-up assessment; patient now transferring independently.",
]


def login(client, username, password):
    r = client.post("/auth/login", json={"username": username, "password": password})
    if r.status_code != 200:
        sys.exit(f"Could not sign in as '{username}': {r.json().get('detail')}")
    return {"Authorization": f"Bearer {r.json()['token']}"}


def must(response, expected):
    if response.status_code != expected:
        sys.exit(f"Seeding failed ({response.status_code}): {response.text}")
    return response.json()


def set_dates(dated):
    """Records are all created just now; give each the date it would have had
    in real use. `dated` maps prediction id to a datetime. The patient's own
    created/updated dates follow its first and last assessment."""
    conn = db.connect()
    try:
        for prediction_id, when in dated.items():
            ts = when.isoformat(timespec="seconds")
            conn.execute("UPDATE predictions SET created_at = ? WHERE id = ?", (ts, prediction_id))
            conn.execute("UPDATE assessments SET created_at = ? WHERE id = "
                         "(SELECT assessment_id FROM predictions WHERE id = ?)", (ts, prediction_id))
        ids = ",".join(f"(SELECT assessment_id FROM predictions WHERE id = {i})" for i in dated)
        conn.execute(
            "UPDATE patients SET "
            "created_at = (SELECT MIN(created_at) FROM assessments WHERE patient_id = patients.id), "
            "updated_at = (SELECT MAX(created_at) FROM assessments WHERE patient_id = patients.id) "
            f"WHERE id IN (SELECT patient_id FROM assessments WHERE id IN ({ids}))")
        conn.commit()
    finally:
        conn.close()


def main():
    conn = sqlite3.connect(db.db_path())
    codes = [f"MRN-{24101 + i}" for i in range(len(PATIENTS))]
    clash = conn.execute(f"SELECT COUNT(*) FROM patients WHERE patient_code IN ({','.join('?' * len(codes))})",
                         codes).fetchone()[0]
    conn.close()

    # Accounts are written straight to the database, so seeding works whatever
    # the administrator's password is and before it has been changed.
    conn = db.connect()
    taken = {row["username"].lower() for row in conn.execute("SELECT username FROM users")}
    added = 0
    for username, full_name, role, active in USERS + PATIENT_ACCOUNTS:
        if username not in taken:
            auth.insert_user(conn, auth.RegisterInput(username=username, full_name=full_name, role=role,
                                                      password=DEMO_PASSWORD), db.ROLES, active)
            added += 1
    conn.commit()

    if clash:
        # The demo patients are already there (the hosted container runs this
        # at every start). Only link accounts that are missing, never relink
        # a profile someone has changed. Exit code 0: this is not an error.
        linked = 0
        for i, (name, _, account) in enumerate(PATIENTS):
            if account:
                cur = conn.execute(
                    "UPDATE patients SET user_id = (SELECT id FROM users WHERE username = ?) "
                    "WHERE patient_code = ? AND full_name = ? AND user_id IS NULL",
                    (account, codes[i], name))
                linked += cur.rowcount
        conn.commit()
        conn.close()
        print(f"{db.db_path()} already contains the demo patients ({codes[0]} to {codes[-1]}); "
              f"added {added} account(s) and linked {linked} profile(s), nothing else changed. "
              "Delete the file first if you want to reseed.")
        return
    conn.close()

    client = TestClient(app)
    clinicians = [login(client, u, DEMO_PASSWORD) for u in CLINICIANS]
    rng = random.Random(SEED + 1)
    now = datetime.now(timezone.utc).replace(microsecond=0)
    dated = {}
    saved = 0

    # Oldest first, so record numbers rise with the date seen.
    for i, (name, payload, account) in enumerate(PATIENTS):
        who = clinicians[i % len(clinicians)]
        social = SOCIAL.get(payload["pre_injury_employment_status"], [""])
        notes = " ".join(s for s in (rng.choice(REFERRALS), rng.choice(social) if rng.random() < 0.6 else "") if s)
        patient = must(client.post("/patients", headers=who, json={
            "patient_code": codes[i], "full_name": name, "notes": notes, "linked_username": account}), 201)

        # First assessment spread over the last ~9 months, at clinic hours.
        first = now - timedelta(days=270 * (1 - i / len(PATIENTS)) + rng.uniform(4, 9))
        first = first.replace(hour=rng.randint(8, 16), minute=rng.choice([0, 10, 15, 20, 30, 40, 45, 50]))
        assessments = [(payload, first)]
        later = first + timedelta(days=rng.randint(42, 90))
        if rng.random() < 0.3 and later < now - timedelta(days=1):
            # Reassessment after a rehabilitation block: motor score improved.
            better = dict(payload, asia_motor_total_discharge=min(100.0, payload["asia_motor_total_discharge"]
                                                                  + rng.randint(4, 14)))
            if payload["aisgrade_discharge"] == "C" and better["asia_motor_total_discharge"] >= 70 \
                    and rng.random() < 0.5:
                better["aisgrade_discharge"] = "D"
            assessments.append((better, later.replace(hour=rng.randint(8, 16))))

        for j, (body, when) in enumerate(assessments):
            result = must(client.post(f"/patients/{patient['id']}/predictions", headers=who, json=body), 201)
            saved += 1
            dated[result["prediction_id"]] = when
            if j == 1:
                note = rng.choice(NOTES_REVIEW)
            elif rng.random() < 0.65:
                note = rng.choice(NOTES_RTW if result["rtw_status"] == "RTW" else NOTES_NON_RTW)
            else:
                continue
            must(client.patch(f"/predictions/{result['prediction_id']}/notes", headers=who,
                              json={"clinician_notes": note}), 200)

    set_dates(dated)

    conn = sqlite3.connect(db.db_path())
    counts = {t: conn.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
              for t in ("users", "patients", "assessments", "predictions", "prediction_reports")}
    rtw = conn.execute(f"SELECT COUNT(*) FROM predictions WHERE rtw_status = 'RTW' AND id IN "
                       f"({','.join(str(i) for i in dated)})").fetchone()[0]
    conn.close()

    print(f"Seeded {db.db_path()}")
    for table, n in counts.items():
        print(f"  {table:20} {n}")
    print(f"  (table totals include anything already in the database; "
          f"{rtw} of the {saved} demo predictions are RTW)")
    print(f"\nDemo accounts (password for all: {DEMO_PASSWORD}):")
    for username, full_name, role, active in USERS:
        print(f"  {username:18} {role:10} {full_name}{'' if active else '   <- inactive, awaiting approval'}")
    print(f"  ...and {len(PATIENT_ACCOUNTS)} more patient accounts linked to their own profiles, e.g. "
          + ", ".join(a for a, _, _, _ in PATIENT_ACCOUNTS[:3]))
    print(f"  {auth.DEFAULT_ADMIN_USERNAME:18} {'admin':10} (password unchanged)")


if __name__ == "__main__":
    main()
