import React, { useEffect, useState } from "react";
import { MDBIcon } from "mdb-react-ui-kit";
import { formatDate, titleCase } from "../../utils/formatters";
import TicketAttachmentsView from "./TicketAttachmentsView";

export default function TicketDetailPanel({
  ticket,
  events,
  eventsLoading,
  onClose,
  footerAction = null,
}) {
  const [panelTab, setPanelTab] = useState("details");

  useEffect(() => {
    setPanelTab("details");
  }, [ticket?.id]);

  const displayStatus =
    ticket.pendingServiceStatus === "Not Resolved" && ticket.status === "Open"
      ? "Not Resolved"
      : ticket.status;
  const statusSlug = String(displayStatus || "").toLowerCase().replace(/\s+/g, "-");

  return (
    <aside className="admin-secondary-column">
      <section className="tdp-panel">
        {/* Pinned Header */}
        <div className="tdp-head">
          <div>
            <p className="tdp-eyebrow">Ticket details</p>
            <h3 className="tdp-title">{ticket.ticketNumber || `Ticket #${ticket.id}`}</h3>
          </div>
          <div className="tdp-head-actions">
            <span className={`tkt-status tone-${statusSlug}`}>
              <span className="tkt-status-dot" aria-hidden="true" />
              {displayStatus}
            </span>
            <button
              type="button"
              className="ticket-panel-close"
              onClick={onClose}
              aria-label="Close ticket details"
            >
              <MDBIcon fas icon="xmark" />
            </button>
          </div>
        </div>

        {/* Compact Segmented Tabs */}
        <div className="tdp-tabs" role="tablist" aria-label="Ticket panel sections">
          <button
            type="button"
            role="tab"
            aria-selected={panelTab === "details"}
            className={`tdp-tab ${panelTab === "details" ? "active" : ""}`}
            onClick={() => setPanelTab("details")}
          >
            <MDBIcon fas icon="sliders" />
            <span>Details</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={panelTab === "history"}
            className={`tdp-tab ${panelTab === "history" ? "active" : ""}`}
            onClick={() => setPanelTab("history")}
          >
            <MDBIcon fas icon="clock-rotate-left" />
            <span>History</span>
            <span className="tdp-tab-count">{eventsLoading ? "…" : events.length}</span>
          </button>
        </div>

        {/* Scrollable Content Viewport */}
        <div className="tdp-body">
          {panelTab === "details" ? (
            <div className="tdp-details-stack">
              {/* Compact 2-col Metadata Grid */}
              <div className="tdp-meta-grid">
                <div className="tdp-meta-cell">
                  <span>Requested by</span>
                  <strong>{ticket.requestedBy || "-"}</strong>
                </div>
                <div className="tdp-meta-cell">
                  <span>Assigned to</span>
                  <strong>
                    {ticket.assignedPerson
                      ? ticket.assignedPerson.fullName
                      : ["Open", "Hold"].includes(ticket.status)
                        ? "In queue"
                        : "Unassigned"}
                  </strong>
                </div>
                <div className="tdp-meta-cell">
                  <span>Site area</span>
                  <strong>{ticket.siteArea || "-"}</strong>
                </div>
                <div className="tdp-meta-cell">
                  <span>Location</span>
                  <strong>{ticket.locationName || "-"}</strong>
                </div>
                <div className="tdp-meta-cell">
                  <span>Service</span>
                  <strong>
                    {ticket.serviceType} / {ticket.serviceName}
                  </strong>
                </div>
                <div className="tdp-meta-cell">
                  <span>Escalation</span>
                  <strong>
                    Level {ticket.escalationLevel || 0} · Reopen {ticket.reopenCount || 0}
                  </strong>
                </div>
                <div className="tdp-meta-cell">
                  <span>Created</span>
                  <strong>{formatDate(ticket.createdAt)}</strong>
                </div>
                <div className="tdp-meta-cell">
                  <span>Updated</span>
                  <strong>{formatDate(ticket.updatedAt || ticket.createdAt)}</strong>
                </div>
              </div>

              {/* Compact Remarks */}
              {ticket.remarks || ticket.adminRemark ? (
                <div className="tdp-remarks-grid">
                  {ticket.remarks ? (
                    <div className="tkt-note-item">
                      <span className="tkt-note-k">User remarks</span>
                      <p className="tkt-note-v">{ticket.remarks}</p>
                    </div>
                  ) : null}
                  {ticket.adminRemark ? (
                    <div className="tkt-note-item accent">
                      <span className="tkt-note-k">Latest remark</span>
                      <p className="tkt-note-v">{ticket.adminRemark}</p>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Attached Images (User & Service Person) */}
              <TicketAttachmentsView attachments={ticket.attachments} />

              {footerAction ? <div className="tdp-section">{footerAction}</div> : null}
            </div>
          ) : (
            <div className="tdp-history-scroll">
              {eventsLoading ? (
                <div className="tdp-empty">Loading timeline...</div>
              ) : events.length ? (
                <div className="tdp-timeline">
                  {events
                    .slice()
                    .reverse()
                    .map((event) => {
                      const actionText = String(event.action || "").toLowerCase();
                      const isEscalated = actionText.includes("escalat");
                      const isStatus = actionText.includes("status") || actionText.includes("reopen");
                      return (
                        <div key={event.id} className="tdp-tl-item">
                          <span
                            className={`tdp-tl-dot ${
                              isEscalated ? "red" : isStatus ? "dark" : ""
                            }`}
                          />
                          <div className="tdp-tl-content">
                            <div className="tdp-tl-top">
                              <strong>{titleCase(event.action)}</strong>
                              <span className="tdp-tl-time">{formatDate(event.createdAt)}</span>
                            </div>
                            <span className="tdp-tl-actor">{titleCase(event.actorRole)}</span>
                            <p className="tdp-tl-note">
                              {event.note || `${event.fromStatus || "-"} → ${event.toStatus || "-"}`}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                </div>
              ) : (
                <div className="tdp-empty">No event history yet.</div>
              )}
            </div>
          )}
        </div>
      </section>
    </aside>
  );
}
