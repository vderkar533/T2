import React, { useCallback, useState } from "react";
import { MDBSpinner } from "mdb-react-ui-kit";
import {
  completeEmployeeSsoPassword,
  confirmPasswordReset,
  createEmployeeSsoRequest,
  login,
  lookupEmployeeSso,
  requestPasswordReset,
  resendEmployeeSso,
  resumeEmployeeSso,
} from "../api/client";
import PasswordField from "../components/common/PasswordField";
import { LOGIN_ROLE_OPTIONS } from "../constants/app";
import { isValidEmail, isValidEmployeeId } from "../utils/formatters";
import { saveSessionData } from "../utils/storage";

export default function Login({ onLoginSuccess }) {
  const [employeeId, setEmployeeId] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginRole, setLoginRole] = useState("admin_user");
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Staff OTP reset state
  const [resetOpen, setResetOpen] = useState(false);
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [otpAction, setOtpAction] = useState("");

  // Employee SSO workflow state (Register / Password Reset)
  const [empFlowType, setEmpFlowType] = useState(""); // "" | "REGISTER" | "PASSWORD_RESET"
  const [empFlowId, setEmpFlowId] = useState("");
  const [empFlowDob, setEmpFlowDob] = useState("");
  const [empProfile, setEmpProfile] = useState(null);
  const [empFlowStatus, setEmpFlowStatus] = useState("");
  const [empSetupToken, setEmpSetupToken] = useState("");
  const [empNewPassword, setEmpNewPassword] = useState("");
  const [empAction, setEmpAction] = useState("");

  const isUserRole = loginRole === "normal_user";
  const cleanUserIdentifier = String(employeeId).trim();
  const isValidUserIdentifier =
    isValidEmployeeId(cleanUserIdentifier) || isValidEmail(cleanUserIdentifier);
  const canSubmit = isUserRole
    ? isValidUserIdentifier && Boolean(password) && !busy
    : isValidEmail(email) && Boolean(password) && !busy;
  const visibleRoleOptions = LOGIN_ROLE_OPTIONS.filter((option) => option.value !== "normal_user");
  const activeRole =
    visibleRoleOptions.find((option) => option.value === loginRole) || visibleRoleOptions[0];
  const isSendingResetOtp = otpAction === "request-reset";
  const isConfirmingResetOtp = otpAction === "confirm-reset";

  function openEmployeeFlow(type) {
    setEmpFlowType(type);
    const cleanId = employeeId.trim();
    setEmpFlowId(isValidEmployeeId(cleanId) ? cleanId : "");
    setEmpFlowDob("");
    setEmpProfile(null);
    setEmpFlowStatus("");
    setEmpSetupToken("");
    setEmpNewPassword("");
    setError("");
    setNotice("");
  }

  function closeEmployeeFlow() {
    setEmpFlowType("");
    setEmpProfile(null);
    setEmpFlowStatus("");
    setEmpSetupToken("");
    setEmpNewPassword("");
    setEmpAction("");
  }

  function handleRoleSwitch(nextRole) {
    setLoginRole(nextRole);
    setError("");
    setNotice("");
    setResetOpen(false);
    closeEmployeeFlow();
  }

  function handleForgotPassword() {
    if (isUserRole) {
      openEmployeeFlow("PASSWORD_RESET");
      return;
    }
    handleResetRequest();
  }

  const handleSubmit = useCallback(
    async (event) => {
      event?.preventDefault();
      if (busy || !password) return;

      const cleanEmpId = String(employeeId).trim();
      const cleanEmail = String(email).trim();
      if (isUserRole && !isValidEmployeeId(cleanEmpId) && !isValidEmail(cleanEmpId)) {
        setError("Enter a valid Email address or numeric Employee ID (1–20 digits).");
        return;
      }
      if (!isUserRole && !isValidEmail(cleanEmail)) {
        setError("Enter a valid staff email address.");
        return;
      }

      setBusy(true);
      setOtpAction("");
      setError("");
      setNotice("");

      try {
        const isUserEmail = isUserRole && isValidEmail(cleanEmpId);
        const response = await login(
          isUserRole
            ? {
                identifier: cleanEmpId,
                ...(isUserEmail ? { email: cleanEmpId } : { employeeId: cleanEmpId }),
                password,
                role: loginRole,
              }
            : { email: cleanEmail, password, role: loginRole }
        );
        if (!response?.user) {
          setError("Login response did not include a user.");
          return;
        }

        const nextUser = isUserRole ? { ...response.user, role: "normal_user" } : response.user;

        saveSessionData(
          {
            sessionId: response.sessionId,
            refreshToken: response.refreshToken,
            token: response.token,
          },
          remember
        );
        onLoginSuccess(nextUser, remember);
      } catch (err) {
        setError(err.message || "Unable to sign in right now.");
      } finally {
        setBusy(false);
      }
    },
    [busy, email, employeeId, isUserRole, loginRole, onLoginSuccess, password, remember]
  );

  async function handleResetRequest() {
    if (!isValidEmail(email)) {
      setError("Enter your staff email first.");
      return;
    }

    setBusy(true);
    setOtpAction("request-reset");
    setError("");
    setNotice("");
    try {
      const response = await requestPasswordReset({ email: String(email).trim(), role: loginRole });
      setResetOpen(true);
      setNotice(response.message || "Reset code sent.");
    } catch (err) {
      setError(err.message || "Unable to send reset code.");
    } finally {
      setOtpAction("");
      setBusy(false);
    }
  }

  async function handleResetConfirm() {
    if (!resetCode || !newPassword) {
      setError("Enter the reset code and new password.");
      return;
    }

    setBusy(true);
    setOtpAction("confirm-reset");
    setError("");
    setNotice("");
    try {
      const response = await confirmPasswordReset({
        email: String(email).trim(),
        role: loginRole,
        code: resetCode,
        newPassword,
      });
      setNotice(response.message || "Password reset successfully.");
      setResetOpen(false);
      setResetCode("");
      setNewPassword("");
      setPassword("");
    } catch (err) {
      setError(err.message || "Unable to reset password.");
    } finally {
      setOtpAction("");
      setBusy(false);
    }
  }

  // Employee SSO Workflow Handlers
  async function handleEmployeeLookup() {
    const id = empFlowId.trim();
    if (!isValidEmployeeId(id)) {
      setError("Enter a valid numeric Employee ID (1–20 digits).");
      return;
    }
    setBusy(true);
    setEmpAction("lookup");
    setError("");
    setNotice("");
    try {
      const res = await lookupEmployeeSso({ employeeId: id, requestType: empFlowType });
      const data = res?.data || res;
      setEmpProfile(data);
      const status = data?.currentRequest?.status || "NO_ACTIVE_REQUEST";
      setEmpFlowStatus(status);
      setNotice(`Found employee: ${data?.fullName || id}.`);
    } catch (err) {
      setEmpProfile(null);
      setError(err.message || "Unable to look up employee details.");
    } finally {
      setEmpAction("");
      setBusy(false);
    }
  }

  async function handleEmployeeSubmitRequest() {
    const id = empFlowId.trim();
    if (!isValidEmployeeId(id)) {
      setError("Enter a valid numeric Employee ID first.");
      return;
    }
    setBusy(true);
    setEmpAction("submit-request");
    setError("");
    setNotice("");
    try {
      const res = await createEmployeeSsoRequest({ employeeId: id, requestType: empFlowType });
      const data = res?.data || res;
      const status = data?.status || "PENDING";
      setEmpFlowStatus(status);
      setNotice(
        data?.mode === "OFFICIAL_EMAIL"
          ? "Verification email sent to your official @lloyds.in address. After verifying, resume below using your DOB."
          : "Approval request sent to your Functional Manager. After approval, resume below using your DOB."
      );
    } catch (err) {
      setError(err.message || "Unable to submit request.");
    } finally {
      setEmpAction("");
      setBusy(false);
    }
  }

  async function handleEmployeeResume() {
    const id = empFlowId.trim();
    const dob = empFlowDob.trim();
    if (!isValidEmployeeId(id) || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
      setError("Enter a valid Employee ID and Date of Birth (YYYY-MM-DD).");
      return;
    }
    setBusy(true);
    setEmpAction("resume");
    setError("");
    setNotice("");
    try {
      const res = await resumeEmployeeSso({ employeeId: id, dateOfBirth: dob, requestType: empFlowType });
      const data = res?.data || res;
      const status = data?.status || "";
      setEmpFlowStatus(status);
      if (status === "APPROVED" && data?.passwordSetupToken) {
        setEmpSetupToken(data.passwordSetupToken);
        setNotice("Approved! Set a new password (minimum 12 characters).");
      } else {
        setNotice(`Current status: ${String(status || "Unknown").replace(/_/g, " ")}`);
      }
    } catch (err) {
      setError(err.message || "Unable to check workflow status.");
    } finally {
      setEmpAction("");
      setBusy(false);
    }
  }

  async function handleEmployeeResend(kind) {
    const id = empFlowId.trim();
    const dob = empFlowDob.trim();
    if (!isValidEmployeeId(id) || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
      setError("Enter your Employee ID and Date of Birth (YYYY-MM-DD) to resend.");
      return;
    }
    setBusy(true);
    setEmpAction(`resend-${kind}`);
    setError("");
    setNotice("");
    try {
      const res = await resendEmployeeSso({
        employeeId: id,
        dateOfBirth: dob,
        requestType: empFlowType,
        kind,
      });
      const data = res?.data || res;
      setNotice(`Email resent. Status: ${String(data?.status || empFlowStatus).replace(/_/g, " ")}`);
    } catch (err) {
      setError(err.message || "Unable to resend email.");
    } finally {
      setEmpAction("");
      setBusy(false);
    }
  }

  async function handleEmployeeCompletePassword() {
    if (!empSetupToken) {
      setError("Approval token is missing. Resume your workflow with DOB first.");
      return;
    }
    if (String(empNewPassword).length < 12) {
      setError("Password must contain at least 12 characters.");
      return;
    }
    setBusy(true);
    setEmpAction("complete");
    setError("");
    setNotice("");
    try {
      await completeEmployeeSsoPassword({ token: empSetupToken, password: empNewPassword });
      setEmployeeId(empFlowId.trim());
      setPassword("");
      closeEmployeeFlow();
      setNotice("Password set successfully! You can now log in with your Employee ID and new password.");
    } catch (err) {
      setError(err.message || "Unable to set password.");
    } finally {
      setEmpAction("");
      setBusy(false);
    }
  }

  return (
    <div className="login-shell">
      <section className="login-left-panel">
        <div className="pattern-circle one" aria-hidden="true" />
        <div className="pattern-circle two" aria-hidden="true" />
        <div className="pattern-wave" aria-hidden="true" />

        <div className="login-left-content">
          <div className="login-brand-mark">
            <img src={`${process.env.PUBLIC_URL}/lloyds-metals-logo.svg`} alt="Lloyds Metals & Energy" />
          </div>

          <div className="login-copy-block">
            <h1>MY COMPLAIN</h1>
            <br />
            <h4>INTEGRATED SERVICE MANAGEMENT PORTAL</h4>
            <p className="login-kicker">{activeRole.hint}</p>
          </div>
        </div>
      </section>

      <section className="login-right-panel">
        <div className="login-card">
          <div className="login-card-header">
            <p>{isUserRole ? "Employee access" : "Staff access"}</p>
            <h2>
              {empFlowType === "REGISTER"
                ? "Employee Registration"
                : empFlowType === "PASSWORD_RESET"
                  ? "Reset Employee Password"
                  : "Login to continue"}
            </h2>
          </div>

          {empFlowType ? (
            <div className="login-form">
              <label>
                <span>Employee ID</span>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="Enter Employee ID (e.g. 71005839)"
                  value={empFlowId}
                  onChange={(e) => setEmpFlowId(e.target.value.replace(/\D/g, "").slice(0, 20))}
                  disabled={busy}
                />
              </label>

              <button
                type="button"
                className="login-secondary-btn"
                onClick={handleEmployeeLookup}
                disabled={busy || empFlowId.trim().length < 5}
              >
                {empAction === "lookup" ? (
                  <span className="button-inline-loader">
                    <MDBSpinner size="sm" />
                    Looking up...
                  </span>
                ) : (
                  "Verify Employee ID"
                )}
              </button>

              {empProfile ? (
                <div className="reset-panel">
                  <div style={{ fontSize: "0.84rem", lineHeight: 1.5 }}>
                    <strong>{empProfile.fullName}</strong> ({empProfile.employeeId})
                    <br />
                    {empProfile.designation || "-"} · {empProfile.department || "-"} · {empProfile.location || "-"}
                    <br />
                    Verification:{" "}
                    <strong>
                      {empProfile.verificationMode === "OFFICIAL_EMAIL"
                        ? "Official @lloyds.in Email"
                        : "Functional Manager Approval"}
                    </strong>
                    <br />
                    Status: <strong>{String(empFlowStatus || "NO_ACTIVE_REQUEST").replace(/_/g, " ")}</strong>
                  </div>

                  {!empSetupToken ? (
                    <button
                      type="button"
                      className="login-primary-btn"
                      onClick={handleEmployeeSubmitRequest}
                      disabled={busy}
                    >
                      {empAction === "submit-request"
                        ? "Submitting request..."
                        : empFlowType === "REGISTER"
                          ? "Submit Registration Request"
                          : "Submit Password Reset Request"}
                    </button>
                  ) : null}
                </div>
              ) : null}

              {!empSetupToken ? (
                <div className="reset-panel">
                  <label>
                    <span>Already requested? Resume with Date of Birth</span>
                    <input
                      type="date"
                      value={empFlowDob}
                      onChange={(e) => setEmpFlowDob(e.target.value)}
                      disabled={busy}
                    />
                  </label>
                  <button
                    type="button"
                    className="login-secondary-btn"
                    onClick={handleEmployeeResume}
                    disabled={busy || !isValidEmployeeId(empFlowId) || !empFlowDob}
                  >
                    {empAction === "resume" ? "Checking status..." : "Check Approval Status"}
                  </button>

                  {empFlowStatus === "PENDING_EMAIL_VERIFICATION" ? (
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => handleEmployeeResend("verification")}
                      disabled={busy}
                    >
                      Resend verification email
                    </button>
                  ) : null}

                  {empFlowStatus === "PENDING_MANAGER_APPROVAL" ? (
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => handleEmployeeResend("pending")}
                      disabled={busy}
                    >
                      Resend manager approval email
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className="reset-panel">
                  <label>
                    <span>Set New Password (minimum 12 characters)</span>
                    <PasswordField
                      value={empNewPassword}
                      onChange={(e) => setEmpNewPassword(e.target.value)}
                      placeholder="Enter at least 12 characters"
                      autoComplete="new-password"
                      disabled={busy}
                    />
                  </label>
                  <button
                    type="button"
                    className="login-primary-btn"
                    onClick={handleEmployeeCompletePassword}
                    disabled={busy || empNewPassword.length < 12}
                  >
                    {empAction === "complete" ? "Saving password..." : "Set Password"}
                  </button>
                </div>
              )}

              {notice ? <div className="login-inline-alert success">{notice}</div> : null}
              {error ? <div className="login-inline-alert">{error}</div> : null}

              <div className="login-register-row">
                <button type="button" className="link-button" onClick={closeEmployeeFlow} disabled={busy}>
                  Back to Login
                </button>
              </div>
            </div>
          ) : (
            <form className="login-form" onSubmit={handleSubmit}>
              <div className="role-selector-block">
                <div className="role-selector-title">Select login type</div>
                <div className="role-selector-subtitle">
                  Choose the role first, then enter the credentials for that role.
                </div>
              </div>

              <div className="role-selector">
                {visibleRoleOptions.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={loginRole === option.value ? "role-option active" : "role-option"}
                    onClick={() => handleRoleSwitch(option.value)}
                    disabled={busy}
                  >
                    <span className="role-option-label">{option.label}</span>
                  </button>
                ))}
              </div>

              {isUserRole ? (
                <label>
                  <span>Email or Employee ID</span>
                  <input
                    type="text"
                    placeholder="Enter your Email or Employee ID"
                    value={employeeId}
                    onChange={(event) => setEmployeeId(event.target.value)}
                    autoComplete="username"
                    disabled={busy}
                    required
                  />
                </label>
              ) : (
                <label>
                  <span>Email address</span>
                  <input
                    type="email"
                    placeholder="Enter your email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    autoComplete="username"
                    disabled={busy}
                    required
                  />
                </label>
              )}

              <label>
                <span>Password</span>
                <PasswordField
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  disabled={busy}
                  required
                />
              </label>

              <div className="login-meta-row">
                <label className="remember-check">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(event) => setRemember(event.target.checked)}
                    disabled={busy}
                  />
                  <span>Remember me</span>
                </label>

                <button type="button" className="link-button" onClick={handleForgotPassword} disabled={busy}>
                  {isSendingResetOtp ? (
                    <span className="button-inline-loader">
                      <MDBSpinner size="sm" />
                      Sending OTP...
                    </span>
                  ) : (
                    "Forgot password?"
                  )}
                </button>
              </div>

              {notice ? <div className="login-inline-alert success">{notice}</div> : null}
              {error ? <div className="login-inline-alert">{error}</div> : null}

              {resetOpen ? (
                <div className="reset-panel">
                  <label>
                    <span>Reset code</span>
                    <input
                      value={resetCode}
                      onChange={(event) => setResetCode(event.target.value)}
                      placeholder="Enter email code"
                      disabled={busy}
                    />
                  </label>
                  <label>
                    <span>New password</span>
                    <PasswordField
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                      placeholder="Enter new password"
                      autoComplete="new-password"
                      disabled={busy}
                    />
                  </label>
                  <button className="login-secondary-btn" type="button" onClick={handleResetConfirm} disabled={busy}>
                    {isConfirmingResetOtp ? (
                      <span className="button-inline-loader">
                        <MDBSpinner size="sm" />
                        Verifying OTP...
                      </span>
                    ) : (
                      "Reset password"
                    )}
                  </button>
                </div>
              ) : null}

              <button className="login-primary-btn" type="submit" disabled={!canSubmit}>
                {busy ? (
                  <>
                    <MDBSpinner size="sm" className="me-2" />
                    Signing in
                  </>
                ) : (
                  "Login"
                )}
              </button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
