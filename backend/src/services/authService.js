const https = require("https");
const axios = require("axios");
const pool = require("../db");
const env = require("../config/env");
const { sendEmail } = require("../email");
const { createComplaintJwt } = require("../middleware/auth");
const { ensureUserAuthSchema } = require("./schemaService");
const { getAdminAssignedAreas, setAdminAssignedAreas } = require("./areaService");
const { TempStore } = require("../utils/tempStore");
const {
  hashOtp,
  hashPassword,
  makeOtpCode,
  makeSessionToken,
  verifyOtp,
  verifyPassword,
} = require("../utils/crypto");
const { createHttpError } = require("../utils/errors");
const {
  isAdminRole,
  mapDbUser,
  normalizeEmail,
  normalizeOptionalText,
  normalizeSsoRole,
} = require("../utils/formatters");
const { isValidEmail } = require("../utils/validation");

const sessionRefreshTokens = new TempStore(24 * 60 * 60 * 1000, 1);
const passwordResetCodes = new TempStore(env.otpTtlMs, env.otpMaxAttempts);
const registrationCodes = new TempStore(env.otpTtlMs, env.otpMaxAttempts);

function buildPortalAuthAxiosOptions(token) {
  const options = {
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    timeout: env.portalTimeoutMs,
    proxy: false,
  };
  if (env.portalAllowInsecureTls) {
    options.httpsAgent = new https.Agent({ rejectUnauthorized: false });
  }
  return options;
}

async function callExternalSsoApi(method, url, { body = undefined, token = "" } = {}) {
  const options = buildPortalAuthAxiosOptions(token);
  try {
    const response = await axios({
      method,
      url,
      data: body,
      ...options,
    });
    const payload = response.data;
    if (payload && typeof payload === "object" && payload.success === false) {
      const errMessage = payload.message || `External SSO request failed (HTTP ${response.status}).`;
      console.error("[external-auth:rejected]", { url, status: response.status, message: errMessage });
      throw createHttpError(response.status >= 400 ? response.status : 400, errMessage);
    }
    return { status: response.status, payload };
  } catch (error) {
    if (error.name === "AppError") throw error;

    const status = error.response?.status;
    const responseBody = error.response?.data;
    const upstreamMessage =
      (responseBody && typeof responseBody === "object" ? responseBody.message : null) || null;
    const code = error.code || error.cause?.code || null;

    if (status) {
      console.error("[external-auth:rejected]", {
        url,
        status,
        message: upstreamMessage || error.message,
      });
      throw createHttpError(
        status,
        upstreamMessage || `External SSO request failed (HTTP ${status}).`
      );
    }

    console.error("[external-auth:error]", { url, code, message: error.message });
    const isTimeout = code === "ECONNABORTED" || code === "ETIMEDOUT";
    const err = createHttpError(
      isTimeout ? 504 : 502,
      isTimeout
        ? `Lloyds Metals SSO service timed out (${url}).`
        : `Unable to reach Lloyds Metals SSO service (${code || "network error"}).`
    );
    err.expose = true;
    throw err;
  }
}

function getOriginSafe(url) {
  try {
    return new URL(url).origin;
  } catch {
    return env.ssoApiBaseUrl;
  }
}

function shouldFallbackSsoError(error, { allowAuthStatusFallback = false } = {}) {
  const status = Number(error?.status) || 0;
  // Network / timeout / TLS errors (no HTTP status or 502/504 created by callExternalSsoApi)
  if (!status || status >= 500 || status === 404 || status === 405) return true;
  if (allowAuthStatusFallback && (status === 401 || status === 403)) return true;
  return false;
}

function prioritizeUrlsByBase(urls, preferredBaseUrl) {
  const list = Array.isArray(urls) ? urls.filter(Boolean) : [];
  if (!preferredBaseUrl) return list;
  const normalized = String(preferredBaseUrl).trim().replace(/\/+$/, "");
  const preferred = list.filter((u) => getOriginSafe(u) === normalized);
  const rest = list.filter((u) => getOriginSafe(u) !== normalized);
  return [...preferred, ...rest];
}

function buildEndpointUrls(apiPath, preferredBaseUrl = "") {
  const bases = preferredBaseUrl
    ? [
        String(preferredBaseUrl).trim().replace(/\/+$/, ""),
        ...env.ssoApiBaseUrls.filter((b) => b !== String(preferredBaseUrl).trim().replace(/\/+$/, "")),
      ]
    : env.ssoApiBaseUrls;
  return Array.from(new Set(bases.map((base) => `${base}${apiPath}`)));
}

async function callExternalSsoWithFallback(
  method,
  urls,
  { body = undefined, token = "", allowAuthStatusFallback = false } = {}
) {
  const candidates = Array.from(new Set((Array.isArray(urls) ? urls : [urls]).filter(Boolean)));
  if (!candidates.length) {
    throw createHttpError(500, "No External SSO endpoints are configured.");
  }

  let lastError = null;
  for (let i = 0; i < candidates.length; i += 1) {
    const url = candidates[i];
    const hasNext = i < candidates.length - 1;
    try {
      const result = await callExternalSsoApi(method, url, { body, token });
      return { ...result, usedUrl: url, usedBaseUrl: getOriginSafe(url) };
    } catch (error) {
      lastError = error;
      if (hasNext && shouldFallbackSsoError(error, { allowAuthStatusFallback })) {
        console.warn("[external-auth:fallback]", {
          failedUrl: url,
          nextUrl: candidates[i + 1],
          status: error.status || null,
          message: error.message,
        });
        continue;
      }
      throw error;
    }
  }

  throw lastError;
}

async function fetchOptionalEmployeeLookup({ employeeId, email } = {}, preferredBaseUrl = "") {
  const cleanId = String(employeeId || "").trim();
  const cleanEmail = normalizeEmail(email);
  const body = cleanId ? { employeeId: cleanId } : cleanEmail ? { email: cleanEmail } : null;
  if (!body) return null;
  try {
    const urls = prioritizeUrlsByBase(env.ssoLookupUrls, preferredBaseUrl);
    const { payload } = await callExternalSsoWithFallback("POST", urls, {
      body,
      allowAuthStatusFallback: true,
    });
    const data = unwrapSsoEnvelope(payload);
    return data && typeof data === "object" ? data : null;
  } catch (error) {
    console.warn("[external-auth:optional-lookup-failed]", {
      employeeId: cleanId || null,
      email: cleanEmail || null,
      message: error.message,
    });
    return null;
  }
}

function unwrapSsoEnvelope(payload) {
  if (payload && typeof payload === "object" && "data" in payload && payload.data !== undefined) {
    return payload.data;
  }
  return payload;
}

function decodeJwtPayloadSafe(token) {
  try {
    const payload = token.split(".")[1];
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return {};
  }
}

async function findNormalUserBySsoIdentity({ employeeId, email }) {
  const clauses = [];
  const params = [];
  if (employeeId) {
    clauses.push("external_employee_id = ?");
    params.push(employeeId);
  }
  if (email) {
    clauses.push("email = ?");
    params.push(email);
  }
  if (!clauses.length) return null;

  const [rows] = await pool.query(
    `SELECT id, full_name, email, role, external_employee_id, department_name
     FROM users
     WHERE role = 'normal_user' AND (${clauses.join(" OR ")})
     ORDER BY CASE WHEN external_employee_id = ? THEN 1 ELSE 0 END DESC
     LIMIT 1`,
    [...params, employeeId || ""]
  );
  return rows[0] || null;
}

async function findAdminUsersByEmail(email) {
  const [rows] = await pool.query(
    "SELECT id, full_name, email, role, password FROM users WHERE LOWER(email) = LOWER(?) AND role IN ('admin_user', 'admin', 'super_admin') ORDER BY id DESC",
    [email]
  );
  return rows;
}

async function ensureNormalUser(externalUser) {
  await ensureUserAuthSchema();
  const employeeId = normalizeOptionalText(externalUser.employeeId || externalUser.userId || externalUser.id);
  const email =
    normalizeEmail(externalUser.email) ||
    (employeeId ? normalizeEmail(`${employeeId}@myassist.local`) : "");
  const fullName = normalizeOptionalText(externalUser.fullName || externalUser.name) || email || employeeId;
  const departmentName = normalizeOptionalText(externalUser.departmentName || externalUser.department);
  const role = normalizeSsoRole(externalUser.role) || "normal_user";

  if (!email) {
    throw createHttpError(401, "SSO user must include email or employeeId.");
  }

  const existingUser = await findNormalUserBySsoIdentity({ employeeId, email });
  if (existingUser) {
    await pool.query(
      "UPDATE users SET full_name = ?, email = ?, department_name = ?, role = ?, external_employee_id = ? WHERE id = ?",
      [fullName, email, departmentName, role, employeeId, existingUser.id]
    );
    return {
      ...mapDbUser(existingUser),
      employeeId: employeeId || existingUser.external_employee_id || null,
      fullName,
      email,
      role,
      departmentName,
      externalProfile: externalUser,
      created: false,
    };
  }

  const [result] = await pool.query(
    "INSERT INTO users (external_employee_id, full_name, email, password, role, department_name) VALUES (?, ?, ?, ?, ?, ?)",
    [employeeId, fullName, email, "external-auth", role, departmentName]
  );
  return {
    id: result.insertId,
    employeeId,
    fullName,
    email,
    role,
    departmentName,
    externalProfile: externalUser,
    created: true,
  };
}

function mapExternalNormalUser(payload, fallbackEmail) {
  const source = payload?.user || payload?.data?.user || payload?.data || payload || {};
  return {
    employeeId: source.employeeId || source.employee_id || source.id || null,
    fullName: source.name || source.fullName || source.full_name || source.employeeName || fallbackEmail,
    email: source.email || fallbackEmail,
    departmentName: source.departmentName || source.department_name || null,
    userType: source.userType || source.user_type || "Employee",
  };
}

function getRefreshToken(payload) {
  return (
    payload?.refreshToken ||
    payload?.refresh_token ||
    payload?.data?.refreshToken ||
    payload?.data?.refresh_token ||
    payload?.tokens?.refreshToken ||
    payload?.tokens?.refresh_token ||
    null
  );
}

function mapSsoPayloadToUser(payload) {
  const source = payload?.user || payload?.data?.user || payload?.profile || payload?.data || payload || {};
  const role =
    normalizeSsoRole(source.role || source.userRole || source.user_role || source.user_type || source.userType) ||
    "normal_user";
  const email = normalizeEmail(source.email || source.username || source.mail);
  const employeeId = source.employeeId || source.employee_id || source.userId || source.user_id || source.id || null;
  const name =
    source.name || source.fullName || source.full_name || source.employeeName || source.displayName || email;
  const departmentName = source.departmentName || source.department_name || source.department || null;

  return {
    id: employeeId,
    employeeId,
    fullName: name,
    name,
    email,
    departmentName,
    department: departmentName,
    role,
  };
}

async function loginWithSsoToken(token) {
  if (!token) {
    throw createHttpError(401, "SSO session not found.");
  }

  let payload;
  try {
    const result = await callExternalSsoWithFallback("GET", env.portalAuthMeUrls, {
      token,
      allowAuthStatusFallback: true,
    });
    payload = result.payload;
  } catch (error) {
    console.error("[sso:validate-error]", {
      urls: env.portalAuthMeUrls,
      status: error.status || null,
      message: error.message,
    });
    if (error.status === 401) {
      throw createHttpError(401, "Invalid Portal Token");
    }
    const err = createHttpError(
      502,
      `The Portal SSO services could not be reached (${error.status || "network error"}). Please ensure the SSO API is running.`
    );
    err.expose = true;
    throw err;
  }

  const ssoUser = mapSsoPayloadToUser(payload?.user || payload);
  if (!ssoUser.email && !ssoUser.employeeId) {
    throw createHttpError(401, "Invalid SSO user.");
  }

  const user = await ensureNormalUser({
    ...ssoUser,
    role: normalizeSsoRole(ssoUser.role) || "normal_user",
    fullName: ssoUser.fullName || ssoUser.name || ssoUser.email,
  });

  const sessionId = makeSessionToken();
  const refreshToken = makeSessionToken();
  const complaintJwt = createComplaintJwt(user, sessionId);
  sessionRefreshTokens.set(sessionId, { refreshToken, userId: user.id, role: user.role, createdAt: Date.now() });

  return {
    user: {
      id: user.id,
      employeeId: user.employeeId || user.id,
      name: ssoUser.name || user.fullName,
      fullName: user.fullName || ssoUser.name,
      email: user.email,
      role: normalizeSsoRole(user.role) || "normal_user",
      departmentName: ssoUser.departmentName || user.departmentName || "",
      department: ssoUser.departmentName || user.departmentName || "",
    },
    sessionId,
    token: complaintJwt,
    refreshToken,
  };
}

async function loginNormalUser(identifier, password) {
  const cleanIdentifier = String(identifier ?? "").trim();
  const isEmailLogin = isValidEmail(cleanIdentifier);
  const normalizedEmail = isEmailLogin ? normalizeEmail(cleanIdentifier) : "";
  const loginBody = isEmailLogin
    ? { email: normalizedEmail, password }
    : { employeeId: cleanIdentifier, password };

  const { payload, usedBaseUrl } = await callExternalSsoWithFallback(
    "POST",
    env.normalUserAuthApiUrls,
    {
      body: loginBody,
      allowAuthStatusFallback: true,
    }
  );

  const data = unwrapSsoEnvelope(payload) || {};
  const fallbackEmail = isEmailLogin ? normalizedEmail : `${cleanIdentifier}@myassist.local`;
  const externalUser = {
    ...mapExternalNormalUser(data, fallbackEmail),
    employeeId: data?.user?.employeeId || (isEmailLogin ? null : cleanIdentifier),
    role: "normal_user",
  };

  // Preserve real email if provided; keep empty fallback clean inside ensureNormalUser
  if (data?.user && typeof data.user.email === "string" && data.user.email.trim()) {
    externalUser.email = data.user.email.trim();
  }

  // Optional /api/auth/lookup enrichment when profile fields are missing or generic
  const needsProfileLookup =
    !externalUser.email ||
    externalUser.email.endsWith("@myassist.local") ||
    !externalUser.departmentName ||
    !externalUser.fullName ||
    externalUser.fullName === cleanIdentifier ||
    externalUser.fullName === fallbackEmail;

  if (needsProfileLookup) {
    const lookupProfile = await fetchOptionalEmployeeLookup(
      { employeeId: externalUser.employeeId, email: externalUser.email || normalizedEmail },
      usedBaseUrl
    );
    if (lookupProfile) {
      const mappedLookup = mapExternalNormalUser(lookupProfile, "");
      if (mappedLookup.fullName && mappedLookup.fullName !== cleanIdentifier) {
        externalUser.fullName = mappedLookup.fullName;
      }
      if (mappedLookup.employeeId && !externalUser.employeeId) {
        externalUser.employeeId = mappedLookup.employeeId;
      }
      if (mappedLookup.email) {
        externalUser.email = mappedLookup.email;
      }
      if (mappedLookup.departmentName) {
        externalUser.departmentName = mappedLookup.departmentName;
      }
    }
  }

  const user = await ensureNormalUser(externalUser);
  const sessionId = makeSessionToken();
  const refreshToken = getRefreshToken(data) || getRefreshToken(payload);
  const externalAccessToken = data?.accessToken || payload?.accessToken || null;
  const expiresIn = Number(data?.expiresIn) || null;
  const token = createComplaintJwt(user, sessionId);

  if (refreshToken) {
    sessionRefreshTokens.set(sessionId, {
      refreshToken,
      externalAccessToken,
      sourceBaseUrl: usedBaseUrl,
      userId: user.id,
      role: "normal_user",
      externalAuth: true,
      createdAt: Date.now(),
    });
  }

  return {
    user,
    sessionId,
    token,
    refreshToken: refreshToken || null,
    expiresIn,
  };
}

async function refreshNormalUserSession(refreshToken, sessionId = null) {
  const candidate = String(refreshToken || "").trim();
  if (!candidate) {
    throw createHttpError(400, "refreshToken is required.");
  }

  const existingEntry = sessionId ? sessionRefreshTokens.get(String(sessionId).trim()) : null;
  const refreshUrls = prioritizeUrlsByBase(
    env.normalUserAuthRefreshApiUrls,
    existingEntry?.sourceBaseUrl
  );

  const { payload, usedBaseUrl } = await callExternalSsoWithFallback("POST", refreshUrls, {
    body: { refreshToken: candidate },
    allowAuthStatusFallback: true,
  });

  const data = unwrapSsoEnvelope(payload) || {};
  const nextRefreshToken = getRefreshToken(data) || candidate;
  const nextAccessToken = data?.accessToken || null;
  const expiresIn = Number(data?.expiresIn) || null;

  let user = null;

  if (data?.user?.employeeId) {
    const externalUser = {
      ...mapExternalNormalUser(data, ""),
      employeeId: data.user.employeeId,
      role: "normal_user",
    };
    user = await ensureNormalUser(externalUser);
  } else if (existingEntry?.userId) {
    const [rows] = await pool.query(
      "SELECT id, full_name, email, role, external_employee_id, department_name FROM users WHERE id = ? LIMIT 1",
      [existingEntry.userId]
    );
    if (rows.length) user = mapDbUser(rows[0]);
  }

  const activeSessionId = sessionId ? String(sessionId).trim() : makeSessionToken();
  const nextComplaintJwt = user ? createComplaintJwt(user, activeSessionId) : null;

  sessionRefreshTokens.set(activeSessionId, {
    refreshToken: nextRefreshToken,
    externalAccessToken: nextAccessToken,
    sourceBaseUrl: usedBaseUrl,
    userId: user?.id || existingEntry?.userId || null,
    role: "normal_user",
    externalAuth: true,
    createdAt: Date.now(),
  });

  return {
    sessionId: activeSessionId,
    token: nextComplaintJwt,
    refreshToken: nextRefreshToken,
    expiresIn,
    user,
  };
}

// Lloyds Metals SSO workflow proxy helpers (External + Legacy failover)
async function checkExternalAuthHealth() {
  const { payload } = await callExternalSsoWithFallback("GET", env.normalUserAuthHealthUrls);
  return payload;
}

async function lookupEmployeeSso({ employeeId, requestType }) {
  const body = { employeeId: String(employeeId).trim() };
  if (requestType) body.requestType = requestType;
  const { payload } = await callExternalSsoWithFallback("POST", env.ssoLookupUrls, {
    body,
    allowAuthStatusFallback: true,
  });
  return payload;
}

async function createEmployeeSsoRequest({ employeeId, requestType }) {
  const { status, payload } = await callExternalSsoWithFallback(
    "POST",
    buildEndpointUrls("/api/auth/requests"),
    { body: { employeeId: String(employeeId).trim(), requestType } }
  );
  return { status, payload };
}

async function verifyEmployeeSsoToken({ token }) {
  const { payload } = await callExternalSsoWithFallback(
    "POST",
    buildEndpointUrls("/api/auth/verify"),
    { body: { token } }
  );
  return payload;
}

async function submitEmployeeManagerDecision({ token, decision }) {
  const { payload } = await callExternalSsoWithFallback(
    "POST",
    buildEndpointUrls("/api/auth/manager-decision"),
    { body: { token, decision } }
  );
  return payload;
}

async function resumeEmployeeRegistration({ employeeId, dateOfBirth }) {
  const { payload } = await callExternalSsoWithFallback(
    "POST",
    buildEndpointUrls("/api/auth/registration/resume"),
    { body: { employeeId: String(employeeId).trim(), dateOfBirth: String(dateOfBirth).trim() } }
  );
  return payload;
}

async function resendEmployeeRegistrationVerification({ employeeId, dateOfBirth }) {
  const { payload } = await callExternalSsoWithFallback(
    "POST",
    buildEndpointUrls("/api/auth/registration/resend-verification"),
    { body: { employeeId: String(employeeId).trim(), dateOfBirth: String(dateOfBirth).trim() } }
  );
  return payload;
}

async function resendEmployeeRegistrationPending({ employeeId, dateOfBirth }) {
  const { payload } = await callExternalSsoWithFallback(
    "POST",
    buildEndpointUrls("/api/auth/registration/resend-pending"),
    { body: { employeeId: String(employeeId).trim(), dateOfBirth: String(dateOfBirth).trim() } }
  );
  return payload;
}

async function resumeEmployeePasswordReset({ employeeId, dateOfBirth }) {
  const { payload } = await callExternalSsoWithFallback(
    "POST",
    buildEndpointUrls("/api/auth/password-reset/resume"),
    { body: { employeeId: String(employeeId).trim(), dateOfBirth: String(dateOfBirth).trim() } }
  );
  return payload;
}

async function resendEmployeePasswordResetVerification({ employeeId, dateOfBirth }) {
  const { payload } = await callExternalSsoWithFallback(
    "POST",
    buildEndpointUrls("/api/auth/password-reset/resend-verification"),
    { body: { employeeId: String(employeeId).trim(), dateOfBirth: String(dateOfBirth).trim() } }
  );
  return payload;
}

async function resendEmployeePasswordResetPending({ employeeId, dateOfBirth }) {
  const { payload } = await callExternalSsoWithFallback(
    "POST",
    buildEndpointUrls("/api/auth/password-reset/resend-pending"),
    { body: { employeeId: String(employeeId).trim(), dateOfBirth: String(dateOfBirth).trim() } }
  );
  return payload;
}

async function completeEmployeePassword({ token, password }) {
  const { payload } = await callExternalSsoWithFallback(
    "POST",
    buildEndpointUrls("/api/auth/complete-password"),
    { body: { token, password } }
  );
  return payload;
}

async function tryMatchAdminLogin(email, password) {
  const adminUsers = await findAdminUsersByEmail(email);
  for (const adminUser of adminUsers) {
    if (!isAdminRole(adminUser.role)) continue;
    const check = await verifyPassword(password, adminUser.password);
    if (check.valid) {
      if (check.needsRehash) {
        const hashed = await hashPassword(password);
        await pool.query("UPDATE users SET password = ? WHERE id = ?", [hashed, adminUser.id]);
      }
      const mapped = mapDbUser(adminUser);
      mapped.assignedAreas =
        mapped.role === "super_admin" ? ["ALL"] : await getAdminAssignedAreas(mapped.id);
      const sessionId = makeSessionToken();
      const token = createComplaintJwt(mapped, sessionId);
      return { user: mapped, sessionId, token };
    }
  }
  return null;
}

async function tryMatchServiceLogin(email, password) {
  const [serviceRows] = await pool.query(
    "SELECT id, full_name, email, password, active, is_available FROM service_people WHERE LOWER(email) = LOWER(?) AND COALESCE(active, 1) = 1 ORDER BY id DESC",
    [email]
  );

  for (const serviceUser of serviceRows) {
    const serviceCheck = await verifyPassword(password, serviceUser.password);
    if (serviceCheck.valid) {
      if (serviceCheck.needsRehash) {
        const hashed = await hashPassword(password);
        await pool.query("UPDATE service_people SET password = ? WHERE id = ?", [hashed, serviceUser.id]);
      }

      const mapped = {
        id: serviceUser.id,
        fullName: serviceUser.full_name,
        email: serviceUser.email,
        role: "service_person",
        isAvailable: serviceUser.is_available === undefined ? true : Boolean(Number(serviceUser.is_available)),
      };
      const sessionId = makeSessionToken();
      const token = createComplaintJwt(mapped, sessionId);
      return { user: mapped, sessionId, token };
    }
  }
  return null;
}

async function loginStaffUser(email, password, requestedRole = "") {
  await ensureUserAuthSchema();
  const normalizedRole = String(requestedRole || "").trim().toLowerCase();

  // Strictly respect the selected role when same email exists for both Admin and Service Person
  if (normalizedRole === "service_person") {
    const serviceLogin = await tryMatchServiceLogin(email, password);
    if (serviceLogin) return serviceLogin;
    throw createHttpError(401, "Invalid credentials.");
  }

  if (isAdminRole(normalizedRole)) {
    const adminLogin = await tryMatchAdminLogin(email, password);
    if (adminLogin) return adminLogin;
    throw createHttpError(401, "Invalid credentials.");
  }

  // Fallback for legacy callers that do not pass role
  const adminLogin = await tryMatchAdminLogin(email, password);
  if (adminLogin) return adminLogin;
  const serviceLogin = await tryMatchServiceLogin(email, password);
  if (serviceLogin) return serviceLogin;
  throw createHttpError(401, "Invalid credentials.");
}

async function logoutExternalNormalUser(refreshToken, preferredBaseUrl = "") {
  try {
    const logoutUrls = prioritizeUrlsByBase(env.normalUserAuthLogoutApiUrls, preferredBaseUrl);
    await callExternalSsoWithFallback("POST", logoutUrls, {
      body: { refreshToken },
      allowAuthStatusFallback: false,
    });
    return true;
  } catch (error) {
    console.warn("[auth:logout] External logout failed:", error.message);
    return false;
  }
}

async function logoutSession(sessionId, fallbackRefreshToken = null) {
  const key = sessionId ? String(sessionId).trim() : "";
  const entry = key ? sessionRefreshTokens.get(key) : null;
  if (key) sessionRefreshTokens.delete(key);

  const storedToken = entry?.externalAuth ? entry.refreshToken : null;
  const candidateToken = storedToken || (!entry && typeof fallbackRefreshToken === "string" ? fallbackRefreshToken.trim() : "");

  if (!candidateToken) {
    return { externalLogout: false };
  }

  const externalLogout = await logoutExternalNormalUser(candidateToken, entry?.sourceBaseUrl);
  return { externalLogout };
}

async function getSessionUserProfile(authUser) {
  await ensureUserAuthSchema();
  if (!authUser) throw createHttpError(401, "Authentication required.");

  if (authUser.role === "service_person") {
    const [rows] = await pool.query(
      "SELECT id, full_name, email, site_area, service_type, active, is_available FROM service_people WHERE id = ? LIMIT 1",
      [authUser.userId]
    );
    if (!rows.length || Number(rows[0].active ?? 1) === 0) {
      throw createHttpError(401, "Account not found or inactive.");
    }
    return {
      id: rows[0].id,
      fullName: rows[0].full_name,
      email: rows[0].email,
      role: "service_person",
      siteArea: rows[0].site_area,
      serviceType: rows[0].service_type,
      isAvailable: rows[0].is_available === undefined ? true : Boolean(Number(rows[0].is_available)),
    };
  }

  const [rows] = await pool.query(
    "SELECT id, full_name, email, role, external_employee_id, department_name FROM users WHERE id = ? LIMIT 1",
    [authUser.userId]
  );
  if (!rows.length) throw createHttpError(401, "Account not found.");
  const mapped = mapDbUser(rows[0]);
  if (isAdminRole(mapped.role)) {
    mapped.assignedAreas =
      mapped.role === "super_admin" ? ["ALL"] : await getAdminAssignedAreas(mapped.id);
  }
  return mapped;
}

async function requestPasswordReset(email, role) {
  let accountRows = [];
  if (role === "service_person") {
    [accountRows] = await pool.query(
      "SELECT id, full_name, email FROM service_people WHERE email = ? AND active = 1 LIMIT 1",
      [email]
    );
  } else {
    [accountRows] = await pool.query(
      "SELECT id, full_name, email FROM users WHERE email = ? AND role IN ('admin_user', 'admin', 'super_admin') LIMIT 1",
      [email]
    );
  }

  // Always return a generic success message to avoid account enumeration.
  if (!accountRows.length) {
    return { message: "If the staff account exists, a password reset code has been sent." };
  }

  const code = makeOtpCode();
  const key = `${role}:${email}`;
  passwordResetCodes.set(key, {
    email,
    role,
    codeHash: hashOtp(code, `reset:${key}`),
  });

  await sendEmail({
    to: email,
    subject: "[MY COMPLAIN] Password Reset OTP",
    template: {
      title: "Password Reset Verification",
      messageLines: [
        "We received a request to reset the password for your MY COMPLAIN staff account.",
        "Use the one-time verification code below to complete your password reset.",
      ],
      sectionTitle: "VERIFICATION DETAILS",
      highlightCode: code,
      highlightCodeLabel: "Password Reset OTP",
      highlightCodeNote: "This OTP expires in 10 minutes. Do not share it with anyone.",
      details: [
        { label: "Account Email", value: email },
        { label: "Account Role", value: role.replace(/_/g, " ").toUpperCase(), badge: true },
        { label: "Portal", value: "MY COMPLAIN Facility Management" },
      ],
    },
  });

  return { message: "If the staff account exists, a password reset code has been sent." };
}

async function confirmPasswordReset({ email, role, code, newPassword }) {
  await ensureUserAuthSchema();
  const key = `${role}:${email}`;
  const entry = passwordResetCodes.get(key);

  if (!entry || !verifyOtp(code, entry.codeHash, `reset:${key}`)) {
    if (entry) passwordResetCodes.recordFailedAttempt(key);
    throw createHttpError(400, "Invalid or expired reset code.");
  }

  const hashedPassword = await hashPassword(newPassword);
  if (role === "service_person") {
    await pool.query("UPDATE service_people SET password = ? WHERE email = ?", [hashedPassword, email]);
  } else {
    await pool.query(
      "UPDATE users SET password = ? WHERE email = ? AND role IN ('admin_user', 'admin', 'super_admin')",
      [hashedPassword, email]
    );
  }

  passwordResetCodes.delete(key);
}

async function requestRegistrationOtp({ fullName, email, role }) {
  if (!env.superAdminEmail) {
    throw createHttpError(500, "SUPER_ADMIN_EMAIL or ADMIN_NOTIFY_EMAIL is not configured.");
  }

  const superAdminCode = makeOtpCode();
  const key = `${role}:${email}`;
  registrationCodes.set(key, {
    fullName,
    email,
    role,
    codeHash: hashOtp(superAdminCode, `register:${key}`),
  });

  await sendEmail({
    to: env.superAdminEmail,
    subject: "[MY COMPLAIN] Staff Registration Approval OTP",
    template: {
      title: "Registration Approval Code",
      messageLines: [
        "A new staff account registration has been requested in MY COMPLAIN.",
        "Share the approval OTP below only if you authorize this account creation.",
      ],
      sectionTitle: "REGISTRATION APPROVAL DETAILS",
      highlightCode: superAdminCode,
      highlightCodeLabel: "Super Admin Approval OTP",
      highlightCodeNote: "This OTP expires in 10 minutes. Do not share it with unauthorized users.",
      details: [
        { label: "Applicant Name", value: fullName, bold: true },
        { label: "Applicant Email", value: email },
        { label: "Requested Role", value: role.replace(/_/g, " ").toUpperCase(), badge: true },
        { label: "Portal", value: "MY COMPLAIN Facility Management" },
      ],
    },
  });
}

function assertValidRegistrationOtp(role, email, providedCode) {
  const key = `${role}:${email}`;
  const entry = registrationCodes.get(key);
  if (!entry || !verifyOtp(providedCode, entry.codeHash, `register:${key}`)) {
    if (entry) registrationCodes.recordFailedAttempt(key);
    throw createHttpError(400, "Invalid or expired super admin OTP.");
  }
  return key;
}

function consumeRegistrationOtp(key) {
  if (key) registrationCodes.delete(key);
}

async function registerAdminUser({
  fullName,
  email,
  password,
  role,
  superAdminCode = "",
  assignedAreas = [],
  bypassOtp = false,
  createdBy = null,
}) {
  await ensureUserAuthSchema();
  let otpKey = null;
  if (!bypassOtp) {
    otpKey = assertValidRegistrationOtp(role, email, superAdminCode);
  }

  const hashedPassword = await hashPassword(password);
  const [result] = await pool.query(
    "INSERT INTO users (full_name, email, password, role) VALUES (?, ?, ?, ?)",
    [fullName, email, hashedPassword, role]
  );

  let finalAreas = [];
  if (role === "super_admin") {
    finalAreas = ["ALL"];
  } else if (Array.isArray(assignedAreas) && assignedAreas.length) {
    const assigned = await setAdminAssignedAreas(result.insertId, assignedAreas, createdBy);
    finalAreas = assigned.assignedAreas;
  }

  if (otpKey) consumeRegistrationOtp(otpKey);

  // Send branded welcome notification email
  sendEmail({
    to: email,
    subject: "[MY COMPLAIN] Admin Account Created",
    template: {
      title: "Account Created Notification",
      messageLines: [
        `An administrator account has been created for you on the MY COMPLAIN Facility Management System.`,
      ],
      sectionTitle: "ACCOUNT INFORMATION",
      details: [
        { label: "Full Name", value: fullName, bold: true },
        { label: "Email", value: email },
        { label: "Role", value: role === "super_admin" ? "Super Admin" : "Admin", badge: true },
        { label: "Assigned Areas", value: role === "super_admin" ? "All Areas" : finalAreas.join(", ") || "None assigned yet" },
      ],
    },
  }).catch((err) => console.error("[email:error]", err.message));

  return { id: result.insertId, fullName, email, role, assignedAreas: finalAreas };
}

async function debugSsoToken(token) {
  const decoded = decodeJwtPayloadSafe(token);
  const payload = {
    tokenExists: Boolean(token),
    tokenLength: token?.length || 0,
    decoded: {
      iss: decoded.iss ?? null,
      aud: decoded.aud ?? null,
      exp: decoded.exp ?? null,
    },
    validateUrl: env.portalAuthMeUrl,
    validateUrls: env.portalAuthMeUrls,
    usedUrl: null,
    portalStatus: null,
    error: null,
  };

  if (!token) {
    payload.error = "SSO session not found.";
    return payload;
  }

  try {
    const result = await callExternalSsoWithFallback("GET", env.portalAuthMeUrls, {
      token,
      allowAuthStatusFallback: true,
    });
    payload.portalStatus = result.status;
    payload.usedUrl = result.usedUrl;
  } catch (error) {
    payload.portalStatus = error.status || null;
    payload.error = error.message;
  }
  return payload;
}

module.exports = {
  assertValidRegistrationOtp,
  checkExternalAuthHealth,
  completeEmployeePassword,
  confirmPasswordReset,
  consumeRegistrationOtp,
  createEmployeeSsoRequest,
  debugSsoToken,
  getSessionUserProfile,
  loginNormalUser,
  loginStaffUser,
  loginWithSsoToken,
  logoutSession,
  lookupEmployeeSso,
  refreshNormalUserSession,
  registerAdminUser,
  requestPasswordReset,
  requestRegistrationOtp,
  resendEmployeePasswordResetPending,
  resendEmployeePasswordResetVerification,
  resendEmployeeRegistrationPending,
  resendEmployeeRegistrationVerification,
  resumeEmployeePasswordReset,
  resumeEmployeeRegistration,
  submitEmployeeManagerDecision,
  verifyEmployeeSsoToken,
};
