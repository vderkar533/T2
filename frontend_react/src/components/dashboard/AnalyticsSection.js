import React, { useMemo, useState } from "react";
import { MDBIcon } from "mdb-react-ui-kit";
import {
  AnalyticsHeroCard,
  AreaAnalyticsRow,
  CategoryDonutCard,
  EscalationDistributionCard,
  GroupedTrendBarCard,
  ResolutionHealthCard,
  StatusAnalyticsBarCard,
} from "../analytics/AnalyticsCharts";
import AnalyticsTableCard from "../analytics/AnalyticsTableCard";
import {
  aggregateTicketsByArea,
  countBy,
  getTicketDate,
  startOfWeek,
  toDateKey,
  toMonthKey,
} from "../../utils/analytics";
import { titleCase } from "../../utils/formatters";

const ANALYTICS_VIEWS = [
  ["all", "All Time"],
  ["year", "Year"],
  ["month", "Month"],
  ["week", "Week"],
  ["day", "Day"],
];

const SECTION_TABS = [
  { id: "overview", label: "Overview", icon: "chart-column" },
  { id: "table", label: "Data Table", icon: "table" },
];

const SHORT_MONTH_FMT = new Intl.DateTimeFormat("en-IN", { month: "short", year: "2-digit" });
const SHORT_DAY_FMT = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });

function filterTicketsByPeriod(tickets, view) {
  if (!view || view === "all") return tickets;
  const now = new Date();
  now.setHours(0, 0, 0, 0);

  return tickets.filter((ticket) => {
    const dt = getTicketDate(ticket);
    if (!dt) return false;
    if (view === "day") {
      return toDateKey(dt) === toDateKey(now);
    }
    if (view === "week") {
      return startOfWeek(dt).getTime() === startOfWeek(now).getTime();
    }
    if (view === "month") {
      return dt.getFullYear() === now.getFullYear() && dt.getMonth() === now.getMonth();
    }
    if (view === "year") {
      return dt.getFullYear() === now.getFullYear();
    }
    return true;
  });
}

function buildTrendBuckets(tickets, view) {
  const now = new Date();

  if (view === "all" || view === "month") {
    const buckets = [];
    for (let i = 11; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = toMonthKey(d);
      buckets.push({
        key,
        shortLabel: SHORT_MONTH_FMT.format(d),
        fullLabel: d.toLocaleDateString("en-IN", { month: "long", year: "numeric" }),
        total: 0,
        open: 0,
        hold: 0,
        resolved: 0,
        cancelled: 0,
      });
    }
    const map = new Map(buckets.map((b) => [b.key, b]));
    tickets.forEach((t) => {
      const d = getTicketDate(t);
      if (!d) return;
      const bucket = map.get(toMonthKey(d));
      if (!bucket) return;
      bucket.total += 1;
      const status = String(t.status || "").toLowerCase();
      if (status === "open") bucket.open += 1;
      if (status === "hold") bucket.hold += 1;
      if (status === "resolved") bucket.resolved += 1;
      if (status === "cancelled") bucket.cancelled += 1;
    });
    return {
      title: "Monthly Ticket Trend",
      subtitle: `Last 12 months overview • ${tickets.length} ${tickets.length === 1 ? "ticket" : "tickets"}`,
      badgeLabel: "Month-wise",
      rows: buckets,
    };
  }

  if (view === "year") {
    const map = new Map();
    tickets.forEach((t) => {
      const d = getTicketDate(t);
      if (!d) return;
      const key = String(d.getFullYear());
      const bucket = map.get(key) || {
        key,
        shortLabel: key,
        fullLabel: key,
        total: 0,
        open: 0,
        hold: 0,
        resolved: 0,
        cancelled: 0,
      };
      bucket.total += 1;
      const status = String(t.status || "").toLowerCase();
      if (status === "open") bucket.open += 1;
      if (status === "hold") bucket.hold += 1;
      if (status === "resolved") bucket.resolved += 1;
      if (status === "cancelled") bucket.cancelled += 1;
      map.set(key, bucket);
    });
    return {
      title: "Yearly Ticket Trend",
      subtitle: `Year-over-year volume • ${tickets.length} ${tickets.length === 1 ? "ticket" : "tickets"}`,
      badgeLabel: "Year-wise",
      rows: Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key)),
    };
  }

  if (view === "week") {
    const buckets = [];
    for (let i = 7; i >= 0; i -= 1) {
      const d = new Date(now);
      d.setDate(d.getDate() - i * 7);
      const start = startOfWeek(d);
      const key = toDateKey(start);
      buckets.push({
        key,
        shortLabel: SHORT_DAY_FMT.format(start),
        fullLabel: `Week of ${SHORT_DAY_FMT.format(start)}`,
        total: 0,
        open: 0,
        hold: 0,
        resolved: 0,
        cancelled: 0,
      });
    }
    const map = new Map(buckets.map((b) => [b.key, b]));
    tickets.forEach((t) => {
      const d = getTicketDate(t);
      if (!d) return;
      const bucket = map.get(toDateKey(startOfWeek(d)));
      if (!bucket) return;
      bucket.total += 1;
      const status = String(t.status || "").toLowerCase();
      if (status === "open") bucket.open += 1;
      if (status === "hold") bucket.hold += 1;
      if (status === "resolved") bucket.resolved += 1;
      if (status === "cancelled") bucket.cancelled += 1;
    });
    return {
      title: "Weekly Ticket Trend",
      subtitle: `Last 8 weeks overview • ${tickets.length} ${tickets.length === 1 ? "ticket" : "tickets"}`,
      badgeLabel: "Week-wise",
      rows: buckets,
    };
  }

  // Day view -> last 14 days
  const buckets = [];
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const key = toDateKey(d);
    buckets.push({
      key,
      shortLabel: SHORT_DAY_FMT.format(d),
      fullLabel: d.toLocaleDateString("en-IN", { dateStyle: "medium" }),
      total: 0,
      open: 0,
      hold: 0,
      resolved: 0,
      cancelled: 0,
    });
  }
  const map = new Map(buckets.map((b) => [b.key, b]));
  tickets.forEach((t) => {
    const d = getTicketDate(t);
    if (!d) return;
    const bucket = map.get(toDateKey(d));
    if (!bucket) return;
    bucket.total += 1;
    const status = String(t.status || "").toLowerCase();
    if (status === "open") bucket.open += 1;
    if (status === "hold") bucket.hold += 1;
    if (status === "resolved") bucket.resolved += 1;
    if (status === "cancelled") bucket.cancelled += 1;
  });
  return {
    title: "Daily Ticket Trend",
    subtitle: `Last 14 days overview • ${tickets.length} ${tickets.length === 1 ? "ticket" : "tickets"}`,
    badgeLabel: "Day-wise",
    rows: buckets,
  };
}

export default function AnalyticsSection({
  tickets = [],
  allTickets = [],
  catalogSites = [],
  analyticsAreas,
  analyticsArea,
  setAnalyticsArea,
  analyticsView,
  setAnalyticsView,
  analyticsSummary: fallbackSummary,
  areaAnalytics: fallbackAreaAnalytics,
  analyticsPeriodRows,
  onExport,
}) {
  const [activeTab, setActiveTab] = useState("overview");

  const periodLabel = ANALYTICS_VIEWS.find(([key]) => key === analyticsView)?.[1] || "All Time";
  const areaLabel = analyticsArea === "All Areas" ? "global" : analyticsArea.toLowerCase();

  const scopedTickets = useMemo(
    () => filterTicketsByPeriod(tickets, analyticsView),
    [tickets, analyticsView]
  );

  const summary = useMemo(() => {
    if (!tickets.length && fallbackSummary) return fallbackSummary;
    const statusCounts = countBy(scopedTickets, (t) => t.status || "Unknown");
    const open = statusCounts.Open || 0;
    const hold = statusCounts.Hold || 0;
    const resolved = statusCounts.Resolved || 0;
    const cancelled = statusCounts.Cancelled || 0;
    return {
      total: scopedTickets.length,
      open,
      hold,
      pending: open + hold,
      resolved,
      cancelled,
      closed: resolved + cancelled,
      escalated: scopedTickets.filter((t) => Number(t.escalationLevel) > 0 || Number(t.reopenCount) > 0).length,
      reopened: scopedTickets.filter((t) => Number(t.reopenCount) > 0).length,
    };
  }, [scopedTickets, tickets.length, fallbackSummary]);

  const categoryItems = useMemo(() => {
    const counts = countBy(scopedTickets, (t) => t.serviceType || "Others");
    return Object.entries(counts)
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count);
  }, [scopedTickets]);

  const escalationLevels = useMemo(() => {
    let l0 = 0;
    let l1 = 0;
    let l2 = 0;
    let l3Plus = 0;
    scopedTickets.forEach((t) => {
      const lvl = Number(t.escalationLevel) || 0;
      if (lvl >= 3) l3Plus += 1;
      else if (lvl === 2) l2 += 1;
      else if (lvl === 1) l1 += 1;
      else l0 += 1;
    });
    return [
      { key: "l3", badge: "L3+ Critical", count: l3Plus, tone: "critical" },
      { key: "l2", badge: "L2 High", count: l2, tone: "high" },
      { key: "l1", badge: "L1 Escalated", count: l1, tone: "medium" },
      { key: "l0", badge: "L0 Normal", count: l0, tone: "low" },
    ];
  }, [scopedTickets]);

  const trendChartData = useMemo(
    () => buildTrendBuckets(tickets, analyticsView),
    [tickets, analyticsView]
  );

  const areaRows = useMemo(() => {
    if (!catalogSites.length) return fallbackAreaAnalytics || [];
    const base = analyticsView === "all" ? allTickets : filterTicketsByPeriod(allTickets, analyticsView);
    return aggregateTicketsByArea(base, catalogSites).sort((a, b) => b.total - a.total);
  }, [allTickets, analyticsView, catalogSites, fallbackAreaAnalytics]);

  const maxAreaTotal = Math.max(...areaRows.map((item) => item.total), 1);
  const pendingCount = summary.pending ?? (summary.open || 0) + (summary.hold || 0);
  const resolutionRate = summary.total ? Math.round((summary.resolved / summary.total) * 100) : 0;

  return (
    <section className="an-dashboard-wrap">
      {/* Header row matching reference screenshot */}
      <div className="an-top-header">
        <div className="an-top-title">
          <h3>Dashboard Analytics</h3>
          <div className="analytics-chip-group an-area-chips">
            {analyticsAreas.map((area) => (
              <button
                key={area}
                type="button"
                className={`stage-chip an-chip ${analyticsArea === area ? "active" : ""}`}
                onClick={() => setAnalyticsArea(area)}
              >
                {area}
              </button>
            ))}
          </div>
        </div>

        <div className="an-top-controls">
          <div className="an-period-toggle" role="group" aria-label="Time granularity">
            {ANALYTICS_VIEWS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`an-period-btn ${analyticsView === key ? "active" : ""}`}
                onClick={() => setAnalyticsView(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="gov-tabs an-mode-tabs" role="tablist" aria-label="Analytics view mode">
            {SECTION_TABS.map((tab) => (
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

          <button className="an-export-btn" type="button" onClick={onExport}>
            <MDBIcon fas icon="file-excel" />
            <span>Export</span>
          </button>
        </div>
      </div>

      {/* Row 1: 4 Pastel Hero KPI Cards */}
      <div className="an-hero-kpi-grid">
        <AnalyticsHeroCard
          label="Total Tickets"
          value={summary.total}
          subtitle={`${periodLabel} • ${areaLabel} ticket volume`}
          tone="blue"
          icon="file-lines"
        />
        <AnalyticsHeroCard
          label="Resolved Tickets"
          value={summary.resolved}
          subtitle={`${periodLabel} • ${summary.closed} resolved & closed`}
          tone="green"
          icon="circle-check"
        />
        <AnalyticsHeroCard
          label="Pending Tickets"
          value={pendingCount}
          subtitle={`${summary.open} open • ${summary.hold} on hold`}
          tone="amber"
          icon="clock"
        />
        <AnalyticsHeroCard
          label="Resolution Rate"
          value={`${resolutionRate}%`}
          subtitle={`${summary.escalated} escalated • ${summary.reopened || 0} reopened`}
          tone="gold"
          icon="star"
        />
      </div>

      {activeTab === "overview" ? (
        <>
          {/* Row 2: 3-Column Insight Grid */}
          <div className="an-insights-grid">
            <CategoryDonutCard items={categoryItems} total={summary.total} />
            <ResolutionHealthCard summary={summary} />
            <EscalationDistributionCard levels={escalationLevels} total={summary.total} />
          </div>

          {/* Row 3: Asymmetric Trend + Status Analytics Grid */}
          <div className="an-charts-grid">
            <GroupedTrendBarCard
              title={trendChartData.title}
              subtitle={trendChartData.subtitle}
              badgeLabel={trendChartData.badgeLabel}
              rows={trendChartData.rows}
            />
            <StatusAnalyticsBarCard
              total={summary.total}
              pending={pendingCount}
              resolved={summary.resolved}
            />
          </div>

          {/* Row 4: Facility Area Volume Breakdown */}
          {areaRows.length > 0 ? (
            <div className="an-chart-card">
              <div className="an-card-head">
                <div className="an-card-title-group">
                  <span className="an-card-title-icon indigo">
                    <MDBIcon fas icon="building" />
                  </span>
                  <div>
                    <h4>Area Breakdown</h4>
                    <p>Ticket volume across facility areas ({periodLabel})</p>
                  </div>
                </div>
                <span className="an-badge-pill subtle">{areaRows.length} areas</span>
              </div>
              <div className="an-area-grid">
                {areaRows.map((row) => (
                  <AreaAnalyticsRow key={row.area} row={row} maxValue={maxAreaTotal} />
                ))}
              </div>
            </div>
          ) : null}
        </>
      ) : (
        <AnalyticsTableCard
          title={`${analyticsView === "all" ? "Monthly" : titleCase(analyticsView)} wise analytics (${analyticsArea})`}
          rows={analyticsPeriodRows}
        />
      )}
    </section>
  );
}
