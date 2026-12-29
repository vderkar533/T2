import React, { useCallback, useEffect, useRef, useState } from "react";
import "@fortawesome/fontawesome-free/css/all.min.css";
import "mdb-react-ui-kit/dist/css/mdb.min.css";
import "./Login.css";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import ServicePortal from "./pages/ServicePortal";
import UserPortal from "./pages/UserPortal";
import ErrorBoundary from "./components/common/ErrorBoundary";
import LoadingPanel from "./components/common/LoadingPanel";
import { logout, setUnauthorizedHandler, ssoLogin } from "./api/client";
import { ADMIN_ROLE_SET, IDLE_LOGOUT_MS, USER_ROLE_SET } from "./constants/app";
import { useIdleLogout } from "./hooks/useIdleLogout";
import {
  clearAuthStorage,
  getStoredRefreshToken,
  getStoredSessionId,
  getStoredUser,
  removeSsoTokenFromUrl,
  saveSessionData,
  saveStoredUser,
} from "./utils/storage";

function closeCurrentTab() {
  try {
    window.open("", "_self");
    window.close();
  } catch {
    window.close();
  }
}

export default function App() {
  const initialSsoToken = new URLSearchParams(window.location.search).get("token");
  const [user, setUser] = useState(getStoredUser);
  const [checkingSso, setCheckingSso] = useState(Boolean(initialSsoToken));
  const [ssoError, setSsoError] = useState("");
  const logoutInFlightRef = useRef(false);
  const ssoAttemptedTokenRef = useRef("");

  const handleLogout = useCallback(async (options = {}) => {
    if (logoutInFlightRef.current) return;
    logoutInFlightRef.current = true;
    const shouldCloseTab = Boolean(options?.closeTab);
    const sessionId = getStoredSessionId();
    const refreshToken = getStoredRefreshToken();

    try {
      if (sessionId || refreshToken) await logout(sessionId, refreshToken);
    } catch {
      // Complete local logout even if the backend cannot be reached.
    }

    clearAuthStorage();
    setUser(null);
    logoutInFlightRef.current = false;

    if (shouldCloseTab) {
      window.setTimeout(closeCurrentTab, 0);
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      handleLogout();
    });
    return () => setUnauthorizedHandler(null);
  }, [handleLogout]);

  useEffect(() => {
    const ssoToken = new URLSearchParams(window.location.search).get("token");
    if (!ssoToken) {
      setCheckingSso(false);
      return;
    }
    if (ssoAttemptedTokenRef.current === ssoToken) return;
    ssoAttemptedTokenRef.current = ssoToken;

    let cancelled = false;
    setCheckingSso(true);
    setSsoError("");

    ssoLogin(ssoToken)
      .then((data) => {
        if (cancelled) return;
        if (!data?.user) throw new Error("SSO response did not include a user.");

        saveSessionData(
          { sessionId: data.sessionId, refreshToken: data.refreshToken, token: data.token },
          true
        );
        const nextUser = { ...data.user, role: data.user.role || "normal_user" };
        saveStoredUser(nextUser, true);
        setUser(nextUser);
        setSsoError("");
        removeSsoTokenFromUrl();
      })
      .catch((err) => {
        if (cancelled) return;
        clearAuthStorage();
        setUser(null);
        setSsoError(err?.message || "SSO login failed.");
      })
      .finally(() => {
        if (!cancelled) setCheckingSso(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useIdleLogout(Boolean(user), IDLE_LOGOUT_MS, handleLogout);

  function handleLoginSuccess(nextUser, remember) {
    const finalUser = { ...nextUser, role: nextUser.role || "normal_user" };
    setUser(finalUser);
    saveStoredUser(finalUser, remember);
  }

  function renderContent() {
    if (checkingSso) {
      return <LoadingPanel text="Verifying single sign-on session..." />;
    }

    if (ssoError) {
      return (
        <div className="admin-access-shell">
          <div className="admin-access-card">
            <div className="admin-access-badge">SSO Login Failed</div>
            <h1>We could not verify your portal session.</h1>
            <p>{ssoError}</p>
            <button
              type="button"
              className="login-primary-btn"
              onClick={() => {
                removeSsoTokenFromUrl();
                setSsoError("");
              }}
            >
              Go to Login
            </button>
          </div>
        </div>
      );
    }

    if (!user) return <Login onLoginSuccess={handleLoginSuccess} />;

    const role = String(user?.role || "normal_user").toLowerCase();
    if (USER_ROLE_SET.has(role) || !role) {
      return <UserPortal user={user} onLogout={handleLogout} />;
    }
    if (role === "service_person") {
      return <ServicePortal user={user} onLogout={handleLogout} />;
    }
    if (ADMIN_ROLE_SET.has(role)) {
      return <Dashboard user={user} onLogout={handleLogout} />;
    }
    return <UserPortal user={user} onLogout={handleLogout} />;
  }

  return <ErrorBoundary>{renderContent()}</ErrorBoundary>;
}
