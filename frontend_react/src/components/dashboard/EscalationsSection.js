import React, { useState } from "react";
import { MDBIcon } from "mdb-react-ui-kit";
import TicketListPanel from "../tickets/TicketListPanel";
import EscalationMatrixTab from "./superadmin/EscalationMatrixTab";

export default function EscalationsSection({
  tickets,
  escalatedTickets,
  searchedTickets,
  selectedTicketId,
  onSelectTicket,
  areas = [],
  isSuperAdmin = false,
  setError,
  setMessage,
}) {
  const [activeTab, setActiveTab] = useState("tickets");

  const reopenedCount = tickets.filter((item) => Number(item.reopenCount) > 0).length;
  const activeEscalations = tickets.filter((item) => Number(item.escalationLevel) > 0).length;
  const unassignedEscalations = escalatedTickets.filter((item) => !item.assignedPerson).length;

  return (
    <section className="surface-card esc-shell">
      <div className="esc-top-bar">
        <div>
          <p className="section-label">Escalations Center</p>
          <h3>Escalated tickets &amp; SLA matrix</h3>
        </div>

        <div className="gov-tabs" role="tablist" aria-label="Escalations view tabs">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "tickets"}
            className={`gov-tab ${activeTab === "tickets" ? "active" : ""}`}
            onClick={() => setActiveTab("tickets")}
          >
            <MDBIcon fas icon="triangle-exclamation" />
            <span>Escalated Tickets</span>
            <span className="tdp-tab-count">{escalatedTickets.length}</span>
          </button>
          {areas.length ? (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "matrix"}
              className={`gov-tab ${activeTab === "matrix" ? "active" : ""}`}
              onClick={() => setActiveTab("matrix")}
            >
              <MDBIcon fas icon="layer-group" />
              <span>Escalation Matrix</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Compact 3-stat horizontal strip */}
      <div className="esc-kpi-strip">
        <div className="esc-kpi-tile amber">
          <span className="esc-kpi-icon"><MDBIcon fas icon="rotate-left" /></span>
          <div>
            <span>Reopened tickets</span>
            <strong>{reopenedCount}</strong>
          </div>
        </div>
        <div className="esc-kpi-tile crimson">
          <span className="esc-kpi-icon"><MDBIcon fas icon="bolt" /></span>
          <div>
            <span>Active escalations</span>
            <strong>{activeEscalations}</strong>
          </div>
        </div>
        <div className="esc-kpi-tile indigo">
          <span className="esc-kpi-icon"><MDBIcon fas icon="user-clock" /></span>
          <div>
            <span>Unassigned escalations</span>
            <strong>{unassignedEscalations}</strong>
          </div>
        </div>
      </div>

      {activeTab === "tickets" ? (
        <div className="esc-embedded-list">
          <TicketListPanel
            title="Escalated tickets queue"
            tickets={searchedTickets}
            limit={20}
            selectedTicketId={selectedTicketId}
            onToggle={onSelectTicket}
          />
        </div>
      ) : (
        <EscalationMatrixTab
          areas={areas}
          isSuperAdmin={isSuperAdmin}
          setError={setError}
          setMessage={setMessage}
        />
      )}
    </section>
  );
}
