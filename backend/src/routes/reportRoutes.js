const express = require("express");
const { requireAdmin } = require("../middleware/auth");
const { createRateLimiter } = require("../middleware/rateLimit");
const { generateAnalyticsWorkbookBuffer } = require("../services/reportService");

const router = express.Router();

const exportLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 20,
  message: "Too many report export requests. Please try again shortly.",
});

router.post("/analytics-xlsx", exportLimiter, requireAdmin, async (req, res, next) => {
  try {
    const buffer = await generateAnalyticsWorkbookBuffer(req.body || {});
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader("Content-Disposition", 'attachment; filename="ticket-analytics-report.xlsx"');
    return res.send(buffer);
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
