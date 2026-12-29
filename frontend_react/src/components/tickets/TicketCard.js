import React, { useState } from "react";
import { MDBIcon } from "mdb-react-ui-kit";
import { formatDate } from "../../utils/formatters";
import TicketAttachmentsView from "./TicketAttachmentsView";

export default function TicketCard({
  ticket,
  metaItems,
  notes,
  headerAction,
  expanded: controlledExpanded,
  onToggle,
  children,
}) {
  const [internalExpanded, setInternalExpanded] = useState(false);
  const isControlled = typeof controlledExpanded === "boolean";
  const isExpanded = isControlled ? controlledExpanded : internalExpanded;

  function handleToggle() {
    if (typeof onToggle === "function") {
      onToggle(ticket);
    } else if (!isControlled) {
      setInternalExpanded((prev) => !prev);
    }
  }

  const displayStatus =
    ticket.pendingServiceStatus === "Not Resolved" && ticket.status === "Open"
      ? "Not Resolved"
      : ticket.status;
  const statusSlug = String(displayStatus || "").toLowerCase().replace(/\s+/g, "-");
  const items = metaItems || [
    { label: "Service", value: ticket.serviceName || "-" },
    { label: "Location", value: ticket.locationName || "-" },
    { label: "Updated", value: formatDate(ticket.updatedAt) },
  ];
  const visibleNotes = (notes || []).filter((n) => n.show);

  return (
    <article className={`tkt-row tone-${statusSlug} ${isExpanded ? "is-open" : ""}`}>
      <button
        type="button"
        className="tkt-row-head"
        onClick={handleToggle}
        aria-expanded={isExpanded}
      >
        <div className="tkt-row-main">
          <span className="tkt-id">{ticket.ticketNumber || "Pending"}</span>
          <span className="tkt-area-chip">{ticket.siteArea || "General"}</span>
          <span className="tkt-title">{ticket.serviceType}</span>
          <span className="tkt-sep" aria-hidden="true">·</span>
          <span className="tkt-sub">
            {ticket.serviceName || "-"}
            {ticket.locationName ? ` · ${ticket.locationName}` : ""}
          </span>
        </div>

        <div className="tkt-row-end">
          {Array.isArray(ticket.attachments) && ticket.attachments.length > 0 ? (
            <span
              className="att-row-indicator"
              title={`${ticket.attachments.length} image(s) attached`}
            >
              <MDBIcon fas icon="paperclip" />
              <span>{ticket.attachments.length}</span>
            </span>
          ) : null}
          <span className="tkt-date">{formatDate(ticket.updatedAt)}</span>
          <span className={`tkt-status tone-${statusSlug}`}>
            <span className="tkt-status-dot" aria-hidden="true" />
            {displayStatus}
          </span>
          <MDBIcon fas icon="chevron-down" className="tkt-chevron" />
        </div>
      </button>

      {isExpanded ? (
        <div className="tkt-body">
          <div className="tkt-body-grid">
            <div className="tkt-notes-col">
              {visibleNotes.length ? (
                visibleNotes.map((note) => (
                  <div key={note.label} className={`tkt-note-item ${note.accent ? "accent" : ""}`}>
                    <span className="tkt-note-k">{note.label}</span>
                    <p className="tkt-note-v">{note.text}</p>
                  </div>
                ))
              ) : (
                <p className="tkt-empty-note">No remarks recorded for this ticket yet.</p>
              )}
            </div>

            <div className="tkt-meta-col">
              <dl className="tkt-meta-list">
                {items.map((item) => (
                  <div key={item.label} className="tkt-meta-pair">
                    <dt>{item.label}</dt>
                    <dd>{item.value || "-"}</dd>
                  </div>
                ))}
              </dl>
              {headerAction ? <div className="tkt-action-slot">{headerAction}</div> : null}
            </div>
          </div>

          <TicketAttachmentsView attachments={ticket.attachments} />

          {children ? <div className="tkt-form-slot">{children}</div> : null}
        </div>
      ) : null}
    </article>
  );
}
