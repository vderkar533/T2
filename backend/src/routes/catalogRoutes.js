const express = require("express");
const { requireAdmin } = require("../middleware/auth");
const { assertAdminAreaAccess, assertValidAreaName } = require("../services/areaService");
const catalogService = require("../services/catalogService");
const { normalizeCatalogText, parseCatalogTimeLimitPayload } = require("../utils/formatters");
const { sanitizeText } = require("../utils/validation");

const router = express.Router();

router.get("/options", async (_req, res, next) => {
  try {
    return res.json(await catalogService.getCatalogOptionsData());
  } catch (error) {
    return next(error);
  }
});

router.post("/locations", requireAdmin, async (req, res, next) => {
  try {
    const rawSiteArea = normalizeCatalogText(req.body?.siteArea);
    const siteArea = await assertValidAreaName(rawSiteArea);
    await assertAdminAreaAccess(req.auth, siteArea);
    const locationName = sanitizeText(normalizeCatalogText(req.body?.locationName), {
      maxLength: 120,
      required: true,
      fieldName: "locationName",
    });

    const catalog = await catalogService.addLocation(siteArea, locationName);
    return res.status(201).json({ message: "Location added to service catalog.", catalog });
  } catch (error) {
    return next(error);
  }
});

router.delete("/locations", requireAdmin, async (req, res, next) => {
  try {
    const rawSiteArea = normalizeCatalogText(req.query?.siteArea);
    const siteArea = await assertValidAreaName(rawSiteArea, { allowInactive: true });
    await assertAdminAreaAccess(req.auth, siteArea);
    const locationName = sanitizeText(normalizeCatalogText(req.query?.locationName), {
      maxLength: 120,
      required: true,
      fieldName: "locationName",
    });

    const catalog = await catalogService.removeLocation(siteArea, locationName);
    return res.json({ message: "Location removed from service catalog.", catalog });
  } catch (error) {
    return next(error);
  }
});

router.post("/services", requireAdmin, async (req, res, next) => {
  try {
    const rawSiteArea = normalizeCatalogText(req.body?.siteArea);
    const siteArea = await assertValidAreaName(rawSiteArea);
    await assertAdminAreaAccess(req.auth, siteArea);
    const serviceType = sanitizeText(normalizeCatalogText(req.body?.serviceType), {
      maxLength: 60,
      required: true,
      fieldName: "serviceType",
    });
    const serviceName = sanitizeText(normalizeCatalogText(req.body?.serviceName), {
      maxLength: 80,
      required: true,
      fieldName: "serviceName",
    });
    const timeLimit = parseCatalogTimeLimitPayload(req.body);

    const catalog = await catalogService.saveService(siteArea, serviceType, serviceName, timeLimit);
    return res.status(201).json({ message: "Service added to service catalog.", catalog });
  } catch (error) {
    return next(error);
  }
});

router.delete("/services", requireAdmin, async (req, res, next) => {
  try {
    const rawSiteArea = normalizeCatalogText(req.query?.siteArea);
    const siteArea = await assertValidAreaName(rawSiteArea, { allowInactive: true });
    await assertAdminAreaAccess(req.auth, siteArea);
    const serviceType = sanitizeText(normalizeCatalogText(req.query?.serviceType), {
      maxLength: 60,
      required: true,
      fieldName: "serviceType",
    });
    const serviceName = sanitizeText(normalizeCatalogText(req.query?.serviceName), {
      maxLength: 80,
      required: true,
      fieldName: "serviceName",
    });

    const catalog = await catalogService.removeService(siteArea, serviceType, serviceName);
    return res.json({ message: "Service removed from service catalog.", catalog });
  } catch (error) {
    return next(error);
  }
});

router.patch("/services/time-limit", requireAdmin, async (req, res, next) => {
  try {
    const rawSiteArea = normalizeCatalogText(req.body?.siteArea);
    const siteArea = await assertValidAreaName(rawSiteArea);
    await assertAdminAreaAccess(req.auth, siteArea);
    const serviceType = sanitizeText(normalizeCatalogText(req.body?.serviceType), {
      maxLength: 60,
      required: true,
      fieldName: "serviceType",
    });
    const serviceName = sanitizeText(normalizeCatalogText(req.body?.serviceName), {
      maxLength: 80,
      required: true,
      fieldName: "serviceName",
    });
    const timeLimit = parseCatalogTimeLimitPayload(req.body);

    const catalog = await catalogService.saveService(siteArea, serviceType, serviceName, timeLimit);
    return res.json({ message: "Service time limit updated.", catalog });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
