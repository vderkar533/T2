import React from "react";
import { MDBIcon } from "mdb-react-ui-kit";

function getInitials(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function TopbarAccountBar({
  userName,
  userRoleLabel,
  onLogout,
}) {
  return (
    <div className="topbar-account-cluster">
      <div className="topbar-user-pill" title={`${userName} (${userRoleLabel})`}>
        <span className="topbar-user-avatar" aria-hidden="true">
          {getInitials(userName)}
        </span>
        <span className="topbar-user-meta">
          <strong>{userName}</strong>
          <small>{userRoleLabel}</small>
        </span>
      </div>

      <button
        className="topbar-action-btn danger"
        type="button"
        onClick={onLogout}
        title="Logout"
      >
        <MDBIcon fas icon="right-from-bracket" />
        <span>Logout</span>
      </button>
    </div>
  );
}
