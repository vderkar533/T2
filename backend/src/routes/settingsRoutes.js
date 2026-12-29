const express = require("express");
const { attachAuth, requireSuperAdmin } = require("../middleware/auth");
const settingsService = require("../services/settingsService");

const router = express.Router();

router.get("/image", attachAuth, async (_req, res, next) => {
  try {
    const settings = await settingsService.getImageSettings();
    return res.json({ settings });
  } catch (error) {
    return next(error);
  }
});

router.put("/image", requireSuperAdmin, async (req, res, next) => {
  try {
    const settings = await settingsService.updateImageSettings({
      imageUploadEnabled: req.body?.imageUploadEnabled,
      imageRequiredForService: req.body?.imageRequiredForService,
      imageMaxSizeMb: req.body?.imageMaxSizeMb,
      updatedBy: req.auth.userId,
    });
    return res.json({
      message: "Image attachment settings updated.",
      settings,
    });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
