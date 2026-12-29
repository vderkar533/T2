import React, { useCallback, useEffect, useMemo, useState } from "react";
import { MDBBtn, MDBIcon } from "mdb-react-ui-kit";
import {
  addCatalogLocation,
  addCatalogService,
  createServicePerson,
  deleteCatalogLocation,
  deleteCatalogService,
  deleteServicePerson,
  downloadAnalyticsWorkbook,
  getAdminUsers,
  getAreas,
  getCatalogOptions,
  getMe,
  getServicePeople,
  getTicketEvents,
  getTickets,
  registerAdmin,
  updateCatalogServiceTimeLimit,
} from "../api/client";
import AlertStack from "../components/common/AlertStack";
import LoadingPanel from "../components/common/LoadingPanel";
import PortalSidebar from "../components/common/PortalSidebar";
import TopbarAccountBar from "../components/common/TopbarAccountBar";
import AnalyticsSection from "../components/dashboard/AnalyticsSection";
import CatalogSection from "../components/dashboard/CatalogSection";
import EscalationsSection from "../components/dashboard/EscalationsSection";
import OverviewSection from "../components/dashboard/OverviewSection";
import ServiceGroupSection from "../components/dashboard/ServiceGroupSection";
import SiteOverviewSection from "../components/dashboard/SiteOverviewSection";
import SuperAdminSection from "../components/dashboard/SuperAdminSection";
import TicketDetailPanel from "../components/tickets/TicketDetailPanel";
import TicketListPanel from "../components/tickets/TicketListPanel";
import {
  ADMIN_ROLE_SET,
  ALL_SERVICES_OPTION,
  SITE_KEYS,
  SUPER_ADMIN_ROLE,
  buildAdminNavItems,
} from "../constants/app";
import { useFlashMessage } from "../hooks/useFlashMessage";
import {
  aggregateTicketsByArea,
  aggregateTicketsByPeriod,
  buildAdminDirectoryRows,
  buildAreaChartRows,
  buildOverallStatusRows,
  buildRawTicketAnalyticsRows,
  buildServiceCombinationRows,
  buildServiceExplorer,
  buildServicePeopleDirectoryRows,
  countBy,
  formatDayLabel,
  formatMonthLabel,
  formatWeekLabel,
  startOfWeek,
  summarizeRecentTickets,
  summaryFor,
  toDateKey,
  toMonthKey,
} from "../utils/analytics";
import {
  formatDate,
  getServiceTimeLimitKey,
  normalizeTimeLimitUnit,
  sortOptionsOthersLast,
  titleCase,
} from "../utils/formatters";

export default function Dashboard({ user, onLogout }) {
  const userRole = String(user?.role || "").toLowerCase();
  const isAdmin = ADMIN_ROLE_SET.has(userRole);
  const isSuperAdmin = userRole === SUPER_ADMIN_ROLE;

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeSection, setActiveSection] = useState("home");
  const [liveAssignedAreas, setLiveAssignedAreas] = useState(
    isSuperAdmin ? ["ALL"] : Array.isArray(user?.assignedAreas) ? user.assignedAreas : []
  );
  const [allAreas, setAllAreas] = useState([]);
  const [catalog, setCatalog] = useState({ sites: [], areas: [], serviceCatalog: {}, locationCatalog: {} });
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const { error, message, setError, setMessage } = useFlashMessage(3500);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [events, setEvents] = useState([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [servicePeopleData, setServicePeopleData] = useState({ servicePeople: [], combinationSummary: [], tree: {} });
  const [adminUsers, setAdminUsers] = useState([]);
  const [servicePeopleLoading, setServicePeopleLoading] = useState(false);
  const [serviceForm, setServiceForm] = useState({
    fullName: "", email: "", password: "", siteArea: "Plant", serviceType: "",
    serviceName: "", locationName: "", active: true,
  });
  const [catalogLocationForm, setCatalogLocationForm] = useState({ siteArea: "Plant", locationName: "" });
  const [catalogServiceForm, setCatalogServiceForm] = useState({
    siteArea: "Plant", serviceType: "", serviceName: "", timeLimitValue: 0, timeLimitUnit: "hours",
  });
  const [serviceTimeLimitDrafts, setServiceTimeLimitDrafts] = useState({});
  const [catalogServiceInspector, setCatalogServiceInspector] = useState({ serviceType: "", serviceName: "" });
  const [adminForm, setAdminForm] = useState({
    fullName: "", email: "", password: "", role: "admin_user",
  });
  const [serviceExplorer, setServiceExplorer] = useState({ siteArea: "Plant", serviceType: "", serviceName: "" });
  const [analyticsArea, setAnalyticsArea] = useState("All Areas");
  const [analyticsView, setAnalyticsView] = useState("all");
  const [deletePersonId, setDeletePersonId] = useState("");
  const [searchTerm, setSearchTerm] = useState("");

  const accessibleAreas = useMemo(() => {
    const activeFromCatalog = catalog.areas?.length
      ? catalog.areas
      : allAreas.filter((a) => a.isActive);
    const baseAreas = activeFromCatalog.length
      ? activeFromCatalog
      : (catalog.sites?.length ? catalog.sites : SITE_KEYS).map((areaName) => ({
          areaName,
          iconName: "building",
          isActive: true,
        }));

    if (isSuperAdmin) return baseAreas;
    if (!Array.isArray(liveAssignedAreas)) return [];
    const allowedSet = new Set(liveAssignedAreas.map((a) => String(a).toLowerCase()));
    return baseAreas.filter((area) => allowedSet.has(String(area.areaName).toLowerCase()));
  }, [allAreas, catalog.areas, catalog.sites, isSuperAdmin, liveAssignedAreas]);

  const catalogSites = useMemo(
    () => accessibleAreas.map((a) => a.areaName),
    [accessibleAreas]
  );

  const navItems = useMemo(
    () => buildAdminNavItems({ areas: accessibleAreas, isSuperAdmin }),
    [accessibleAreas, isSuperAdmin]
  );

  const selectedCatalogLocations = useMemo(
    () => catalog.locationCatalog?.[catalogLocationForm.siteArea] || [],
    [catalog.locationCatalog, catalogLocationForm.siteArea]
  );
  const selectedCatalogServices = useMemo(
    () => catalog.serviceCatalog?.[catalogLocationForm.siteArea] || {},
    [catalog.serviceCatalog, catalogLocationForm.siteArea]
  );
  const selectedCatalogServiceMeta = useMemo(
    () => catalog.serviceMeta?.[catalogLocationForm.siteArea] || {},
    [catalog.serviceMeta, catalogLocationForm.siteArea]
  );
  const serviceExplorerTree = useMemo(
    () => buildServiceExplorer(servicePeopleData.servicePeople || []),
    [servicePeopleData.servicePeople]
  );

  const loadServicePeopleData = useCallback(async () => {
    if (!isAdmin) return;
    setServicePeopleLoading(true);
    try {
      const response = await getServicePeople({ includeInactive: true });
      setServicePeopleData({
        servicePeople: response.servicePeople || [],
        combinationSummary: response.combinationSummary || [],
        tree: response.tree || {},
      });
    } catch (err) {
      setServicePeopleData({ servicePeople: [], combinationSummary: [], tree: {} });
      setError(err.message || "Unable to load service people.");
    } finally {
      setServicePeopleLoading(false);
    }
  }, [isAdmin, setError]);

  const loadData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError("");
    try {
      const [meRes, areasRes, catalogRes, ticketRes, peopleRes, adminsRes] = await Promise.all([
        getMe().catch(() => ({ user })),
        getAreas({ includeInactive: isSuperAdmin, withStats: isSuperAdmin }).catch(() => ({ areas: [] })),
        getCatalogOptions(),
        getTickets({ role: user.role, userId: user.id }),
        getServicePeople({ includeInactive: true }),
        getAdminUsers(),
      ]);

      const freshAreas = meRes?.user?.assignedAreas;
      if (isSuperAdmin) {
        setLiveAssignedAreas(["ALL"]);
      } else if (Array.isArray(freshAreas)) {
        setLiveAssignedAreas(freshAreas);
      }

      setAllAreas(areasRes?.areas || []);
      setCatalog(catalogRes || { sites: [], areas: [], serviceCatalog: {}, locationCatalog: {} });
      setTickets(ticketRes?.tickets || []);
      setServicePeopleData({
        servicePeople: peopleRes?.servicePeople || [],
        combinationSummary: peopleRes?.combinationSummary || [],
        tree: peopleRes?.tree || {},
      });
      setAdminUsers(adminsRes?.adminUsers || []);
    } catch (err) {
      setError(err.message || "Unable to load admin dashboard.");
    } finally {
      setLoading(false);
    }
  }, [isAdmin, isSuperAdmin, setError, user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Keep selected area forms inside the admin's accessible areas
  useEffect(() => {
    if (!catalogSites.length) return;
    const defaultSite = catalogSites[0];
    setServiceForm((prev) =>
      catalogSites.includes(prev.siteArea) ? prev : { ...prev, siteArea: defaultSite, serviceType: "", serviceName: "", locationName: "" }
    );
    setServiceExplorer((prev) =>
      catalogSites.includes(prev.siteArea) ? prev : { ...prev, siteArea: defaultSite }
    );
    setCatalogLocationForm((prev) =>
      catalogSites.includes(prev.siteArea) ? prev : { ...prev, siteArea: defaultSite }
    );
    setCatalogServiceForm((prev) =>
      catalogSites.includes(prev.siteArea) ? prev : { ...prev, siteArea: defaultSite, serviceType: "" }
    );
    if (activeSection.startsWith("site:")) {
      const activeSiteName = activeSection.slice(5);
      if (!catalogSites.includes(activeSiteName)) setActiveSection("home");
    }
  }, [activeSection, catalogSites]);

  useEffect(() => {
    if (!selectedTicket || !isAdmin) {
      setEvents([]);
      return;
    }

    setEventsLoading(true);
    getTicketEvents(selectedTicket.id)
      .then((res) => setEvents(res.events || []))
      .catch(() => setEvents([]))
      .finally(() => setEventsLoading(false));
  }, [selectedTicket, isAdmin]);

  useEffect(() => {
    if (activeSection === "service") loadServicePeopleData();
  }, [activeSection, loadServicePeopleData]);

  useEffect(() => {
    setSelectedTicket(null);
  }, [activeSection]);

  useEffect(() => {
    const typeNames = Object.keys(selectedCatalogServices);
    const nextType = typeNames.includes(catalogServiceInspector.serviceType)
      ? catalogServiceInspector.serviceType
      : typeNames[0] || "";
    const nextNames = selectedCatalogServices[nextType] || [];
    const nextName = nextNames.includes(catalogServiceInspector.serviceName)
      ? catalogServiceInspector.serviceName
      : nextNames[0] || "";
    if (nextType !== catalogServiceInspector.serviceType || nextName !== catalogServiceInspector.serviceName) {
      setCatalogServiceInspector({ serviceType: nextType, serviceName: nextName });
    }
  }, [selectedCatalogServices, catalogServiceInspector.serviceType, catalogServiceInspector.serviceName]);

  useEffect(() => {
    if (!serviceExplorerTree.length) return;
    if (serviceExplorerTree.some((site) => site.siteArea === serviceExplorer.siteArea)) return;
    const first = serviceExplorerTree[0];
    setServiceExplorer({
      siteArea: first.siteArea,
      serviceType: first.serviceTypes[0]?.serviceType || "",
      serviceName: first.serviceTypes[0]?.services[0]?.serviceName || "",
    });
  }, [serviceExplorer.siteArea, serviceExplorerTree]);

  async function runAction(actionFn, fallbackError) {
    setError("");
    setMessage("");
    try {
      await actionFn();
    } catch (err) {
      setError(err.message || fallbackError);
    }
  }

  const onCreateServicePerson = (event) => {
    event.preventDefault();
    runAction(async () => {
      const res = await createServicePerson(serviceForm);
      setMessage(res.message || "Service person registered.");
      setServiceForm((prev) => ({
        ...prev, fullName: "", email: "", password: "", serviceName: "", locationName: "",
      }));
      await loadData();
    }, "Unable to register service person.");
  };

  const onAddCatalogLocation = (event) => {
    event.preventDefault();
    runAction(async () => {
      const res = await addCatalogLocation(catalogLocationForm);
      setCatalog(res.catalog || catalog);
      setCatalogLocationForm((prev) => ({ ...prev, locationName: "" }));
      setMessage(res.message || "Location added.");
    }, "Unable to add location.");
  };

  const onAddCatalogService = (event) => {
    event.preventDefault();
    runAction(async () => {
      const res = await addCatalogService(catalogServiceForm);
      setCatalog(res.catalog || catalog);
      setServiceForm((prev) => ({
        ...prev,
        siteArea: catalogServiceForm.siteArea,
        serviceType: catalogServiceForm.serviceType,
        serviceName: catalogServiceForm.serviceName,
      }));
      setCatalogLocationForm((prev) => ({ ...prev, siteArea: catalogServiceForm.siteArea }));
      setCatalogServiceForm((prev) => ({ ...prev, serviceName: "", timeLimitValue: 0, timeLimitUnit: "hours" }));
      setMessage(res.message || "Service added.");
    }, "Unable to add service.");
  };

  const onUpdateCatalogServiceTimeLimit = (serviceType, serviceName, timeLimitValue, timeLimitUnit) =>
    runAction(async () => {
      const res = await updateCatalogServiceTimeLimit({
        siteArea: catalogLocationForm.siteArea, serviceType, serviceName, timeLimitValue, timeLimitUnit,
      });
      setCatalog(res.catalog || catalog);
      setServiceTimeLimitDrafts((prev) => ({
        ...prev,
        [getServiceTimeLimitKey(catalogLocationForm.siteArea, serviceType, serviceName)]: {
          timeLimitValue: Math.max(0, Number(timeLimitValue) || 0),
          timeLimitUnit: normalizeTimeLimitUnit(timeLimitUnit),
        },
      }));
      setMessage(res.message || "Service time limit updated.");
    }, "Unable to update service time limit.");

  const onDeleteCatalogLocation = (locationName) =>
    runAction(async () => {
      const res = await deleteCatalogLocation({ siteArea: catalogLocationForm.siteArea, locationName });
      setCatalog(res.catalog || catalog);
      setMessage(res.message || "Location deleted.");
    }, "Unable to delete location.");

  const onDeleteCatalogService = (serviceType, serviceName) =>
    runAction(async () => {
      const res = await deleteCatalogService({ siteArea: catalogLocationForm.siteArea, serviceType, serviceName });
      setCatalog(res.catalog || catalog);
      setMessage(res.message || "Service deleted.");
    }, "Unable to delete service.");

  const onCreateAdmin = (event) => {
    event.preventDefault();
    runAction(async () => {
      const res = await registerAdmin(adminForm);
      setMessage(res.message || "Admin registered.");
      setAdminForm({ fullName: "", email: "", password: "", role: "admin_user" });
      await loadData();
    }, "Unable to register admin.");
  };

  const onDeleteServicePerson = (id) =>
    runAction(async () => {
      const res = await deleteServicePerson(id);
      setMessage(res.message || "Service person deleted.");
      setDeletePersonId("");
      await loadData();
    }, "Unable to delete service person.");

  if (!isAdmin) {
    return (
      <div className="admin-access-shell">
        <div className="admin-access-card">
          <div className="admin-access-badge">Admin View Only</div>
          <h1>This React portal is available for admin roles only.</h1>
          <p>Login worked, but this interface intentionally exposes only the administrator perspective.</p>
          <MDBBtn color="danger" onClick={onLogout}>Sign out</MDBBtn>
        </div>
      </div>
    );
  }

  const summary = summaryFor(tickets);
  const currentSite = activeSection.startsWith("site:") ? activeSection.slice(5) : null;
  const visibleTickets = currentSite ? tickets.filter((item) => item.siteArea === currentSite) : tickets;
  const escalatedTickets = tickets.filter((item) => Number(item.escalationLevel) > 0 || Number(item.reopenCount) > 0);
  const needle = String(searchTerm || "").trim().toLowerCase();
  const searchedTickets = (activeSection === "escalations" ? escalatedTickets : visibleTickets).filter((ticket) => {
    if (!needle) return true;
    return [
      ticket.ticketNumber, ticket.siteArea, ticket.serviceType, ticket.serviceName,
      ticket.locationName, ticket.status, ticket.requestedBy, ticket.assignedPerson?.fullName,
    ].filter(Boolean).some((val) => String(val).toLowerCase().includes(needle));
  });

  const serviceTypes = sortOptionsOthersLast(Object.keys(catalog.serviceCatalog?.[serviceForm.siteArea] || {}));
  const serviceNames =
    serviceForm.serviceType === ALL_SERVICES_OPTION
      ? []
      : sortOptionsOthersLast(catalog.serviceCatalog?.[serviceForm.siteArea]?.[serviceForm.serviceType] || []);
  const locations = sortOptionsOthersLast(catalog.locationCatalog?.[serviceForm.siteArea] || []);
  const catalogServiceTypes = sortOptionsOthersLast(Object.keys(catalog.serviceCatalog?.[catalogServiceForm.siteArea] || {}));
  const selectedInspectorServiceMeta =
    selectedCatalogServiceMeta?.[catalogServiceInspector.serviceType]?.[catalogServiceInspector.serviceName] || null;

  const selectedSiteNode =
    serviceExplorerTree.find((site) => site.siteArea === serviceExplorer.siteArea) || serviceExplorerTree[0];
  const selectedTypeNode =
    selectedSiteNode?.serviceTypes.find((type) => type.serviceType === serviceExplorer.serviceType) ||
    selectedSiteNode?.serviceTypes[0];
  const selectedServiceNode =
    selectedTypeNode?.services.find((service) => service.serviceName === serviceExplorer.serviceName) ||
    selectedTypeNode?.services[0];

  const peopleBySite = catalogSites.map((siteArea) => ({
    siteArea,
    count: servicePeopleData.servicePeople.filter((p) => p.siteArea === siteArea).length,
  }));
  const deleteCandidates = servicePeopleData.servicePeople
    .slice()
    .sort((a, b) => `${a.siteArea}${a.serviceType}${a.fullName}`.localeCompare(`${b.siteArea}${b.serviceType}${b.fullName}`));
  const selectedDeletePerson = deleteCandidates.find((p) => String(p.id) === String(deletePersonId)) || null;

  const isTicketSection = activeSection === "escalations" || Boolean(currentSite);
  const showTicketPanel = isTicketSection && Boolean(selectedTicket);
  // Operational details / ticket list removed from Home screen for all profiles.
  // Escalations renders its own embedded TicketListPanel inside its Tickets tab.
  const shouldShowTicketList = Boolean(currentSite) && catalogSites.length > 0;

  const analyticsAreas = ["All Areas", ...catalogSites];
  const analyticsFiltered = analyticsArea === "All Areas" ? tickets : tickets.filter((t) => t.siteArea === analyticsArea);
  const analyticsStatusCounts = countBy(analyticsFiltered, (t) => t.status || "Unknown");
  const analyticsSummary = {
    total: analyticsFiltered.length,
    open: analyticsStatusCounts.Open || 0,
    hold: analyticsStatusCounts.Hold || 0,
    resolved: analyticsStatusCounts.Resolved || 0,
    cancelled: analyticsStatusCounts.Cancelled || 0,
    closed: (analyticsStatusCounts.Resolved || 0) + (analyticsStatusCounts.Cancelled || 0),
    escalated: analyticsFiltered.filter((t) => Number(t.escalationLevel) > 0 || Number(t.reopenCount) > 0).length,
  };
  const areaAnalytics = aggregateTicketsByArea(tickets, catalogSites).sort((a, b) => b.total - a.total);
  const analyticsPeriodRows =
    analyticsView === "year"
      ? aggregateTicketsByPeriod(analyticsFiltered, (d) => String(d.getFullYear()), (d) => String(d.getFullYear()))
      : analyticsView === "month" || analyticsView === "all"
        ? aggregateTicketsByPeriod(analyticsFiltered, toMonthKey, formatMonthLabel)
        : analyticsView === "week"
          ? aggregateTicketsByPeriod(analyticsFiltered, (d) => toDateKey(startOfWeek(d)), formatWeekLabel)
          : aggregateTicketsByPeriod(analyticsFiltered, toDateKey, formatDayLabel);
  const analyticsSummaryCards = [
    { label: "Today", value: summarizeRecentTickets(tickets, 1) },
    { label: "This week", value: summarizeRecentTickets(tickets, 7) },
    { label: "This month", value: summarizeRecentTickets(tickets, 30) },
    { label: "This year", value: summarizeRecentTickets(tickets, 365) },
  ];

  async function exportAnalyticsReport() {
    const adminDirectoryRows = buildAdminDirectoryRows(adminUsers);
    const servicePeopleDirectoryRows = buildServicePeopleDirectoryRows(servicePeopleData.servicePeople || []);
    await runAction(async () => {
      const blob = await downloadAnalyticsWorkbook({
        title: "Official Analytics Overview",
        subtitle: "Lloyds Metals & Energy Ltd. - MY COMPLAIN Official Analytics Workbook",
        metaRows: [
          { label: "Prepared For", value: `${user.fullName} (${titleCase(user.role)})` },
          { label: "Generated On", value: formatDate(new Date()) },
          { label: "Coverage", value: isSuperAdmin ? "All areas (Super Admin)" : `Assigned areas: ${catalogSites.join(", ") || "None"}` },
        ],
        summaryRows: [
          { label: "Total tickets", value: summary.total },
          { label: "Open tickets", value: summary.open },
          { label: "Hold tickets", value: summary.hold },
          { label: "Resolved tickets", value: summary.resolved },
          { label: "Cancelled tickets", value: summary.cancelled },
          { label: "Escalated tickets", value: summary.escalated },
          { label: "Assigned tickets", value: summary.assigned },
          { label: "Active admin users", value: adminDirectoryRows.length },
          { label: "Service people records", value: servicePeopleDirectoryRows.length },
        ],
        overallStatusRows: buildOverallStatusRows({ ...summary, closed: summary.resolved + summary.cancelled }),
        areaRows: buildAreaChartRows(areaAnalytics),
        yearlyRows: aggregateTicketsByPeriod(tickets, (d) => String(d.getFullYear()), (d) => String(d.getFullYear())),
        monthlyRows: aggregateTicketsByPeriod(tickets, toMonthKey, formatMonthLabel),
        weeklyRows: aggregateTicketsByPeriod(tickets, (d) => toDateKey(startOfWeek(d)), formatWeekLabel),
        dailyRows: aggregateTicketsByPeriod(tickets, toDateKey, formatDayLabel),
        adminRows: adminDirectoryRows,
        servicePeopleRows: servicePeopleDirectoryRows,
        serviceMappingRows: buildServiceCombinationRows(servicePeopleData.combinationSummary || []),
        rawTicketRows: buildRawTicketAnalyticsRows(tickets),
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "ticket-analytics-report.xlsx";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      setMessage("Analytics Excel file generated.");
    }, "Unable to generate analytics report.");
  }

  const hasNoAssignedAreas = !isSuperAdmin && Array.isArray(liveAssignedAreas) && catalogSites.length === 0;

  return (
    <div className="admin-shell">
      <PortalSidebar
        variant="admin"
        subtitle={isSuperAdmin ? "Super admin panel" : "Area admin panel"}
        items={navItems}
        activeKey={activeSection}
        onSelect={setActiveSection}
        isOpen={sidebarOpen}
      />

      <main className="admin-content">
        <header className="admin-topbar">
          <div className="admin-topbar-left">
            <MDBBtn color="dark" className="admin-menu-button" onClick={() => setSidebarOpen((v) => !v)}>
              <MDBIcon fas icon="bars" />
            </MDBBtn>
          </div>
          <div className="admin-topbar-meta">
            {isTicketSection && catalogSites.length > 0 ? (
              <label className="topbar-search">
                <MDBIcon fas icon="magnifying-glass" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={
                    activeSection === "escalations"
                      ? "Search escalated tickets"
                      : currentSite ? `Search ${currentSite} tickets` : "Search tickets"
                  }
                />
              </label>
            ) : null}
            <TopbarAccountBar
              userName={user.fullName}
              userRoleLabel={isSuperAdmin ? "Super Admin" : "Area Admin"}
              onRefresh={loadData}
              refreshDisabled={loading}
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
          <LoadingPanel text="Loading admin dashboard from backend..." />
        ) : hasNoAssignedAreas ? (
          <section className="surface-card" style={{ padding: "32px", textAlign: "center" }}>
            <MDBIcon fas icon="shield-halved" style={{ fontSize: "2rem", color: "#c81e27", marginBottom: "12px" }} />
            <h3 style={{ margin: "0 0 8px" }}>No facility areas assigned</h3>
            <p style={{ margin: 0, color: "var(--text-muted)" }}>
              Your administrator account has not been assigned any facility areas yet. Please contact the Super Admin to assign your access areas.
            </p>
          </section>
        ) : (
          <section className={`admin-main-grid ${showTicketPanel ? "with-detail-panel" : "without-detail-panel"}`}>
            <div className="admin-primary-column">
              {!isSuperAdmin && catalogSites.length > 0 && activeSection === "home" ? (
                <div className="gov-scope-banner">
                  <span>
                    <MDBIcon fas icon="location-dot" className="me-2" style={{ color: "#c81e27" }} />
                    Showing data &amp; configuration for your assigned areas:
                  </span>
                  <div className="gov-chip-row">
                    {catalogSites.map((area) => (
                      <span key={area} className="gov-area-chip">{area}</span>
                    ))}
                  </div>
                </div>
              ) : null}

              {activeSection === "home" ? <OverviewSection summary={summary} catalogSites={catalogSites} /> : null}

              {activeSection === "analytics" ? (
                <AnalyticsSection
                  tickets={analyticsFiltered}
                  allTickets={tickets}
                  catalogSites={catalogSites}
                  analyticsAreas={analyticsAreas}
                  analyticsArea={analyticsArea}
                  setAnalyticsArea={setAnalyticsArea}
                  analyticsView={analyticsView}
                  setAnalyticsView={setAnalyticsView}
                  analyticsSummary={analyticsSummary}
                  areaAnalytics={areaAnalytics}
                  analyticsTrendRows={analyticsPeriodRows.slice(0, 8).reverse()}
                  analyticsSummaryCards={analyticsSummaryCards}
                  analyticsPeriodRows={analyticsPeriodRows}
                  onExport={exportAnalyticsReport}
                />
              ) : null}

              {currentSite ? <SiteOverviewSection currentSite={currentSite} visibleTickets={visibleTickets} /> : null}

              {activeSection === "escalations" ? (
                <EscalationsSection
                  tickets={tickets}
                  escalatedTickets={escalatedTickets}
                  searchedTickets={searchedTickets}
                  selectedTicketId={selectedTicket?.id}
                  onSelectTicket={(ticket) => setSelectedTicket((cur) => (cur?.id === ticket.id ? null : ticket))}
                  areas={accessibleAreas}
                  isSuperAdmin={isSuperAdmin}
                  setError={setError}
                  setMessage={setMessage}
                />
              ) : null}

              {activeSection === "catalog" ? (
                <CatalogSection
                  catalogSites={catalogSites}
                  catalogServiceTypes={catalogServiceTypes}
                  catalogLocationForm={catalogLocationForm}
                  setCatalogLocationForm={setCatalogLocationForm}
                  catalogServiceForm={catalogServiceForm}
                  setCatalogServiceForm={setCatalogServiceForm}
                  selectedCatalogLocations={selectedCatalogLocations}
                  selectedCatalogServices={selectedCatalogServices}
                  catalogServiceInspector={catalogServiceInspector}
                  setCatalogServiceInspector={setCatalogServiceInspector}
                  selectedInspectorServiceMeta={selectedInspectorServiceMeta}
                  serviceTimeLimitDrafts={serviceTimeLimitDrafts}
                  setServiceTimeLimitDrafts={setServiceTimeLimitDrafts}
                  onAddCatalogLocation={onAddCatalogLocation}
                  onAddCatalogService={onAddCatalogService}
                  onDeleteCatalogLocation={onDeleteCatalogLocation}
                  onDeleteCatalogService={onDeleteCatalogService}
                  onUpdateCatalogServiceTimeLimit={onUpdateCatalogServiceTimeLimit}
                />
              ) : null}

              {activeSection === "service" ? (
                <ServiceGroupSection
                  catalogSites={catalogSites}
                  servicePeople={servicePeopleData.servicePeople || []}
                  servicePeopleLoading={servicePeopleLoading}
                  peopleBySite={peopleBySite}
                  selectedSiteNode={selectedSiteNode}
                  selectedTypeNode={selectedTypeNode}
                  selectedServiceNode={selectedServiceNode}
                  setServiceExplorer={setServiceExplorer}
                  onSelectSite={(siteArea) => {
                    const siteNode = serviceExplorerTree.find((site) => site.siteArea === siteArea);
                    setServiceExplorer({
                      siteArea,
                      serviceType: siteNode?.serviceTypes[0]?.serviceType || "",
                      serviceName: siteNode?.serviceTypes[0]?.services[0]?.serviceName || "",
                    });
                  }}
                  adminForm={adminForm}
                  setAdminForm={setAdminForm}
                  onCreateAdmin={onCreateAdmin}
                  serviceForm={serviceForm}
                  setServiceForm={setServiceForm}
                  serviceTypes={serviceTypes}
                  serviceNames={serviceNames}
                  locations={locations}
                  onCreateServicePerson={onCreateServicePerson}
                  deleteCandidates={deleteCandidates}
                  deletePersonId={deletePersonId}
                  setDeletePersonId={setDeletePersonId}
                  selectedDeletePerson={selectedDeletePerson}
                  onDeleteServicePerson={onDeleteServicePerson}
                  isSuperAdmin={isSuperAdmin}
                />
              ) : null}

              {isSuperAdmin && activeSection === "superadmin" ? (
                <SuperAdminSection
                  currentUserId={user.id}
                  adminUsers={adminUsers}
                  areas={allAreas.length ? allAreas : accessibleAreas}
                  onReload={loadData}
                  setError={setError}
                  setMessage={setMessage}
                />
              ) : null}

              {shouldShowTicketList ? (
                <TicketListPanel
                  title={
                    activeSection === "escalations"
                      ? "Escalated tickets"
                      : currentSite ? `${currentSite} tickets` : "Latest service tickets"
                  }
                  tickets={searchedTickets}
                  limit={activeSection === "home" ? 8 : 12}
                  selectedTicketId={selectedTicket?.id}
                  onToggle={(ticket) => setSelectedTicket((cur) => (cur?.id === ticket.id ? null : ticket))}
                />
              ) : null}
            </div>

            {showTicketPanel ? (
              <TicketDetailPanel
                ticket={selectedTicket}
                events={events}
                eventsLoading={eventsLoading}
                onClose={() => setSelectedTicket(null)}
              />
            ) : null}
          </section>
        )}
      </main>
    </div>
  );
}
