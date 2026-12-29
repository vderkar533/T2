const express = require("express");
const path = require("path");
const env = require("../config/env");
const pool = require("../db");
const { attachAuth } = require("../middleware/auth");
const { noStoreApiHeaders } = require("../middleware/security");
const { assertAdminAreaAccess, assertValidAreaName } = require("../services/areaService");
const { ensureGovernanceSchema, ensureUserAuthSchema } = require("../services/schemaService");
const servicePeopleService = require("../services/servicePeopleService");
const { createHttpError } = require("../utils/errors");
const { sanitizeText } = require("../utils/validation");

const authRoutes = require("./authRoutes");
const catalogRoutes = require("./catalogRoutes");
const ticketRoutes = require("./ticketRoutes");
const servicePeopleRoutes = require("./servicePeopleRoutes");
const adminRoutes = require("./adminRoutes");
const reportRoutes = require("./reportRoutes");
const areaRoutes = require("./areaRoutes");
const escalationRoutes = require("./escalationRoutes");
const settingsRoutes = require("./settingsRoutes");

const router = express.Router();

router.use("/api", noStoreApiHeaders);

router.get("/api/health", async (_req, res, next) => {
  try {
    await ensureUserAuthSchema();
    await ensureGovernanceSchema();
    await pool.query("SELECT 1");
    return res.json({ ok: true, message: "API and database are reachable." });
  } catch (error) {
    return next(error);
  }
});

router.get("/api/assignees", attachAuth, async (req, res, next) => {
  try {
    const rawSiteArea = sanitizeText(req.query?.siteArea, { maxLength: 60, required: true, fieldName: "siteArea" });
    const siteArea = await assertValidAreaName(rawSiteArea);
    await assertAdminAreaAccess(req.auth, siteArea);
    const serviceType = sanitizeText(req.query?.serviceType, { maxLength: 60, required: true, fieldName: "serviceType" });
    const serviceName = sanitizeText(req.query?.serviceName, { maxLength: 80 });
    const locationName = sanitizeText(req.query?.locationName, { maxLength: 120 });

    const assignees = await servicePeopleService.listAssignees({
      siteArea,
      serviceType,
      serviceName: serviceName || null,
      locationName: locationName || null,
    });
    return res.json({ assignees });
  } catch (error) {
    return next(error);
  }
});

router.use("/api/auth", authRoutes);
router.use("/api/areas", areaRoutes);
router.use("/api/escalations", escalationRoutes);
router.use("/api/catalog", catalogRoutes);
router.use("/api/tickets", ticketRoutes);
router.use("/api/service-people", servicePeopleRoutes);
router.use("/api/admin-users", adminRoutes);
router.use("/api/reports", reportRoutes);
router.use("/api/settings", settingsRoutes);

function sendVoiceApk(_req, res, next) {
  const filePath = path.join(env.qrDownloadDir, "my_voice.apk");
  res.download(filePath, "my_voice.apk", (err) => {
    if (err && !res.headersSent) next(createHttpError(404, "APK file not found."));
  });
}

function sendAppReleaseApk(_req, res, next) {
  res.download(env.appReleaseApkPath, "app-release.apk", (err) => {
    if (err && !res.headersSent) next(createHttpError(404, "APK file not found."));
  });
}

router.get("/app-release.apk", sendAppReleaseApk);
router.get("/qr-download/my_voice.apk", sendVoiceApk);
router.use("/qr-download", express.static(env.qrDownloadDir, { dotfiles: "deny", index: false }));
router.get("/my_voice.apk", sendVoiceApk);
router.get("/facility-service-management.apk", sendVoiceApk);

router.get("/", (_req, res) => {
  res.type("text/plain").send("Backend is running");
});

module.exports = router;
