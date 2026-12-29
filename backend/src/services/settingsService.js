const pool = require("../db");
const { ensureImageAttachmentSchema } = require("./schemaService");
const { createHttpError } = require("../utils/errors");

const IMAGE_SETTING_KEYS = {
  enabled: "image_upload_enabled",
  requiredForService: "image_required_for_service",
  maxSizeMb: "image_max_size_mb",
};

const DEFAULT_IMAGE_SETTINGS = {
  imageUploadEnabled: true,
  imageRequiredForService: false,
  imageMaxSizeMb: 10,
};

const MIN_IMAGE_SIZE_MB = 1;
const MAX_CONFIGURABLE_IMAGE_SIZE_MB = 50;

function parseBoolSetting(raw, fallback) {
  if (raw === undefined || raw === null || raw === "") return fallback;
  return ["1", "true", "yes", "y"].includes(String(raw).trim().toLowerCase());
}

function parseMaxSizeSetting(raw, fallback = DEFAULT_IMAGE_SETTINGS.imageMaxSizeMb) {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < MIN_IMAGE_SIZE_MB || num > MAX_CONFIGURABLE_IMAGE_SIZE_MB) {
    return fallback;
  }
  return Math.round(num * 100) / 100;
}

async function getImageSettings() {
  await ensureImageAttachmentSchema();
  const [rows] = await pool.query(
    `SELECT setting_key, setting_value, updated_at
     FROM dbo.app_settings
     WHERE setting_key IN (?, ?, ?)`,
    [
      IMAGE_SETTING_KEYS.enabled,
      IMAGE_SETTING_KEYS.requiredForService,
      IMAGE_SETTING_KEYS.maxSizeMb,
    ]
  );

  const map = new Map();
  let latestUpdatedAt = null;
  for (const row of rows) {
    map.set(row.setting_key, row.setting_value);
    if (row.updated_at) {
      const ts = new Date(row.updated_at);
      if (!Number.isNaN(ts.getTime()) && (!latestUpdatedAt || ts > latestUpdatedAt)) {
        latestUpdatedAt = ts;
      }
    }
  }

  const imageUploadEnabled = parseBoolSetting(
    map.get(IMAGE_SETTING_KEYS.enabled),
    DEFAULT_IMAGE_SETTINGS.imageUploadEnabled
  );
  const imageRequiredForService = imageUploadEnabled
    ? parseBoolSetting(
        map.get(IMAGE_SETTING_KEYS.requiredForService),
        DEFAULT_IMAGE_SETTINGS.imageRequiredForService
      )
    : false;
  const imageMaxSizeMb = parseMaxSizeSetting(
    map.get(IMAGE_SETTING_KEYS.maxSizeMb),
    DEFAULT_IMAGE_SETTINGS.imageMaxSizeMb
  );

  return {
    imageUploadEnabled,
    imageRequiredForService,
    imageMaxSizeMb,
    updatedAt: latestUpdatedAt ? latestUpdatedAt.toISOString() : null,
  };
}

async function upsertSetting(key, value, updatedBy = null) {
  await pool.query(
    `MERGE dbo.app_settings AS target
     USING (SELECT ? AS setting_key, ? AS setting_value, ? AS updated_by) AS source
     ON target.setting_key = source.setting_key
     WHEN MATCHED THEN
       UPDATE SET setting_value = source.setting_value,
                  updated_by = source.updated_by,
                  updated_at = SYSUTCDATETIME()
     WHEN NOT MATCHED THEN
       INSERT (setting_key, setting_value, updated_by)
       VALUES (source.setting_key, source.setting_value, source.updated_by);`,
    [key, String(value), updatedBy || null]
  );
}

async function updateImageSettings({
  imageUploadEnabled,
  imageRequiredForService,
  imageMaxSizeMb,
  updatedBy = null,
}) {
  await ensureImageAttachmentSchema();

  const nextEnabled = Boolean(imageUploadEnabled);
  const nextRequired = nextEnabled ? Boolean(imageRequiredForService) : false;
  const parsedSize = Number(imageMaxSizeMb);

  if (!Number.isFinite(parsedSize) || parsedSize < MIN_IMAGE_SIZE_MB || parsedSize > MAX_CONFIGURABLE_IMAGE_SIZE_MB) {
    throw createHttpError(
      400,
      `Maximum image size must be between ${MIN_IMAGE_SIZE_MB} MB and ${MAX_CONFIGURABLE_IMAGE_SIZE_MB} MB.`
    );
  }
  const nextSize = Math.round(parsedSize * 100) / 100;

  await upsertSetting(IMAGE_SETTING_KEYS.enabled, nextEnabled ? "true" : "false", updatedBy);
  await upsertSetting(IMAGE_SETTING_KEYS.requiredForService, nextRequired ? "true" : "false", updatedBy);
  await upsertSetting(IMAGE_SETTING_KEYS.maxSizeMb, String(nextSize), updatedBy);

  return getImageSettings();
}

module.exports = {
  DEFAULT_IMAGE_SETTINGS,
  IMAGE_SETTING_KEYS,
  MAX_CONFIGURABLE_IMAGE_SIZE_MB,
  MIN_IMAGE_SIZE_MB,
  getImageSettings,
  updateImageSettings,
};
