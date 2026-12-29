const { siteColors } = require("../config/catalog");

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function normalizeOptionalText(value) {
  if (value === undefined || value === null) return null;
  const normalized = String(value).trim();
  return normalized || null;
}

function normalizeCatalogText(value) {
  return String(value || "").trim().replace(/\s+/g, " ");
}

function optionalText(value, fallback = "-") {
  if (value === undefined || value === null) return fallback;
  const text = String(value).trim();
  return text || fallback;
}

function isAdminRole(role) {
  return ["admin_user", "admin", "super_admin"].includes(String(role || "").toLowerCase());
}

function isSuperAdminRole(role) {
  return String(role || "").toLowerCase() === "super_admin";
}

function normalizeSsoRole(role) {
  const normalized = String(role || "").trim().toLowerCase();
  if (["employee", "user", "normal_user", "normal user"].includes(normalized)) return "normal_user";
  if (["admin", "admin_user", "super_admin"].includes(normalized)) return normalized;
  if (normalized === "service_person" || normalized === "service person") return "service_person";
  return "";
}

function normalizeTimeLimitUnit(value) {
  return String(value || "").trim().toLowerCase() === "minutes" ? "minutes" : "hours";
}

function buildTimeLimitMinutes(limitValue, limitUnit) {
  const normalizedValue = Math.max(0, Number(limitValue) || 0);
  if (normalizedValue <= 0) return 0;
  return normalizeTimeLimitUnit(limitUnit) === "minutes" ? normalizedValue : normalizedValue * 60;
}

function buildTimeLimitHours(limitMinutes) {
  const normalizedMinutes = Math.max(0, Number(limitMinutes) || 0);
  if (normalizedMinutes <= 0) return 0;
  return Math.ceil(normalizedMinutes / 60);
}

function formatTimeLimit(limitValue, limitUnit) {
  const normalizedValue = Math.max(0, Number(limitValue) || 0);
  if (normalizedValue <= 0) return "Not configured";
  return `${normalizedValue} ${normalizeTimeLimitUnit(limitUnit) === "minutes" ? "minute(s)" : "hour(s)"}`;
}

function formatTimeLimitFromMinutes(limitMinutes) {
  const normalizedMinutes = Math.max(0, Number(limitMinutes) || 0);
  if (normalizedMinutes <= 0) return "Not configured";
  if (normalizedMinutes % 60 === 0) return formatTimeLimit(normalizedMinutes / 60, "hours");
  return formatTimeLimit(normalizedMinutes, "minutes");
}

function getTimeLimitConfigFromRow(row) {
  const legacyHours = Math.max(0, Number(row?.time_limit_hours) || 0);
  const timeLimitValue = Math.max(0, Number(row?.time_limit_value) || 0);
  const timeLimitUnit = normalizeTimeLimitUnit(row?.time_limit_unit);

  if (timeLimitValue > 0) {
    const timeLimitMinutes = buildTimeLimitMinutes(timeLimitValue, timeLimitUnit);
    return {
      timeLimitValue,
      timeLimitUnit,
      timeLimitMinutes,
      timeLimitHours: buildTimeLimitHours(timeLimitMinutes),
    };
  }

  return {
    timeLimitValue: legacyHours,
    timeLimitUnit: "hours",
    timeLimitMinutes: legacyHours * 60,
    timeLimitHours: legacyHours,
  };
}

function parseCatalogTimeLimitPayload(body = {}) {
  if (body.timeLimitValue !== undefined || body.timeLimitUnit !== undefined) {
    const timeLimitUnit = normalizeTimeLimitUnit(body.timeLimitUnit);
    const timeLimitValue = Math.min(100000, Math.max(0, Number(body.timeLimitValue) || 0));
    const timeLimitMinutes = buildTimeLimitMinutes(timeLimitValue, timeLimitUnit);
    return {
      timeLimitValue,
      timeLimitUnit,
      timeLimitMinutes,
      timeLimitHours: buildTimeLimitHours(timeLimitMinutes),
    };
  }

  const timeLimitHours = Math.min(10000, Math.max(0, Number(body.timeLimitHours) || 0));
  return {
    timeLimitValue: timeLimitHours,
    timeLimitUnit: "hours",
    timeLimitMinutes: timeLimitHours * 60,
    timeLimitHours,
  };
}

function buildSlaDueAt(limitMinutes, baseDate = new Date()) {
  const minutes = Number(limitMinutes) || 0;
  if (minutes <= 0) return null;
  const dueAt = new Date(baseDate);
  dueAt.setMinutes(dueAt.getMinutes() + minutes);
  return dueAt;
}

function buildTicketNumber(siteArea, id) {
  const prefix = String(siteArea || "TKT").substring(0, 3).toUpperCase();
  const now = new Date();
  const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  return `${prefix}-${ymd}-${String(id).padStart(5, "0")}`;
}

function isOthersOption(value) {
  const v = String(value || "").trim().toLowerCase();
  return v === "others" || v === "other";
}

function compareOthersLast(a, b) {
  const aOther = isOthersOption(a);
  const bOther = isOthersOption(b);
  if (aOther !== bOther) return aOther ? 1 : -1;
  return String(a || "").localeCompare(String(b || ""), undefined, { sensitivity: "base" });
}

function sortUnique(values) {
  return Array.from(new Set(values.filter(Boolean))).sort(compareOthersLast);
}

function mapDbUser(row) {
  return {
    id: row.id,
    employeeId: row.external_employee_id || null,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    departmentName: row.department_name || "",
  };
}

function mapTicket(row) {
  const assignedId = row.assigned_sp_id !== undefined ? row.assigned_sp_id : row.assigned_person_id;
  return {
    id: row.id,
    ticketNumber: row.ticket_number,
    siteArea: row.site_area,
    serviceType: row.service_type,
    serviceName: row.service_name,
    locationName: row.location_name,
    remarks: row.remarks,
    status: row.status,
    adminRemark: row.admin_remark,
    pendingServiceStatus: row.pending_service_status,
    pendingServiceRemark: row.pending_service_remark,
    pendingServiceUpdatedAt: row.pending_service_updated_at,
    assignedPerson: assignedId
      ? {
          id: assignedId,
          fullName: row.assigned_person_name,
          email: row.assigned_person_email,
        }
      : null,
    reopenCount: row.reopen_count ?? 0,
    escalationLevel: row.escalation_level ?? 0,
    slaLimitHours: row.sla_limit_hours ?? 0,
    slaLimitMinutes: row.sla_limit_minutes ?? 0,
    slaDueAt: row.sla_due_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    requestedBy: row.requested_by,
    requestedByEmail: row.requested_by_email,
    siteColor: siteColors[row.site_area] || "#c62828",
  };
}

function mapServicePerson(row) {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    siteArea: row.site_area,
    serviceType: row.service_type,
    serviceName: row.service_name,
    locationName: row.location_name,
    active: !!row.active,
    isAvailable: row.is_available === undefined ? true : Boolean(Number(row.is_available)),
    createdAt: row.created_at,
  };
}

function mapAdminDirectoryUser(row) {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
  };
}

module.exports = {
  buildSlaDueAt,
  buildTicketNumber,
  buildTimeLimitHours,
  buildTimeLimitMinutes,
  compareOthersLast,
  formatTimeLimit,
  formatTimeLimitFromMinutes,
  getTimeLimitConfigFromRow,
  isAdminRole,
  isSuperAdminRole,
  mapAdminDirectoryUser,
  mapDbUser,
  mapServicePerson,
  mapTicket,
  normalizeCatalogText,
  normalizeEmail,
  normalizeOptionalText,
  normalizeSsoRole,
  normalizeTimeLimitUnit,
  optionalText,
  parseCatalogTimeLimitPayload,
  sortUnique,
};
