import React, { useCallback, useEffect, useState } from "react";
import { api } from "./api.js";
import Login from "./components/Login.jsx";
import ChangePassword from "./components/ChangePassword.jsx";
import Dashboard from "./components/Dashboard.jsx";
import Patients from "./components/Patients.jsx";
import PredictionForm from "./components/PredictionForm.jsx";
import ModelInsights from "./components/ModelInsights.jsx";
import PatientHistory from "./components/PatientHistory.jsx";
import UserAccounts from "./components/UserAccounts.jsx";
import Icon from "./components/icons.jsx";
import logo from "./assets/logo.png";
import Profile from "./components/Profile.jsx";
import UserMenu from "./components/UserMenu.jsx";

// What each role can reach, per the proposal's use case diagram (Fig. 3.4).
const CLINICIAN_NAV = [
  { key: "dashboard", label: "Dashboard" },
  { key: "patients", label: "Patients" },
  { key: "predict", label: "New Prediction" },
  { key: "insights", label: "Model Insights" },
  { key: "history", label: "Patient History" },
];
const NAV_BY_ROLE = {
  doctor: CLINICIAN_NAV,
  therapist: CLINICIAN_NAV,
  patient: [{ key: "history", label: "My Results" }],
  admin: [
    { key: "users", label: "User Accounts" },
    { key: "insights", label: "Model Insights" },
  ],
};

export default function App() {
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [page, setPage] = useState(null);
  const [apiStatus, setApiStatus] = useState("checking"); // checking | ok | down
  const [history, setHistory] = useState([]);
  const [historyError, setHistoryError] = useState(null);
  const [predictPatientId, setPredictPatientId] = useState(null);
  const [historyPatientId, setHistoryPatientId] = useState(null);

  const signedIn = useCallback((u) => {
    setUser(u);
    setPage(NAV_BY_ROLE[u.role][0].key);
  }, []);

  const signedOut = useCallback(() => {
    setUser(null);
    setPage(null);
    setHistory([]);
  }, []);

  // Restore the session after a page reload.
  useEffect(() => {
    api.setSessionExpiredHandler(signedOut);
    if (!api.hasToken()) {
      setAuthChecked(true);
      return;
    }
    // `stale` stops a superseded run (React StrictMode mounts effects twice
    // in development) from resetting the page after the user has navigated.
    let stale = false;
    api.me()
      .then((u) => { if (!stale) signedIn(u); })
      .catch(() => {})
      .finally(() => { if (!stale) setAuthChecked(true); });
    return () => { stale = true; };
  }, [signedIn, signedOut]);

  useEffect(() => {
    api.health().then(() => setApiStatus("ok")).catch(() => setApiStatus("down"));
  }, [page, user]);

  const refreshHistory = useCallback(() => {
    return api.listPredictions()
      .then((rows) => { setHistory(rows); setHistoryError(null); })
      .catch((e) => setHistoryError(e.message));
  }, []);

  const role = user?.role;
  useEffect(() => {
    if (role && role !== "admin") refreshHistory();
  }, [role, refreshHistory]);

  function logout() {
    api.logout().catch(() => {}).finally(signedOut);
  }

  function navigate(key) {
    setPredictPatientId(null);
    setHistoryPatientId(null);
    setPage(key);
  }

  const apiDownBanner = apiStatus === "down" && (
    <div className="error-banner">
      Can't reach the prediction API at the configured URL. Make sure the
      backend is running (<code>uvicorn main:app --reload --port 8000</code>
      {" "}from the <code>api/</code> folder).
    </div>
  );

  if (!authChecked) return <p className="loading-note" style={{ padding: 40 }}>Loading…</p>;

  if (!user) {
    return (
      <div className="auth-shell">
        <div className="auth-card">
          {apiDownBanner}
          <Login onSignedIn={signedIn} />
        </div>
      </div>
    );
  }

  // An account still on the built-in default password can do nothing else
  // until it is changed (the API enforces the same rule).
  if (user.must_change_password) {
    return (
      <div className="auth-shell">
        <div className="auth-card">
          <ChangePassword user={user} onChanged={() => api.me().then(signedIn)} onCancel={logout} />
        </div>
      </div>
    );
  }

  const navItems = NAV_BY_ROLE[user.role];
  const pageLabel = page === "profile" ? "My profile" : navItems.find((n) => n.key === page)?.label;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand" title="Spinal Cord Injury Return-to-Work Prediction System">
          <img className="mark" src={logo} alt="" aria-hidden="true" />
          <div className="brand-text">
            <strong>SCI-RTW Predict</strong>
            <span>Return-to-work prediction</span>
          </div>
        </div>
        <nav className="app-nav" aria-label="Main">
          {navItems.map((item) => (
            <button
              key={item.key}
              className={page === item.key ? "active" : ""}
              aria-current={page === item.key ? "page" : undefined}
              onClick={() => navigate(item.key)}
            >
              <Icon name={item.key} size={16} />
              {item.label}
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          <UserMenu
            user={user}
            active={page === "profile"}
            onProfile={() => navigate("profile")}
            onLogout={logout}
          />
        </div>
      </aside>

      <div className="content">
        <div className="content-bar">
          <p className="crumbs">
            <span>Spinal Cord Injury Return-to-Work Prediction System</span>
            <Icon name="arrow" size={13} />
            <strong>{pageLabel}</strong>
          </p>
          <div className={`api-status ${apiStatus}`} title={
            apiStatus === "ok" ? "Model API connected" : apiStatus === "down" ? "API unreachable" : "Checking API…"}>
            <span className="status-dot" />
            <span className="api-text">
              {apiStatus === "checking" && "Checking API…"}
              {apiStatus === "ok" && "API connected"}
              {apiStatus === "down" && "API unreachable"}
            </span>
          </div>
        </div>

      <main className="main">
        {apiDownBanner}
        {historyError && !["users", "insights", "profile"].includes(page) && (
          <div className="error-banner">Couldn't load prediction history: {historyError}</div>
        )}
        {page === "dashboard" && (
          <Dashboard
            history={history}
            user={user}
            onNavigate={navigate}
            onViewHistory={(id) => { setHistoryPatientId(id); setPage("history"); }}
            onChanged={refreshHistory}
          />
        )}
        {page === "patients" && (
          <Patients
            onPredict={(id) => { setPredictPatientId(id); setPage("predict"); }}
            onViewHistory={(id) => { setHistoryPatientId(id); setPage("history"); }}
            onChanged={refreshHistory}
          />
        )}
        {page === "predict" && (
          <PredictionForm key={predictPatientId ?? "new"} initialPatientId={predictPatientId} onSaved={refreshHistory} />
        )}
        {page === "insights" && <ModelInsights />}
        {page === "history" && (
          <PatientHistory
            key={historyPatientId ?? "all"}
            history={history}
            role={user.role}
            initialPatientId={historyPatientId}
            onChanged={refreshHistory}
          />
        )}
        {page === "users" && <UserAccounts currentUser={user} />}
        {page === "profile" && <Profile user={user} onUpdated={setUser} />}
      </main>
      </div>
    </div>
  );
}
