const express = require("express");
const { requireAdmin, requireSuperAdmin } = require("../middleware/auth");
const { createRateLimiter } = require("../middleware/rateLimit");
const areaService = require("../services/areaService");
const authService = require("../services/authService");
const servicePeopleService = require("../services/servicePeopleService");
const { createHttpError } = require("../utils/errors");
const { normalizeEmail } = require("../utils/formatters");
const {
  ADMIN_ROLES,
  assertValidPassword,
  isValidEmail,
  parsePositiveId,
  sanitizeText,
} = require("../utils/validation");

const router = express.Router();

const registerLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: "Too many registration attempts. Please try again later.",
});

router.get("/", requireAdmin, async (_req, res, next) => {
  try {
    const adminUsers = await servicePeopleService.listAdminUsers();
    return res.json({ adminUsers });
  } catch (error) {
    return next(error);
  }
});

router.post("/register", registerLimiter, requireSuperAdmin, async (req, res, next) => {
  try {
    const fullName = sanitizeText(req.body?.fullName, { maxLength: 100, required: true, fieldName: "fullName" });
    const email = normalizeEmail(req.body?.email);
    const role = String(req.body?.role || "admin_user").trim().toLowerCase();
    const assignedAreas = Array.isArray(req.body?.assignedAreas) ? req.body.assignedAreas : [];

    if (!isValidEmail(email)) throw createHttpError(400, "Valid email is required.");
    if (!ADMIN_ROLES.has(role)) throw createHttpError(400, "Only admin roles can use this endpoint.");
    const password = assertValidPassword(req.body?.password);

    const user = await authService.registerAdminUser({
      fullName,
      email,
      password,
      role,
      assignedAreas,
      bypassOtp: true,
      createdBy: req.auth.userId,
    });
    return res.status(201).json({ message: "Admin registered successfully.", user });
  } catch (error) {
    return next(error);
  }
});

router.put("/:id/areas", requireSuperAdmin, async (req, res, next) => {
  try {
    const userId = parsePositiveId(req.params.id, "admin user id");
    const areas = Array.isArray(req.body?.areas) ? req.body.areas : [];
    const result = await areaService.setAdminAssignedAreas(userId, areas, req.auth.userId);
    return res.json({
      message: `Assigned areas updated for ${result.user.full_name}.`,
      userId,
      assignedAreas: result.assignedAreas,
    });
  } catch (error) {
    return next(error);
  }
});

router.patch("/:id/role", requireSuperAdmin, async (req, res, next) => {
  try {
    const targetUserId = parsePositiveId(req.params.id, "admin user id");
    const nextRole = String(req.body?.role || "").trim().toLowerCase();
    if (!["admin_user", "super_admin"].includes(nextRole)) {
      throw createHttpError(400, "Role must be admin_user or super_admin.");
    }
    const updated = await servicePeopleService.updateAdminRole({
      targetUserId,
      nextRole,
      actorUserId: req.auth.userId,
    });
    return res.json({ message: `Role updated to ${nextRole === "super_admin" ? "Super Admin" : "Admin"}.`, user: updated });
  } catch (error) {
    return next(error);
  }
});

router.delete("/:id", requireSuperAdmin, async (req, res, next) => {
  try {
    const targetUserId = parsePositiveId(req.params.id, "admin user id");
    const removed = await servicePeopleService.deleteAdminUser({
      targetUserId,
      actorUserId: req.auth.userId,
    });
    return res.json({ message: `${removed.full_name} removed from administrators.` });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
