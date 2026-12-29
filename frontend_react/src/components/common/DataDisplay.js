import React from "react";
import { MDBIcon } from "mdb-react-ui-kit";

export function StatCard({ label, value, icon, accent = false, variant = "portal" }) {
  if (variant === "admin") {
    return (
      <article className={`stat-card ${accent ? "accent" : ""}`}>
        <div>
          <p>{label}</p>
          <strong>{value}</strong>
        </div>
        <MDBIcon fas icon={icon} />
      </article>
    );
  }

  return (
    <div className={`stat-card ${accent ? "accent" : ""}`}>
      <div>
        <div className="stat-card-label">{label}</div>
        <div className="stat-card-value">{value}</div>
      </div>
      <div className="stat-card-icon">
        <MDBIcon fas icon={icon} />
      </div>
    </div>
  );
}

export function DetailRow({ label, value }) {
  return (
    <div className="detail-row">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export function StatusPill({ label, value, tone, compact = false }) {
  return (
    <div className={`status-pill ${tone}`}>
      {compact ? <span>{label}</span> : <div>{label}</div>}
      <strong>{value}</strong>
    </div>
  );
}

export function MetricRow({ label, value, total }) {
  const safeTotal = total || 1;
  const percent = Math.round((value / safeTotal) * 100);
  return (
    <div className="metric-row">
      <div className="metric-row-top">
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
      <div className="metric-bar-track">
        <div className="metric-bar-fill" style={{ width: `${Math.max(8, percent)}%` }} />
      </div>
    </div>
  );
}

export function ProfileField({ label, value }) {
  return (
    <div className="user-profile-field">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
