const pool = require("../db");
const { ALL_SERVICES_OPTION } = require("../config/catalog");
const { getAdminAreaAssignmentsMap } = require("./areaService");
const { hashPassword } = require("../utils/crypto");
const { createHttpError } = require("../utils/errors");
const { mapAdminDirectoryUser, mapServicePerson, normalizeOptionalText } = require("../utils/formatters");

function buildServicePeopleTree(rows) {
  const tree = {};
  rows.forEach((row) => {
    const siteArea = row.site_area;
    const serviceType = row.service_type;
    const serviceName = row.service_name || ALL_SERVICES_OPTION;
    const locationName = row.location_name || "All Locations";

    if (!tree[siteArea]) tree[siteArea] = { count: 0, serviceTypes: {} };
    tree[siteArea].count += 1;

    if (!tree[siteArea].serviceTypes[serviceType]) {
      tree[siteArea].serviceTypes[serviceType] = { count: 0, serviceNames: {} };
    }
    tree[siteArea].serviceTypes[serviceType].count += 1;

    if (!tree[siteArea].serviceTypes[serviceType].serviceNames[serviceName]) {
      tree[siteArea].serviceTypes[serviceType].serviceNames[serviceName] = { count: 0, locations: {} };
    }
    tree[siteArea].serviceTypes[serviceType].serviceNames[serviceName].count += 1;

    const locationBucket = tree[siteArea].serviceTypes[serviceType].serviceNames[serviceName].locations;
    if (!locationBucket[locationName]) locationBucket[locationName] = { count: 0, members: [] };
    locationBucket[locationName].count += 1;
    locationBucket[locationName].members.push(mapServicePerson(row));
  });
  return tree;
}

function buildServiceCombinationSummary(rows) {
  const combos = new Map();
  rows.forEach((row) => {
    const key = [
      row.site_area,
      row.service_type,
      row.service_name || ALL_SERVICES_OPTION,
      row.location_name || "All Locations",
    ].join("||");

    if (!combos.has(key)) {
      combos.set(key, {
        siteArea: row.site_area,
        serviceType: row.service_type,
        serviceName: row.service_name || ALL_SERVICES_OPTION,
        locationName: row.location_name || "All Locations",
        peopleCount: 0,
        people: [],
      });
    }

    const combo = combos.get(key);
    combo.peopleCount += 1;
    combo.people.push({ id: row.id, fullName: row.full_name, email: row.email, active: !!row.active });
  });

  return Array.from(combos.values()).sort(
    (a, b) =>
      a.siteArea.localeCompare(b.siteArea) ||
      a.serviceType.localeCompare(b.serviceType) ||
      a.serviceName.localeCompare(b.serviceName) ||
      a.locationName.localeCompare(b.locationName)
  );
}

async function listAssignees({ siteArea, serviceType, serviceName, locationName }) {
  const [rows] = await pool.query(
    `SELECT id, full_name AS fullName, email
     FROM service_people
     WHERE active = 1
       AND COALESCE(is_available, 1) = 1
       AND site_area = ?
       AND (service_type = ? OR service_type = ?)
       AND (service_name IS NULL OR service_name = ?)
       AND (location_name IS NULL OR location_name = ?)
     ORDER BY full_name ASC, id ASC`,
    [siteArea, serviceType, ALL_SERVICES_OPTION, serviceName || null, locationName || null]
  );
  return rows;
}

async function pickBestAutoAssignee({ siteArea, serviceType, serviceName, locationName }) {
  const [rows] = await pool.query(
    `SELECT TOP (1)
       sp.id,
       sp.full_name AS fullName,
       sp.email,
       COUNT(t.id) AS activeTicketCount
     FROM service_people sp
     LEFT JOIN tickets t
       ON t.assigned_person_id = sp.id
       AND t.status IN ('Open', 'Hold')
     WHERE sp.active = 1
       AND COALESCE(sp.is_available, 1) = 1
       AND sp.site_area = ?
       AND (sp.service_type = ? OR sp.service_type = ?)
       AND (sp.service_name IS NULL OR sp.service_name = ?)
       AND (sp.location_name IS NULL OR sp.location_name = ?)
     GROUP BY sp.id, sp.full_name, sp.email
     ORDER BY COUNT(t.id) ASC, sp.full_name ASC, sp.id ASC`,
    [siteArea, serviceType, ALL_SERVICES_OPTION, serviceName || null, locationName || null]
  );
  return rows[0] || null;
}

async function updateServicePersonAvailability({ servicePersonId, isAvailable }) {
  const [rows] = await pool.query(
    "SELECT id, full_name, email FROM service_people WHERE id = ? AND active = 1 LIMIT 1",
    [servicePersonId]
  );
  if (!rows.length) {
    throw createHttpError(404, "Service person not found.");
  }
  const person = rows[0];
  const bit = isAvailable ? 1 : 0;
  await pool.query(
    "UPDATE service_people SET is_available = ? WHERE email = ?",
    [bit, person.email]
  );
  return {
    id: person.id,
    fullName: person.full_name,
    email: person.email,
    isAvailable: Boolean(bit),
  };
}

async function listServicePeople({ siteArea, serviceType, serviceName, locationName, includeInactive, allowedAreas = null }) {
  if (Array.isArray(allowedAreas) && !allowedAreas.length) {
    return { servicePeople: [], combinationSummary: [], tree: {} };
  }

  let sql = `
    SELECT id, full_name, email, site_area, service_type, service_name, location_name, active, is_available, created_at
    FROM service_people
  `;
  const params = [];
  const clauses = [];

  if (includeInactive !== "true") clauses.push("active = 1");
  if (Array.isArray(allowedAreas)) {
    clauses.push(`site_area IN (${allowedAreas.map(() => "?").join(", ")})`);
    params.push(...allowedAreas);
  }
  if (siteArea) {
    clauses.push("site_area = ?");
    params.push(siteArea);
  }
  if (serviceType) {
    clauses.push("service_type = ?");
    params.push(serviceType);
  }
  if (serviceName) {
    clauses.push("COALESCE(service_name, '') = ?");
    params.push(serviceName);
  }
  if (locationName) {
    clauses.push("COALESCE(location_name, '') = ?");
    params.push(locationName);
  }

  if (clauses.length) sql += ` WHERE ${clauses.join(" AND ")}`;
  sql += " ORDER BY site_area ASC, service_type ASC, service_name ASC, location_name ASC, full_name ASC";

  const [rows] = await pool.query(sql, params);
  return {
    servicePeople: rows.map(mapServicePerson),
    combinationSummary: buildServiceCombinationSummary(rows),
    tree: buildServicePeopleTree(rows),
  };
}

async function listAdminUsers() {
  const [rows] = await pool.query(
    `SELECT id, full_name, email, role, created_at
     FROM users
     WHERE role IN ('admin_user', 'admin', 'super_admin')
     ORDER BY CASE role
       WHEN 'super_admin' THEN 1
       WHEN 'admin' THEN 2
       WHEN 'admin_user' THEN 3
       ELSE 4
     END, full_name ASC`
  );
  const assignmentsMap = await getAdminAreaAssignmentsMap(rows.map((r) => r.id));
  return rows.map((row) => ({
    ...mapAdminDirectoryUser(row),
    createdAt: row.created_at,
    assignedAreas: row.role === "super_admin" ? ["ALL"] : assignmentsMap.get(Number(row.id)) || [],
  }));
}

async function updateAdminRole({ targetUserId, nextRole, actorUserId }) {
  const [rows] = await pool.query(
    "SELECT id, full_name, email, role FROM users WHERE id = ? AND role IN ('admin_user', 'admin', 'super_admin') LIMIT 1",
    [targetUserId]
  );
  if (!rows.length) throw createHttpError(404, "Admin user not found.");
  const target = rows[0];

  if (target.role === "super_admin" && nextRole !== "super_admin") {
    const [saRows] = await pool.query("SELECT COUNT(*) AS total FROM users WHERE role = 'super_admin'");
    if (Number(saRows[0]?.total || 0) <= 1) {
      throw createHttpError(400, "Cannot demote the last remaining Super Admin.");
    }
    if (Number(actorUserId) === Number(targetUserId)) {
      throw createHttpError(400, "You cannot demote your own Super Admin account.");
    }
  }

  await pool.query("UPDATE users SET role = ? WHERE id = ?", [nextRole, targetUserId]);
  const assignmentsMap = await getAdminAreaAssignmentsMap([targetUserId]);
  return {
    id: target.id,
    fullName: target.full_name,
    email: target.email,
    role: nextRole,
    assignedAreas: nextRole === "super_admin" ? ["ALL"] : assignmentsMap.get(Number(targetUserId)) || [],
  };
}

async function deleteAdminUser({ targetUserId, actorUserId }) {
  if (Number(actorUserId) === Number(targetUserId)) {
    throw createHttpError(400, "You cannot delete your own account.");
  }

  const [rows] = await pool.query(
    "SELECT id, full_name, email, role FROM users WHERE id = ? AND role IN ('admin_user', 'admin', 'super_admin') LIMIT 1",
    [targetUserId]
  );
  if (!rows.length) throw createHttpError(404, "Admin user not found.");
  const target = rows[0];

  if (target.role === "super_admin") {
    const [saRows] = await pool.query("SELECT COUNT(*) AS total FROM users WHERE role = 'super_admin'");
    if (Number(saRows[0]?.total || 0) <= 1) {
      throw createHttpError(400, "Cannot delete the last remaining Super Admin.");
    }
  }

  await pool.query("DELETE FROM dbo.admin_area_assignments WHERE user_id = ?", [targetUserId]);
  await pool.query("UPDATE dbo.ticket_events SET actor_id = NULL WHERE actor_role IN ('admin_user', 'super_admin') AND actor_id = ?", [targetUserId]);
  const [[ticketRef]] = await Promise.all([
    pool.query("SELECT COUNT(*) AS total FROM dbo.tickets WHERE user_id = ?", [targetUserId]),
  ]);
  if (Number(ticketRef[0]?.total || 0) > 0) {
    throw createHttpError(400, "Cannot delete an admin who owns submitted tickets.");
  }

  await pool.query("DELETE FROM dbo.users WHERE id = ?", [targetUserId]);
  return target;
}

async function createServicePersonRecord({
  fullName,
  email,
  password,
  siteArea,
  serviceType,
  serviceName,
  locationName,
  active,
}) {
  const normalizedServiceName = normalizeOptionalText(serviceName);
  const normalizedLocationName = normalizeOptionalText(locationName);

  const [existingRows] = await pool.query(
    `SELECT id FROM service_people
     WHERE email = ? AND site_area = ? AND service_type = ?
       AND COALESCE(service_name, '') = COALESCE(?, '')
       AND COALESCE(location_name, '') = COALESCE(?, '')
     LIMIT 1`,
    [email, siteArea, serviceType, normalizedServiceName, normalizedLocationName]
  );

  if (existingRows.length) {
    throw createHttpError(409, "A service person with this assignment already exists.");
  }

  const passwordHash = await hashPassword(password);
  const [result] = await pool.query(
    `INSERT INTO service_people
     (full_name, email, password, site_area, service_type, service_name, location_name, active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [fullName, email, passwordHash, siteArea, serviceType, normalizedServiceName, normalizedLocationName, active === false ? 0 : 1]
  );

  const [rows] = await pool.query(
    `SELECT id, full_name, email, site_area, service_type, service_name, location_name, active, is_available, created_at
     FROM service_people
     WHERE id = ? LIMIT 1`,
    [result.insertId]
  );
  return mapServicePerson(rows[0]);
}

async function getServicePersonById(id) {
  const [rows] = await pool.query(
    "SELECT id, full_name, email, site_area, service_type, service_name, location_name, active FROM service_people WHERE id = ? LIMIT 1",
    [id]
  );
  return rows[0] || null;
}

async function deleteServicePersonRecord(id) {
  const [rows] = await pool.query(
    "SELECT id, full_name, active FROM service_people WHERE id = ? LIMIT 1",
    [id]
  );
  if (!rows.length) {
    throw createHttpError(404, "Service person not found.");
  }

  await pool.query("UPDATE tickets SET assigned_person_id = NULL WHERE assigned_person_id = ?", [id]);
  await pool.query(
    "UPDATE ticket_events SET actor_id = NULL WHERE actor_role = 'service_person' AND actor_id = ?",
    [id]
  );
  await pool.query("DELETE FROM service_people WHERE id = ?", [id]);

  return rows[0];
}

module.exports = {
  createServicePersonRecord,
  deleteAdminUser,
  deleteServicePersonRecord,
  getServicePersonById,
  listAdminUsers,
  listAssignees,
  listServicePeople,
  pickBestAutoAssignee,
  updateAdminRole,
  updateServicePersonAvailability,
};
