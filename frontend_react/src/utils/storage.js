const STORAGE_KEYS = {
  user: "ism_user",
  token: "ism_token",
  sessionId: "ism_session_id",
  refreshToken: "ism_refresh_token",
};

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.user);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveStoredUser(user, remember = true) {
  if (remember && user) {
    localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(user));
  } else {
    localStorage.removeItem(STORAGE_KEYS.user);
  }
}

export function getAuthToken() {
  return sessionStorage.getItem(STORAGE_KEYS.token) || localStorage.getItem(STORAGE_KEYS.token) || "";
}

export function saveSessionData({ sessionId, refreshToken, token }, persist = false) {
  if (sessionId) {
    sessionStorage.setItem(STORAGE_KEYS.sessionId, sessionId);
    if (persist) localStorage.setItem(STORAGE_KEYS.sessionId, sessionId);
  }
  if (refreshToken) {
    sessionStorage.setItem(STORAGE_KEYS.refreshToken, refreshToken);
    if (persist) localStorage.setItem(STORAGE_KEYS.refreshToken, refreshToken);
  }
  if (token) {
    sessionStorage.setItem(STORAGE_KEYS.token, token);
    if (persist) localStorage.setItem(STORAGE_KEYS.token, token);
  }
}

export function getStoredSessionId() {
  return sessionStorage.getItem(STORAGE_KEYS.sessionId) || localStorage.getItem(STORAGE_KEYS.sessionId) || "";
}

export function getStoredRefreshToken() {
  return sessionStorage.getItem(STORAGE_KEYS.refreshToken) || localStorage.getItem(STORAGE_KEYS.refreshToken) || "";
}

export function clearAuthStorage() {
  Object.values(STORAGE_KEYS).forEach((key) => {
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
  });
}

export function removeSsoTokenFromUrl() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("token")) return;
  url.searchParams.delete("token");
  window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
}
