const express = require("express");
const env = require("../config/env");
const { getBearerToken, requireAdmin, requireAuth } = require("../middleware/auth");
const { createRateLimiter } = require("../middleware/rateLimit");
const authService = require("../services/authService");
const { createHttpError } = require("../utils/errors");
const { normalizeEmail } = require("../utils/formatters");
const {
  ADMIN_ROLES,
  STAFF_ROLES,
  assertValidPassword,
  isValidDateOfBirth,
  isValidEmail,
  isValidEmployeeId,
  sanitizeText,
} = require("../utils/validation");

const router = express.Router();

const loginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: "Too many login attempts. Please wait a few minutes and try again.",
});

const otpLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many OTP requests. Please wait a few minutes and try again.",
});

router.get("/me", requireAuth, async (req, res, next) => {
  try {
    const user = await authService.getSessionUserProfile(req.auth);
    return res.json({ user });
  } catch (error) {
    return next(error);
  }
});

router.get("/debug-sso", requireAdmin, async (req, res, next) => {
  if (!env.enableDebugEndpoints) {
    return next(createHttpError(404, "Resource not found."));
  }
  try {
    const result = await authService.debugSsoToken(getBearerToken(req));
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

router.get("/sso-login", loginLimiter, async (req, res, next) => {
  try {
    const result = await authService.loginWithSsoToken(getBearerToken(req));
    return res.json({
      message: "SSO login successful",
      user: result.user,
      sessionId: result.sessionId,
      token: result.token,
      refreshToken: result.refreshToken,
    });
  } catch (error) {
    return next(error);
  }
});

router.post("/login", loginLimiter, async (req, res, next) => {
  try {
    const password = String(req.body?.password ?? "");
    const role = String(req.body?.role ?? "").trim().toLowerCase();

    if (!password) {
      throw createHttpError(400, "Password is required.");
    }

    if (role === "normal_user" || role === "employee") {
      const candidateIdentifier = String(
        req.body?.identifier ?? req.body?.employeeId ?? req.body?.email ?? ""
      ).trim();
      if (!isValidEmployeeId(candidateIdentifier) && !isValidEmail(candidateIdentifier)) {
        throw createHttpError(
          400,
          "Valid Email address or numeric Employee ID (1–20 digits) is required."
        );
      }
      const normalLogin = await authService.loginNormalUser(candidateIdentifier, password);
      return res.json({
        message: "Login successful.",
        user: normalLogin.user,
        sessionId: normalLogin.sessionId,
        token: normalLogin.token,
        refreshToken: normalLogin.refreshToken,
        expiresIn: normalLogin.expiresIn,
      });
    }

    const email = normalizeEmail(req.body?.email);
    if (!email || !isValidEmail(email)) {
      throw createHttpError(400, "Valid email and password are required.");
    }

    const staffLogin = await authService.loginStaffUser(email, password, role);
    return res.json({
      message: "Login successful.",
      user: staffLogin.user,
      sessionId: staffLogin.sessionId,
      token: staffLogin.token,
    });
  } catch (error) {
    return next(error);
  }
});

router.post("/refresh", loginLimiter, async (req, res, next) => {
  try {
    const result = await authService.refreshNormalUserSession(
      req.body?.refreshToken,
      req.body?.sessionId || null
    );
    return res.json({
      success: true,
      data: {
        accessToken: result.token,
        refreshToken: result.refreshToken,
        expiresIn: result.expiresIn,
        user: result.user,
      },
      sessionId: result.sessionId,
      token: result.token,
      refreshToken: result.refreshToken,
      expiresIn: result.expiresIn,
      user: result.user,
    });
  } catch (error) {
    return next(error);
  }
});

// Lloyds Metals SSO Employee Self-Service Workflow Proxy Routes
const EMPLOYEE_REQUEST_TYPES = new Set(["REGISTER", "PASSWORD_RESET"]);

function assertValidRequestType(value, { required = false } = {}) {
  const clean = String(value || "").trim().toUpperCase();
  if (!clean && !required) return "";
  if (!EMPLOYEE_REQUEST_TYPES.has(clean)) {
    throw createHttpError(400, "requestType must be REGISTER or PASSWORD_RESET.");
  }
  return clean;
}

function assertValidEmpId(value) {
  const clean = String(value ?? "").trim();
  if (!isValidEmployeeId(clean)) {
    throw createHttpError(400, "Valid numeric Employee ID (1–20 digits) is required.");
  }
  return clean;
}

function assertValidDob(value) {
  const clean = String(value ?? "").trim();
  if (!isValidDateOfBirth(clean)) {
    throw createHttpError(400, "Valid date of birth (YYYY-MM-DD) is required.");
  }
  return clean;
}

router.get("/employee-health", async (_req, res, next) => {
  try {
    const result = await authService.checkExternalAuthHealth();
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

router.post("/employee-lookup", otpLimiter, async (req, res, next) => {
  try {
    const employeeId = assertValidEmpId(req.body?.employeeId);
    const requestType = assertValidRequestType(req.body?.requestType, { required: false });
    const result = await authService.lookupEmployeeSso({ employeeId, requestType });
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

router.post("/employee-requests", otpLimiter, async (req, res, next) => {
  try {
    const employeeId = assertValidEmpId(req.body?.employeeId);
    const requestType = assertValidRequestType(req.body?.requestType, { required: true });
    const { status, payload } = await authService.createEmployeeSsoRequest({ employeeId, requestType });
    return res.status(status || 202).json(payload);
  } catch (error) {
    return next(error);
  }
});

router.post("/employee-verify", otpLimiter, async (req, res, next) => {
  try {
    const token = sanitizeText(req.body?.token, { maxLength: 2048, required: true, fieldName: "token" });
    const result = await authService.verifyEmployeeSsoToken({ token });
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

router.post("/employee-manager-decision", otpLimiter, async (req, res, next) => {
  try {
    const token = sanitizeText(req.body?.token, { maxLength: 2048, required: true, fieldName: "token" });
    const decision = String(req.body?.decision || "").trim().toLowerCase();
    if (!["approve", "reject"].includes(decision)) {
      throw createHttpError(400, "decision must be approve or reject.");
    }
    const result = await authService.submitEmployeeManagerDecision({ token, decision });
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

router.post("/employee-registration/resume", otpLimiter, async (req, res, next) => {
  try {
    const employeeId = assertValidEmpId(req.body?.employeeId);
    const dateOfBirth = assertValidDob(req.body?.dateOfBirth);
    const result = await authService.resumeEmployeeRegistration({ employeeId, dateOfBirth });
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

router.post("/employee-registration/resend-verification", otpLimiter, async (req, res, next) => {
  try {
    const employeeId = assertValidEmpId(req.body?.employeeId);
    const dateOfBirth = assertValidDob(req.body?.dateOfBirth);
    const result = await authService.resendEmployeeRegistrationVerification({ employeeId, dateOfBirth });
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

router.post("/employee-registration/resend-pending", otpLimiter, async (req, res, next) => {
  try {
    const employeeId = assertValidEmpId(req.body?.employeeId);
    const dateOfBirth = assertValidDob(req.body?.dateOfBirth);
    const result = await authService.resendEmployeeRegistrationPending({ employeeId, dateOfBirth });
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

router.post("/employee-password-reset/resume", otpLimiter, async (req, res, next) => {
  try {
    const employeeId = assertValidEmpId(req.body?.employeeId);
    const dateOfBirth = assertValidDob(req.body?.dateOfBirth);
    const result = await authService.resumeEmployeePasswordReset({ employeeId, dateOfBirth });
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

router.post("/employee-password-reset/resend-verification", otpLimiter, async (req, res, next) => {
  try {
    const employeeId = assertValidEmpId(req.body?.employeeId);
    const dateOfBirth = assertValidDob(req.body?.dateOfBirth);
    const result = await authService.resendEmployeePasswordResetVerification({ employeeId, dateOfBirth });
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

router.post("/employee-password-reset/resend-pending", otpLimiter, async (req, res, next) => {
  try {
    const employeeId = assertValidEmpId(req.body?.employeeId);
    const dateOfBirth = assertValidDob(req.body?.dateOfBirth);
    const result = await authService.resendEmployeePasswordResetPending({ employeeId, dateOfBirth });
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

router.post("/employee-complete-password", otpLimiter, async (req, res, next) => {
  try {
    const token = sanitizeText(req.body?.token, { maxLength: 2048, required: true, fieldName: "token" });
    const password = assertValidPassword(req.body?.password, { minLength: 12, maxLength: 128 });
    const result = await authService.completeEmployeePassword({ token, password });
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

router.post("/logout", async (req, res) => {
  const result = await authService.logoutSession(req.body?.sessionId, req.body?.refreshToken);
  return res.json({
    message: "Logged out successfully.",
    externalLogout: result.externalLogout,
  });
});

router.post("/password-reset/request", otpLimiter, async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const role = String(req.body?.role || "").trim().toLowerCase();
    if (!isValidEmail(email) || !STAFF_ROLES.has(role)) {
      throw createHttpError(400, "Valid staff email and role are required.");
    }
    const result = await authService.requestPasswordReset(email, role);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

router.post("/password-reset/confirm", otpLimiter, async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const role = String(req.body?.role || "").trim().toLowerCase();
    const code = sanitizeText(req.body?.code, { maxLength: 16, required: true, fieldName: "code" });
    if (!isValidEmail(email) || !STAFF_ROLES.has(role)) {
      throw createHttpError(400, "Email, role, code, and new password are required.");
    }
    const newPassword = assertValidPassword(req.body?.newPassword);

    await authService.confirmPasswordReset({ email, role, code, newPassword });
    return res.json({ message: "Password reset successfully." });
  } catch (error) {
    return next(error);
  }
});

router.post("/registration/request", otpLimiter, requireAdmin, async (req, res, next) => {
  try {
    const fullName = sanitizeText(req.body?.fullName, { maxLength: 100, required: true, fieldName: "fullName" });
    const email = normalizeEmail(req.body?.email);
    const role = String(req.body?.role || "").trim().toLowerCase();

    if (!isValidEmail(email) || !STAFF_ROLES.has(role)) {
      throw createHttpError(400, "fullName, email, and staff role are required.");
    }
    if (ADMIN_ROLES.has(role) && req.auth?.role !== "super_admin") {
      throw createHttpError(403, "Only a Super Admin can register administrator accounts.");
    }

    await authService.requestRegistrationOtp({ fullName, email, role });
    return res.json({ message: "Registration OTP sent to super admin email." });
  } catch (error) {
    return next(error);
  }
});

// Expose ADMIN_ROLES check helper route mounting note: POST /api/admin-users/register lives in adminRoutes.js
module.exports = router;
module.exports.ADMIN_ROLES = ADMIN_ROLES;
