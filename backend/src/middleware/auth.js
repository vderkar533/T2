const crypto = require("crypto");
const env = require("../config/env");
const { createHttpError } = require("../utils/errors");
const { ADMIN_ROLES } = require("../utils/validation");

const JWT_ISSUER = "my-complaint";

function encodeJwtPart(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function decodeJwtPart(segment) {
  return JSON.parse(Buffer.from(segment, "base64url").toString("utf8"));
}

function createComplaintJwt(user, sessionId) {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: JWT_ISSUER,
    sub: String(user.id),
    email: user.email || null,
    employeeId: user.employeeId || null,
    role: user.role,
    sessionId,
    iat: now,
    exp: now + env.jwtTtlSeconds,
  };
  const header = encodeJwtPart({ alg: "HS256", typ: "JWT" });
  const body = encodeJwtPart(payload);
  const unsignedToken = `${header}.${body}`;
  const signature = crypto
    .createHmac("sha256", env.jwtSecret)
    .update(unsignedToken)
    .digest("base64url");
  return `${unsignedToken}.${signature}`;
}

function verifyComplaintJwt(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [headerPart, payloadPart, signaturePart] = parts;
  let header;
  let payload;
  try {
    header = decodeJwtPart(headerPart);
    payload = decodeJwtPart(payloadPart);
  } catch {
    return null;
  }

  if (!header || header.alg !== "HS256" || header.typ !== "JWT") return null;

  const expectedSig = crypto
    .createHmac("sha256", env.jwtSecret)
    .update(`${headerPart}.${payloadPart}`)
    .digest();
  let providedSig;
  try {
    providedSig = Buffer.from(signaturePart, "base64url");
  } catch {
    return null;
  }

  if (expectedSig.length !== providedSig.length) return null;
  if (!crypto.timingSafeEqual(expectedSig, providedSig)) return null;

  const now = Math.floor(Date.now() / 1000);
  if (payload.iss !== JWT_ISSUER || !payload.sub || !payload.role) return null;
  if (typeof payload.exp !== "number" || payload.exp <= now) return null;

  return {
    userId: Number(payload.sub),
    role: String(payload.role).toLowerCase(),
    email: payload.email || null,
    employeeId: payload.employeeId || null,
    sessionId: payload.sessionId || null,
  };
}

function getBearerToken(req) {
  const authorization = req.get("authorization") || "";
  if (authorization.toLowerCase().startsWith("bearer ")) {
    return authorization.slice(7).trim();
  }
  return "";
}

/**
 * Verifies a Bearer JWT if present and attaches `req.auth`.
 * When `REQUIRE_AUTH_FOR_LEGACY_CLIENTS=true`, unauthenticated requests are rejected.
 */
function attachAuth(req, _res, next) {
  const token = getBearerToken(req);
  if (!token) {
    req.auth = null;
    if (env.requireAuthForLegacyClients) {
      return next(createHttpError(401, "Authentication required."));
    }
    return next();
  }

  const verified = verifyComplaintJwt(token);
  if (!verified) {
    return next(createHttpError(401, "Invalid or expired session token. Please sign in again."));
  }

  req.auth = verified;
  return next();
}

function requireAuth(req, _res, next) {
  const token = getBearerToken(req);
  if (!token) {
    return next(createHttpError(401, "Authentication required."));
  }

  const verified = verifyComplaintJwt(token);
  if (!verified) {
    return next(createHttpError(401, "Invalid or expired session token. Please sign in again."));
  }

  req.auth = verified;
  return next();
}

function requireRole(allowedRoles) {
  const normalized = new Set(allowedRoles.map((r) => String(r).toLowerCase()));
  return (req, res, next) => {
    const checkRole = (err) => {
      if (err) return next(err);
      if (!normalized.has(req.auth.role)) {
        return next(createHttpError(403, "You do not have permission to perform this action."));
      }
      return next();
    };
    if (!req.auth) return requireAuth(req, res, checkRole);
    return checkRole();
  };
}

const requireAdmin = requireRole([...ADMIN_ROLES]);
const requireSuperAdmin = requireRole(["super_admin"]);

module.exports = {
  attachAuth,
  createComplaintJwt,
  getBearerToken,
  requireAdmin,
  requireAuth,
  requireRole,
  requireSuperAdmin,
  verifyComplaintJwt,
};
