const express = require("express");
const { attachAuth, requireSuperAdmin } = require("../middleware/auth");
const areaService = require("../services/areaService");
const { isSuperAdminRole } = require("../utils/formatters");
const { parsePositiveId, sanitizeText } = require("../utils/validation");

const router = express.Router();

router.get("/", attachAuth, async (req, res, next) => {
  try {
    const wantsInactive = String(req.query?.includeInactive || "").toLowerCase() === "true";
    const isSuper = req.auth && isSuperAdminRole(req.auth.role);
    const includeInactive = Boolean(wantsInactive && isSuper);
    const withStats = Boolean(req.query?.withStats === "true" && isSuper);

    const areas = await areaService.listAreas({ includeInactive, withStats });
    return res.json({ areas });
  } catch (error) {
    return next(error);
  }
});

router.post("/", requireSuperAdmin, async (req, res, next) => {
  try {
    const areaName = sanitizeText(req.body?.areaName, { maxLength: 60, required: true, fieldName: "areaName" });
    const description = sanitizeText(req.body?.description || "", { maxLength: 255 });
    const accentColor = sanitizeText(req.body?.accentColor || "#c81e27", { maxLength: 20 });
    const iconName = sanitizeText(req.body?.iconName || "building", { maxLength: 40 });
    const displayOrder = req.body?.displayOrder !== undefined ? Number(req.body.displayOrder) : 100;

    const area = await areaService.createArea({
      areaName,
      description,
      accentColor,
      iconName,
      displayOrder,
      actorId: req.auth.userId,
    });
    return res.status(201).json({ message: `Area "${area.areaName}" created successfully.`, area });
  } catch (error) {
    return next(error);
  }
});

router.patch("/:id", requireSuperAdmin, async (req, res, next) => {
  try {
    const id = parsePositiveId(req.params.id, "area id");
    const patch = {};
    if (req.body?.areaName !== undefined) {
      patch.areaName = sanitizeText(req.body.areaName, { maxLength: 60, required: true, fieldName: "areaName" });
    }
    if (req.body?.description !== undefined) {
      patch.description = sanitizeText(req.body.description, { maxLength: 255 });
    }
    if (req.body?.accentColor !== undefined) {
      patch.accentColor = sanitizeText(req.body.accentColor, { maxLength: 20 });
    }
    if (req.body?.iconName !== undefined) {
      patch.iconName = sanitizeText(req.body.iconName, { maxLength: 40 });
    }
    if (req.body?.displayOrder !== undefined) {
      patch.displayOrder = Number(req.body.displayOrder);
    }
    if (req.body?.isActive !== undefined) {
      patch.isActive = Boolean(req.body.isActive);
    }

    const area = await areaService.updateArea(id, patch);
    return res.json({ message: `Area "${area.areaName}" updated.`, area });
  } catch (error) {
    return next(error);
  }
});

router.delete("/:id", requireSuperAdmin, async (req, res, next) => {
  try {
    const id = parsePositiveId(req.params.id, "area id");
    const result = await areaService.deleteOrDeactivateArea(id);
    const message =
      result.mode === "deactivated"
        ? `Area "${result.areaName}" has existing records and was deactivated instead of deleted.`
        : `Area "${result.areaName}" deleted permanently.`;
    return res.json({ message, ...result });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
