const express = require("express");
const { requireAdmin, requireAuth } = require("../middleware/auth");
const {
  assertAdminAreaAccess,
  assertValidAreaName,
  getEffectiveAllowedAreas,
} = require("../services/areaService");
const servicePeopleService = require("../services/servicePeopleService");
const { processQueuedTickets } = require("../services/ticketService");
const { createHttpError } = require("../utils/errors");
const { normalizeEmail } = require("../utils/formatters");
const {
  assertValidPassword,
  isValidEmail,
  parsePositiveId,
  sanitizeText,
} = require("../utils/validation");

const router = express.Router();

router.patch("/me/availability", requireAuth, async (req, res, next) => {
  try {
    if (req.auth.role !== "service_person") {
      throw createHttpError(403, "Only service personnel can update their availability.");
    }
    if (typeof req.body?.isAvailable !== "boolean") {
      throw createHttpError(400, "isAvailable boolean is required.");
    }
    const updated = await servicePeopleService.updateServicePersonAvailability({
      servicePersonId: req.auth.userId,
      isAvailable: req.body.isAvailable,
    });

    let assignedFromQueue = [];
    if (updated.isAvailable) {
      assignedFromQueue = await processQueuedTickets();
    }

    const myQueueCount = assignedFromQueue.filter(
      (t) => Number(t.assigneeId) === Number(req.auth.userId)
    ).length;

    const message = updated.isAvailable
      ? myQueueCount > 0
        ? `You are now Available. ${myQueueCount} queued ticket(s) have been automatically assigned to you.`
        : "You are now marked as Available for ticket assignment."
      : "You are now Unavailable. You can still update your existing tickets, and new tickets will go to other available assignees or the queue.";

    return res.json({
      message,
      assignedFromQueueCount: myQueueCount,
      ...updated,
    });
  } catch (error) {
    return next(error);
  }
});

router.get("/", requireAdmin, async (req, res, next) => {
  try {
    const allowedAreas = await getEffectiveAllowedAreas(req.auth);
    const requestedArea = req.query?.siteArea ? sanitizeText(req.query.siteArea, { maxLength: 60 }) : "";
    if (requestedArea) {
      await assertAdminAreaAccess(req.auth, requestedArea);
    }

    const result = await servicePeopleService.listServicePeople({
      siteArea: requestedArea || undefined,
      serviceType: req.query?.serviceType,
      serviceName: req.query?.serviceName,
      locationName: req.query?.locationName,
      includeInactive: req.query?.includeInactive,
      allowedAreas,
    });
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

router.post("/", requireAdmin, async (req, res, next) => {
  try {
    const fullName = sanitizeText(req.body?.fullName, { maxLength: 100, required: true, fieldName: "fullName" });
    const email = normalizeEmail(req.body?.email);
    const rawSiteArea = sanitizeText(req.body?.siteArea, { maxLength: 60, required: true, fieldName: "siteArea" });
    const siteArea = await assertValidAreaName(rawSiteArea);
    await assertAdminAreaAccess(req.auth, siteArea);

    const serviceType = sanitizeText(req.body?.serviceType, { maxLength: 60, required: true, fieldName: "serviceType" });
    const serviceName = sanitizeText(req.body?.serviceName, { maxLength: 80 });
    const locationName = sanitizeText(req.body?.locationName, { maxLength: 120 });

    if (!isValidEmail(email)) throw createHttpError(400, "Valid email is required.");
    const password = assertValidPassword(req.body?.password || "service123");

    const servicePerson = await servicePeopleService.createServicePersonRecord({
      fullName,
      email,
      password,
      siteArea,
      serviceType,
      serviceName: serviceName || null,
      locationName: locationName || null,
      active: req.body?.active,
    });

    return res.status(201).json({
      message: "Service person registered successfully.",
      servicePerson,
    });
  } catch (error) {
    return next(error);
  }
});

router.delete("/:id", requireAdmin, async (req, res, next) => {
  try {
    const id = parsePositiveId(req.params.id, "service person id");
    const target = await servicePeopleService.getServicePersonById(id);
    if (!target) throw createHttpError(404, "Service person not found.");
    await assertAdminAreaAccess(req.auth, target.site_area);

    const removed = await servicePeopleService.deleteServicePersonRecord(id);
    return res.json({ message: `${removed.full_name} deleted permanently.` });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
