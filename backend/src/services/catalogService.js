const pool = require("../db");
const { locationCatalog, serviceCatalog } = require("../config/catalog");
const { ensureCatalogTables } = require("./schemaService");
const { listAreas } = require("./areaService");
const { compareOthersLast, getTimeLimitConfigFromRow, sortUnique } = require("../utils/formatters");

async function upsertCatalogService(siteArea, serviceType, serviceName, timeLimitHours, timeLimitValue, timeLimitUnit) {
  await pool.query(
    `MERGE dbo.catalog_services AS target
     USING (
       SELECT ? AS site_area, ? AS service_type, ? AS service_name,
              ? AS time_limit_hours, ? AS time_limit_value, ? AS time_limit_unit
     ) AS source
     ON target.site_area = source.site_area
        AND target.service_type = source.service_type
        AND target.service_name = source.service_name
     WHEN MATCHED THEN
       UPDATE SET
         time_limit_hours = source.time_limit_hours,
         time_limit_value = source.time_limit_value,
         time_limit_unit = source.time_limit_unit
     WHEN NOT MATCHED THEN
       INSERT (site_area, service_type, service_name, time_limit_hours, time_limit_value, time_limit_unit)
       VALUES (source.site_area, source.service_type, source.service_name,
               source.time_limit_hours, source.time_limit_value, source.time_limit_unit);`,
    [siteArea, serviceType, serviceName, timeLimitHours, timeLimitValue, timeLimitUnit]
  );
}

async function getCatalogOptionsData() {
  await ensureCatalogTables();
  const [areas, [locationRows], [serviceRows], [disabledLocationRows], [disabledServiceRows]] = await Promise.all([
    listAreas({ includeInactive: false }),
    pool.query("SELECT site_area, location_name FROM catalog_locations ORDER BY site_area ASC, location_name ASC"),
    pool.query(
      `SELECT site_area, service_type, service_name, time_limit_hours, time_limit_value, time_limit_unit
       FROM catalog_services
       ORDER BY site_area ASC, service_type ASC, service_name ASC`
    ),
    pool.query("SELECT site_area, location_name FROM catalog_disabled_locations"),
    pool.query("SELECT site_area, service_type, service_name FROM catalog_disabled_services"),
  ]);

  const activeSiteAreas = areas.map((a) => a.areaName);
  const activeSiteSet = new Set(activeSiteAreas);

  const disabledLocations = new Set(disabledLocationRows.map((row) => `${row.site_area}||${row.location_name}`));
  const disabledServices = new Set(
    disabledServiceRows.map((row) => `${row.site_area}||${row.service_type}||${row.service_name}`)
  );

  const mergedLocations = {};
  const mergedServices = {};
  const mergedServiceMeta = {};

  activeSiteAreas.forEach((siteArea) => {
    mergedLocations[siteArea] = [...(locationCatalog[siteArea] || [])];
    mergedServices[siteArea] = {};
    mergedServiceMeta[siteArea] = {};
    Object.entries(serviceCatalog[siteArea] || {}).forEach(([serviceType, serviceNames]) => {
      mergedServices[siteArea][serviceType] = [...serviceNames];
      mergedServiceMeta[siteArea][serviceType] = {};
      serviceNames.forEach((serviceName) => {
        mergedServiceMeta[siteArea][serviceType][serviceName] = {
          timeLimitValue: 0,
          timeLimitUnit: "hours",
          timeLimitMinutes: 0,
          timeLimitHours: 0,
        };
      });
    });
  });

  locationRows.forEach((row) => {
    if (!activeSiteSet.has(row.site_area)) return;
    if (!mergedLocations[row.site_area]) mergedLocations[row.site_area] = [];
    mergedLocations[row.site_area].push(row.location_name);
  });

  serviceRows.forEach((row) => {
    if (!activeSiteSet.has(row.site_area)) return;
    if (!mergedServices[row.site_area]) mergedServices[row.site_area] = {};
    if (!mergedServiceMeta[row.site_area]) mergedServiceMeta[row.site_area] = {};
    if (!mergedServices[row.site_area][row.service_type]) mergedServices[row.site_area][row.service_type] = [];
    if (!mergedServiceMeta[row.site_area][row.service_type]) mergedServiceMeta[row.site_area][row.service_type] = {};
    mergedServices[row.site_area][row.service_type].push(row.service_name);
    mergedServiceMeta[row.site_area][row.service_type][row.service_name] = getTimeLimitConfigFromRow(row);
  });

  Object.keys(mergedLocations).forEach((siteArea) => {
    mergedLocations[siteArea] = sortUnique(
      mergedLocations[siteArea].filter((name) => !disabledLocations.has(`${siteArea}||${name}`))
    );
  });

  Object.keys(mergedServices).forEach((siteArea) => {
    const sortedTypes = Object.keys(mergedServices[siteArea]).sort(compareOthersLast);
    const orderedServices = {};
    const orderedMeta = {};
    sortedTypes.forEach((serviceType) => {
      const filtered = sortUnique(
        mergedServices[siteArea][serviceType].filter(
          (name) => !disabledServices.has(`${siteArea}||${serviceType}||${name}`)
        )
      );
      if (filtered.length) {
        orderedServices[serviceType] = filtered;
        orderedMeta[serviceType] = mergedServiceMeta[siteArea][serviceType];
      }
    });
    mergedServices[siteArea] = orderedServices;
    mergedServiceMeta[siteArea] = orderedMeta;
  });

  return {
    sites: activeSiteAreas,
    areas,
    serviceCatalog: mergedServices,
    locationCatalog: mergedLocations,
    serviceMeta: mergedServiceMeta,
  };
}

async function getServiceTimeLimitConfig(siteArea, serviceType, serviceName) {
  await ensureCatalogTables();
  const [rows] = await pool.query(
    `SELECT time_limit_hours, time_limit_value, time_limit_unit
     FROM catalog_services
     WHERE site_area = ? AND service_type = ? AND service_name = ?
     LIMIT 1`,
    [siteArea, serviceType, serviceName]
  );

  return getTimeLimitConfigFromRow(rows[0] || {});
}

async function addLocation(siteArea, locationName) {
  await ensureCatalogTables();
  await pool.query("DELETE FROM catalog_disabled_locations WHERE site_area = ? AND location_name = ?", [
    siteArea,
    locationName,
  ]);
  await pool.insertIfMissing(
    "dbo.catalog_locations",
    ["site_area", "location_name"],
    [siteArea, locationName],
    "site_area = @p1 AND location_name = @p2"
  );
  return getCatalogOptionsData();
}

async function removeLocation(siteArea, locationName) {
  await ensureCatalogTables();
  await pool.query("DELETE FROM catalog_locations WHERE site_area = ? AND location_name = ?", [
    siteArea,
    locationName,
  ]);
  await pool.insertIfMissing(
    "dbo.catalog_disabled_locations",
    ["site_area", "location_name"],
    [siteArea, locationName],
    "site_area = @p1 AND location_name = @p2"
  );
  return getCatalogOptionsData();
}

async function saveService(siteArea, serviceType, serviceName, { timeLimitHours, timeLimitValue, timeLimitUnit }) {
  await ensureCatalogTables();
  await pool.query(
    "DELETE FROM catalog_disabled_services WHERE site_area = ? AND service_type = ? AND service_name = ?",
    [siteArea, serviceType, serviceName]
  );
  await upsertCatalogService(siteArea, serviceType, serviceName, timeLimitHours, timeLimitValue, timeLimitUnit);
  return getCatalogOptionsData();
}

async function removeService(siteArea, serviceType, serviceName) {
  await ensureCatalogTables();
  await pool.query(
    "DELETE FROM catalog_services WHERE site_area = ? AND service_type = ? AND service_name = ?",
    [siteArea, serviceType, serviceName]
  );
  await pool.insertIfMissing(
    "dbo.catalog_disabled_services",
    ["site_area", "service_type", "service_name"],
    [siteArea, serviceType, serviceName],
    "site_area = @p1 AND service_type = @p2 AND service_name = @p3"
  );
  return getCatalogOptionsData();
}

module.exports = {
  addLocation,
  getCatalogOptionsData,
  getServiceTimeLimitConfig,
  removeLocation,
  removeService,
  saveService,
};
