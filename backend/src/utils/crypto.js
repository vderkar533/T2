const crypto = require("crypto");
const { promisify } = require("util");
const env = require("../config/env");

const scryptAsync = promisify(crypto.scrypt);
const SCRYPT_PREFIX = "scrypt$";
const SALT_BYTES = 16;
const KEY_BYTES = 32; // Produces "scrypt$<32 hex>$<64 hex>" = 104 chars (fits legacy NVARCHAR(120))

function makeOtpCode() {
  return String(crypto.randomInt(100000, 1000000));
}

function makeSessionToken() {
  return crypto.randomBytes(32).toString("hex");
}

function safeEqualText(left, right) {
  const a = Buffer.from(String(left ?? ""), "utf8");
  const b = Buffer.from(String(right ?? ""), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function hashOtp(code, context = "") {
  return crypto
    .createHmac("sha256", env.otpSecret)
    .update(`${context}:${String(code || "").trim()}`)
    .digest("hex");
}

function verifyOtp(providedCode, expectedHash, context = "") {
  const candidateHash = hashOtp(providedCode, context);
  return safeEqualText(candidateHash, expectedHash);
}

function isHashedPassword(stored) {
  return typeof stored === "string" && stored.startsWith(SCRYPT_PREFIX);
}

async function hashPassword(plainPassword) {
  const salt = crypto.randomBytes(SALT_BYTES).toString("hex");
  const derived = await scryptAsync(String(plainPassword), salt, KEY_BYTES);
  return `${SCRYPT_PREFIX}${salt}$${derived.toString("hex")}`;
}

/**
 * Verifies a password against either a salted scrypt hash or a legacy plaintext value.
 * Returns { valid, needsRehash } so callers can transparently migrate legacy rows on login.
 */
async function verifyPassword(plainPassword, storedPassword) {
  const candidate = String(plainPassword ?? "");
  const stored = String(storedPassword ?? "");
  if (!candidate || !stored) {
    return { valid: false, needsRehash: false };
  }

  if (isHashedPassword(stored)) {
    const parts = stored.split("$");
    if (parts.length !== 3) {
      return { valid: false, needsRehash: false };
    }
    const [, salt, keyHex] = parts;
    const expectedKey = Buffer.from(keyHex, "hex");
    const derivedKey = await scryptAsync(candidate, salt, expectedKey.length);
    const valid =
      expectedKey.length === derivedKey.length && crypto.timingSafeEqual(expectedKey, derivedKey);
    return { valid, needsRehash: false };
  }

  const valid = safeEqualText(candidate, stored);
  return { valid, needsRehash: valid };
}

module.exports = {
  hashOtp,
  hashPassword,
  isHashedPassword,
  makeOtpCode,
  makeSessionToken,
  safeEqualText,
  verifyOtp,
  verifyPassword,
};
