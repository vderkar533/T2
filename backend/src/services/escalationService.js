const pool = require("../db");
const env = require("../config/env");
const { ensureTicketSlaSchema } = require("./schemaService");
const {
  getAreaAdminEmails,
  getAreaEscalationRecipients,
  getAreaEscalationRules,
} = require("./escalationConfigService");
const { addTicketEvent } = require("./ticketService");
const { notifyTicketEmail } = require("./notificationService");
const { formatTimeLimitFromMinutes } = require("../utils/formatters");

let monitorIntervalId = null;

/**
 * Computes escalation level strictly from the ticket's configured Service SLA.
 * Level 1 triggers on SLA breach, advancing one level per additional SLA interval.
 * Escalation Matrix rows define WHO is notified at each level (no conflicting timer).
 */
function getAutomaticEscalationLevel(ticketRow, maxLevel = 3, now = new Date()) {
  const limitMinutes =
    Math.max(0, Number(ticketRow.sla_limit_minutes) || 0) ||
    Math.max(0, Number(ticketRow.sla_limit_hours) || 0) * 60;
  if (limitMinutes <= 0 || !ticketRow.sla_due_at) return 0;

  const dueAt = new Date(ticketRow.sla_due_at);
  const overdueMs = now.getTime() - dueAt.getTime();
  if (overdueMs < 0) return 0;

  const cap = Math.min(5, Math.max(3, Number(maxLevel) || 3));
  const intervalMs = limitMinutes * 60 * 1000;
  return Math.min(cap, Math.max(1, Math.floor(overdueMs / intervalMs) + 1));
}

async function processAutomaticEscalations() {
  await ensureTicketSlaSchema();
  const [rows] = await pool.query(
    `SELECT t.*, u.full_name AS requested_by, u.email AS requested_by_email,
            sp.id AS assigned_sp_id, sp.full_name AS assigned_person_name, sp.email AS assigned_person_email
     FROM tickets t
     INNER JOIN users u ON u.id = t.user_id
     LEFT JOIN service_people sp ON sp.id = t.assigned_person_id
     WHERE t.status IN ('Open', 'Hold')
       AND COALESCE(t.sla_limit_minutes, 0) > 0
       AND t.sla_due_at IS NOT NULL
       AND t.escalation_level < 5`
  );

  const areaMaxLevelCache = new Map();

  for (const row of rows) {
    const areaKey = String(row.site_area || "").toLowerCase();
    if (!areaMaxLevelCache.has(areaKey)) {
      const rules = await getAreaEscalationRules(row.site_area);
      const maxRuleLevel = rules.length
        ? Math.max(...rules.map((r) => Number(r.escalationLevel) || 0))
        : 3;
      areaMaxLevelCache.set(areaKey, Math.max(3, maxRuleLevel));
    }
    const maxLevel = areaMaxLevelCache.get(areaKey);

    const targetLevel = getAutomaticEscalationLevel(row, maxLevel);
    const currentLevel = Number(row.escalation_level) || 0;
    if (targetLevel <= currentLevel) continue;

    await pool.query("UPDATE tickets SET escalation_level = ? WHERE id = ?", [targetLevel, row.id]);
    await addTicketEvent({
      ticketId: row.id,
      actorRole: "system",
      actorId: null,
      action: "AUTO_ESCALATED",
      fromStatus: row.status,
      toStatus: row.status,
      note: `Automatic escalation triggered after Service SLA breach (${formatTimeLimitFromMinutes(row.sla_limit_minutes)}). Level ${targetLevel}.`,
    });

    const [ccRecipients, areaAdminEmails] = await Promise.all([
      getAreaEscalationRecipients(row.site_area, targetLevel),
      getAreaAdminEmails(row.site_area),
    ]);

    const updatedRow = { ...row, escalation_level: targetLevel };
    notifyTicketEmail({
      to: [env.adminNotifyEmail, ...areaAdminEmails, row.requested_by_email, row.assigned_person_email].filter(Boolean),
      cc: ccRecipients,
      subject: `[Ticket ${row.ticket_number}] ESCALATED TO LEVEL ${targetLevel}`,
      title: `Escalation Notification — Level ${targetLevel}`,
      introLines: [
        `Ticket #${row.ticket_number} has crossed its configured escalation threshold and was automatically escalated to Level ${targetLevel}.`,
      ],
      extraDetails: [
        { label: "SLA Time Limit", value: formatTimeLimitFromMinutes(row.sla_limit_minutes) },
        { label: "Escalated To (CC)", value: ccRecipients.join(", ") || "None" },
      ],
      ticketRow: updatedRow,
    });
  }
}

function startAutomaticEscalationMonitor() {
  if (monitorIntervalId) return;

  const runCheck = () => {
    processAutomaticEscalations().catch((error) => {
      console.error("[escalation] Automatic escalation check failed:", error.message);
    });
  };

  runCheck();
  monitorIntervalId = setInterval(runCheck, env.escalationMonitorIntervalMs);
  if (typeof monitorIntervalId.unref === "function") monitorIntervalId.unref();
}

function stopAutomaticEscalationMonitor() {
  if (monitorIntervalId) {
    clearInterval(monitorIntervalId);
    monitorIntervalId = null;
  }
}

module.exports = {
  getAutomaticEscalationLevel,
  processAutomaticEscalations,
  startAutomaticEscalationMonitor,
  stopAutomaticEscalationMonitor,
};
