const { DEFAULT_SITE_AREAS } = require("../config/catalog");
const { createHttpError } = require("./errors");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EMPLOYEE_ID_RE = /^\d{1,20}$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ADMIN_ROLES = new Set(["admin_user", "admin", "super_admin"]);
const STAFF_ROLES = new Set(["admin_user", "admin", "super_admin", "service_person"]);
const TICKET_STATUSES = new Set(["Open", "Hold", "Resolved", "Cancelled"]);
const SERVICE_REQUEST_STATUSES = new Set(["Hold", "Resolved", "Not Resolved"]);

function isValidEmail(value) {
  const email = String(value || "").trim();
  return email.length <= 120 && EMAIL_RE.test(email);
}

function isValidEmployeeId(value) {
  return EMPLOYEE_ID_RE.test(String(value ?? "").trim());
}

function isValidDateOfBirth(value) {
  const dateStr = String(value ?? "").trim();
  if (!ISO_DATE_RE.test(dateStr)) return false;
  const dt = new Date(`${dateStr}T00:00:00Z`);
  return !Number.isNaN(dt.getTime()) && dt.toISOString().slice(0, 10) === dateStr;
}

function assertValidSiteArea(siteArea) {
  if (!DEFAULT_SITE_AREAS.includes(siteArea)) {
    throw createHttpError(400, "Valid siteArea is required.");
  }
}

function parsePositiveId(value, fieldName = "id") {
  const str = String(value ?? "").trim();
  if (!/^\d+$/.test(str)) {
    throw createHttpError(400, `Valid numeric ${fieldName} is required.`);
  }
  const num = Number(str);
  if (!Number.isSafeInteger(num) || num <= 0) {
    throw createHttpError(400, `Valid numeric ${fieldName} is required.`);
  }
  return num;
}

function sanitizeText(value, { maxLength = 2000, required = false, fieldName = "field" } = {}) {
  const text = String(value ?? "").replace(/\0/g, "").trim();
  if (required && !text) {
    throw createHttpError(400, `${fieldName} is required.`);
  }
  if (text.length > maxLength) {
    throw createHttpError(400, `${fieldName} must be at most ${maxLength} characters.`);
  }
  return text;
}

function assertValidPassword(value, { minLength = 6, maxLength = 128 } = {}) {
  const pwd = String(value ?? "");
  if (pwd.length < minLength || pwd.length > maxLength) {
    throw createHttpError(400, `Password must be between ${minLength} and ${maxLength} characters.`);
  }
  return pwd;
}

function stripHeaderInjection(value) {
  return String(value ?? "").replace(/[\r\n]+/g, " ").trim();
}

module.exports = {
  ADMIN_ROLES,
  SERVICE_REQUEST_STATUSES,
  STAFF_ROLES,
  TICKET_STATUSES,
  assertValidPassword,
  assertValidSiteArea,
  isValidDateOfBirth,
  isValidEmail,
  isValidEmployeeId,
  parsePositiveId,
  sanitizeText,
  stripHeaderInjection,
};
