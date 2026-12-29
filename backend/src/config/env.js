const crypto = require("crypto");
const path = require("path");
require("dotenv").config();

function parseBoolean(value, fallback = false) {
  if (value === undefined || value === null || value === "") return fallback;
  return ["1", "true", "yes", "y"].includes(String(value).trim().toLowerCase());
}

function parsePositiveInt(value, fallback) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : fallback;
}

const isProduction = String(process.env.NODE_ENV || "").toLowerCase() === "production";

let jwtSecret = String(process.env.COMPLAINT_JWT_SECRET || "").trim();
if (!jwtSecret || jwtSecret.length < 32 || jwtSecret === "complaint-sso-change-this-secret") {
  jwtSecret = crypto.randomBytes(48).toString("hex");
  console.warn(
    "[security] COMPLAINT_JWT_SECRET is missing or weak; using an ephemeral random secret for this process. Set a 32+ char secret in backend/.env."
  );
}

const rawAllowedOrigins = [
  process.env.PORTAL_FRONTEND_URL,
  process.env.COMPLAINT_FRONTEND_URL,
  ...(process.env.CORS_ORIGINS || "").split(","),
  "https://myassist.lloyds.in",
  "http://myassist.lloyds.in",
  "http://myassist.lloyds.in:85",
  "http://45.114.143.183:85",
  "http://45.114.143.183:86",
  "http://45.114.143.183:83",
  ...(isProduction ? [] : ["http://localhost:3000", "http://localhost:85", "http://127.0.0.1:3000", "http://127.0.0.1:85"]),
];

const allowedCorsOrigins = new Set(
  rawAllowedOrigins
    .map((origin) => String(origin || "").trim().replace(/\/+$/, ""))
    .filter(Boolean)
);

function normalizeBaseUrl(value) {
  return String(value || "").trim().replace(/\/+$/, "");
}

function uniqueUrls(urls) {
  return Array.from(new Set(urls.map((u) => String(u || "").trim()).filter(Boolean)));
}

const ssoApiBaseUrl = normalizeBaseUrl(
  process.env.SSO_API_BASE_URL || "https://myassist.lloyds.in:98"
);
const legacySsoApiBaseUrl = normalizeBaseUrl(
  process.env.LEGACY_SSO_API_BASE_URL || "http://45.114.143.183:83"
);
const ssoApiBaseUrls = uniqueUrls([ssoApiBaseUrl, legacySsoApiBaseUrl]);

const normalUserAuthApiUrls = uniqueUrls([
  process.env.NORMAL_USER_AUTH_API_URL,
  ...ssoApiBaseUrls.map((base) => `${base}/api/auth/login`),
]);
const normalUserAuthRefreshApiUrls = uniqueUrls([
  process.env.NORMAL_USER_AUTH_REFRESH_API_URL,
  ...ssoApiBaseUrls.map((base) => `${base}/api/auth/refresh`),
]);
const normalUserAuthLogoutApiUrls = uniqueUrls([
  process.env.NORMAL_USER_AUTH_LOGOUT_API_URL,
  ...ssoApiBaseUrls.map((base) => `${base}/api/auth/logout`),
]);
const portalAuthMeUrls = uniqueUrls([
  process.env.SSO_VALIDATE_URL,
  ...ssoApiBaseUrls.map((base) => `${base}/api/auth/me`),
]);
const normalUserAuthHealthUrls = uniqueUrls(
  ssoApiBaseUrls.map((base) => `${base}/health`)
);
const ssoLookupUrls = uniqueUrls([
  process.env.SSO_LOOKUP_URL,
  ...ssoApiBaseUrls.map((base) => `${base}/api/auth/lookup`),
]);

module.exports = {
  isProduction,
  port: parsePositiveInt(process.env.PORT, 5003),
  host: process.env.HOST || "0.0.0.0",
  trustProxy: parseBoolean(process.env.TRUST_PROXY, false),
  allowedCorsOrigins,
  qrDownloadDir: path.resolve(__dirname, "../../../flutter_facility/qr_download"),
  appReleaseApkPath: path.resolve(__dirname, "../../../flutter_facility/QR/app-release.apk"),
  uploadsDir: process.env.UPLOADS_DIR
    ? path.resolve(process.env.UPLOADS_DIR)
    : path.resolve(__dirname, "../../uploads"),
  ssoApiBaseUrl,
  legacySsoApiBaseUrl,
  ssoApiBaseUrls,
  normalUserAuthHealthUrl: normalUserAuthHealthUrls[0],
  normalUserAuthHealthUrls,
  normalUserAuthApiUrl: normalUserAuthApiUrls[0],
  normalUserAuthApiUrls,
  normalUserAuthRefreshApiUrl: normalUserAuthRefreshApiUrls[0],
  normalUserAuthRefreshApiUrls,
  normalUserAuthLogoutApiUrl: normalUserAuthLogoutApiUrls[0],
  normalUserAuthLogoutApiUrls,
  portalAuthMeUrl: portalAuthMeUrls[0],
  portalAuthMeUrls,
  ssoLookupUrl: ssoLookupUrls[0],
  ssoLookupUrls,
  portalAllowInsecureTls: parseBoolean(process.env.PORTAL_ALLOW_INSECURE_TLS, false),
  portalTimeoutMs: parsePositiveInt(process.env.PORTAL_TIMEOUT_MS, 15000),
  jwtSecret,
  jwtTtlSeconds: parsePositiveInt(process.env.COMPLAINT_JWT_TTL_SECONDS, 3600),
  otpSecret: process.env.OTP_HMAC_SECRET || jwtSecret,
  otpTtlMs: parsePositiveInt(process.env.OTP_TTL_MS, 10 * 60 * 1000),
  otpMaxAttempts: parsePositiveInt(process.env.OTP_MAX_ATTEMPTS, 5),
  requireAuthForLegacyClients: parseBoolean(process.env.REQUIRE_AUTH_FOR_LEGACY_CLIENTS, false),
  enableDebugEndpoints: parseBoolean(process.env.ENABLE_DEBUG_ENDPOINTS, false),
  superAdminEmail: process.env.SUPER_ADMIN_EMAIL || process.env.ADMIN_NOTIFY_EMAIL || "",
  adminNotifyEmail: process.env.ADMIN_NOTIFY_EMAIL || "",
  escalationMonitorIntervalMs: parsePositiveInt(process.env.ESCALATION_INTERVAL_MS, 60 * 1000),
  escalationLevelCc: {
    1: (process.env.ESCALATION_CC_L1 || "vvd@lloyds.in").split(",").map((s) => s.trim()).filter(Boolean),
    2: (process.env.ESCALATION_CC_L2 || "vvd@lloyds.in").split(",").map((s) => s.trim()).filter(Boolean),
    3: (process.env.ESCALATION_CC_L3 || "vvd@lloyds.in").split(",").map((s) => s.trim()).filter(Boolean),
  },
  db: {
    server: process.env.DB_SERVER || process.env.DB_HOST,
    port: parsePositiveInt(process.env.DB_PORT, 1433),
    database: process.env.DB_DATABASE || process.env.DB_NAME || "facility_management",
    user: process.env.DB_USER || "sa",
    password: process.env.DB_PASSWORD || "",
    encrypt: parseBoolean(process.env.DB_ENCRYPT, true),
    trustServerCertificate: parseBoolean(process.env.DB_TRUST_SERVER_CERTIFICATE, true),
    trustedConnection: parseBoolean(process.env.DB_TRUSTED_CONNECTION, false),
    connectionLimit: parsePositiveInt(process.env.DB_CONNECTION_LIMIT, 10),
  },
  smtp: {
    host: process.env.SMTP_HOST || "",
    port: parsePositiveInt(process.env.SMTP_PORT, 587),
    secure: parseBoolean(process.env.SMTP_SECURE, false),
    user: process.env.SMTP_USER || "",
    pass: process.env.SMTP_PASS || "",
    from: process.env.MAIL_FROM || process.env.SMTP_USER || "",
  },
  parseBoolean,
};
