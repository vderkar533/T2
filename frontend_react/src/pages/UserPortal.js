import React, { useCallback, useEffect, useMemo, useState } from "react";
import { MDBBtn, MDBIcon } from "mdb-react-ui-kit";
import {
  createTicket,
  getCatalogOptions,
  getImageSettings,
  getTicketEvents,
  getTickets,
  reopenTicket,
} from "../api/client";
import AlertStack from "../components/common/AlertStack";
import LoadingPanel from "../components/common/LoadingPanel";
import PortalSidebar from "../components/common/PortalSidebar";
import TopbarAccountBar from "../components/common/TopbarAccountBar";
import { ProfileField, StatCard } from "../components/common/DataDisplay";
import ImageAttachmentInput from "../components/tickets/ImageAttachmentInput";
import TicketDetailPanel from "../components/tickets/TicketDetailPanel";
import { SITE_KEYS, USER_TABS } from "../constants/app";
import { useFlashMessage } from "../hooks/useFlashMessage";
import { formatDate, roleLabel, sortOptionsOthersLast } from "../utils/formatters";

function emptyTicketForm(initialSite = "") {
  return { siteArea: initialSite, serviceType: "", serviceName: "", locationName: "", remarks: "" };
}

function getSiteIcon(siteName, catalogAreas = []) {
  const key = String(siteName || "").trim().toLowerCase();
  if (key.includes("project")) return "helmet-safety";
  const fromCatalog = (catalogAreas || []).find(
    (area) => String(area?.areaName || "").trim().toLowerCase() === key && area?.iconName
  );
  if (fromCatalog?.iconName) return fromCatalog.iconName;
  if (key.includes("plant")) return "industry";
  if (key.includes("colony")) return "city";
  if (key.includes("hostel")) return "building";
  if (key.includes("guest")) return "hotel";
  if (key.includes("warehouse") || key.includes("store")) return "warehouse";
  if (key.includes("canteen") || key.includes("mess")) return "utensils";
  if (key.includes("hospital") || key.includes("clinic") || key.includes("med")) return "hospital";
  if (key.includes("power") || key.includes("util")) return "bolt";
  if (key.includes("security")) return "shield-halved";
  return "location-dot";
}

export default function UserPortal({ user, onLogout }) {
  const [activeTab, setActiveTab] = useState("home");
  const [catalog, setCatalog] = useState({ sites: [], serviceCatalog: {}, locationCatalog: {} });
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { error, message, setError, setMessage } = useFlashMessage(3500);
  const [ticketForm, setTicketForm] = useState(emptyTicketForm());
  const [imageAttachment, setImageAttachment] = useState(null);
  const [imageSettings, setImageSettings] = useState({
    imageUploadEnabled: true,
    imageRequiredForService: false,
    imageMaxSizeMb: 10,
  });
  const [reopenDraft, setReopenDraft] = useState({ ticketId: null, remark: "" });
  const [selectedTicketId, setSelectedTicketId] = useState(null);
  const [events, setEvents] = useState([]);
  const [eventsLoading, setEventsLoading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [catalogResponse, ticketResponse, imageSettingsResponse] = await Promise.all([
        getCatalogOptions(),
        getTickets({ role: user.role, userId: user.id }),
        getImageSettings().catch(() => null),
      ]);
      setCatalog(catalogResponse || { sites: [], serviceCatalog: {}, locationCatalog: {} });
      setTickets(ticketResponse.tickets || []);
      if (imageSettingsResponse?.settings) {
        setImageSettings({
          imageUploadEnabled: Boolean(imageSettingsResponse.settings.imageUploadEnabled),
          imageRequiredForService: Boolean(imageSettingsResponse.settings.imageRequiredForService),
          imageMaxSizeMb: Number(imageSettingsResponse.settings.imageMaxSizeMb) || 10,
        });
      }
    } catch (err) {
      setError(err.message || "Unable to load user dashboard.");
    } finally {
      setLoading(false);
    }
  }, [setError, user.id, user.role]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.id === selectedTicketId) || null,
    [tickets, selectedTicketId]
  );

  useEffect(() => {
    if (!selectedTicketId) {
      setEvents([]);
      return;
    }
    let cancelled = false;
    setEventsLoading(true);
    getTicketEvents(selectedTicketId)
      .then((res) => {
        if (!cancelled) setEvents(res.events || []);
      })
      .catch(() => {
        if (!cancelled) setEvents([]);
      })
      .finally(() => {
        if (!cancelled) setEventsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedTicketId, tickets]);

  const availableSites = useMemo(() => {
    if (Array.isArray(catalog.areas) && catalog.areas.length) {
      return catalog.areas
        .slice()
        .sort((a, b) => {
          const orderDiff = (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0);
          if (orderDiff !== 0) return orderDiff;
          return String(a.areaName || "").localeCompare(String(b.areaName || ""));
        })
        .map((a) => a.areaName)
        .filter(Boolean);
    }
    if (Array.isArray(catalog.sites) && catalog.sites.length) {
      return catalog.sites.filter(Boolean);
    }
    return [...SITE_KEYS];
  }, [catalog.areas, catalog.sites]);

  // Always keep a valid facility area selected so the vertical-tab card is ready on load
  useEffect(() => {
    if (!availableSites.length) return;
    setTicketForm((current) =>
      current.siteArea && availableSites.includes(current.siteArea)
        ? current
        : emptyTicketForm(availableSites[0])
    );
  }, [availableSites]);
  const serviceTypes = useMemo(() => {
    if (!ticketForm.siteArea) return [];
    const types = Object.keys(catalog.serviceCatalog?.[ticketForm.siteArea] || {});
    if (!types.includes("Others")) types.push("Others");
    return sortOptionsOthersLast(types);
  }, [catalog.serviceCatalog, ticketForm.siteArea]);

  const serviceNames = useMemo(() => {
    if (!ticketForm.siteArea || !ticketForm.serviceType || ticketForm.serviceType === "Others") return [];
    return sortOptionsOthersLast(catalog.serviceCatalog?.[ticketForm.siteArea]?.[ticketForm.serviceType] || []);
  }, [catalog.serviceCatalog, ticketForm.siteArea, ticketForm.serviceType]);

  const locations = useMemo(
    () => (ticketForm.siteArea ? sortOptionsOthersLast(catalog.locationCatalog?.[ticketForm.siteArea] || []) : []),
    [catalog.locationCatalog, ticketForm.siteArea]
  );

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

  const siteCounts = useMemo(() => {
    const counts = {};
    tickets.forEach((t) => {
      const area = t.siteArea || "Unknown";
      counts[area] = (counts[area] || 0) + 1;
    });
    return counts;
  }, [tickets]);

  function selectAreaTab(siteArea) {
    if (siteArea === ticketForm.siteArea) return;
    setTicketForm(emptyTicketForm(siteArea));
    setImageAttachment(null);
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
      .catch(() => { });
  }

  function resetTicketForm() {
    setTicketForm(emptyTicketForm(ticketForm.siteArea || availableSites[0] || ""));
    setImageAttachment(null);
  }

  function updateTicketForm(field, value) {
    setTicketForm((current) => {
      if (field === "siteArea") {
        return { siteArea: value, serviceType: "", serviceName: "", locationName: "", remarks: current.remarks };
      }
      if (field === "serviceType") {
        return { ...current, serviceType: value, serviceName: value === "Others" ? "Others" : "" };
      }
      return { ...current, [field]: value };
    });
  }

  async function handleCreateTicket(event) {
    event.preventDefault();
    const remarksRequired = ticketForm.serviceName === "Others";
    if (
      !ticketForm.siteArea ||
      !ticketForm.serviceType ||
      !ticketForm.serviceName ||
      !ticketForm.locationName ||
      (remarksRequired && !ticketForm.remarks.trim())
    ) {
      setError("Select area, service, location, and add remarks when using Others.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await createTicket({
        userId: user.id,
        siteArea: ticketForm.siteArea,
        serviceType: ticketForm.serviceType,
        serviceName: ticketForm.serviceName,
        locationName: ticketForm.locationName,
        remarks: ticketForm.remarks.trim(),
        ...(imageSettings.imageUploadEnabled && imageAttachment ? { imageAttachment } : {}),
      });
      setMessage(response.message || "Ticket created successfully.");
      resetTicketForm();
      setActiveTab("tickets");
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to create ticket.");
    } finally {
      setSaving(false);
    }
  }

  async function handleReopenTicket() {
    if (!reopenDraft.ticketId || !reopenDraft.remark.trim()) {
      setError("Enter a reopen remark before submitting.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await reopenTicket(reopenDraft.ticketId, {
        userId: user.id,
        remark: reopenDraft.remark.trim(),
      });
      setMessage(response.message || "Ticket reopened.");
      setReopenDraft({ ticketId: null, remark: "" });
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to reopen ticket.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="user-shell">
      <PortalSidebar
        variant="user"
        subtitle="User workspace"
        items={USER_TABS}
        activeKey={activeTab}
        onSelect={setActiveTab}
      />

      <main className="admin-content">
        <header className="admin-topbar">
          <div className="admin-topbar-left" />
          <div className="admin-topbar-meta">
            <TopbarAccountBar
              userName={user.fullName}
              userRoleLabel={roleLabel(user.role)}
              onRefresh={loadData}
              refreshDisabled={loading || saving}
              onLogout={() => onLogout({ closeTab: true })}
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
          <LoadingPanel text="Loading user dashboard..." />
        ) : (
          <section className="user-layout">
            {activeTab === "home" ? (
              <>
                <section className="hero-panel user-hero-panel">
                  <div>
                    <p className="hero-kicker">Raise Service Request</p>
                    <h3>CHOOSE A FACILITY AREA AND CREATE A TRACKED TICKET.</h3>
                    <p>{availableSites.join(", ")} requests are available here for normal users.</p>
                  </div>
                  <div className="hero-stat-grid">
                    <StatCard label="Total tickets" value={summary.total} icon="ticket" />
                    <StatCard label="Open" value={summary.open} icon="folder-open" />
                    <StatCard label="Resolved" value={summary.resolved} icon="circle-check" />
                    <StatCard label="Escalated" value={summary.escalated} icon="triangle-exclamation" accent />
                  </div>
                </section>

                {(() => {
                  const isOthers = ticketForm.serviceType === "Others" || ticketForm.serviceName === "Others";
                  const stepAreaDone = Boolean(ticketForm.siteArea);
                  const stepServiceDone = Boolean(ticketForm.serviceType && ticketForm.serviceName);
                  const stepLocationDone = Boolean(ticketForm.locationName);
                  const stepRemarksDone = !isOthers || Boolean(ticketForm.remarks.trim());
                  const missingCount = [
                    !stepAreaDone,
                    !stepServiceDone,
                    !stepLocationDone,
                    isOthers && !stepRemarksDone,
                  ].filter(Boolean).length;
                  const isReady = missingCount === 0;
                  const activeIcon = getSiteIcon(ticketForm.siteArea, catalog.areas);

                  return (
                    <section className="tc-composer tc-mockup-shell">
                      {/* Airy Header with Clean Typography & Borderless Stepper */}
                      <div className="tc-mock-header">
                        <div className="tc-mock-header-copy">
                          <span className="tc-mock-eyebrow">New Service Request</span>
                          <h3 className="tc-mock-title">{ticketForm.siteArea || "Create Ticket"}</h3>
                          <p className="tc-mock-subtitle">
                            {ticketForm.siteArea
                              ? `Request a new service for your ${ticketForm.siteArea.toLowerCase()}`
                              : "Choose a facility area to raise a new service request"}
                          </p>
                        </div>

                        <div className="tc-mock-stepper" aria-label="Ticket creation steps">
                          <span className={`tc-mstep ${stepAreaDone ? "done" : "active"}`}>
                            <i>{stepAreaDone ? <MDBIcon fas icon="check" /> : "1"}</i>
                            <span>Area</span>
                          </span>
                          <span className={`tc-mstep-line ${stepAreaDone ? "done" : ""}`} />
                          <span className={`tc-mstep ${stepServiceDone ? "done" : stepAreaDone ? "active" : ""}`}>
                            <i>{stepServiceDone ? <MDBIcon fas icon="check" /> : "2"}</i>
                            <span>Service</span>
                          </span>
                          <span className={`tc-mstep-line ${stepServiceDone ? "done" : ""}`} />
                          <span className={`tc-mstep ${stepLocationDone ? "done" : stepServiceDone ? "active" : ""}`}>
                            <i>{stepLocationDone ? <MDBIcon fas icon="check" /> : "3"}</i>
                            <span>Location</span>
                          </span>
                        </div>
                      </div>

                      {/* 3-Column Mockup Grid: Facility Areas | Details Form | Ticket Preview */}
                      <form className="tc-mock-body" onSubmit={handleCreateTicket}>
                        {/* Left Column: Vertical Facility Areas Rail */}
                        <nav className="tc-mock-rail" role="tablist" aria-label="Facility areas">
                          <h4 className="tc-mock-rail-title">Facility Areas</h4>
                          <div className="tc-mock-rail-list">
                            {availableSites.map((site) => {
                              const active = ticketForm.siteArea === site;
                              const count = siteCounts[site] || 0;
                              return (
                                <button
                                  key={site}
                                  type="button"
                                  role="tab"
                                  aria-selected={active}
                                  className={`tc-mock-tab ${active ? "active" : ""}`}
                                  onClick={() => selectAreaTab(site)}
                                  disabled={saving}
                                >
                                  <span className="tc-mock-tab-icon">
                                    <MDBIcon fas icon={getSiteIcon(site, catalog.areas)} />
                                  </span>
                                  <span className="tc-mock-tab-text">
                                    <strong>{site}</strong>
                                    <small>{count > 0 ? `${count} ticket${count === 1 ? "" : "s"}` : "Raise request"}</small>
                                  </span>
                                  <MDBIcon fas icon="chevron-right" className="tc-mock-tab-caret" />
                                </button>
                              );
                            })}
                          </div>
                        </nav>

                        {/* Middle Column: Open Pure-White Details Form */}
                        <div className="tc-mock-form-col">
                          <div className="tc-mock-row-2">
                            <label className={`tc-mock-field ${ticketForm.serviceType ? "filled" : ""}`}>
                              <span className="tc-mock-label">
                                <MDBIcon fas icon="wrench" />
                                Service Type
                              </span>
                              <div className="tc-mock-select-wrap">
                                <select
                                  value={ticketForm.serviceType}
                                  onChange={(e) => updateTicketForm("serviceType", e.target.value)}
                                  disabled={saving || !ticketForm.siteArea}
                                >
                                  <option value="">Select service type</option>
                                  {serviceTypes.map((type) => (
                                    <option key={type} value={type}>{type}</option>
                                  ))}
                                </select>
                                <MDBIcon fas icon="chevron-down" className="tc-mock-caret" />
                              </div>
                            </label>

                            {ticketForm.serviceType !== "Others" ? (
                              <label className={`tc-mock-field ${ticketForm.serviceName ? "filled" : ""}`}>
                                <span className="tc-mock-label">
                                  <MDBIcon fas icon="screwdriver-wrench" />
                                  Specific Service
                                </span>
                                <div className="tc-mock-select-wrap">
                                  <select
                                    value={ticketForm.serviceName}
                                    onChange={(e) => updateTicketForm("serviceName", e.target.value)}
                                    disabled={saving || !ticketForm.serviceType}
                                  >
                                    <option value="">
                                      {ticketForm.serviceType ? "Select specific service" : "Choose service type first"}
                                    </option>
                                    {serviceNames.map((name) => (
                                      <option key={name} value={name}>{name}</option>
                                    ))}
                                  </select>
                                  <MDBIcon fas icon="chevron-down" className="tc-mock-caret" />
                                </div>
                              </label>
                            ) : (
                              <div className="tc-others-note">
                                <MDBIcon fas icon="circle-info" />
                                <span>Custom service — describe it in Remarks below.</span>
                              </div>
                            )}
                          </div>

                          <label className={`tc-mock-field ${ticketForm.locationName ? "filled" : ""}`}>
                            <span className="tc-mock-label">
                              <MDBIcon fas icon="location-dot" />
                              Exact Location
                            </span>
                            <div className="tc-mock-select-wrap">
                              <select
                                value={ticketForm.locationName}
                                onChange={(e) => updateTicketForm("locationName", e.target.value)}
                                disabled={saving || !ticketForm.siteArea}
                              >
                                <option value="">Select location</option>
                                {locations.map((loc) => (
                                  <option key={loc} value={loc}>{loc}</option>
                                ))}
                              </select>
                              <MDBIcon fas icon="chevron-down" className="tc-mock-caret" />
                            </div>
                          </label>

                          <label className="tc-mock-field tc-mock-textarea-field">
                            <div className="tc-mock-label-row">
                              <span className="tc-mock-label">
                                <MDBIcon fas icon="comment-dots" />
                                Remarks &amp; Details
                              </span>
                              <span className={`tc-req-tag ${isOthers ? (stepRemarksDone ? "ok" : "warn") : "opt"}`}>
                                {isOthers ? (stepRemarksDone ? "Completed" : "Required for Others") : "Optional"}
                              </span>
                            </div>
                            <textarea
                              rows="3"
                              maxLength={500}
                              value={ticketForm.remarks}
                              onChange={(e) => updateTicketForm("remarks", e.target.value)}
                              placeholder={
                                ticketForm.serviceName && ticketForm.serviceName !== "Others"
                                  ? `Share details for ${ticketForm.serviceName} (room/pole number, urgency, contact note)...`
                                  : "Specify exact location details, service need, or helpful remarks."
                              }
                              disabled={saving}
                            />
                            <div className="tc-char-row">
                              <span>Helpful details speed up resolution.</span>
                              <small>{ticketForm.remarks.length}/500</small>
                            </div>
                          </label>

                          {imageSettings.imageUploadEnabled ? (
                            <div className="tc-mock-attach">
                              <ImageAttachmentInput
                                label="Attach Photo Evidence"
                                value={imageAttachment}
                                onChange={setImageAttachment}
                                maxSizeMb={imageSettings.imageMaxSizeMb}
                                required={false}
                                disabled={saving}
                                onValidationError={(msg) => {
                                  if (msg) setError(msg);
                                }}
                              />
                            </div>
                          ) : null}
                        </div>

                        {/* Right Column: Navy-Header Ticket Preview Card */}
                        <aside className="tc-mock-preview-col" aria-label="Live ticket summary">
                          <div className={`tc-mock-preview-card ${isReady ? "ready" : ""}`}>
                            <div className="tc-mp-header">
                              <span>Ticket Preview</span>
                              <span className={`tc-mp-badge ${isReady ? "ready" : "draft"}`}>
                                <MDBIcon fas icon={isReady ? "circle-check" : "pen"} />
                                {isReady ? "Ready" : "Draft"}
                              </span>
                            </div>

                            <div className="tc-mp-area">{ticketForm.siteArea || "Select area"}</div>

                            <div className="tc-mp-rows">
                              <div className="tc-mp-row">
                                <span className={`tc-mp-dot ${stepAreaDone ? "ok" : ""}`}>
                                  {stepAreaDone ? <MDBIcon fas icon="check" /> : null}
                                </span>
                                <span className="tc-mp-key">Area</span>
                                <strong className="tc-mp-val">{ticketForm.siteArea || "—"}</strong>
                              </div>
                              <div className="tc-mp-row">
                                <span className={`tc-mp-dot ${ticketForm.serviceType ? "ok" : ""}`}>
                                  {ticketForm.serviceType ? <MDBIcon fas icon="check" /> : null}
                                </span>
                                <span className="tc-mp-key">Service type</span>
                                <strong className="tc-mp-val">{ticketForm.serviceType || "—"}</strong>
                              </div>
                              <div className="tc-mp-row">
                                <span className={`tc-mp-dot ${ticketForm.serviceName ? "ok" : ""}`}>
                                  {ticketForm.serviceName ? <MDBIcon fas icon="check" /> : null}
                                </span>
                                <span className="tc-mp-key">Specific service</span>
                                <strong className="tc-mp-val">{ticketForm.serviceName || "—"}</strong>
                              </div>
                              <div className="tc-mp-row">
                                <span className={`tc-mp-dot ${stepLocationDone ? "ok" : ""}`}>
                                  {stepLocationDone ? <MDBIcon fas icon="check" /> : null}
                                </span>
                                <span className="tc-mp-key">Location</span>
                                <strong className="tc-mp-val">{ticketForm.locationName || "—"}</strong>
                              </div>
                              {imageSettings.imageUploadEnabled ? (
                                <div className="tc-mp-row">
                                  <span className={`tc-mp-dot photo ${imageAttachment ? "ok" : ""}`}>
                                    <MDBIcon fas icon={imageAttachment ? "check" : "image"} />
                                  </span>
                                  <span className="tc-mp-key">Photo</span>
                                  <strong className="tc-mp-val">{imageAttachment ? "Attached" : "Optional"}</strong>
                                </div>
                              ) : null}
                            </div>

                            {ticketForm.remarks.trim() ? (
                              <div className="tc-mp-note">
                                <span>Remarks</span>
                                <p>{ticketForm.remarks.trim()}</p>
                              </div>
                            ) : null}

                            <div className="tc-mp-next">
                              <h5>What happens next?</h5>
                              <ul>
                                <li><MDBIcon fas icon="bolt" />Auto-routed to an available technician</li>
                                <li><MDBIcon fas icon="chart-simple" />Track live updates in your Tickets tab</li>
                                <li><MDBIcon fas icon="rotate-left" />Reopen option available if issue persists</li>
                              </ul>
                            </div>
                          </div>
                        </aside>

                        {/* Clean Bottom Footer spanning Form + Preview */}
                        <div className="tc-mock-footer">
                          <div className={`tc-footer-hint ${isReady ? "ready" : ""}`}>
                            <MDBIcon fas icon={isReady ? "circle-check" : "circle-info"} />
                            <span>
                              {isReady
                                ? "All required details are complete — ready to submit!"
                                : `${missingCount} required detail${missingCount === 1 ? "" : "s"} remaining`}
                            </span>
                          </div>
                          <div className="tc-footer-actions">
                            <button className="tc-mock-clear" type="button" onClick={resetTicketForm} disabled={saving}>
                              Clear Form
                            </button>
                            <button className="tc-submit-btn" type="submit" disabled={saving}>
                              <MDBIcon fas icon={saving ? "spinner" : "paper-plane"} spin={saving} />
                              <span>{saving ? "Submitting..." : "Submit Request"}</span>
                            </button>
                          </div>
                        </div>
                      </form>
                    </section>
                  );
                })()}
              </>
            ) : null}

            {activeTab === "tickets" ? (
              <section className={`admin-main-grid ${selectedTicket ? "with-detail-panel" : "without-detail-panel"}`}>
                <div className="admin-primary-column">
                  <section className="surface-card">
                    <div className="section-header">
                      <div>
                        <p className="section-label">Ticket History</p>
                        <h3>Live request tracking</h3>
                      </div>
                      {tickets.length ? (
                        <span className="an-badge-pill subtle">
                          {tickets.length} {tickets.length === 1 ? "ticket" : "tickets"}
                        </span>
                      ) : null}
                    </div>

                    {tickets.length ? (
                      <div className="user-ticket-cards-list">
                        {tickets.map((ticket) => {
                          const displayStatus =
                            ticket.pendingServiceStatus === "Not Resolved" && ticket.status === "Open"
                              ? "Not Resolved"
                              : ticket.status;
                          const statusSlug = String(displayStatus || "").toLowerCase().replace(/\s+/g, "-");
                          const isSelected = selectedTicket?.id === ticket.id;

                          return (
                            <button
                              key={ticket.id}
                              type="button"
                              className={`tkt-sep-card tone-${statusSlug} ${isSelected ? "active" : ""}`}
                              onClick={() => {
                                setSelectedTicketId((cur) => (cur === ticket.id ? null : ticket.id));
                                setReopenDraft({ ticketId: null, remark: "" });
                              }}
                              aria-pressed={isSelected}
                            >
                              <div className="tkt-sep-top">
                                <div className="tkt-sep-left">
                                  <span className="tkt-id">{ticket.ticketNumber || `Ticket #${ticket.id}`}</span>
                                  <span className="tkt-area-chip">{ticket.siteArea || "General"}</span>
                                  <strong className="tkt-sep-title">{ticket.serviceType}</strong>
                                </div>
                                <div className="tkt-sep-right">
                                  {Array.isArray(ticket.attachments) && ticket.attachments.length > 0 ? (
                                    <span
                                      className="att-row-indicator"
                                      title={`${ticket.attachments.length} image(s) attached`}
                                    >
                                      <MDBIcon fas icon="paperclip" />
                                      <span>{ticket.attachments.length}</span>
                                    </span>
                                  ) : null}
                                  <span className={`tkt-status tone-${statusSlug}`}>
                                    <span className="tkt-status-dot" aria-hidden="true" />
                                    {displayStatus}
                                  </span>
                                </div>
                              </div>

                              <div className="tkt-sep-bottom">
                                <span className="tkt-sep-sub">
                                  <MDBIcon fas icon="screwdriver-wrench" />
                                  {ticket.serviceName || "-"}
                                  {ticket.locationName ? ` · ${ticket.locationName}` : ""}
                                </span>
                                <span className="tkt-sep-meta">
                                  <span>
                                    <MDBIcon fas icon="user-check" />
                                    {ticket.assignedPerson?.fullName || (["Open", "Hold"].includes(ticket.status) ? "In queue" : "Unassigned")}
                                  </span>
                                  <span>·</span>
                                  <span>{formatDate(ticket.updatedAt || ticket.createdAt)}</span>
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="empty-state-card">
                        <h3>No tickets found</h3>
                        <p>Your submitted requests will appear here with live status updates and admin remarks.</p>
                        <MDBBtn color="danger" onClick={() => setActiveTab("home")}>Create a ticket</MDBBtn>
                      </div>
                    )}
                  </section>
                </div>

                {selectedTicket ? (
                  <TicketDetailPanel
                    ticket={selectedTicket}
                    events={events}
                    eventsLoading={eventsLoading}
                    onClose={() => {
                      setSelectedTicketId(null);
                      setReopenDraft({ ticketId: null, remark: "" });
                    }}
                    footerAction={
                      selectedTicket.status === "Resolved" && Number(selectedTicket.reopenCount) < 3 ? (
                        reopenDraft.ticketId === selectedTicket.id ? (
                          <div className="service-update-panel compact">
                            <label className="service-update-field">
                              <span className="service-update-label">Reason for reopening</span>
                              <textarea
                                rows="2"
                                value={reopenDraft.remark}
                                onChange={(e) => setReopenDraft({ ticketId: selectedTicket.id, remark: e.target.value })}
                                placeholder="Add the reason for reopening this ticket."
                                disabled={saving}
                              />
                            </label>
                            <div className="user-ticket-actions">
                              <button
                                className="user-btn-secondary slim"
                                type="button"
                                onClick={() => setReopenDraft({ ticketId: null, remark: "" })}
                                disabled={saving}
                              >
                                Cancel
                              </button>
                              <button
                                className="user-btn-primary slim"
                                type="button"
                                onClick={handleReopenTicket}
                                disabled={saving || !reopenDraft.remark.trim()}
                              >
                                {saving ? "Submitting..." : "Reopen ticket"}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            className="user-btn-secondary slim"
                            type="button"
                            style={{ width: "100%", justifyContent: "center" }}
                            onClick={() => setReopenDraft({ ticketId: selectedTicket.id, remark: "" })}
                          >
                            <MDBIcon fas icon="rotate-left" className="me-2" />
                            Reopen ticket
                          </button>
                        )
                      ) : null
                    }
                  />
                ) : null}
              </section>
            ) : null}

            {activeTab === "profile" ? (
              <section className="surface-card user-profile-card">
                <div>
                  <p className="section-label">Profile Details</p>
                  <h3>{user.fullName}</h3>
                </div>
                <div className="user-profile-grid">
                  <ProfileField label="Name" value={user.fullName} />
                  <ProfileField label="Email" value={user.email} />
                  <ProfileField label="Role" value={roleLabel(user.role)} />
                  <ProfileField label="Tickets Raised" value={String(summary.total)} />
                </div>
              </section>
            ) : null}
          </section>
        )}
      </main>
    </div>
  );
}
