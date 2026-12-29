const express = require("express");
const { requireAdmin } = require("../middleware/auth");
const {
  assertAdminAreaAccess,
  assertValidAreaName,
  getEffectiveAllowedAreas,
} = require("../services/areaService");
const escalationConfigService = require("../services/escalationConfigService");
const { createHttpError } = require("../utils/errors");
const { parsePositiveId, sanitizeText } = require("../utils/validation");

const router = express.Router();

router.get("/matrix", requireAdmin, async (req, res, next) => {
  try {
    const areaName = sanitizeText(req.query?.areaName || "", { maxLength: 60 });
    if (areaName) {
      await assertAdminAreaAccess(req.auth, areaName);
    }
    const allowedAreas = await getEffectiveAllowedAreas(req.auth);
    const rules = await escalationConfigService.listEscalationMatrix({
      areaName: areaName || "",
      allowedAreas,
    });
    return res.json({ rules });
  } catch (error) {
    return next(error);
  }
});

router.put("/matrix", requireAdmin, async (req, res, next) => {
  try {
    const rawAreaName = sanitizeText(req.body?.areaName, { maxLength: 60, required: true, fieldName: "areaName" });
    const areaName = await assertValidAreaName(rawAreaName, { allowInactive: true });
    await assertAdminAreaAccess(req.auth, areaName);

    const rule = await escalationConfigService.upsertEscalationRule({
      areaName,
      escalationLevel: req.body?.escalationLevel,
      levelLabel: req.body?.levelLabel,
      recipientName: req.body?.recipientName,
      recipientEmails: req.body?.recipientEmails,
      triggerAfterValue: req.body?.triggerAfterValue,
      triggerAfterUnit: req.body?.triggerAfterUnit,
      isActive: req.body?.isActive,
      updatedBy: req.auth.userId,
    });
    return res.json({ message: `Escalation Level ${rule.escalationLevel} saved for ${rule.areaName}.`, rule });
  } catch (error) {
    return next(error);
  }
});

router.delete("/matrix/:id", requireAdmin, async (req, res, next) => {
  try {
    const id = parsePositiveId(req.params.id, "escalation rule id");
    const existing = await escalationConfigService.getEscalationRuleById(id);
    if (!existing) {
      throw createHttpError(404, "Escalation matrix rule not found.");
    }
    await assertAdminAreaAccess(req.auth, existing.areaName);

    const removed = await escalationConfigService.deleteEscalationRule(id);
    return res.json({
      message: `Escalation Level ${removed.escalationLevel} removed for ${removed.areaName}.`,
      rule: removed,
    });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
