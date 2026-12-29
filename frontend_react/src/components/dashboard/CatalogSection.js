import React, { useState } from "react";
import { MDBIcon } from "mdb-react-ui-kit";
import { TIME_LIMIT_UNITS } from "../../constants/app";
import {
  formatServiceTimeLimit,
  getServiceTimeLimitKey,
  normalizeTimeLimitUnit,
  sortOptionsOthersLast,
} from "../../utils/formatters";

export default function CatalogSection({
  catalogSites,
  catalogServiceTypes,
  catalogLocationForm,
  setCatalogLocationForm,
  catalogServiceForm,
  setCatalogServiceForm,
  selectedCatalogLocations,
  selectedCatalogServices,
  catalogServiceInspector,
  setCatalogServiceInspector,
  selectedInspectorServiceMeta,
  serviceTimeLimitDrafts,
  setServiceTimeLimitDrafts,
  onAddCatalogLocation,
  onAddCatalogService,
  onDeleteCatalogLocation,
  onDeleteCatalogService,
  onUpdateCatalogServiceTimeLimit,
}) {
  const [activeTab, setActiveTab] = useState("services");
  const typeNames = sortOptionsOthersLast(Object.keys(selectedCatalogServices || {}));
  const serviceNames = sortOptionsOthersLast(selectedCatalogServices?.[catalogServiceInspector.serviceType] || []);

  const currentKey = getServiceTimeLimitKey(
    catalogLocationForm.siteArea,
    catalogServiceInspector.serviceType,
    catalogServiceInspector.serviceName
  );
  const currentDraft = serviceTimeLimitDrafts[currentKey] || {
    timeLimitValue: selectedInspectorServiceMeta?.timeLimitValue ?? selectedInspectorServiceMeta?.timeLimitHours ?? 0,
    timeLimitUnit: selectedInspectorServiceMeta?.timeLimitUnit || "hours",
  };

  function updateDraft(patch) {
    setServiceTimeLimitDrafts((current) => ({
      ...current,
      [currentKey]: { ...currentDraft, ...patch },
    }));
  }

  function handleSelectSiteArea(site) {
    setCatalogLocationForm((prev) => ({ ...prev, siteArea: site }));
    setCatalogServiceForm((prev) => ({ ...prev, siteArea: site, serviceType: "" }));
  }

  return (
    <section className="surface-card compact-module-card">
      <div className="catalog-top-bar">
        <div>
          <p className="section-label">Service Management</p>
          <h3>Locations, services &amp; SLA timings</h3>
        </div>
        <div className="compact-header-controls">
          <div className="gov-tabs" role="tablist" aria-label="Service management section">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "services"}
              className={`gov-tab ${activeTab === "services" ? "active" : ""}`}
              onClick={() => setActiveTab("services")}
            >
              <MDBIcon fas icon="screwdriver-wrench" />
              <span>Services &amp; SLA</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "locations"}
              className={`gov-tab ${activeTab === "locations" ? "active" : ""}`}
              onClick={() => setActiveTab("locations")}
            >
              <MDBIcon fas icon="location-dot" />
              <span>Locations</span>
              <span className="tdp-tab-count">{selectedCatalogLocations.length}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Area selector pills */}
      <div className="gov-scope-banner compact">
        <span style={{ fontWeight: 600 }}>Managing area:</span>
        <div className="catalog-site-tabs" role="tablist" aria-label="Select site area">
          {catalogSites.map((site) => (
            <button
              key={site}
              type="button"
              role="tab"
              aria-selected={catalogLocationForm.siteArea === site}
              className={`stage-chip catalog-site-tab ${catalogLocationForm.siteArea === site ? "active" : ""}`}
              onClick={() => handleSelectSiteArea(site)}
            >
              {site}
            </button>
          ))}
        </div>
      </div>

      {activeTab === "services" ? (
        <div className="esc-matrix-split">
          {/* Left: Add Service Form */}
          <form className="sg-form-panel compact-split-card" onSubmit={onAddCatalogService}>
            <div className="compact-split-head">
              <div>
                <p className="section-label" style={{ margin: "0 0 2px" }}>Add new service</p>
                <strong>{catalogServiceForm.siteArea} catalog</strong>
              </div>
              <MDBIcon fas icon="plus-circle" style={{ color: "#52525b", fontSize: "1.1rem" }} />
            </div>

            <div className="esc-form-stack">
              <div className="esc-form-two">
                <label className="sg-field">
                  <span>Service type</span>
                  <input
                    list="catalog-service-types"
                    value={catalogServiceForm.serviceType}
                    onChange={(e) => setCatalogServiceForm((prev) => ({ ...prev, serviceType: e.target.value }))}
                    placeholder="e.g. Electrical"
                    required
                  />
                  <datalist id="catalog-service-types">
                    {catalogServiceTypes.map((type) => (
                      <option key={type} value={type} />
                    ))}
                  </datalist>
                </label>

                <label className="sg-field">
                  <span>Service name</span>
                  <input
                    value={catalogServiceForm.serviceName}
                    onChange={(e) => setCatalogServiceForm((prev) => ({ ...prev, serviceName: e.target.value }))}
                    placeholder="e.g. Switch Board"
                    required
                  />
                </label>
              </div>

              <div className="esc-form-two">
                <label className="sg-field">
                  <span>SLA time limit</span>
                  <input
                    type="number"
                    min="0"
                    value={catalogServiceForm.timeLimitValue}
                    onChange={(e) =>
                      setCatalogServiceForm((prev) => ({
                        ...prev,
                        timeLimitValue: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    required
                  />
                </label>

                <label className="sg-field">
                  <span>Unit</span>
                  <select
                    value={catalogServiceForm.timeLimitUnit}
                    onChange={(e) =>
                      setCatalogServiceForm((prev) => ({
                        ...prev,
                        timeLimitUnit: normalizeTimeLimitUnit(e.target.value),
                      }))
                    }
                  >
                    {TIME_LIMIT_UNITS.map((unit) => (
                      <option key={unit.value} value={unit.value}>{unit.label}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="sg-form-actions">
                <button className="primary-action sg-submit-btn" type="submit">
                  <MDBIcon fas icon="plus" className="me-2" />
                  Add service
                </button>
              </div>
            </div>
          </form>

          {/* Right: Inspect & Edit Service SLA */}
          <div className="compact-split-card">
            <div className="compact-split-head">
              <div>
                <p className="section-label" style={{ margin: "0 0 2px" }}>Service SLA inspector</p>
                <strong>{catalogLocationForm.siteArea} · {typeNames.length} categories</strong>
              </div>
              <span className="sla-chip-info">
                <MDBIcon fas icon="bolt" className="me-1" />
                Drives escalation
              </span>
            </div>

            <div className="esc-form-stack">
              <div className="esc-form-two">
                <label className="sg-field">
                  <span>Category</span>
                  <select
                    value={catalogServiceInspector.serviceType}
                    onChange={(e) =>
                      setCatalogServiceInspector({
                        serviceType: e.target.value,
                        serviceName: selectedCatalogServices?.[e.target.value]?.[0] || "",
                      })
                    }
                  >
                    {typeNames.length ? null : <option value="">No service types</option>}
                    {typeNames.map((type) => (
                      <option key={type} value={type}>{type}</option>
                    ))}
                  </select>
                </label>

                <label className="sg-field">
                  <span>Service</span>
                  <select
                    value={catalogServiceInspector.serviceName}
                    onChange={(e) =>
                      setCatalogServiceInspector((prev) => ({ ...prev, serviceName: e.target.value }))
                    }
                  >
                    {serviceNames.length ? null : <option value="">No services</option>}
                    {serviceNames.map((name) => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                </label>
              </div>

              {catalogServiceInspector.serviceType && catalogServiceInspector.serviceName ? (
                <div className="catalog-service-limit-card inspector compact">
                  <div className="catalog-service-limit-head">
                    <div className="catalog-service-heading">
                      <strong>{catalogServiceInspector.serviceName}</strong>
                      <small>{catalogServiceInspector.serviceType}</small>
                    </div>
                    <div className="catalog-inspector-head-actions">
                      <span className="catalog-limit-badge">
                        {formatServiceTimeLimit(
                          selectedInspectorServiceMeta?.timeLimitValue ??
                            selectedInspectorServiceMeta?.timeLimitHours ??
                            0,
                          selectedInspectorServiceMeta?.timeLimitUnit || "hours"
                        )}
                      </span>
                      <button
                        type="button"
                        className="icon-chip danger"
                        aria-label={`Delete ${catalogServiceInspector.serviceName}`}
                        onClick={() =>
                          onDeleteCatalogService(
                            catalogServiceInspector.serviceType,
                            catalogServiceInspector.serviceName
                          )
                        }
                      >
                        <MDBIcon fas icon="trash-can" />
                      </button>
                    </div>
                  </div>

                  <div className="catalog-service-limit-row uniform">
                    <label className="sg-field">
                      <span>SLA value</span>
                      <input
                        type="number"
                        min="0"
                        value={currentDraft.timeLimitValue}
                        onChange={(e) => updateDraft({ timeLimitValue: e.target.value })}
                      />
                    </label>
                    <label className="sg-field">
                      <span>Unit</span>
                      <select
                        value={currentDraft.timeLimitUnit}
                        onChange={(e) => updateDraft({ timeLimitUnit: normalizeTimeLimitUnit(e.target.value) })}
                      >
                        {TIME_LIMIT_UNITS.map((unit) => (
                          <option key={unit.value} value={unit.value}>{unit.label}</option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      className="primary-action slim catalog-save-btn"
                      onClick={() =>
                        onUpdateCatalogServiceTimeLimit(
                          catalogServiceInspector.serviceType,
                          catalogServiceInspector.serviceName,
                          Math.max(0, Number(currentDraft.timeLimitValue) || 0),
                          currentDraft.timeLimitUnit
                        )
                      }
                    >
                      Save SLA
                    </button>
                  </div>
                </div>
              ) : (
                <div className="catalog-empty-state">Select a category and service to configure SLA.</div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="esc-matrix-split">
          {/* Left: Add Location */}
          <form className="sg-form-panel compact-split-card" onSubmit={onAddCatalogLocation}>
            <div className="compact-split-head">
              <div>
                <p className="section-label" style={{ margin: "0 0 2px" }}>Add location</p>
                <strong>{catalogLocationForm.siteArea} area</strong>
              </div>
              <MDBIcon fas icon="location-dot" style={{ color: "#52525b", fontSize: "1.1rem" }} />
            </div>

            <div className="esc-form-stack">
              <label className="sg-field">
                <span>Location name</span>
                <input
                  value={catalogLocationForm.locationName}
                  onChange={(e) => setCatalogLocationForm((prev) => ({ ...prev, locationName: e.target.value }))}
                  placeholder="Example: Admin Block Room 204"
                  required
                />
              </label>

              <div className="sg-form-actions">
                <button className="primary-action sg-submit-btn" type="submit">
                  <MDBIcon fas icon="plus" className="me-2" />
                  Add location
                </button>
              </div>
            </div>
          </form>

          {/* Right: Locations Pills */}
          <div className="compact-split-card">
            <div className="compact-split-head">
              <div>
                <p className="section-label" style={{ margin: "0 0 2px" }}>Active locations</p>
                <strong>{catalogLocationForm.siteArea} locations</strong>
              </div>
              <span className="sg-count-badge">{selectedCatalogLocations.length}</span>
            </div>

            {selectedCatalogLocations.length ? (
              <div className="location-grid catalog-location-list compact">
                {selectedCatalogLocations.map((location) => (
                  <span key={location} className="location-pill removable-pill">
                    {location}
                    <button
                      type="button"
                      aria-label={`Delete ${location}`}
                      onClick={() => onDeleteCatalogLocation(location)}
                    >
                      <MDBIcon fas icon="xmark" />
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <div className="catalog-empty-state">No locations configured for {catalogLocationForm.siteArea}.</div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
