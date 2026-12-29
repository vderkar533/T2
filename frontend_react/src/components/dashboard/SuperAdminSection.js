import React, { useState } from "react";
import { MDBIcon } from "mdb-react-ui-kit";
import AdminAccessTab from "./superadmin/AdminAccessTab";
import AreasConfigTab from "./superadmin/AreasConfigTab";
import EscalationMatrixTab from "./superadmin/EscalationMatrixTab";
import ImageSettingsTab from "./superadmin/ImageSettingsTab";

const GOV_TABS = [
  { id: "admins", label: "Admins & Access", icon: "user-shield" },
  { id: "areas", label: "Facility Areas", icon: "sitemap" },
  { id: "escalations", label: "Escalation Matrix", icon: "layer-group" },
  { id: "images", label: "Image Settings", icon: "image" },
];

export default function SuperAdminSection({
  currentUserId,
  adminUsers,
  areas,
  onReload,
  setError,
  setMessage,
}) {
  const [activeTab, setActiveTab] = useState("admins");

  return (
    <section className="surface-card gov-card">
      <div className="gov-header">
        <div>
          <p className="section-label">Super Admin Governance</p>
          <h3>System access, facility areas &amp; escalation matrix</h3>
          <p className="gov-subtitle">
            Create administrators, assign multiple areas, manage facility sites, and configure escalation alerts.
          </p>
        </div>

        <div className="gov-tabs" role="tablist" aria-label="Super admin governance tabs">
          {GOV_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={`gov-tab ${activeTab === tab.id ? "active" : ""}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <MDBIcon fas icon={tab.icon} />
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {activeTab === "admins" ? (
        <AdminAccessTab
          currentUserId={currentUserId}
          adminUsers={adminUsers}
          areas={areas}
          onReload={onReload}
          setError={setError}
          setMessage={setMessage}
        />
      ) : null}

      {activeTab === "areas" ? (
        <AreasConfigTab
          areas={areas}
          onReload={onReload}
          setError={setError}
          setMessage={setMessage}
        />
      ) : null}

      {activeTab === "escalations" ? (
        <EscalationMatrixTab
          areas={areas}
          setError={setError}
          setMessage={setMessage}
        />
      ) : null}

      {activeTab === "images" ? (
        <ImageSettingsTab
          setError={setError}
          setMessage={setMessage}
        />
      ) : null}
    </section>
  );
}
