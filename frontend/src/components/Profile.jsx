import React, { useRef, useState } from "react";
import { api } from "../api.js";
import Icon from "./icons.jsx";

const ROLE_LABELS = { doctor: "Doctor", therapist: "Therapist", patient: "Patient", admin: "Administrator" };
const AVATAR_SIZE = 256;

export function initials(name) {
  return (name || "?").split(/\s+/).filter((w) => /^[A-Za-z]/.test(w) && !["bin", "binti"].includes(w))
    .slice(0, 2).map((w) => w[0].toUpperCase()).join("");
}

/** The user's photo, or their initials when there is none. */
export function Avatar({ user, size = "md" }) {
  return user.avatar
    ? <img className={`avatar ${size}`} src={user.avatar} alt="" />
    : <span className={`avatar ${size}`} aria-hidden="true">{initials(user.full_name)}</span>;
}

// Crop the chosen picture to a centred square and shrink it to 256 px JPEG,
// so what is uploaded is small (well under the API's 200 KB limit).
function squarePhoto(file) {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpeg|webp|gif|bmp)$/.test(file.type)) {
      reject(new Error("Choose a PNG, JPEG or WebP picture."));
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.naturalWidth, img.naturalHeight);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = AVATAR_SIZE;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
      ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side,
                    0, 0, AVATAR_SIZE, AVATAR_SIZE);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.86));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That file could not be opened as a picture.")); };
    img.src = url;
  });
}

function Notice({ state }) {
  if (!state) return null;
  return <p className={`form-notice ${state.ok ? "ok" : "bad"}`} role="status">{state.text}</p>;
}

export default function Profile({ user, onUpdated }) {
  const fileInput = useRef(null);
  const [details, setDetails] = useState({ full_name: user.full_name, email: user.email || "", phone: user.phone || "" });
  const [detailsState, setDetailsState] = useState(null);
  const [photoState, setPhotoState] = useState(null);
  const [busy, setBusy] = useState(null);
  const [pw, setPw] = useState({ current: "", next: "", repeat: "" });
  const [pwState, setPwState] = useState(null);

  const changed = details.full_name.trim() !== user.full_name
    || details.email.trim() !== (user.email || "") || details.phone.trim() !== (user.phone || "");

  async function saveDetails(e) {
    e.preventDefault();
    setBusy("details");
    setDetailsState(null);
    try {
      const updated = await api.updateProfile({
        full_name: details.full_name.trim(), email: details.email.trim(), phone: details.phone.trim(),
      });
      onUpdated(updated);
      setDetails({ full_name: updated.full_name, email: updated.email, phone: updated.phone });
      setDetailsState({ ok: true, text: "Details saved." });
    } catch (err) {
      setDetailsState({ ok: false, text: err.message });
    } finally {
      setBusy(null);
    }
  }

  async function choosePhoto(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy("photo");
    setPhotoState(null);
    try {
      onUpdated(await api.setAvatar(await squarePhoto(file)));
      setPhotoState({ ok: true, text: "Photo updated." });
    } catch (err) {
      setPhotoState({ ok: false, text: err.message });
    } finally {
      setBusy(null);
    }
  }

  async function removePhoto() {
    setBusy("photo");
    setPhotoState(null);
    try {
      onUpdated(await api.removeAvatar());
      setPhotoState({ ok: true, text: "Photo removed." });
    } catch (err) {
      setPhotoState({ ok: false, text: err.message });
    } finally {
      setBusy(null);
    }
  }

  async function savePassword(e) {
    e.preventDefault();
    if (pw.next !== pw.repeat) {
      setPwState({ ok: false, text: "The two new passwords do not match." });
      return;
    }
    setBusy("password");
    setPwState(null);
    try {
      await api.changePassword(pw.current, pw.next);
      setPw({ current: "", next: "", repeat: "" });
      setPwState({ ok: true, text: "Password changed. Any other device signed in to this account has been signed out." });
    } catch (err) {
      setPwState({ ok: false, text: err.message });
    } finally {
      setBusy(null);
    }
  }

  const since = new Date(user.created_at).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="profile-page">
      <div className="page-header">
        <h2>My profile</h2>
        <p>Your name, contact details, photo and password.</p>
      </div>

      <section className="panel profile-card">
        <Avatar user={user} size="xl" />
        <div className="profile-id">
          <h3>{user.full_name}</h3>
          <p>{ROLE_LABELS[user.role]}</p>
          <dl>
            <div><dt>Username</dt><dd className="mono">{user.username}</dd></div>
            <div><dt>Member since</dt><dd className="mono">{since}</dd></div>
          </dl>
        </div>
        <div className="profile-photo-actions">
          <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={choosePhoto}
                 aria-label="Choose a profile photo" />
          <button className="btn primary" disabled={busy === "photo"} onClick={() => fileInput.current.click()}>
            <Icon name="camera" size={16} />{user.avatar ? "Change photo" : "Upload photo"}
          </button>
          {user.avatar && (
            <button className="btn ghost" disabled={busy === "photo"} onClick={removePhoto}>Remove photo</button>
          )}
          <span className="hint">Square crop from the centre. PNG, JPEG or WebP.</span>
          <Notice state={photoState} />
        </div>
      </section>

      <div className="panel-grid">
        <section className="panel">
          <h3>Personal details</h3>
          <p className="sub">Your name is shown in the sidebar and on the records you create.</p>
          <form onSubmit={saveDetails} className="stack-form">
            <div className="field">
              <label htmlFor="profile_name">Full name</label>
              <input id="profile_name" value={details.full_name} required maxLength={120} autoComplete="name"
                     onChange={(e) => setDetails({ ...details, full_name: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="profile_email">Email <span className="hint">(optional)</span></label>
              <input id="profile_email" type="email" value={details.email} maxLength={120} autoComplete="email"
                     onChange={(e) => setDetails({ ...details, email: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="profile_phone">Phone <span className="hint">(optional)</span></label>
              <input id="profile_phone" type="tel" value={details.phone} maxLength={30} autoComplete="tel"
                     placeholder="+60 12-345 6789"
                     onChange={(e) => setDetails({ ...details, phone: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="profile_username">Username</label>
              <input id="profile_username" value={user.username} disabled />
              <span className="hint">Your sign-in name. Ask the administrator if it needs to change.</span>
            </div>
            <Notice state={detailsState} />
            <div className="form-row-end">
              <button type="submit" className="btn primary" disabled={!changed || busy === "details"}>
                {busy === "details" ? "Saving…" : "Save details"}
              </button>
            </div>
          </form>
        </section>

        <section className="panel">
          <h3>Password</h3>
          <p className="sub">At least 8 characters. Changing it signs out your other devices.</p>
          <form onSubmit={savePassword} className="stack-form">
            <div className="field">
              <label htmlFor="pw_current">Current password</label>
              <input id="pw_current" type="password" value={pw.current} required autoComplete="current-password"
                     onChange={(e) => setPw({ ...pw, current: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="pw_new">New password</label>
              <input id="pw_new" type="password" value={pw.next} required minLength={8} autoComplete="new-password"
                     onChange={(e) => setPw({ ...pw, next: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="pw_repeat">New password again</label>
              <input id="pw_repeat" type="password" value={pw.repeat} required minLength={8} autoComplete="new-password"
                     onChange={(e) => setPw({ ...pw, repeat: e.target.value })} />
            </div>
            <Notice state={pwState} />
            <div className="form-row-end">
              <button type="submit" className="btn primary" disabled={busy === "password"}>
                {busy === "password" ? "Changing…" : "Change password"}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
