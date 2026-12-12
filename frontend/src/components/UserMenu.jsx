import React, { useEffect, useRef, useState } from "react";
import Icon from "./icons.jsx";
import { Avatar } from "./Profile.jsx";

const ROLE_LABELS = { doctor: "Doctor", therapist: "Therapist", patient: "Patient", admin: "Administrator" };

/**
 * The signed-in user at the foot of the sidebar. Clicking opens a small menu: My profile
 * and Log out. Closes on a click outside, Escape, or a choice.
 */
export default function UserMenu({ user, active, onProfile, onLogout }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const first = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    first.current?.focus();
    const close = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const keys = (e) => {
      if (e.key === "Escape") { setOpen(false); box.current?.querySelector(".user-menu-button")?.focus(); }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const items = [...box.current.querySelectorAll("[role=menuitem]")];
        const i = items.indexOf(document.activeElement);
        items[(i + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length]?.focus();
        e.preventDefault();
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", keys);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", keys); };
  }, [open]);

  const choose = (fn) => () => { setOpen(false); fn(); };

  return (
    <div className="user-menu" ref={box}>
      <button className={`user-menu-button ${active ? "active" : ""}`} aria-haspopup="menu" aria-expanded={open}
              onClick={() => setOpen(!open)}>
        <Avatar user={user} />
        <span className="who">
          <strong>{user.full_name}</strong>
          <span>{ROLE_LABELS[user.role]}</span>
        </span>
        <Icon name="chevron" size={15} />
      </button>
      {open && (
        <div className="user-menu-list" role="menu" aria-label="Account">
          <div className="user-menu-head">
            <Avatar user={user} size="lg" />
            <div>
              <strong>{user.full_name}</strong>
              <span className="mono">{user.username}</span>
            </div>
          </div>
          <button ref={first} role="menuitem" onClick={choose(onProfile)}><Icon name="user" size={17} />My profile</button>
          <hr />
          <button role="menuitem" className="logout" onClick={choose(onLogout)}><Icon name="logout" size={17} />Log out</button>
        </div>
      )}
    </div>
  );
}
