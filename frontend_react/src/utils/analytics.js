import { formatDate, formatDateOnly, titleCase } from "./formatters";

export function countBy(items, keyFn) {
  return items.reduce((acc, item) => {
    const key = keyFn(item);
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

export function getTicketDate(ticket) {
  const rawValue = ticket?.createdAt || ticket?.updatedAt;
  if (!rawValue) return null;
  const parsed = new Date(rawValue);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function padNumber(value) {
  return String(value).padStart(2, "0");
}

export function toDateKey(date) {
  return `${date.getFullYear()}-${padNumber(date.getMonth() + 1)}-${padNumber(date.getDate())}`;
}

export function toMonthKey(date) {
  return `${date.getFullYear()}-${padNumber(date.getMonth() + 1)}`;
}

export function startOfWeek(date) {
  const result = new Date(date);
  const day = result.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  result.setHours(0, 0, 0, 0);
  result.setDate(result.getDate() + diff);
  return result;
}

export function endOfWeek(date) {
  const result = new Date(date);
  result.setDate(result.getDate() + 6);
  return result;
}

export function formatDayLabel(value) {
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(value);
}

export function formatMonthLabel(value) {
  return new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(value);
}

export function formatWeekLabel(value) {
  const weekStart = startOfWeek(value);
  const weekEnd = endOfWeek(weekStart);
  return `${formatDayLabel(weekStart)} - ${formatDayLabel(weekEnd)}`;
}

function emptyPeriodRow() {
  return { total: 0, open: 0, hold: 0, resolved: 0, cancelled: 0, closed: 0, escalated: 0, assigned: 0 };
}

export function aggregateTicketsByPeriod(tickets, keyBuilder, labelBuilder) {
  const map = new Map();

  tickets.forEach((ticket) => {
    const date = getTicketDate(ticket);
    if (!date) return;

    const key = keyBuilder(date);
    const existing = map.get(key) || { key, label: labelBuilder(date), ...emptyPeriodRow() };

    existing.total += 1;
    const status = String(ticket.status || "").toLowerCase();
    if (status === "open") existing.open += 1;
    if (status === "hold") existing.hold += 1;
    if (status === "resolved") existing.resolved += 1;
    if (status === "cancelled") existing.cancelled += 1;
    existing.closed = existing.resolved + existing.cancelled;
    if (Number(ticket.escalationLevel) > 0 || Number(ticket.reopenCount) > 0) existing.escalated += 1;
    if (ticket.assignedPerson) existing.assigned += 1;

    map.set(key, existing);
  });

  return Array.from(map.values()).sort((a, b) => b.key.localeCompare(a.key));
}

export function aggregateTicketsByArea(tickets, areas) {
  return areas.map((siteArea) => {
    const areaTickets = tickets.filter((t) => (t.siteArea || "Unknown") === siteArea);
    const statuses = countBy(areaTickets, (t) => t.status || "Unknown");
    return {
      area: siteArea,
      total: areaTickets.length,
      open: statuses.Open || 0,
      hold: statuses.Hold || 0,
      resolved: statuses.Resolved || 0,
      cancelled: statuses.Cancelled || 0,
      closed: (statuses.Resolved || 0) + (statuses.Cancelled || 0),
      escalated: areaTickets.filter((t) => Number(t.escalationLevel) > 0 || Number(t.reopenCount) > 0).length,
    };
  });
}

export function summarizeRecentTickets(tickets, days) {
  const cutoff = new Date();
  cutoff.setHours(0, 0, 0, 0);
  cutoff.setDate(cutoff.getDate() - (days - 1));
  return tickets.filter((t) => {
    const date = getTicketDate(t);
    return date && date >= cutoff;
  }).length;
}

export function summaryFor(tickets) {
  const statuses = countBy(tickets, (item) => item.status || "Unknown");
  const sites = countBy(tickets, (item) => item.siteArea || "Unknown");
  const services = countBy(tickets, (item) => `${item.serviceType} / ${item.serviceName}`);

  return {
    total: tickets.length,
    open: statuses.Open || 0,
    hold: statuses.Hold || 0,
    resolved: statuses.Resolved || 0,
    cancelled: statuses.Cancelled || 0,
    escalated: tickets.filter((item) => Number(item.escalationLevel) > 0).length,
    assigned: tickets.filter((item) => item.assignedPerson).length,
    sites,
    topServices: Object.entries(services).sort((a, b) => b[1] - a[1]).slice(0, 5),
  };
}

function buildSharePercent(value, total) {
  if (!total) return 0;
  return Number(((value / total) * 100).toFixed(1));
}

export function buildOverallStatusRows(summary) {
  const total = summary.total || 0;
  return [
    ["Open", summary.open || 0],
    ["Hold", summary.hold || 0],
    ["Resolved", summary.resolved || 0],
    ["Cancelled", summary.cancelled || 0],
    ["Closed", summary.closed || 0],
    ["Escalated", summary.escalated || 0],
    ["Assigned", summary.assigned || 0],
  ].map(([status, value]) => ({
    status,
    total: value,
    sharePct: buildSharePercent(value, total),
    pieShare: `${buildSharePercent(value, total)}% of total tickets`,
  }));
}

export function buildAreaChartRows(areaAnalytics) {
  const totalTickets = areaAnalytics.reduce((sum, row) => sum + row.total, 0);
  return areaAnalytics.map((item) => ({
    ...item,
    areaSharePct: buildSharePercent(item.total, totalTickets),
  }));
}

export function buildRawTicketAnalyticsRows(tickets) {
  return tickets.map((ticket) => ({
    ticketNumber: ticket.ticketNumber || `Ticket #${ticket.id}`,
    id: ticket.id,
    siteArea: ticket.siteArea || "-",
    serviceType: ticket.serviceType || "-",
    serviceName: ticket.serviceName || "-",
    locationName: ticket.locationName || "-",
    requestedBy: ticket.requestedBy || "-",
    status: ticket.status || "-",
    escalationLevel: Number(ticket.escalationLevel) || 0,
    reopenCount: Number(ticket.reopenCount) || 0,
    isEscalated: Number(ticket.escalationLevel) > 0 || Number(ticket.reopenCount) > 0 ? "Yes" : "No",
    assignedPerson: ticket.assignedPerson?.fullName || "-",
    assignedEmail: ticket.assignedPerson?.email || "-",
    createdDate: formatDateOnly(ticket.createdAt),
    createdAt: formatDate(ticket.createdAt),
    updatedAt: formatDate(ticket.updatedAt),
    pendingServiceStatus: ticket.pendingServiceStatus || "-",
    pendingServiceRemark: ticket.pendingServiceRemark || "-",
    adminRemark: ticket.adminRemark || "-",
    remarks: ticket.remarks || "-",
  }));
}

export function buildAdminDirectoryRows(adminUsers) {
  return adminUsers.map((admin) => ({
    id: admin.id,
    fullName: admin.fullName || "-",
    email: admin.email || "-",
    role: titleCase(admin.role || "-"),
  }));
}

export function buildServicePeopleDirectoryRows(servicePeople) {
  return servicePeople.map((person) => ({
    id: person.id,
    fullName: person.fullName || "-",
    email: person.email || "-",
    siteArea: person.siteArea || "-",
    serviceType: person.serviceType || "-",
    serviceName: person.serviceName || "All Services",
    locationName: person.locationName || "All Locations",
    active: person.active ? "Active" : "Inactive",
    createdAt: formatDate(person.createdAt),
  }));
}

export function buildServiceCombinationRows(combinationSummary) {
  return combinationSummary.map((item) => ({
    siteArea: item.siteArea || "-",
    serviceType: item.serviceType || "-",
    serviceName: item.serviceName || "-",
    locationName: item.locationName || "-",
    peopleCount: item.peopleCount || 0,
    peopleNames: (item.people || []).map((person) => person.fullName).join(", ") || "-",
  }));
}

function uniqueValues(values) {
  return Array.from(new Set(values.filter(Boolean)));
}

export function buildServiceExplorer(servicePeople) {
  return uniqueValues(servicePeople.map((p) => p.siteArea)).map((siteArea) => {
    const sitePeople = servicePeople.filter((p) => p.siteArea === siteArea);
    const serviceTypes = uniqueValues(sitePeople.map((p) => p.serviceType)).map((serviceType) => {
      const typePeople = sitePeople.filter((p) => p.serviceType === serviceType);
      const services = uniqueValues(typePeople.map((p) => p.serviceName || "General Assignment")).map(
        (serviceName) => {
          const members = typePeople.filter((p) => (p.serviceName || "General Assignment") === serviceName);
          const locations = uniqueValues(members.map((p) => p.locationName || "All Locations")).map(
            (locationName) => {
              const locMembers = members.filter((p) => (p.locationName || "All Locations") === locationName);
              return { locationName, members: locMembers, count: locMembers.length };
            }
          );
          return { serviceName, count: members.length, members, locations };
        }
      );
      return { serviceType, count: typePeople.length, members: typePeople, services };
    });
    return { siteArea, count: sitePeople.length, serviceTypes };
  });
}
