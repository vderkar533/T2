const fs = require("fs");
const express = require("express");
const { attachAuth, requireAuth } = require("../middleware/auth");
const {
  assertAdminAreaAccess,
  assertValidAreaName,
  getEffectiveAllowedAreas,
} = require("../services/areaService");
const { getAttachmentRecordById, getTicketAttachments } = require("../services/attachmentService");
const ticketService = require("../services/ticketService");
const { createHttpError } = require("../utils/errors");
const {
  ADMIN_ROLES,
  SERVICE_REQUEST_STATUSES,
  TICKET_STATUSES,
  parsePositiveId,
  sanitizeText,
} = require("../utils/validation");

const router = express.Router();

function resolveEffectiveRole(req, fallbackRole) {
  if (req.auth?.role) return req.auth.role;
  return String(fallbackRole || "").trim().toLowerCase();
}

function assertAdminIfAuthenticated(req) {
  if (req.auth && !ADMIN_ROLES.has(req.auth.role)) {
    throw createHttpError(403, "Only administrators can perform this action.");
  }
}

function getScalarId(value) {
  const raw = Array.isArray(value) ? value[0] : value;
  return Number(raw);
}

router.post("/", attachAuth, async (req, res, next) => {
  try {
    const userId = req.auth?.userId || parsePositiveId(req.body?.userId, "userId");
    const rawSiteArea = sanitizeText(req.body?.siteArea, { maxLength: 60, required: true, fieldName: "siteArea" });
    const siteArea = await assertValidAreaName(rawSiteArea);
    const serviceType = sanitizeText(req.body?.serviceType, { maxLength: 60, required: true, fieldName: "serviceType" });
    const serviceName = sanitizeText(req.body?.serviceName, { maxLength: 80, required: true, fieldName: "serviceName" });
    const locationName = sanitizeText(req.body?.locationName, { maxLength: 120, required: true, fieldName: "locationName" });
    const remarks = sanitizeText(req.body?.remarks, { maxLength: 2000 });

    const imageAttachment = req.body?.imageAttachment || null;

    const ticket = await ticketService.createTicket({
      userId,
      siteArea,
      serviceType,
      serviceName,
      locationName,
      remarks: remarks || null,
      imageAttachment,
    });

    return res.status(201).json({ message: "Ticket created successfully.", ticket });
  } catch (error) {
    return next(error);
  }
});

router.get("/", attachAuth, async (req, res, next) => {
  try {
    const role = resolveEffectiveRole(req, req.query?.role);
    const userId = req.auth && !ADMIN_ROLES.has(req.auth.role) ? String(req.auth.userId) : req.query?.userId;
    const rawSiteArea = req.query?.siteArea ? sanitizeText(req.query.siteArea, { maxLength: 60 }) : "";
    let siteArea = "";
    if (rawSiteArea) {
      siteArea = await assertValidAreaName(rawSiteArea, { allowInactive: true });
      if (req.auth && ADMIN_ROLES.has(req.auth.role)) {
        await assertAdminAreaAccess(req.auth, siteArea);
      }
    }

    const allowedAreas = req.auth && ADMIN_ROLES.has(req.auth.role)
      ? await getEffectiveAllowedAreas(req.auth)
      : null;

    const tickets = await ticketService.listTickets({ role, userId, siteArea, allowedAreas });
    return res.json({ tickets });
  } catch (error) {
    return next(error);
  }
});

router.get("/:id/events", requireAuth, async (req, res, next) => {
  try {
    const ticketId = parsePositiveId(req.params.id, "ticket id");
    const ticketRow = await ticketService.fetchTicketRowById(ticketId);
    if (!ticketRow) throw createHttpError(404, "Ticket not found.");

    if (ADMIN_ROLES.has(req.auth.role)) {
      await assertAdminAreaAccess(req.auth, ticketRow.site_area);
    } else if (req.auth.role === "service_person") {
      if (getScalarId(ticketRow.assigned_person_id) !== getScalarId(req.auth.userId)) {
        throw createHttpError(403, "You can view events only for your assigned tickets.");
      }
    } else if (Number(ticketRow.user_id) !== Number(req.auth.userId)) {
      throw createHttpError(403, "You can view events only for your own tickets.");
    }

    const events = await ticketService.getTicketEvents(ticketId);
    return res.json({ events });
  } catch (error) {
    return next(error);
  }
});

router.get("/:id/attachments", requireAuth, async (req, res, next) => {
  try {
    const ticketId = parsePositiveId(req.params.id, "ticket id");
    const ticketRow = await ticketService.fetchTicketRowById(ticketId);
    if (!ticketRow) throw createHttpError(404, "Ticket not found.");

    if (ADMIN_ROLES.has(req.auth.role)) {
      await assertAdminAreaAccess(req.auth, ticketRow.site_area);
    } else if (req.auth.role === "service_person") {
      if (getScalarId(ticketRow.assigned_person_id) !== getScalarId(req.auth.userId)) {
        throw createHttpError(403, "You can view attachments only for your assigned tickets.");
      }
    } else if (Number(ticketRow.user_id) !== Number(req.auth.userId)) {
      throw createHttpError(403, "You can view attachments only for your own tickets.");
    }

    const attachments = await getTicketAttachments(ticketId);
    return res.json({ attachments });
  } catch (error) {
    return next(error);
  }
});

router.get("/:id/attachments/:attachmentId", requireAuth, async (req, res, next) => {
  try {
    const ticketId = parsePositiveId(req.params.id, "ticket id");
    const attachmentId = parsePositiveId(req.params.attachmentId, "attachment id");
    const ticketRow = await ticketService.fetchTicketRowById(ticketId);
    if (!ticketRow) throw createHttpError(404, "Ticket not found.");

    if (ADMIN_ROLES.has(req.auth.role)) {
      await assertAdminAreaAccess(req.auth, ticketRow.site_area);
    } else if (req.auth.role === "service_person") {
      if (getScalarId(ticketRow.assigned_person_id) !== getScalarId(req.auth.userId)) {
        throw createHttpError(403, "You can view attachments only for your assigned tickets.");
      }
    } else if (Number(ticketRow.user_id) !== Number(req.auth.userId)) {
      throw createHttpError(403, "You can view attachments only for your own tickets.");
    }

    const attachment = await getAttachmentRecordById(ticketId, attachmentId);
    if (!attachment || !fs.existsSync(attachment.filePath)) {
      throw createHttpError(404, "Attachment file not found.");
    }

    const safeDownloadName = String(attachment.originalName || "image")
      .replace(/["\r\n]/g, "_")
      .trim() || "image";
    res.setHeader("Content-Type", attachment.mimeType || "application/octet-stream");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, max-age=3600");
    res.setHeader("Content-Disposition", `inline; filename="${safeDownloadName}"`);
    return res.sendFile(attachment.filePath);
  } catch (error) {
    return next(error);
  }
});

router.post("/:id/assign", attachAuth, async (req, res, next) => {
  try {
    assertAdminIfAuthenticated(req);
    const ticketId = parsePositiveId(req.params.id, "ticket id");
    const existing = await ticketService.fetchTicketRowById(ticketId);
    if (!existing) throw createHttpError(404, "Ticket not found.");
    await assertAdminAreaAccess(req.auth, existing.site_area);

    const personId = parsePositiveId(req.body?.personId, "personId");
    const adminUserId = req.auth?.userId || (req.body?.adminUserId ? parsePositiveId(req.body.adminUserId, "adminUserId") : null);

    const ticket = await ticketService.assignTicket({
      ticketId,
      personId,
      adminUserId,
      actorRole: req.auth?.role || "admin_user",
    });
    return res.json({ message: "Ticket assigned.", ticket });
  } catch (error) {
    return next(error);
  }
});

router.post("/:id/reopen", attachAuth, async (req, res, next) => {
  try {
    if (req.auth && ADMIN_ROLES.has(req.auth.role)) {
      throw createHttpError(403, "Only ticket owners can reopen resolved tickets.");
    }
    const ticketId = parsePositiveId(req.params.id, "ticket id");
    const userId = req.auth?.userId || parsePositiveId(req.body?.userId, "userId");
    const remark = sanitizeText(req.body?.remark, { maxLength: 2000, required: true, fieldName: "Reopen remark" });

    const ticket = await ticketService.reopenTicket({ ticketId, userId, remark });
    return res.json({ message: "Ticket reopened.", ticket });
  } catch (error) {
    return next(error);
  }
});

router.patch("/:id/status", attachAuth, async (req, res, next) => {
  try {
    assertAdminIfAuthenticated(req);
    const ticketId = parsePositiveId(req.params.id, "ticket id");
    const existing = await ticketService.fetchTicketRowById(ticketId);
    if (!existing) throw createHttpError(404, "Ticket not found.");
    await assertAdminAreaAccess(req.auth, existing.site_area);

    const status = sanitizeText(req.body?.status, { maxLength: 20, required: true, fieldName: "status" });
    if (!TICKET_STATUSES.has(status)) {
      throw createHttpError(400, "Invalid status.");
    }
    const adminRemark = sanitizeText(req.body?.adminRemark, { maxLength: 2000 });
    const adminUserId = req.auth?.userId || (req.body?.adminUserId ? parsePositiveId(req.body.adminUserId, "adminUserId") : null);

    const ticket = await ticketService.updateTicketStatus({
      ticketId,
      status,
      adminRemark: adminRemark || null,
      adminUserId,
      actorRole: req.auth?.role || "admin_user",
    });
    return res.json({ message: "Ticket status updated.", ticket });
  } catch (error) {
    return next(error);
  }
});

router.patch("/:id/service-status", attachAuth, async (req, res, next) => {
  try {
    if (req.auth && req.auth.role !== "service_person") {
      throw createHttpError(403, "Only service assignees can submit service status updates.");
    }
    const ticketId = parsePositiveId(req.params.id, "ticket id");
    const servicePersonId = req.auth?.userId || parsePositiveId(req.body?.servicePersonId, "servicePersonId");
    const status = sanitizeText(req.body?.status, { maxLength: 20, required: true, fieldName: "status" });
    if (!SERVICE_REQUEST_STATUSES.has(status)) {
      throw createHttpError(400, "Invalid service status.");
    }
    const remark = sanitizeText(req.body?.remark, { maxLength: 2000, required: true, fieldName: "Remark" });
    const imageAttachment = req.body?.imageAttachment || null;

    const ticket = await ticketService.submitServiceStatus({
      ticketId,
      servicePersonId,
      status,
      remark,
      imageAttachment,
    });
    return res.json({ message: "Ticket status updated.", ticket });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
