import React from "react";
import { MDBIcon } from "mdb-react-ui-kit";

export default function PortalSidebar({
  variant = "user",
  subtitle,
  items,
  activeKey,
  onSelect,
  isOpen = true,
}) {
  const asideClass =
    variant === "admin"
      ? `admin-sidebar ${isOpen ? "is-open" : "is-collapsed"}`
      : "user-sidebar";

  return (
    <aside className={asideClass}>
      <div className="sidebar-brand">
        {isOpen ? (
          <div className="sidebar-brand-stack">
            <img
              className="sidebar-brand-logo"
              src={`${process.env.PUBLIC_URL}/lloyds-metals-logo.svg`}
              alt="Lloyds Metals & Energy"
            />
            <div className="sidebar-brand-divider" aria-hidden="true" />
            <div className="sidebar-brand-title">MY COMPLAIN</div>
            <div className="sidebar-brand-copy">{subtitle}</div>
          </div>
        ) : (
          <div className="sidebar-logo-compact" aria-label="Lloyds Metals">
            LM
          </div>
        )}
      </div>

      <nav className="sidebar-nav">
        {items.map(([key, label, icon]) => (
          <button
            key={key}
            type="button"
            className={`sidebar-link ${activeKey === key ? "active" : ""}`}
            onClick={() => onSelect(key)}
            title={!isOpen ? label : undefined}
          >
            <MDBIcon fas icon={icon} className="sidebar-link-icon" />
            {isOpen ? <span>{label}</span> : null}
          </button>
        ))}
      </nav>
    </aside>
  );
}
