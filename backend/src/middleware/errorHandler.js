const env = require("../config/env");

function notFoundHandler(_req, res) {
  res.status(404).json({ message: "Resource not found." });
}

function errorHandler(err, _req, res, _next) {
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ message: "Malformed JSON request body." });
  }
  if (err?.type === "entity.too.large") {
    return res.status(413).json({ message: "Request payload is too large." });
  }

  const status = Number(err?.status) || 500;
  const isClientError = status >= 400 && status < 500;

  if (!isClientError) {
    console.error("[api:error]", { status, message: err?.message, stack: env.isProduction ? undefined : err?.stack });
  }

  const message = isClientError
    ? err.publicMessage || err.message || "Request failed."
    : err.publicMessage && status === 502
      ? err.publicMessage
      : "An unexpected server error occurred.";

  const payload = { message };
  if (!env.isProduction && !isClientError && err?.message) {
    payload.error = err.message;
  }

  return res.status(status).json(payload);
}

module.exports = {
  errorHandler,
  notFoundHandler,
};
