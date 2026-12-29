import { getAuthToken } from "../utils/storage";

function getDefaultApiBaseUrl() {
  if (process.env.REACT_APP_API_BASE_URL) {
    return process.env.REACT_APP_API_BASE_URL;
  }
  if (typeof window !== "undefined" && window.location?.hostname) {
    return `${window.location.protocol}//${window.location.hostname}:5003`;
  }
  return "";
}

const API_BASE_URL = getDefaultApiBaseUrl().replace(/\/+$/, "");

let unauthorizedHandler = null;
export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = typeof handler === "function" ? handler : null;
}

function buildQuery(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      query.set(key, String(value));
    }
  });
  const qs = query.toString();
  return qs ? `?${qs}` : "";
}

function buildAuthHeaders(extraHeaders = {}, includeAuth = true) {
  const headers = { "Content-Type": "application/json", ...extraHeaders };
  if (includeAuth && !headers.Authorization) {
    const token = getAuthToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function parseErrorResponse(response) {
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  const error = new Error(data?.message || `Request failed (${response.status})`);
  error.status = response.status;
  error.data = data;
  return error;
}

async function request(path, options = {}) {
  const { includeAuth = true, headers: extraHeaders, ...rest } = options;
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: buildAuthHeaders(extraHeaders, includeAuth),
  });

  if (!response.ok) {
    const error = await parseErrorResponse(response);
    if (response.status === 401 && includeAuth && unauthorizedHandler) {
      unauthorizedHandler(error);
    }
    throw error;
  }

  try {
    return await response.json();
  } catch {
    return null;
  }
}

// Auth
export const login = ({ identifier, employeeId, email, password, role }) => {
  const isNormal = role === "normal_user" || role === "employee";
  const userIdValue = String(identifier ?? employeeId ?? email ?? "").trim();
  const isEmailValue = userIdValue.includes("@");
  return request("/api/auth/login", {
    method: "POST",
    includeAuth: false,
    body: JSON.stringify(
      isNormal
        ? {
            identifier: userIdValue,
            ...(isEmailValue ? { email: userIdValue } : { employeeId: userIdValue }),
            password,
            role,
          }
        : { email, password, role }
    ),
  });
};

export const refreshAuthSession = ({ refreshToken, sessionId }) =>
  request("/api/auth/refresh", {
    method: "POST",
    includeAuth: false,
    body: JSON.stringify({ refreshToken, sessionId }),
  });

export const lookupEmployeeSso = ({ employeeId, requestType }) =>
  request("/api/auth/employee-lookup", {
    method: "POST",
    includeAuth: false,
    body: JSON.stringify({ employeeId, ...(requestType ? { requestType } : {}) }),
  });

export const createEmployeeSsoRequest = ({ employeeId, requestType }) =>
  request("/api/auth/employee-requests", {
    method: "POST",
    includeAuth: false,
    body: JSON.stringify({ employeeId, requestType }),
  });

export const resumeEmployeeSso = ({ employeeId, dateOfBirth, requestType }) =>
  request(
    requestType === "PASSWORD_RESET"
      ? "/api/auth/employee-password-reset/resume"
      : "/api/auth/employee-registration/resume",
    {
      method: "POST",
      includeAuth: false,
      body: JSON.stringify({ employeeId, dateOfBirth }),
    }
  );

export const resendEmployeeSso = ({ employeeId, dateOfBirth, requestType, kind }) => {
  const base =
    requestType === "PASSWORD_RESET"
      ? "/api/auth/employee-password-reset"
      : "/api/auth/employee-registration";
  const suffix = kind === "verification" ? "resend-verification" : "resend-pending";
  return request(`${base}/${suffix}`, {
    method: "POST",
    includeAuth: false,
    body: JSON.stringify({ employeeId, dateOfBirth }),
  });
};

export const completeEmployeeSsoPassword = ({ token, password }) =>
  request("/api/auth/employee-complete-password", {
    method: "POST",
    includeAuth: false,
    body: JSON.stringify({ token, password }),
  });

export const ssoLogin = (token) =>
  request("/api/auth/sso-login", {
    method: "GET",
    includeAuth: false,
    credentials: "include",
    headers: { Authorization: `Bearer ${token}` },
  });

export const logout = (sessionId, refreshToken) =>
  request("/api/auth/logout", {
    method: "POST",
    body: JSON.stringify({
      sessionId,
      ...(refreshToken ? { refreshToken } : {}),
    }),
  });

export const requestPasswordReset = (payload) =>
  request("/api/auth/password-reset/request", {
    method: "POST",
    includeAuth: false,
    body: JSON.stringify(payload),
  });

export const confirmPasswordReset = (payload) =>
  request("/api/auth/password-reset/confirm", {
    method: "POST",
    includeAuth: false,
    body: JSON.stringify(payload),
  });

export const requestRegistrationCodes = (payload) =>
  request("/api/auth/registration/request", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const getMe = () => request("/api/auth/me");

export const registerAdmin = (payload) =>
  request("/api/admin-users/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const updateAdminAreas = (userId, areas) =>
  request(`/api/admin-users/${encodeURIComponent(userId)}/areas`, {
    method: "PUT",
    body: JSON.stringify({ areas }),
  });

export const updateAdminRole = (userId, role) =>
  request(`/api/admin-users/${encodeURIComponent(userId)}/role`, {
    method: "PATCH",
    body: JSON.stringify({ role }),
  });

export const deleteAdminUser = (userId) =>
  request(`/api/admin-users/${encodeURIComponent(userId)}`, {
    method: "DELETE",
  });

// Facility Areas
export const getAreas = (params = {}) => request(`/api/areas${buildQuery(params)}`);

export const createArea = (payload) =>
  request("/api/areas", { method: "POST", body: JSON.stringify(payload) });

export const updateArea = (id, payload) =>
  request(`/api/areas/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(payload) });

export const deleteArea = (id) =>
  request(`/api/areas/${encodeURIComponent(id)}`, { method: "DELETE" });

// Escalation Matrix
export const getEscalationMatrix = (params = {}) => request(`/api/escalations/matrix${buildQuery(params)}`);

export const saveEscalationRule = (payload) =>
  request("/api/escalations/matrix", { method: "PUT", body: JSON.stringify(payload) });

export const deleteEscalationRule = (id) =>
  request(`/api/escalations/matrix/${encodeURIComponent(id)}`, { method: "DELETE" });

// Catalog
export const getCatalogOptions = () => request("/api/catalog/options");

export const addCatalogLocation = (payload) =>
  request("/api/catalog/locations", { method: "POST", body: JSON.stringify(payload) });

export const addCatalogService = (payload) =>
  request("/api/catalog/services", { method: "POST", body: JSON.stringify(payload) });

export const updateCatalogServiceTimeLimit = (payload) =>
  request("/api/catalog/services/time-limit", { method: "PATCH", body: JSON.stringify(payload) });

export const deleteCatalogLocation = ({ siteArea, locationName }) =>
  request(`/api/catalog/locations${buildQuery({ siteArea, locationName })}`, { method: "DELETE" });

export const deleteCatalogService = ({ siteArea, serviceType, serviceName }) =>
  request(`/api/catalog/services${buildQuery({ siteArea, serviceType, serviceName })}`, {
    method: "DELETE",
  });

// Tickets
export const createTicket = (payload) =>
  request("/api/tickets", { method: "POST", body: JSON.stringify(payload) });

export const getTickets = (params = {}) => request(`/api/tickets${buildQuery(params)}`);

export const getTicketEvents = (ticketId) => request(`/api/tickets/${encodeURIComponent(ticketId)}/events`);

export const assignTicket = (ticketId, payload) =>
  request(`/api/tickets/${encodeURIComponent(ticketId)}/assign`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const reopenTicket = (ticketId, payload) =>
  request(`/api/tickets/${encodeURIComponent(ticketId)}/reopen`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const requestServiceStatus = (ticketId, payload) =>
  request(`/api/tickets/${encodeURIComponent(ticketId)}/service-status`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });

export const updateTicketStatus = (ticketId, payload) =>
  request(`/api/tickets/${encodeURIComponent(ticketId)}/status`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });

// People & Directory
export const getAssignees = (params = {}) => request(`/api/assignees${buildQuery(params)}`);

export const getServicePeople = (params = {}) => request(`/api/service-people${buildQuery(params)}`);

export const getAdminUsers = () => request("/api/admin-users");

export const createServicePerson = (payload) =>
  request("/api/service-people", { method: "POST", body: JSON.stringify(payload) });

export const deleteServicePerson = (id) =>
  request(`/api/service-people/${encodeURIComponent(id)}`, { method: "DELETE" });

export const updateMyAvailability = (isAvailable) =>
  request("/api/service-people/me/availability", {
    method: "PATCH",
    body: JSON.stringify({ isAvailable: Boolean(isAvailable) }),
  });

// Settings (Image Attachments)
export const getImageSettings = () => request("/api/settings/image");

export const updateImageSettings = (payload) =>
  request("/api/settings/image", {
    method: "PUT",
    body: JSON.stringify(payload),
  });

export async function fetchAttachmentBlob(attachmentUrl) {
  const fullUrl = attachmentUrl.startsWith("http")
    ? attachmentUrl
    : `${API_BASE_URL}${attachmentUrl}`;
  const token = getAuthToken();
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const response = await fetch(fullUrl, { headers });
  if (!response.ok) {
    const error = await parseErrorResponse(response);
    if (response.status === 401 && unauthorizedHandler) unauthorizedHandler(error);
    throw error;
  }
  return response.blob();
}

// Reports
export async function downloadAnalyticsWorkbook(payload) {
  const response = await fetch(`${API_BASE_URL}/api/reports/analytics-xlsx`, {
    method: "POST",
    headers: buildAuthHeaders(),
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const error = await parseErrorResponse(response);
    if (response.status === 401 && unauthorizedHandler) unauthorizedHandler(error);
    throw error;
  }

  return response.blob();
}
