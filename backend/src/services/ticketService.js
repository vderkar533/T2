const pool = require("../db");
const env = require("../config/env");
const { ALL_SERVICES_OPTION } = require("../config/catalog");
const { ensureTicketSlaSchema } = require("./schemaService");
const { getServiceTimeLimitConfig } = require("./catalogService");
const { getAreaAdminEmails, getAreaEscalationRecipients } = require("./escalationConfigService");
const { notifyTicketEmail } = require("./notificationService");
const { pickBestAutoAssignee } = require("./servicePeopleService");
const { getImageSettings } = require("./settingsService");
const {
  attachAttachmentsToTickets,
  parseAndValidateImagePayload,
  saveTicketAttachment,
} = require("./attachmentService");
const { createHttpError } = require("../utils/errors");
const {
  buildSlaDueAt,
  buildTicketNumber,
  formatTimeLimit,
  mapTicket,
  optionalText,
} = require("../utils/formatters");

const TICKET_SELECT_SQL = `
  SELECT t.*, u.full_name AS requested_by, u.email AS requested_by_email,
         sp.id AS assigned_sp_id, sp.full_name AS assigned_person_name, sp.email AS assigned_person_email
  FROM tickets t
  INNER JOIN users u ON u.id = t.user_id
  LEFT JOIN service_people sp ON sp.id = t.assigned_person_id
`;

const ALLOWED_STATUS_TRANSITIONS = {
  Open: ["Hold", "Resolved", "Cancelled"],
  Hold: ["Resolved", "Cancelled"],
  Resolved: [],
  Cancelled: [],
};

async function fetchTicketRowById(id) {
  const [rows] = await pool.query(`${TICKET_SELECT_SQL} WHERE t.id = ?`, [id]);
  return rows[0] || null;
}

async function mapTicketWithAttachments(row) {
  const mapped = mapTicket(row);
  const [withAttachments] = await attachAttachmentsToTickets([mapped]);
  return withAttachments;
}

async function addTicketEvent({
  ticketId,
  actorRole,
  actorId = null,
  action,
  fromStatus = null,
  toStatus = null,
  note = null,
}) {
  const [result] = await pool.query(
    `INSERT INTO ticket_events (ticket_id, actor_role, actor_id, action, from_status, to_status, note)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [ticketId, actorRole, actorId, action, fromStatus, toStatus, note]
  );
  return result?.insertId || null;
}

async function createTicket({
  userId,
  siteArea,
  serviceType,
  serviceName,
  locationName,
  remarks,
  imageAttachment = null,
}) {
  await ensureTicketSlaSchema();

  // Validate optional image attachment BEFORE inserting ticket row
  let parsedImage = null;
  if (imageAttachment && (imageAttachment.dataUrl || imageAttachment.base64)) {
    const imgSettings = await getImageSettings();
    if (!imgSettings.imageUploadEnabled) {
      throw createHttpError(403, "Image attachments are currently disabled by the Super Admin.");
    }
    parsedImage = parseAndValidateImagePayload(imageAttachment, {
      maxSizeMb: imgSettings.imageMaxSizeMb,
    });
  }

  const serviceTimeLimit = await getServiceTimeLimitConfig(siteArea, serviceType, serviceName);
  const slaDueAt = buildSlaDueAt(serviceTimeLimit.timeLimitMinutes);

  const [result] = await pool.query(
    `INSERT INTO tickets
     (user_id, site_area, service_type, service_name, location_name, remarks, status, sla_limit_hours, sla_limit_minutes, sla_due_at)
     VALUES (?, ?, ?, ?, ?, ?, 'Open', ?, ?, ?)`,
    [
      userId,
      siteArea,
      serviceType,
      serviceName,
      locationName,
      remarks || null,
      serviceTimeLimit.timeLimitHours,
      serviceTimeLimit.timeLimitMinutes,
      slaDueAt,
    ]
  );

  const ticketNumber = buildTicketNumber(siteArea, result.insertId);
  await pool.query("UPDATE tickets SET ticket_number = ? WHERE id = ?", [ticketNumber, result.insertId]);

  const createdEventId = await addTicketEvent({
    ticketId: result.insertId,
    actorRole: "normal_user",
    actorId: userId,
    action: "CREATED",
    fromStatus: null,
    toStatus: "Open",
    note: remarks || null,
  });

  if (parsedImage) {
    const [userRows] = await pool.query("SELECT full_name FROM users WHERE id = ? LIMIT 1", [userId]);
    await saveTicketAttachment({
      ticketId: result.insertId,
      ticketEventId: createdEventId,
      uploadedByRole: "normal_user",
      uploadedById: userId,
      uploadedByName: userRows[0]?.full_name || "",
      parsedImage,
    });
  }

  // Automatically assign to the least-loaded available service person (topmost on tie / all 0)
  const autoAssignee = await pickBestAutoAssignee({
    siteArea,
    serviceType,
    serviceName,
    locationName,
  });

  if (autoAssignee) {
    await pool.query("UPDATE tickets SET assigned_person_id = ? WHERE id = ?", [
      autoAssignee.id,
      result.insertId,
    ]);
    await addTicketEvent({
      ticketId: result.insertId,
      actorRole: "system",
      actorId: null,
      action: "AUTO_ASSIGNED",
      fromStatus: "Open",
      toStatus: "Open",
      note: `Automatically assigned to ${autoAssignee.fullName} (${autoAssignee.email})`,
    });
  }

  const row = await fetchTicketRowById(result.insertId);
  const areaAdminEmails = await getAreaAdminEmails(siteArea);

  if (!autoAssignee) {
    await addTicketEvent({
      ticketId: result.insertId,
      actorRole: "system",
      actorId: null,
      action: "QUEUED",
      fromStatus: "Open",
      toStatus: "Open",
      note: "No service person is currently available. Ticket placed in queue.",
    });
  }

  notifyTicketEmail({
    to: [env.adminNotifyEmail, ...areaAdminEmails, row.requested_by_email, row.assigned_person_email].filter(Boolean),
    subject: autoAssignee
      ? `[Ticket ${ticketNumber}] TICKET CREATED & ASSIGNED`
      : `[Ticket ${ticketNumber}] TICKET PLACED IN QUEUE`,
    title: autoAssignee ? "Ticket Notification" : "Ticket Queued",
    introLines: [
      autoAssignee
        ? `Ticket #${ticketNumber} has been created and automatically assigned to ${autoAssignee.fullName}.`
        : `Ticket #${ticketNumber} has been created and placed in the queue because no service person is currently available. It will be assigned automatically as soon as someone becomes available, and you will be notified.`,
    ],
    extraDetails: [
      { label: "Assignment Status", value: autoAssignee ? `Assigned to ${autoAssignee.fullName}` : "In Queue", badge: true, badgeTone: autoAssignee ? "assigned" : "hold" },
      { label: "Creation Remark", value: optionalText(remarks) },
      { label: "SLA Time Limit", value: formatTimeLimit(serviceTimeLimit.timeLimitValue, serviceTimeLimit.timeLimitUnit) },
    ],
    ticketRow: row,
  });

  return mapTicketWithAttachments(row);
}

async function listTickets({ role, userId, siteArea, allowedAreas = null }) {
  const normalizedRole = String(role || "").trim().toLowerCase();
  const normalizedUserId = String(userId || "").trim();

  if (["admin_user", "admin"].includes(normalizedRole) && Array.isArray(allowedAreas) && !allowedAreas.length) {
    return [];
  }

  let sql = TICKET_SELECT_SQL;
  const params = [];
  const clauses = [];

  if (["normal_user", "user", "employee"].includes(normalizedRole)) {
    if (!normalizedUserId) {
      throw createHttpError(400, "userId is required for user tickets.");
    }
    if (/^\d+$/.test(normalizedUserId)) {
      clauses.push("t.user_id = ?");
      params.push(normalizedUserId);
    } else {
      clauses.push("LOWER(u.email) = LOWER(?)");
      params.push(normalizedUserId);
    }
  } else if (normalizedRole === "service_person" && normalizedUserId) {
    clauses.push("t.assigned_person_id = ?");
    params.push(normalizedUserId);
  } else if (Array.isArray(allowedAreas)) {
    clauses.push(`t.site_area IN (${allowedAreas.map(() => "?").join(", ")})`);
    params.push(...allowedAreas);
  }

  if (siteArea) {
    clauses.push("t.site_area = ?");
    params.push(siteArea);
  }

  if (clauses.length) sql += ` WHERE ${clauses.join(" AND ")}`;
  sql += " ORDER BY t.updated_at DESC, t.created_at DESC";

  const [rows] = await pool.query(sql, params);
  return attachAttachmentsToTickets(rows.map(mapTicket));
}

async function getTicketEvents(ticketId) {
  const [rows] = await pool.query(
    `SELECT id, actor_role AS actorRole, actor_id AS actorId, action, from_status AS fromStatus,
            to_status AS toStatus, note, created_at AS createdAt
     FROM ticket_events
     WHERE ticket_id = ?
     ORDER BY created_at ASC, id ASC`,
    [ticketId]
  );
  return rows;
}

async function assignTicket({ ticketId, personId, adminUserId, actorRole = "admin_user" }) {
  const [ticketRows] = await pool.query(
    "SELECT id, site_area, service_type, service_name, location_name, ticket_number, status FROM tickets WHERE id = ? LIMIT 1",
    [ticketId]
  );
  if (!ticketRows.length) throw createHttpError(404, "Ticket not found.");

  const ticket = ticketRows[0];
  if (!["Open", "Hold"].includes(ticket.status)) {
    throw createHttpError(400, "Only Open/Hold tickets can be assigned.");
  }

  const [personRows] = await pool.query(
    "SELECT id, full_name, email, site_area, service_type, service_name, location_name, active, is_available FROM service_people WHERE id = ? LIMIT 1",
    [personId]
  );
  if (!personRows.length || Number(personRows[0].active ?? 1) === 0) {
    throw createHttpError(404, "Assignee not found.");
  }

  const person = personRows[0];
  if (Number(person.is_available ?? 1) === 0) {
    throw createHttpError(400, "This service person is currently marked as Unavailable.");
  }
  if (
    person.site_area !== ticket.site_area ||
    (person.service_type !== ticket.service_type && person.service_type !== ALL_SERVICES_OPTION)
  ) {
    throw createHttpError(400, "Assignee does not match site area/service type.");
  }
  if (person.service_name && person.service_name !== ticket.service_name) {
    throw createHttpError(400, "Assignee does not match specific service.");
  }
  if (person.location_name && person.location_name !== ticket.location_name) {
    throw createHttpError(400, "Assignee does not match location.");
  }

  await pool.query(
    "UPDATE tickets SET assigned_person_id = ?, pending_service_status = NULL, pending_service_remark = NULL, pending_service_updated_at = NULL WHERE id = ?",
    [personId, ticketId]
  );
  await addTicketEvent({
    ticketId,
    actorRole: actorRole === "super_admin" ? "super_admin" : "admin_user",
    actorId: adminUserId || null,
    action: "ASSIGNED",
    fromStatus: ticket.status,
    toStatus: ticket.status,
    note: `Assigned to ${person.full_name} (${person.email})`,
  });

  const row = await fetchTicketRowById(ticketId);
  const areaAdminEmails = await getAreaAdminEmails(ticket.site_area);
  notifyTicketEmail({
    to: [row.requested_by_email, person.email, ...areaAdminEmails, env.adminNotifyEmail].filter(Boolean),
    subject: `[Ticket ${ticket.ticket_number}] TICKET ASSIGNED`,
    title: "Ticket Notification",
    introLines: [`Ticket #${ticket.ticket_number} has been assigned to ${person.full_name}.`],
    extraDetails: [
      { label: "Assignment Note", value: `Assigned to ${person.full_name} (${person.email})` },
    ],
    ticketRow: row,
  });

  return mapTicketWithAttachments(row);
}

async function reopenTicket({ ticketId, userId, remark }) {
  const [ticketRows] = await pool.query(
    "SELECT id, user_id, status, reopen_count, escalation_level, ticket_number, sla_limit_hours, sla_limit_minutes FROM tickets WHERE id = ? LIMIT 1",
    [ticketId]
  );
  if (!ticketRows.length) throw createHttpError(404, "Ticket not found.");

  const ticket = ticketRows[0];
  if (Number(ticket.user_id) !== Number(userId)) {
    throw createHttpError(403, "You can only reopen your own tickets.");
  }
  if (ticket.status !== "Resolved") {
    throw createHttpError(400, "Only Resolved tickets can be reopened.");
  }
  if (Number(ticket.reopen_count) >= 3) {
    throw createHttpError(400, "Maximum escalation level reached (3).");
  }

  const nextReopen = Number(ticket.reopen_count) + 1;
  const nextEscalation = Math.max(Number(ticket.escalation_level) || 0, nextReopen);
  const slaMinutes = Number(ticket.sla_limit_minutes) || (Number(ticket.sla_limit_hours) || 0) * 60;

  await pool.query(
    "UPDATE tickets SET status = 'Open', reopen_count = ?, escalation_level = ?, remarks = ?, sla_due_at = ?, pending_service_status = NULL, pending_service_remark = NULL, pending_service_updated_at = NULL WHERE id = ?",
    [nextReopen, nextEscalation, remark, buildSlaDueAt(slaMinutes), ticketId]
  );

  await addTicketEvent({
    ticketId,
    actorRole: "normal_user",
    actorId: userId,
    action: "REOPENED",
    fromStatus: "Resolved",
    toStatus: "Open",
    note: remark,
  });

  const row = await fetchTicketRowById(ticketId);
  const [ccRecipients, areaAdminEmails] = await Promise.all([
    getAreaEscalationRecipients(row.site_area, nextEscalation),
    getAreaAdminEmails(row.site_area),
  ]);
  notifyTicketEmail({
    to: [env.adminNotifyEmail, ...areaAdminEmails, row.requested_by_email, row.assigned_person_email].filter(Boolean),
    cc: ccRecipients,
    subject: `[Ticket ${ticket.ticket_number}] REOPENED & ESCALATED TO LEVEL ${nextEscalation}`,
    title: `Escalation Notification — Level ${nextEscalation}`,
    introLines: [`Ticket #${ticket.ticket_number} has been reopened by the user and escalated to Level ${nextEscalation}.`],
    extraDetails: [
      { label: "Reopen Remark", value: optionalText(remark) },
      { label: "Escalated To (CC)", value: ccRecipients.join(", ") || "None" },
    ],
    ticketRow: row,
  });

  return mapTicketWithAttachments(row);
}

async function updateTicketStatus({ ticketId, status, adminRemark, adminUserId, actorRole = "admin_user" }) {
  if (status === "Cancelled" && !adminRemark) {
    throw createHttpError(400, "Cancellation remark is required.");
  }

  const [existingRows] = await pool.query(
    "SELECT status, ticket_number FROM tickets WHERE id = ? LIMIT 1",
    [ticketId]
  );
  if (!existingRows.length) throw createHttpError(404, "Ticket not found.");

  const currentStatus = existingRows[0].status;
  if (!ALLOWED_STATUS_TRANSITIONS[currentStatus]?.includes(status)) {
    throw createHttpError(400, `Ticket in ${currentStatus} state cannot be changed to ${status}.`);
  }

  await pool.query(
    `UPDATE tickets
     SET status = ?, admin_remark = ?, pending_service_status = NULL,
         pending_service_remark = NULL, pending_service_updated_at = NULL
     WHERE id = ?`,
    [status, adminRemark || null, ticketId]
  );

  await addTicketEvent({
    ticketId,
    actorRole: actorRole === "super_admin" ? "super_admin" : "admin_user",
    actorId: adminUserId || null,
    action: "STATUS_CHANGED",
    fromStatus: currentStatus,
    toStatus: status,
    note: adminRemark || null,
  });

  const row = await fetchTicketRowById(ticketId);
  const ticketNumber = existingRows[0].ticket_number || row.ticket_number;
  const areaAdminEmails = await getAreaAdminEmails(row.site_area);
  notifyTicketEmail({
    to: [row.requested_by_email, row.assigned_person_email, ...areaAdminEmails, env.adminNotifyEmail].filter(Boolean),
    subject: `[Ticket ${ticketNumber}] STATUS UPDATED: ${status.toUpperCase()}`,
    title: "Ticket Notification",
    introLines: [`The status of ticket #${ticketNumber} has been updated from ${currentStatus} to ${status}.`],
    extraDetails: [
      { label: "Previous Status", value: currentStatus },
      { label: "Admin Remark", value: optionalText(adminRemark) },
    ],
    ticketRow: row,
  });

  return mapTicketWithAttachments(row);
}

async function submitServiceStatus({
  ticketId,
  servicePersonId,
  status,
  remark,
  imageAttachment = null,
}) {
  const [ticketRows] = await pool.query(
    "SELECT id, status, ticket_number, assigned_person_id, pending_service_status FROM tickets WHERE id = ? LIMIT 1",
    [ticketId]
  );
  if (!ticketRows.length) throw createHttpError(404, "Ticket not found.");

  const ticket = ticketRows[0];
  if (Number(ticket.assigned_person_id) !== Number(servicePersonId)) {
    throw createHttpError(403, "You can update only your assigned tickets.");
  }
  if (!["Open", "Hold"].includes(ticket.status)) {
    throw createHttpError(400, "Only Open or Hold tickets can be updated by a service assignee.");
  }
  if (ticket.pending_service_status === "Not Resolved") {
    throw createHttpError(400, "This ticket has already been marked as Not Resolved and cannot be updated again.");
  }

  // Validate image attachment policy managed by Super Admin
  const imgSettings = await getImageSettings();
  const hasImagePayload = Boolean(imageAttachment && (imageAttachment.dataUrl || imageAttachment.base64));
  if (hasImagePayload && !imgSettings.imageUploadEnabled) {
    throw createHttpError(403, "Image attachments are currently disabled by the Super Admin.");
  }
  if (imgSettings.imageUploadEnabled && imgSettings.imageRequiredForService && !hasImagePayload) {
    throw createHttpError(400, "Attaching an image is compulsory for service updates.");
  }
  const parsedImage = hasImagePayload
    ? parseAndValidateImagePayload(imageAttachment, { maxSizeMb: imgSettings.imageMaxSizeMb })
    : null;

  // Status rules:
  // - Hold -> keeps status='Hold' and leaves update option ACTIVE
  // - Resolved -> sets status='Resolved' (final; update option LOCKED)
  // - Not Resolved -> keeps status='Open' in queue/admin view, marks pending_service_status='Not Resolved' (final; update option LOCKED)
  const nextTicketStatus =
    status === "Resolved" ? "Resolved" : status === "Hold" ? "Hold" : "Open";
  const nextMarker = status === "Hold" ? null : status;

  await pool.query(
    `UPDATE tickets
     SET status = ?,
         admin_remark = ?,
         pending_service_status = ?,
         pending_service_remark = ?,
         pending_service_updated_at = ?
     WHERE id = ?`,
    [
      nextTicketStatus,
      remark,
      nextMarker,
      nextMarker ? remark : null,
      nextMarker ? new Date() : null,
      ticketId,
    ]
  );

  const eventId = await addTicketEvent({
    ticketId,
    actorRole: "service_person",
    actorId: servicePersonId,
    action: "STATUS_CHANGED",
    fromStatus: ticket.status,
    toStatus: nextTicketStatus,
    note: `${status}: ${remark}`,
  });

  if (parsedImage) {
    const [spRows] = await pool.query("SELECT full_name FROM service_people WHERE id = ? LIMIT 1", [servicePersonId]);
    await saveTicketAttachment({
      ticketId,
      ticketEventId: eventId,
      uploadedByRole: "service_person",
      uploadedById: servicePersonId,
      uploadedByName: spRows[0]?.full_name || "",
      parsedImage,
    });
  }

  const row = await fetchTicketRowById(ticketId);
  const areaAdminEmails = await getAreaAdminEmails(row.site_area);
  notifyTicketEmail({
    to: [row.requested_by_email, row.assigned_person_email, ...areaAdminEmails, env.adminNotifyEmail].filter(Boolean),
    subject: `[Ticket ${ticket.ticket_number}] STATUS UPDATED: ${status.toUpperCase()}`,
    title: "Ticket Notification",
    introLines: [
      `Your assigned service person (${optionalText(row.assigned_person_name)}) has updated ticket #${ticket.ticket_number} to ${status}.`,
    ],
    extraDetails: [
      { label: "Previous Status", value: ticket.status },
      { label: "Service Update", value: status, badge: true, badgeTone: status },
      { label: "Service Remark", value: optionalText(remark) },
    ],
    ticketRow: row,
  });

  return mapTicketWithAttachments(row);
}

/**
 * Automatically assigns queued (unassigned Open/Hold) tickets when a service
 * person becomes available, picking the least-loaded available assignee from
 * the matching pool for each ticket and notifying the user.
 */
async function processQueuedTickets() {
  const [queuedRows] = await pool.query(
    `SELECT id, ticket_number, site_area, service_type, service_name, location_name, status
     FROM tickets
     WHERE assigned_person_id IS NULL
       AND status IN ('Open', 'Hold')
     ORDER BY created_at ASC, id ASC`
  );

  const assignedTickets = [];
  for (const ticket of queuedRows) {
    const assignee = await pickBestAutoAssignee({
      siteArea: ticket.site_area,
      serviceType: ticket.service_type,
      serviceName: ticket.service_name,
      locationName: ticket.location_name,
    });
    if (!assignee) continue;

    await pool.query("UPDATE tickets SET assigned_person_id = ? WHERE id = ?", [assignee.id, ticket.id]);
    await addTicketEvent({
      ticketId: ticket.id,
      actorRole: "system",
      actorId: null,
      action: "AUTO_ASSIGNED",
      fromStatus: ticket.status,
      toStatus: ticket.status,
      note: `Assigned from queue to ${assignee.fullName} (${assignee.email})`,
    });

    const row = await fetchTicketRowById(ticket.id);
    const areaAdminEmails = await getAreaAdminEmails(row.site_area);
    notifyTicketEmail({
      to: [row.requested_by_email, assignee.email, ...areaAdminEmails, env.adminNotifyEmail].filter(Boolean),
      subject: `[Ticket ${row.ticket_number}] ASSIGNED FROM QUEUE`,
      title: "Ticket Assigned",
      introLines: [
        `Your queued ticket #${row.ticket_number} has now been assigned to ${assignee.fullName}.`,
      ],
      extraDetails: [
        { label: "Assignment Status", value: `Assigned to ${assignee.fullName}`, badge: true, badgeTone: "assigned" },
      ],
      ticketRow: row,
    });

    assignedTickets.push({ id: ticket.id, ticketNumber: ticket.ticket_number, assigneeId: assignee.id, assigneeName: assignee.fullName });
  }

  return assignedTickets;
}

module.exports = {
  addTicketEvent,
  assignTicket,
  createTicket,
  fetchTicketRowById,
  getTicketEvents,
  listTickets,
  processQueuedTickets,
  reopenTicket,
  submitServiceStatus,
  updateTicketStatus,
};
