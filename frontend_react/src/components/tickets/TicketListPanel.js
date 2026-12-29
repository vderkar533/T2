import React from "react";
import { MDBIcon } from "mdb-react-ui-kit";
import { formatDate } from "../../utils/formatters";

export default function TicketListPanel({ title, tickets, limit = 12, selectedTicketId, onToggle }) {
  return (
    <section className="surface-card">
      <div className="section-header">
        <div>
          <p className="section-label">Operational details</p>
          <h3>{title}</h3>
        </div>
      </div>
      {tickets.length ? (
        <div className="ticket-table">
          {tickets.slice(0, limit).map((ticket) => (
            <button
              key={ticket.id}
              type="button"
              className={`ticket-row ${selectedTicketId === ticket.id ? "active" : ""}`}
              onClick={() => onToggle(ticket)}
            >
              <div>
                <strong>{ticket.ticketNumber || `Ticket #${ticket.id}`}</strong>
                <p>
                  {ticket.siteArea} - {ticket.serviceType} - {ticket.locationName}
                </p>
              </div>
              <div className="ticket-row-meta">
                {Array.isArray(ticket.attachments) && ticket.attachments.length > 0 ? (
                  <span
                    className="att-row-indicator"
                    title={`${ticket.attachments.length} image(s) attached`}
                  >
                    <MDBIcon fas icon="paperclip" />
                    <span>{ticket.attachments.length}</span>
                  </span>
                ) : null}
                <span className={`ticket-badge status-${String(ticket.status || "").toLowerCase()}`}>
                  {ticket.status}
                </span>
                <small>{formatDate(ticket.updatedAt)}</small>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="empty-state-card compact">
          <h4>No tickets found</h4>
          <p>Matching tickets will appear here once raised.</p>
        </div>
      )}
    </section>
  );
}
