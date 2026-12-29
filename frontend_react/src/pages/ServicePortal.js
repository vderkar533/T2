import React, { useCallback, useEffect, useMemo, useState } from "react";
import { MDBIcon } from "mdb-react-ui-kit";
import { getImageSettings, getMe, getTickets, requestServiceStatus, updateMyAvailability } from "../api/client";
import AlertStack from "../components/common/AlertStack";
import LoadingPanel from "../components/common/LoadingPanel";
import PortalSidebar from "../components/common/PortalSidebar";
import TopbarAccountBar from "../components/common/TopbarAccountBar";
import { DetailRow, ProfileField, StatCard, StatusPill } from "../components/common/DataDisplay";
import ImageAttachmentInput from "../components/tickets/ImageAttachmentInput";
import TicketCard from "../components/tickets/TicketCard";
import { SERVICE_TABS } from "../constants/app";
import { useFlashMessage } from "../hooks/useFlashMessage";
import { formatDate, titleCase } from "../utils/formatters";

const SERVICE_STATUS_OPTIONS = [
  { value: "Hold", label: "Hold", icon: "circle-pause" },
  { value: "Resolved", label: "Resolved", icon: "circle-check" },
  { value: "Not Resolved", label: "Not Resolved", icon: "circle-xmark" },
];

export default function ServicePortal({ user, onLogout }) {
  const [activeTab, setActiveTab] = useState("home");
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [togglingAvailability, setTogglingAvailability] = useState(false);
  const [isAvailable, setIsAvailable] = useState(
    user?.isAvailable === undefined ? true : Boolean(user.isAvailable)
  );
  const [expandedTicketId, setExpandedTicketId] = useState(null);
  const { error, message, setError, setMessage } = useFlashMessage(3500);
  const [updateDraft, setUpdateDraft] = useState({
    ticketId: null,
    status: "Resolved",
    remark: "",
    imageAttachment: null,
  });
  const [imageSettings, setImageSettings] = useState({
    imageUploadEnabled: true,
    imageRequiredForService: false,
    imageMaxSizeMb: 10,
  });

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [ticketRes, meRes, imageSettingsRes] = await Promise.all([
        getTickets({ role: user.role, userId: user.id }),
        getMe().catch(() => null),
        getImageSettings().catch(() => null),
      ]);
      setTickets(ticketRes.tickets || []);
      if (meRes?.user?.isAvailable !== undefined) {
        setIsAvailable(Boolean(meRes.user.isAvailable));
      }
      if (imageSettingsRes?.settings) {
        setImageSettings({
          imageUploadEnabled: Boolean(imageSettingsRes.settings.imageUploadEnabled),
          imageRequiredForService: Boolean(imageSettingsRes.settings.imageRequiredForService),
          imageMaxSizeMb: Number(imageSettingsRes.settings.imageMaxSizeMb) || 10,
        });
      }
    } catch (err) {
      setError(err.message || "Unable to load assigned tickets.");
    } finally {
      setLoading(false);
    }
  }, [setError, user.id, user.role]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const summary = useMemo(
    () => ({
      total: tickets.length,
      open: tickets.filter((t) => t.status === "Open").length,
      hold: tickets.filter((t) => t.status === "Hold").length,
      resolved: tickets.filter((t) => t.status === "Resolved").length,
      escalated: tickets.filter((t) => Number(t.reopenCount) > 0 || Number(t.escalationLevel) > 0).length,
    }),
    [tickets]
  );

  function openUpdateDraft(ticket) {
    setExpandedTicketId(ticket.id);
    setUpdateDraft({
      ticketId: ticket.id,
      status: ticket.status === "Hold" ? "Hold" : "Resolved",
      remark: "",
      imageAttachment: null,
    });
    getImageSettings()
      .then((res) => {
        if (res?.settings) {
          setImageSettings({
            imageUploadEnabled: Boolean(res.settings.imageUploadEnabled),
            imageRequiredForService: Boolean(res.settings.imageRequiredForService),
            imageMaxSizeMb: Number(res.settings.imageMaxSizeMb) || 10,
          });
        }
      })
      .catch(() => {});
  }

  function closeUpdateDraft() {
    setUpdateDraft({ ticketId: null, status: "Resolved", remark: "", imageAttachment: null });
  }

  async function handleToggleAvailability() {
    const nextValue = !isAvailable;
    setTogglingAvailability(true);
    setError("");
    setMessage("");
    try {
      const res = await updateMyAvailability(nextValue);
      setIsAvailable(Boolean(res.isAvailable));
      setMessage(
        res.message ||
          (nextValue ? "Marked as Available." : "Marked as Unavailable.")
      );
      if (nextValue) {
        await loadTickets();
      }
    } catch (err) {
      setError(err.message || "Unable to update availability status.");
    } finally {
      setTogglingAvailability(false);
    }
  }

  async function submitServiceUpdate() {
    if (!updateDraft.ticketId || !updateDraft.remark.trim()) {
      setError("Remark is required.");
      return;
    }
    const imageMandatory =
      imageSettings.imageUploadEnabled && imageSettings.imageRequiredForService;
    if (imageMandatory && !updateDraft.imageAttachment) {
      setError("Please attach an image before sending this update.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await requestServiceStatus(updateDraft.ticketId, {
        servicePersonId: user.id,
        status: updateDraft.status,
        remark: updateDraft.remark.trim(),
        ...(imageSettings.imageUploadEnabled && updateDraft.imageAttachment
          ? { imageAttachment: updateDraft.imageAttachment }
          : {}),
      });
      setMessage(response.message || "Ticket status updated.");
      closeUpdateDraft();
      await loadTickets();
    } catch (err) {
      setError(err.message || "Unable to submit service update.");
    } finally {
      setSaving(false);
    }
  }

  function handleExpandToggle(ticket) {
    setExpandedTicketId((cur) => {
      const next = cur === ticket.id ? null : ticket.id;
      if (next !== updateDraft.ticketId) closeUpdateDraft();
      return next;
    });
  }

  return (
    <div className="user-shell">
      <PortalSidebar
        variant="user"
        subtitle="Service workspace"
        items={SERVICE_TABS}
        activeKey={activeTab}
        onSelect={setActiveTab}
      />

      <main className="admin-content">
        <header className="admin-topbar">
          <div className="admin-topbar-left">
            <div>
              <div className="admin-eyebrow">Service Desk</div>
              <h1 className="user-page-title">
                {activeTab === "home" ? user.fullName : titleCase(activeTab)}
              </h1>
            </div>
          </div>
          <div className="admin-topbar-meta">
            <button
              type="button"
              className={`availability-chip ${isAvailable ? "is-available" : "is-unavailable"}`}
              onClick={handleToggleAvailability}
              disabled={togglingAvailability}
              title="Click to toggle your assignment availability"
            >
              <span className="availability-dot" aria-hidden="true" />
              {togglingAvailability
                ? "Updating..."
                : isAvailable
                  ? "Available"
                  : "Unavailable"}
            </button>
            <TopbarAccountBar
              userName={user.fullName}
              userRoleLabel="Service Person"
              onRefresh={loadTickets}
              refreshDisabled={loading || saving}
              onLogout={onLogout}
            />
          </div>
        </header>

        <AlertStack
          error={error}
          message={message}
          onClearError={() => setError("")}
          onClearMessage={() => setMessage("")}
        />

        {loading ? (
          <LoadingPanel text="Loading service dashboard..." />
        ) : (
          <section className="user-layout">
            {activeTab === "home" ? (
              <>
                <section className="hero-panel service-hero-panel">
                  <div>
                    <p className="hero-kicker">Assigned Queue</p>
                    <h3>Work your assigned tickets and update status directly for the user.</h3>
                    <p>
                      Updates to Hold, Resolved, or Not Resolved reflect immediately on the user&apos;s screen. Toggle your availability anytime from the top bar or Profile tab.
                    </p>
                  </div>
                  <div className="hero-stat-grid">
                    <StatCard label="Assigned" value={summary.total} icon="ticket" />
                    <StatCard label="Open" value={summary.open} icon="folder-open" />
                    <StatCard label="On Hold" value={summary.hold} icon="pause" />
                    <StatCard label="Resolved" value={summary.resolved} icon="circle-check" accent />
                  </div>
                </section>

                <section className="analytics-grid">
                  <div className="surface-card">
                    <div className="section-label">Queue status</div>
                    <div className="status-grid">
                      <StatusPill label="Open" value={summary.open} tone="blue" />
                      <StatusPill label="Hold" value={summary.hold} tone="amber" />
                      <StatusPill label="Resolved" value={summary.resolved} tone="green" />
                      <StatusPill label="Escalated" value={summary.escalated} tone="red" />
                    </div>
                  </div>
                  <div className="surface-card">
                    <div className="section-label">Working mode</div>
                    <div className="metric-list">
                      <DetailRow label="Assignment" value="Auto-routed by least active load" />
                      <DetailRow label="Status updates" value="Hold, Resolved, Not Resolved (Direct)" />
                      <DetailRow
                        label="Availability"
                        value={isAvailable ? "Available (receiving tickets)" : "Unavailable (paused)"}
                      />
                    </div>
                  </div>
                </section>
              </>
            ) : null}

            {activeTab === "tickets" ? (
              <section className="surface-card">
                <div className="section-header">
                  <div>
                    <p className="section-label">Assigned Tickets</p>
                    <h3>Click a ticket to expand details and update status</h3>
                  </div>
                </div>

                {tickets.length ? (
                  <div className="user-ticket-list">
                    {tickets.map((ticket) => {
                      const isNotResolvedFinal = ticket.pendingServiceStatus === "Not Resolved";
                      const canUpdate = ["Open", "Hold"].includes(ticket.status) && !isNotResolvedFinal;
                      const isExpanded = expandedTicketId === ticket.id;
                      const isDraftOpen = updateDraft.ticketId === ticket.id;

                      return (
                        <TicketCard
                          key={ticket.id}
                          ticket={ticket}
                          expanded={isExpanded}
                          onToggle={handleExpandToggle}
                          metaItems={[
                            { label: "Requested by", value: ticket.requestedBy || "-", icon: "user" },
                            {
                              label: "Escalation",
                              value: `Level ${ticket.escalationLevel || 0} • Reopen ${ticket.reopenCount || 0}`,
                              icon: "triangle-exclamation",
                            },
                            { label: "Updated", value: formatDate(ticket.updatedAt), icon: "clock" },
                          ]}
                          notes={[
                            { label: "User remarks", text: ticket.remarks, show: Boolean(ticket.remarks) },
                            {
                              label: "Latest update remark",
                              text: ticket.adminRemark,
                              show: Boolean(ticket.adminRemark),
                              accent: true,
                            },
                          ]}
                          headerAction={
                            canUpdate && !isDraftOpen ? (
                              <button
                                className="user-btn-primary slim"
                                type="button"
                                onClick={() => openUpdateDraft(ticket)}
                              >
                                <MDBIcon fas icon="pen-to-square" className="me-2" />
                                Update status
                              </button>
                            ) : isNotResolvedFinal || ticket.status === "Resolved" ? (
                              <span className="tkt-locked-tag">
                                <MDBIcon fas icon="lock" />
                                {isNotResolvedFinal ? "Finalized: Not Resolved" : "Finalized: Resolved"}
                              </span>
                            ) : null
                          }
                        >
                          {canUpdate && isDraftOpen ? (
                            <div className="service-update-panel compact">
                              <div className="service-update-field">
                                <span className="service-update-label">Update status (visible to user immediately)</span>
                                <div className="service-status-group" role="radiogroup" aria-label="Update status">
                                  {SERVICE_STATUS_OPTIONS.map((option) => {
                                    const active = updateDraft.status === option.value;
                                    const tone = option.value.toLowerCase().replace(/\s+/g, "-");
                                    return (
                                      <button
                                        key={option.value}
                                        type="button"
                                        role="radio"
                                        aria-checked={active}
                                        className={`service-status-option tone-${tone} ${active ? "active" : ""}`}
                                        onClick={() =>
                                          setUpdateDraft((prev) => ({ ...prev, status: option.value }))
                                        }
                                        disabled={saving}
                                      >
                                        <MDBIcon fas icon={option.icon} />
                                        <span>{option.label}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              <label className="service-update-field">
                                <span className="service-update-label">Update remark</span>
                                <textarea
                                  rows="2"
                                  value={updateDraft.remark}
                                  onChange={(event) =>
                                    setUpdateDraft((prev) => ({ ...prev, remark: event.target.value }))
                                  }
                                  placeholder="Describe what was done, why it is on hold, or what is still pending."
                                  disabled={saving}
                                />
                              </label>

                              {imageSettings.imageUploadEnabled ? (
                                <ImageAttachmentInput
                                  label="Attach Image"
                                  value={updateDraft.imageAttachment}
                                  onChange={(img) =>
                                    setUpdateDraft((prev) => ({ ...prev, imageAttachment: img }))
                                  }
                                  maxSizeMb={imageSettings.imageMaxSizeMb}
                                  required={Boolean(imageSettings.imageRequiredForService)}
                                  disabled={saving}
                                  helperText={
                                    imageSettings.imageRequiredForService
                                      ? "Image attachment is compulsory for service persons before sending an update."
                                      : ""
                                  }
                                  onValidationError={(msg) => {
                                    if (msg) setError(msg);
                                  }}
                                />
                              ) : null}

                              <div className="user-ticket-actions">
                                <button
                                  className="user-btn-secondary slim"
                                  type="button"
                                  onClick={closeUpdateDraft}
                                  disabled={saving}
                                >
                                  Cancel
                                </button>
                                <button
                                  className="user-btn-primary slim"
                                  type="button"
                                  onClick={submitServiceUpdate}
                                  disabled={
                                    saving ||
                                    !updateDraft.remark.trim() ||
                                    (imageSettings.imageUploadEnabled &&
                                      imageSettings.imageRequiredForService &&
                                      !updateDraft.imageAttachment)
                                  }
                                >
                                  {saving ? "Sending..." : "Update status"}
                                </button>
                              </div>
                            </div>
                          ) : null}
                        </TicketCard>
                      );
                    })}
                  </div>
                ) : (
                  <div className="empty-state-card">
                    <h3>No tickets are assigned to you right now</h3>
                    <p>Your assigned service requests will appear here automatically when you are marked Available.</p>
                  </div>
                )}
              </section>
            ) : null}

            {activeTab === "profile" ? (
              <section className="surface-card user-profile-card">
                <div>
                  <p className="section-label">Profile Details</p>
                  <h3>{user.fullName}</h3>
                </div>

                <div className="availability-card">
                  <div>
                    <div className="availability-card-title">
                      <span
                        className={`availability-dot ${isAvailable ? "on" : "off"}`}
                        aria-hidden="true"
                      />
                      <strong>
                        {isAvailable ? "Available for assignment" : "Unavailable (paused)"}
                      </strong>
                    </div>
                    <p>
                      {isAvailable
                        ? "Your name appears in the assignee dropdown and new tickets can be automatically routed to you."
                        : "Your name is hidden from the assignee dropdown and new tickets will NOT be assigned to you."}
                    </p>
                  </div>
                  <button
                    type="button"
                    className={`availability-toggle-btn ${isAvailable ? "is-available" : "is-unavailable"}`}
                    onClick={handleToggleAvailability}
                    disabled={togglingAvailability}
                    role="switch"
                    aria-checked={isAvailable}
                  >
                    <span className="toggle-track">
                      <span className="toggle-thumb" />
                    </span>
                    <span>{togglingAvailability ? "Saving..." : isAvailable ? "Available" : "Unavailable"}</span>
                  </button>
                </div>

                <div className="user-profile-grid">
                  <ProfileField label="Name" value={user.fullName} />
                  <ProfileField label="Email" value={user.email} />
                  <ProfileField label="Role" value="Service Person" />
                  <ProfileField label="Assigned Tickets" value={String(summary.total)} />
                </div>
              </section>
            ) : null}
          </section>
        )}
      </main>
    </div>
  );
}
