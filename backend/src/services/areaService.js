const pool = require("../db");
const { DEFAULT_SITE_AREAS, siteColors } = require("../config/catalog");
const { ensureGovernanceSchema } = require("./schemaService");
const { createHttpError } = require("../utils/errors");
const { isSuperAdminRole } = require("../utils/formatters");

const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const SAFE_ICON_RE = /^[a-z0-9-]+$/;

function mapArea(row) {
  return {
    id: row.id,
    areaName: row.area_name,
    description: row.description || "",
    accentColor: row.accent_color || siteColors[row.area_name] || "#c81e27",
    iconName: row.icon_name || "building",
    isActive: Boolean(row.is_active),
    displayOrder: Number(row.display_order) || 100,
    ticketCount: row.ticket_count !== undefined ? Number(row.ticket_count) || 0 : undefined,
    adminCount: row.admin_count !== undefined ? Number(row.admin_count) || 0 : undefined,
    locationCount: row.location_count !== undefined ? Number(row.location_count) || 0 : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function normalizeColor(color) {
  const c = String(color || "").trim();
  return COLOR_RE.test(c) ? c.toLowerCase() : "#c81e27";
}

function normalizeIcon(icon) {
  const i = String(icon || "").trim().toLowerCase();
  return SAFE_ICON_RE.test(i) && i.length <= 40 ? i : "building";
}

async function listAreas({ includeInactive = false, withStats = false } = {}) {
  await ensureGovernanceSchema();
  const whereClause = includeInactive ? "" : "WHERE fa.is_active = 1";

  const sql = withStats
    ? `SELECT fa.*,
              (SELECT COUNT(*) FROM dbo.tickets t WHERE t.site_area = fa.area_name) AS ticket_count,
              (SELECT COUNT(*) FROM dbo.admin_area_assignments aaa WHERE aaa.area_name = fa.area_name) AS admin_count,
              (SELECT COUNT(*) FROM dbo.catalog_locations cl WHERE cl.site_area = fa.area_name) AS location_count
       FROM dbo.facility_areas fa
       ${whereClause}
       ORDER BY fa.display_order ASC, fa.area_name ASC`
    : `SELECT fa.*
       FROM dbo.facility_areas fa
       ${whereClause}
       ORDER BY fa.display_order ASC, fa.area_name ASC`;

  const [rows] = await pool.query(sql);
  return rows.map(mapArea);
}

async function getActiveAreaNames() {
  try {
    const areas = await listAreas({ includeInactive: false });
    if (areas.length) return areas.map((a) => a.areaName);
  } catch (err) {
    console.warn("[areas] Falling back to default areas:", err.message);
  }
  return [...DEFAULT_SITE_AREAS];
}

async function assertValidAreaName(areaName, { allowInactive = false } = {}) {
  const cleaned = String(areaName || "").trim();
  if (!cleaned) {
    throw createHttpError(400, "Valid siteArea is required.");
  }
  await ensureGovernanceSchema();
  const sql = allowInactive
    ? "SELECT area_name FROM dbo.facility_areas WHERE LOWER(area_name) = LOWER(?) LIMIT 1"
    : "SELECT area_name FROM dbo.facility_areas WHERE LOWER(area_name) = LOWER(?) AND is_active = 1 LIMIT 1";
  const [rows] = await pool.query(sql, [cleaned]);
  if (!rows.length) {
    throw createHttpError(400, `Area "${cleaned}" is not a valid active facility area.`);
  }
  return rows[0].area_name;
}

async function createArea({ areaName, description = "", accentColor, iconName, displayOrder = 100, actorId = null }) {
  await ensureGovernanceSchema();
  const cleanName = String(areaName || "").trim().replace(/\s+/g, " ");
  if (!cleanName || cleanName.length > 60) {
    throw createHttpError(400, "Area name is required and must be at most 60 characters.");
  }

  const [existing] = await pool.query(
    "SELECT id FROM dbo.facility_areas WHERE LOWER(area_name) = LOWER(?) LIMIT 1",
    [cleanName]
  );
  if (existing.length) {
    throw createHttpError(409, `Area "${cleanName}" already exists.`);
  }

  const [result] = await pool.query(
    `INSERT INTO dbo.facility_areas
     (area_name, description, accent_color, icon_name, is_active, display_order, created_by)
     VALUES (?, ?, ?, ?, 1, ?, ?)`,
    [
      cleanName,
      String(description || "").trim().slice(0, 255) || null,
      normalizeColor(accentColor),
      normalizeIcon(iconName),
      Math.max(0, Math.min(9999, Number(displayOrder) || 100)),
      actorId || null,
    ]
  );

  // Seed default empty/active escalation levels if env defaults exist
  const [rows] = await pool.query("SELECT * FROM dbo.facility_areas WHERE id = ? LIMIT 1", [result.insertId]);
  return mapArea(rows[0]);
}

async function updateArea(id, { areaName, description, accentColor, iconName, displayOrder, isActive }) {
  await ensureGovernanceSchema();
  const [existingRows] = await pool.query("SELECT * FROM dbo.facility_areas WHERE id = ? LIMIT 1", [id]);
  if (!existingRows.length) {
    throw createHttpError(404, "Facility area not found.");
  }
  const current = existingRows[0];
  const nextName = areaName !== undefined ? String(areaName).trim().replace(/\s+/g, " ") : current.area_name;
  if (!nextName || nextName.length > 60) {
    throw createHttpError(400, "Area name must be between 1 and 60 characters.");
  }

  if (nextName.toLowerCase() !== current.area_name.toLowerCase()) {
    const [dups] = await pool.query(
      "SELECT id FROM dbo.facility_areas WHERE LOWER(area_name) = LOWER(?) AND id <> ? LIMIT 1",
      [nextName, id]
    );
    if (dups.length) {
      throw createHttpError(409, `Area "${nextName}" already exists.`);
    }
  }

  const nextDescription =
    description !== undefined ? (String(description || "").trim().slice(0, 255) || null) : current.description;
  const nextColor = accentColor !== undefined ? normalizeColor(accentColor) : current.accent_color;
  const nextIcon = iconName !== undefined ? normalizeIcon(iconName) : current.icon_name;
  const nextOrder =
    displayOrder !== undefined
      ? Math.max(0, Math.min(9999, Number(displayOrder) || 0))
      : current.display_order;
  const nextActive = isActive !== undefined ? (isActive ? 1 : 0) : current.is_active;

  await pool.query(
    `UPDATE dbo.facility_areas
     SET area_name = ?, description = ?, accent_color = ?, icon_name = ?,
         display_order = ?, is_active = ?, updated_at = SYSUTCDATETIME()
     WHERE id = ?`,
    [nextName, nextDescription, nextColor, nextIcon, nextOrder, nextActive, id]
  );

  // Propagate rename across referencing tables so data stays consistent
  if (nextName !== current.area_name) {
    const oldName = current.area_name;
    await Promise.all([
      pool.query("UPDATE dbo.tickets SET site_area = ? WHERE site_area = ?", [nextName, oldName]),
      pool.query("UPDATE dbo.service_people SET site_area = ? WHERE site_area = ?", [nextName, oldName]),
      pool.query("UPDATE dbo.catalog_locations SET site_area = ? WHERE site_area = ?", [nextName, oldName]),
      pool.query("UPDATE dbo.catalog_services SET site_area = ? WHERE site_area = ?", [nextName, oldName]),
      pool.query("UPDATE dbo.catalog_disabled_locations SET site_area = ? WHERE site_area = ?", [nextName, oldName]),
      pool.query("UPDATE dbo.catalog_disabled_services SET site_area = ? WHERE site_area = ?", [nextName, oldName]),
      pool.query("UPDATE dbo.admin_area_assignments SET area_name = ? WHERE area_name = ?", [nextName, oldName]),
      pool.query("UPDATE dbo.escalation_matrix SET area_name = ? WHERE area_name = ?", [nextName, oldName]),
    ]);
  }

  const [updated] = await pool.query("SELECT * FROM dbo.facility_areas WHERE id = ? LIMIT 1", [id]);
  return mapArea(updated[0]);
}

async function deleteOrDeactivateArea(id) {
  await ensureGovernanceSchema();
  const [rows] = await pool.query("SELECT * FROM dbo.facility_areas WHERE id = ? LIMIT 1", [id]);
  if (!rows.length) {
    throw createHttpError(404, "Facility area not found.");
  }
  const area = rows[0];

  const [[ticketCnt], [peopleCnt]] = await Promise.all([
    pool.query("SELECT COUNT(*) AS total FROM dbo.tickets WHERE site_area = ?", [area.area_name]),
    pool.query("SELECT COUNT(*) AS total FROM dbo.service_people WHERE site_area = ?", [area.area_name]),
  ]);

  const hasReferences = Number(ticketCnt[0]?.total || 0) > 0 || Number(peopleCnt[0]?.total || 0) > 0;
  if (hasReferences) {
    await pool.query("UPDATE dbo.facility_areas SET is_active = 0, updated_at = SYSUTCDATETIME() WHERE id = ?", [id]);
    return { mode: "deactivated", areaName: area.area_name };
  }

  await Promise.all([
    pool.query("DELETE FROM dbo.admin_area_assignments WHERE area_name = ?", [area.area_name]),
    pool.query("DELETE FROM dbo.escalation_matrix WHERE area_name = ?", [area.area_name]),
    pool.query("DELETE FROM dbo.catalog_locations WHERE site_area = ?", [area.area_name]),
    pool.query("DELETE FROM dbo.catalog_services WHERE site_area = ?", [area.area_name]),
  ]);
  await pool.query("DELETE FROM dbo.facility_areas WHERE id = ?", [id]);
  return { mode: "deleted", areaName: area.area_name };
}

async function getAdminAssignedAreas(userId) {
  await ensureGovernanceSchema();
  const [rows] = await pool.query(
    `SELECT area_name FROM dbo.admin_area_assignments WHERE user_id = ? ORDER BY area_name ASC`,
    [userId]
  );
  return rows.map((r) => r.area_name);
}

async function getAdminAreaAssignmentsMap(userIds = []) {
  await ensureGovernanceSchema();
  if (!Array.isArray(userIds) || !userIds.length) return new Map();

  const placeholders = userIds.map(() => "?").join(", ");
  const [rows] = await pool.query(
    `SELECT user_id, area_name FROM dbo.admin_area_assignments WHERE user_id IN (${placeholders}) ORDER BY area_name ASC`,
    userIds
  );

  const map = new Map();
  rows.forEach((row) => {
    const uid = Number(row.user_id);
    if (!map.has(uid)) map.set(uid, []);
    map.get(uid).push(row.area_name);
  });
  return map;
}

async function setAdminAssignedAreas(userId, areaNames = [], assignedBy = null) {
  await ensureGovernanceSchema();
  const [userRows] = await pool.query(
    "SELECT id, role, full_name, email FROM dbo.users WHERE id = ? AND role IN ('admin_user', 'admin', 'super_admin') LIMIT 1",
    [userId]
  );
  if (!userRows.length) {
    throw createHttpError(404, "Admin user not found.");
  }

  const rawList = Array.isArray(areaNames) ? areaNames : [];
  const validCanonicalSet = new Set();
  for (const name of rawList) {
    const trimmed = String(name || "").trim();
    if (!trimmed) continue;
    const canonical = await assertValidAreaName(trimmed, { allowInactive: true });
    validCanonicalSet.add(canonical);
  }
  const canonicalAreas = Array.from(validCanonicalSet).sort((a, b) => a.localeCompare(b));

  await pool.query("DELETE FROM dbo.admin_area_assignments WHERE user_id = ?", [userId]);
  for (const areaName of canonicalAreas) {
    await pool.query(
      "INSERT INTO dbo.admin_area_assignments (user_id, area_name, assigned_by) VALUES (?, ?, ?)",
      [userId, areaName, assignedBy || null]
    );
  }

  return {
    user: userRows[0],
    assignedAreas: canonicalAreas,
  };
}

/**
 * Returns `null` when all areas are allowed (super_admin), or a string[]
 * of assigned area names for area-scoped admins (`admin_user` / `admin`).
 */
async function getEffectiveAllowedAreas(authUser) {
  if (!authUser) return null;
  if (isSuperAdminRole(authUser.role)) return null;
  if (["admin_user", "admin"].includes(String(authUser.role || "").toLowerCase())) {
    return getAdminAssignedAreas(authUser.userId);
  }
  return null;
}

async function assertAdminAreaAccess(authUser, siteArea) {
  if (!authUser) return;
  if (isSuperAdminRole(authUser.role)) return;
  if (!["admin_user", "admin"].includes(String(authUser.role || "").toLowerCase())) return;

  const assignedAreas = await getAdminAssignedAreas(authUser.userId);
  const target = String(siteArea || "").trim().toLowerCase();
  const hasAccess = assignedAreas.some((area) => area.toLowerCase() === target);
  if (!hasAccess) {
    throw createHttpError(403, `Access denied. You are not assigned to manage the "${siteArea}" area.`);
  }
}

module.exports = {
  assertAdminAreaAccess,
  assertValidAreaName,
  createArea,
  deleteOrDeactivateArea,
  getActiveAreaNames,
  getAdminAreaAssignmentsMap,
  getAdminAssignedAreas,
  getEffectiveAllowedAreas,
  listAreas,
  setAdminAssignedAreas,
  updateArea,
};
