import React, { useState } from "react";
import { MDBIcon } from "mdb-react-ui-kit";
import { ALL_SERVICES_OPTION } from "../../constants/app";
import PasswordField from "../common/PasswordField";
import { sortOptionsOthersLast } from "../../utils/formatters";

const BASE_TABS = [
  { id: "matrix", label: "Team Coverage", icon: "sitemap" },
  { id: "service", label: "Add Service Person", icon: "user-plus" },
  { id: "admin", label: "Add Admin", icon: "user-shield" },
  { id: "delete", label: "Remove Person", icon: "user-minus" },
];

export default function ServiceGroupSection({
  catalogSites,
  servicePeople,
  servicePeopleLoading,
  peopleBySite,
  selectedSiteNode,
  selectedTypeNode,
  selectedServiceNode,
  setServiceExplorer,
  onSelectSite,
  adminForm,
  setAdminForm,
  onCreateAdmin,
  serviceForm,
  setServiceForm,
  serviceTypes,
  serviceNames,
  locations,
  onCreateServicePerson,
  deleteCandidates,
  deletePersonId,
  setDeletePersonId,
  selectedDeletePerson,
  onDeleteServicePerson,
  isSuperAdmin = false,
}) {
  const [activeTab, setActiveTab] = useState("matrix");
  const visibleTabs = isSuperAdmin ? BASE_TABS : BASE_TABS.filter((tab) => tab.id !== "admin");

  return (
    <section className="surface-card compact-module-card">
      <div className="sg-header">
        <div>
          <p className="section-label">Service Group</p>
          <h3>Team coverage &amp; account management</h3>
        </div>
        <div className="sg-mode-tabs" role="tablist" aria-label="Service group tabs">
          {visibleTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={`sg-mode-tab ${activeTab === tab.id ? "active" : ""} ${tab.id === "delete" ? "danger" : ""}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <MDBIcon fas icon={tab.icon} />
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {activeTab === "matrix" ? (
        <div className="sg-matrix-body compact">
          <div className="gov-scope-banner compact">
            <span style={{ fontWeight: 600 }}>Site coverage:</span>
            <div className="sg-site-tabs" role="tablist" aria-label="Filter team by site">
              {peopleBySite.map((site) => (
                <button
                  key={site.siteArea}
                  type="button"
                  role="tab"
                  aria-selected={selectedSiteNode?.siteArea === site.siteArea}
                  className={`stage-chip sg-site-tab ${selectedSiteNode?.siteArea === site.siteArea ? "active" : ""}`}
                  onClick={() => onSelectSite(site.siteArea)}
                >
                  {site.siteArea}
                  <span>{site.count}</span>
                </button>
              ))}
            </div>
          </div>

          {!servicePeopleLoading && !servicePeople.length ? (
            <div className="backend-hint">
              No service people are available for your assigned areas right now.
            </div>
          ) : null}

          <div className="sg-matrix-controls">
            <label className="sg-field sg-type-select">
              <span>Service type</span>
              <select
                value={selectedTypeNode?.serviceType || ""}
                onChange={(e) => {
                  const type = selectedSiteNode?.serviceTypes.find((item) => item.serviceType === e.target.value);
                  setServiceExplorer((prev) => ({
                    ...prev,
                    serviceType: e.target.value,
                    serviceName: type?.services[0]?.serviceName || "",
                  }));
                }}
              >
                {sortOptionsOthersLast(selectedSiteNode?.serviceTypes || [], (item) => item.serviceType).map((type) => (
                  <option key={type.serviceType} value={type.serviceType}>
                    {type.serviceType}
                  </option>
                ))}
              </select>
            </label>

            <div className="sg-service-pills">
              {(selectedTypeNode?.services || []).map((service) => (
                <button
                  key={`${selectedSiteNode?.siteArea}-${selectedTypeNode?.serviceType}-${service.serviceName}`}
                  type="button"
                  className={`stage-chip sg-service-pill ${selectedServiceNode?.serviceName === service.serviceName ? "active" : ""}`}
                  onClick={() => setServiceExplorer((prev) => ({ ...prev, serviceName: service.serviceName }))}
                >
                  {service.serviceName}
                  <span>{service.count}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="sg-selected-panel">
            <div className="sg-selected-head">
              <strong>
                {selectedSiteNode?.siteArea || "Site"} / {selectedTypeNode?.serviceType || "Service"} /{" "}
                {selectedServiceNode?.serviceName || "Assignment"}
              </strong>
              <span className="sg-count-badge">{selectedServiceNode?.count || 0} people</span>
            </div>

            {(selectedServiceNode?.locations || []).length ? (
              <div className="sg-locations-grid roomy">
                {selectedServiceNode.locations.map((location) => (
                  <article key={location.locationName} className="sg-location-card">
                    <div className="sg-location-head">
                      <span>{location.locationName}</span>
                      <span className="sg-count-mini">{location.count}</span>
                    </div>
                    <div className="people-chip-row">
                      {location.members.map((person) => (
                        <span
                          key={person.id}
                          className={`person-chip sg-person-chip ${person.isAvailable === false ? "unavailable" : ""}`}
                          title={person.isAvailable === false ? "Currently unavailable" : "Available"}
                        >
                          {person.fullName}
                          {person.isAvailable === false ? " (Off)" : ""}
                        </span>
                      ))}
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="catalog-empty-state">No people mapped for this service yet.</div>
            )}
          </div>
        </div>
      ) : null}

      {activeTab === "service" ? (
        <form className="sg-form-panel" onSubmit={onCreateServicePerson}>
          <div className="sg-form-grid cols-3">
            <label className="sg-field">
              <span>Full name</span>
              <input
                value={serviceForm.fullName}
                onChange={(e) => setServiceForm((prev) => ({ ...prev, fullName: e.target.value }))}
                placeholder="Enter full name"
                required
              />
            </label>

            <label className="sg-field">
              <span>Email</span>
              <input
                type="email"
                value={serviceForm.email}
                onChange={(e) => setServiceForm((prev) => ({ ...prev, email: e.target.value }))}
                placeholder="name@company.com"
                required
              />
            </label>

            <label className="sg-field">
              <span>Password</span>
              <PasswordField
                value={serviceForm.password}
                onChange={(e) => setServiceForm((prev) => ({ ...prev, password: e.target.value }))}
                placeholder="Min 6 characters"
                autoComplete="new-password"
                required
              />
            </label>

            <label className="sg-field">
              <span>Site area</span>
              <select
                value={serviceForm.siteArea}
                onChange={(e) =>
                  setServiceForm((prev) => ({
                    ...prev,
                    siteArea: e.target.value,
                    serviceType: "",
                    serviceName: "",
                    locationName: "",
                  }))
                }
              >
                {sortOptionsOthersLast(catalogSites).map((site) => (
                  <option key={site} value={site}>{site}</option>
                ))}
              </select>
            </label>

            <label className="sg-field">
              <span>Service type</span>
              <select
                value={serviceForm.serviceType}
                onChange={(e) =>
                  setServiceForm((prev) => ({ ...prev, serviceType: e.target.value, serviceName: "" }))
                }
                required
              >
                <option value="">Select type</option>
                <option value={ALL_SERVICES_OPTION}>All Services</option>
                {sortOptionsOthersLast(serviceTypes).map((type) => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
            </label>

            <label className="sg-field">
              <span>Service name</span>
              <select
                value={serviceForm.serviceName}
                onChange={(e) => setServiceForm((prev) => ({ ...prev, serviceName: e.target.value }))}
                disabled={serviceForm.serviceType === ALL_SERVICES_OPTION}
              >
                <option value="">All Services</option>
                {sortOptionsOthersLast(serviceNames).map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
            </label>

            <label className="sg-field">
              <span>Location</span>
              <select
                value={serviceForm.locationName}
                onChange={(e) => setServiceForm((prev) => ({ ...prev, locationName: e.target.value }))}
              >
                <option value="">All Locations</option>
                {sortOptionsOthersLast(locations).map((location) => (
                  <option key={location} value={location}>{location}</option>
                ))}
              </select>
            </label>

            <label className="sg-checkbox-field">
              <input
                type="checkbox"
                checked={serviceForm.active}
                onChange={(e) => setServiceForm((prev) => ({ ...prev, active: e.target.checked }))}
              />
              <span>Active assignment</span>
            </label>
          </div>

          <div className="sg-form-actions">
            <button className="primary-action sg-submit-btn" type="submit">
              <MDBIcon fas icon="user-plus" className="me-2" />
              Register service person
            </button>
          </div>
        </form>
      ) : null}

      {isSuperAdmin && activeTab === "admin" ? (
        <form className="sg-form-panel" onSubmit={onCreateAdmin}>
          <div className="sg-form-grid cols-3">
            <label className="sg-field">
              <span>Full name</span>
              <input
                value={adminForm.fullName}
                onChange={(e) => setAdminForm((prev) => ({ ...prev, fullName: e.target.value }))}
                placeholder="Enter full name"
                required
              />
            </label>

            <label className="sg-field">
              <span>Email</span>
              <input
                type="email"
                value={adminForm.email}
                onChange={(e) => setAdminForm((prev) => ({ ...prev, email: e.target.value }))}
                placeholder="admin@company.com"
                required
              />
            </label>

            <label className="sg-field">
              <span>Password</span>
              <PasswordField
                value={adminForm.password}
                onChange={(e) => setAdminForm((prev) => ({ ...prev, password: e.target.value }))}
                placeholder="Min 6 characters"
                autoComplete="new-password"
                required
              />
            </label>

            <label className="sg-field">
              <span>Role</span>
              <select
                value={adminForm.role}
                onChange={(e) => setAdminForm((prev) => ({ ...prev, role: e.target.value }))}
              >
                <option value="admin_user">Admin</option>
                <option value="super_admin">Super admin</option>
              </select>
            </label>
          </div>

          <div className="sg-form-actions">
            <button className="primary-action sg-submit-btn" type="submit">
              <MDBIcon fas icon="user-shield" className="me-2" />
              Register admin
            </button>
          </div>
        </form>
      ) : null}

      {activeTab === "delete" ? (
        <div className="sg-form-panel">
          <label className="sg-field sg-delete-select">
            <span>Select service person to remove permanently</span>
            <select value={deletePersonId} onChange={(e) => setDeletePersonId(e.target.value)}>
              <option value="">Choose a service person...</option>
              {sortOptionsOthersLast(
                deleteCandidates,
                (person) => `${person.fullName} ${person.siteArea} ${person.serviceType} ${person.serviceName || ""}`
              ).map((person) => (
                <option key={person.id} value={person.id}>
                  {person.fullName} — {person.siteArea} / {person.serviceType}
                  {person.serviceName ? ` / ${person.serviceName}` : ""}
                </option>
              ))}
            </select>
          </label>

          {selectedDeletePerson ? (
            <div className="sg-delete-card">
              <div>
                <h4>{selectedDeletePerson.fullName}</h4>
                <p>{selectedDeletePerson.email}</p>
                <small>
                  {selectedDeletePerson.siteArea} / {selectedDeletePerson.serviceType} /{" "}
                  {selectedDeletePerson.serviceName || ALL_SERVICES_OPTION} /{" "}
                  {selectedDeletePerson.locationName || "All Locations"}
                </small>
              </div>
              <button
                className="danger-action sg-submit-btn"
                type="button"
                onClick={() => onDeleteServicePerson(selectedDeletePerson.id)}
              >
                <MDBIcon fas icon="trash-can" className="me-2" />
                Delete service person
              </button>
            </div>
          ) : (
            <div className="catalog-empty-state">
              Select a service person above to inspect details before deleting.
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}
