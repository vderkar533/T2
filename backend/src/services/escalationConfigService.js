const pool = require("../db");
const env = require("../config/env");
const { ensureGovernanceSchema } = require("./schemaService");
const { assertValidAreaName } = require("./areaService");
const { createHttpError } = require("../utils/errors");
const { isValidEmail, sanitizeText } = require("../utils/validation");

const ALLOWED_TRIGGER_UNITS = new Set(["minutes", "hours", "days"]);

function normalizeTriggerUnit(value) {
  const unit = String(value || "hours").trim().toLowerCase();
  return ALLOWED_TRIGGER_UNITS.has(unit) ? unit : "hours";
}

function parseEmailList(rawEmails) {
  const source = Array.isArray(rawEmails) ? rawEmails.join(",") : String(rawEmails || "");
  const emails = source
    .split(/[,;\s]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (!emails.length) {
    throw createHttpError(400, "At least one valid recipient email is required.");
  }
  const invalid = emails.filter((e) => !isValidEmail(e));
  if (invalid.length) {
    throw createHttpError(400, `Invalid email address: ${invalid[0]}`);
  }
  return Array.from(new Set(emails));
}

function mapRule(row) {
  const emails = String(row.recipient_emails || "")
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean);
  return {
    id: row.id,
    areaName: row.area_name,
    escalationLevel: Number(row.escalation_level),
    levelLabel: row.level_label,
    recipientName: row.recipient_name || "",
    recipientEmails: emails,
    recipientEmailsText: emails.join(", "),
    triggerAfterValue: Number(row.trigger_after_value) || 0,
    triggerAfterUnit: row.trigger_after_unit || "hours",
    isActive: Boolean(row.is_active),
    updatedAt: row.updated_at,
  };
}

function triggerToMinutes(value, unit) {
  const v = Math.max(0, Number(value) || 0);
  if (v <= 0) return 0;
  const u = normalizeTriggerUnit(unit);
  if (u === "minutes") return v;
  if (u === "days") return v * 24 * 60;
  return v * 60;
}

async function listEscalationMatrix({ areaName = "", allowedAreas = null } = {}) {
  await ensureGovernanceSchema();
  const clauses = [];
  const params = [];

  if (areaName) {
    clauses.push("LOWER(area_name) = LOWER(?)");
    params.push(areaName);
  } else if (Array.isArray(allowedAreas)) {
    if (!allowedAreas.length) return [];
    clauses.push(`area_name IN (${allowedAreas.map(() => "?").join(", ")})`);
    params.push(...allowedAreas);
  }

  const whereSql = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const [rows] = await pool.query(
    `SELECT * FROM dbo.escalation_matrix ${whereSql} ORDER BY area_name ASC, escalation_level ASC`,
    params
  );
  return rows.map(mapRule);
}

async function upsertEscalationRule({
  areaName,
  escalationLevel,
  levelLabel,
  recipientName,
  recipientEmails,
  triggerAfterValue,
  triggerAfterUnit,
  isActive = true,
  updatedBy = null,
}) {
  await ensureGovernanceSchema();
  const canonicalArea = await assertValidAreaName(areaName, { allowInactive: true });
  const level = Number(escalationLevel);
  if (!Number.isInteger(level) || level < 1 || level > 5) {
    throw createHttpError(400, "Escalation level must be between 1 and 5.");
  }

  const safeLabel = sanitizeText(levelLabel || `Level ${level} Escalation`, {
    maxLength: 80,
    required: true,
    fieldName: "levelLabel",
  });
  const safeName = sanitizeText(recipientName || "", { maxLength: 120 });
  const emailList = parseEmailList(recipientEmails);
  const emailsStr = emailList.join(", ");
  const safeTriggerVal = Math.max(0, Math.min(100000, Number(triggerAfterValue) || 0));
  const safeTriggerUnit = normalizeTriggerUnit(triggerAfterUnit);
  const activeBit = isActive === false ? 0 : 1;

  await pool.query(
    `MERGE dbo.escalation_matrix AS target
     USING (
       SELECT ? AS area_name, ? AS escalation_level, ? AS level_label,
              ? AS recipient_name, ? AS recipient_emails, ? AS trigger_after_value,
              ? AS trigger_after_unit, ? AS is_active, ? AS updated_by
     ) AS source
     ON target.area_name = source.area_name AND target.escalation_level = source.escalation_level
     WHEN MATCHED THEN
       UPDATE SET
         level_label = source.level_label,
         recipient_name = source.recipient_name,
         recipient_emails = source.recipient_emails,
         trigger_after_value = source.trigger_after_value,
         trigger_after_unit = source.trigger_after_unit,
         is_active = source.is_active,
         updated_by = source.updated_by,
         updated_at = SYSUTCDATETIME()
     WHEN NOT MATCHED THEN
       INSERT (area_name, escalation_level, level_label, recipient_name, recipient_emails,
               trigger_after_value, trigger_after_unit, is_active, updated_by)
       VALUES (source.area_name, source.escalation_level, source.level_label, source.recipient_name,
               source.recipient_emails, source.trigger_after_value, source.trigger_after_unit,
               source.is_active, source.updated_by);`,
    [
      canonicalArea,
      level,
      safeLabel,
      safeName || null,
      emailsStr,
      safeTriggerVal,
      safeTriggerUnit,
      activeBit,
      updatedBy || null,
    ]
  );

  const [rows] = await pool.query(
    "SELECT * FROM dbo.escalation_matrix WHERE area_name = ? AND escalation_level = ? LIMIT 1",
    [canonicalArea, level]
  );
  return mapRule(rows[0]);
}

async function getEscalationRuleById(id) {
  await ensureGovernanceSchema();
  const [rows] = await pool.query("SELECT * FROM dbo.escalation_matrix WHERE id = ? LIMIT 1", [id]);
  return rows.length ? mapRule(rows[0]) : null;
}

async function deleteEscalationRule(id) {
  await ensureGovernanceSchema();
  const [rows] = await pool.query("SELECT * FROM dbo.escalation_matrix WHERE id = ? LIMIT 1", [id]);
  if (!rows.length) {
    throw createHttpError(404, "Escalation matrix rule not found.");
  }
  await pool.query("DELETE FROM dbo.escalation_matrix WHERE id = ?", [id]);
  return mapRule(rows[0]);
}

async function getAreaEscalationRules(areaName) {
  try {
    await ensureGovernanceSchema();
    const [rows] = await pool.query(
      `SELECT * FROM dbo.escalation_matrix
       WHERE LOWER(area_name) = LOWER(?) AND is_active = 1
       ORDER BY escalation_level ASC`,
      [areaName]
    );
    return rows.map(mapRule);
  } catch {
    return [];
  }
}

async function getAreaEscalationRecipients(areaName, level) {
  const numericLevel = Number(level);
  try {
    await ensureGovernanceSchema();
    const [rows] = await pool.query(
      `SELECT recipient_emails FROM dbo.escalation_matrix
       WHERE LOWER(area_name) = LOWER(?) AND escalation_level = ? AND is_active = 1
       LIMIT 1`,
      [areaName, numericLevel]
    );
    if (rows.length) {
      const list = String(rows[0].recipient_emails || "")
        .split(",")
        .map((e) => e.trim())
        .filter(Boolean);
      if (list.length) return list;
    }
  } catch {
    // Fallback to environment defaults below
  }
  return env.escalationLevelCc[numericLevel] || [];
}

async function getAreaAdminEmails(areaName) {
  try {
    await ensureGovernanceSchema();
    const [rows] = await pool.query(
      `SELECT DISTINCT u.email
       FROM dbo.users u
       INNER JOIN dbo.admin_area_assignments aaa ON aaa.user_id = u.id
       WHERE u.role IN ('admin_user', 'admin')
         AND LOWER(aaa.area_name) = LOWER(?)`,
      [areaName]
    );
    return rows.map((r) => r.email).filter(Boolean);
  } catch {
    return [];
  }
}

module.exports = {
  deleteEscalationRule,
  getAreaAdminEmails,
  getAreaEscalationRecipients,
  getAreaEscalationRules,
  getEscalationRuleById,
  listEscalationMatrix,
  triggerToMinutes,
  upsertEscalationRule,
};
