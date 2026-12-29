const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const pool = require("../db");
const env = require("../config/env");
const { ensureImageAttachmentSchema } = require("./schemaService");
const { createHttpError } = require("../utils/errors");

const TICKET_UPLOADS_DIR = path.resolve(env.uploadsDir, "tickets");

const MIME_TO_EXT = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/gif": ".gif",
  "image/webp": ".webp",
};

function ensureUploadsDir() {
  if (!fs.existsSync(TICKET_UPLOADS_DIR)) {
    fs.mkdirSync(TICKET_UPLOADS_DIR, { recursive: true });
  }
}

function detectImageMimeFromBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  // GIF: 47 49 46 38 (GIF87a / GIF89a)
  if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38) {
    return "image/gif";
  }

  // WEBP: "RIFF"...."WEBP"
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

function sanitizeOriginalFilename(name, fallbackExt) {
  const base = path.basename(String(name || "").replace(/\0/g, "").trim());
  const cleaned = base.replace(/[^\w.\- ()]/g, "_").slice(0, 200).trim();
  if (!cleaned) return `attachment${fallbackExt}`;
  return cleaned;
}

function parseAndValidateImagePayload(imagePayload, { maxSizeMb }) {
  if (!imagePayload || typeof imagePayload !== "object") return null;
  const rawData = String(imagePayload.dataUrl || imagePayload.base64 || "").trim();
  if (!rawData) return null;

  let base64Body = rawData;
  let declaredMime = String(imagePayload.mimeType || "").trim().toLowerCase();

  const dataUrlMatch = /^data:([^;]+);base64,([\s\S]+)$/i.exec(rawData);
  if (dataUrlMatch) {
    declaredMime = dataUrlMatch[1].trim().toLowerCase();
    base64Body = dataUrlMatch[2].replace(/\s+/g, "");
  } else {
    base64Body = rawData.replace(/\s+/g, "");
  }

  if (declaredMime === "image/jpg") declaredMime = "image/jpeg";
  if (declaredMime && !MIME_TO_EXT[declaredMime]) {
    throw createHttpError(400, "Only JPG, PNG, WEBP, and GIF image files are allowed.");
  }

  const maxBytes = Math.floor(Number(maxSizeMb) * 1024 * 1024);
  const estimatedBytes = Math.floor((base64Body.length * 3) / 4);
  // Early guard before allocating oversized buffer
  if (estimatedBytes > maxBytes + 1024 * 1024) {
    throw createHttpError(400, `Image size exceeds the maximum allowed limit of ${maxSizeMb} MB.`);
  }

  let buffer;
  try {
    buffer = Buffer.from(base64Body, "base64");
  } catch {
    throw createHttpError(400, "Invalid image data.");
  }

  if (!buffer.length) {
    throw createHttpError(400, "Attached image file is empty.");
  }
  if (buffer.length > maxBytes) {
    throw createHttpError(400, `Image size exceeds the maximum allowed limit of ${maxSizeMb} MB.`);
  }

  const detectedMime = detectImageMimeFromBuffer(buffer);
  if (!detectedMime || !MIME_TO_EXT[detectedMime]) {
    throw createHttpError(400, "Invalid or unsupported image file. Allowed formats: JPG, PNG, WEBP, GIF.");
  }

  const ext = MIME_TO_EXT[detectedMime];
  const originalName = sanitizeOriginalFilename(imagePayload.fileName, ext);

  return {
    buffer,
    mimeType: detectedMime,
    ext,
    originalName,
    fileSizeBytes: buffer.length,
  };
}

function resolveSafeAttachmentPath(storageName) {
  const safeName = path.basename(String(storageName || ""));
  if (!safeName || safeName !== storageName) return null;
  const resolved = path.resolve(TICKET_UPLOADS_DIR, safeName);
  if (!resolved.startsWith(`${TICKET_UPLOADS_DIR}${path.sep}`)) return null;
  return resolved;
}

function removeStoredFileSafe(storageName) {
  try {
    const filePath = resolveSafeAttachmentPath(storageName);
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Best-effort cleanup
  }
}

function mapAttachment(row) {
  return {
    id: row.id,
    ticketId: row.ticket_id,
    ticketEventId: row.ticket_event_id || null,
    uploadedByRole: row.uploaded_by_role,
    uploadedById: row.uploaded_by_id || null,
    uploadedByName: row.uploaded_by_name || "",
    originalName: row.original_name,
    mimeType: row.mime_type,
    fileSizeBytes: Number(row.file_size_bytes) || 0,
    url: `/api/tickets/${row.ticket_id}/attachments/${row.id}`,
    createdAt: row.created_at,
  };
}

async function saveTicketAttachment({
  ticketId,
  ticketEventId = null,
  uploadedByRole,
  uploadedById = null,
  uploadedByName = "",
  parsedImage,
}) {
  if (!parsedImage) return null;
  await ensureImageAttachmentSchema();
  ensureUploadsDir();

  const storageName = `${crypto.randomUUID()}${parsedImage.ext}`;
  const targetPath = resolveSafeAttachmentPath(storageName);
  if (!targetPath) {
    throw createHttpError(500, "Failed to resolve attachment storage path.");
  }

  await fs.promises.writeFile(targetPath, parsedImage.buffer);

  try {
    const [result] = await pool.query(
      `INSERT INTO dbo.ticket_attachments
       (ticket_id, ticket_event_id, uploaded_by_role, uploaded_by_id, uploaded_by_name, original_name, storage_name, mime_type, file_size_bytes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        ticketId,
        ticketEventId || null,
        uploadedByRole,
        uploadedById || null,
        String(uploadedByName || "").slice(0, 120) || null,
        parsedImage.originalName,
        storageName,
        parsedImage.mimeType,
        parsedImage.fileSizeBytes,
      ]
    );
    return {
      id: result.insertId,
      storageName,
    };
  } catch (error) {
    removeStoredFileSafe(storageName);
    throw error;
  }
}

async function attachAttachmentsToTickets(tickets) {
  if (!Array.isArray(tickets) || !tickets.length) return tickets;
  await ensureImageAttachmentSchema();

  const ids = Array.from(new Set(tickets.map((t) => Number(t.id)).filter((id) => Number.isInteger(id) && id > 0)));
  if (!ids.length) {
    return tickets.map((t) => ({ ...t, attachments: [] }));
  }

  const byTicketId = new Map();
  // Query in chunks to avoid SQL Server parameter limit (2100)
  const chunkSize = 500;
  for (let i = 0; i < ids.length; i += chunkSize) {
    const chunk = ids.slice(i, i + chunkSize);
    const placeholders = chunk.map(() => "?").join(", ");
    const [rows] = await pool.query(
      `SELECT id, ticket_id, ticket_event_id, uploaded_by_role, uploaded_by_id,
              uploaded_by_name, original_name, mime_type, file_size_bytes, created_at
       FROM dbo.ticket_attachments
       WHERE ticket_id IN (${placeholders})
       ORDER BY created_at ASC, id ASC`,
      chunk
    );
    for (const row of rows) {
      const mapped = mapAttachment(row);
      if (!byTicketId.has(mapped.ticketId)) byTicketId.set(mapped.ticketId, []);
      byTicketId.get(mapped.ticketId).push(mapped);
    }
  }

  return tickets.map((ticket) => ({
    ...ticket,
    attachments: byTicketId.get(Number(ticket.id)) || [],
  }));
}

async function getTicketAttachments(ticketId) {
  await ensureImageAttachmentSchema();
  const [rows] = await pool.query(
    `SELECT id, ticket_id, ticket_event_id, uploaded_by_role, uploaded_by_id,
            uploaded_by_name, original_name, mime_type, file_size_bytes, created_at
     FROM dbo.ticket_attachments
     WHERE ticket_id = ?
     ORDER BY created_at ASC, id ASC`,
    [ticketId]
  );
  return rows.map(mapAttachment);
}

async function getAttachmentRecordById(ticketId, attachmentId) {
  await ensureImageAttachmentSchema();
  const [rows] = await pool.query(
    `SELECT id, ticket_id, original_name, storage_name, mime_type, file_size_bytes
     FROM dbo.ticket_attachments
     WHERE id = ? AND ticket_id = ? LIMIT 1`,
    [attachmentId, ticketId]
  );
  if (!rows.length) return null;
  const row = rows[0];
  const filePath = resolveSafeAttachmentPath(row.storage_name);
  if (!filePath) return null;
  return {
    id: row.id,
    ticketId: row.ticket_id,
    originalName: row.original_name,
    mimeType: row.mime_type,
    fileSizeBytes: Number(row.file_size_bytes) || 0,
    filePath,
  };
}

module.exports = {
  attachAttachmentsToTickets,
  getAttachmentRecordById,
  getTicketAttachments,
  mapAttachment,
  parseAndValidateImagePayload,
  removeStoredFileSafe,
  resolveSafeAttachmentPath,
  saveTicketAttachment,
};
