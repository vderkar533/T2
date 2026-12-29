const express = require("express");
const cors = require("cors");
const env = require("./config/env");
const { createCorsOptions, securityHeaders } = require("./middleware/security");
const { createRateLimiter } = require("./middleware/rateLimit");
const { errorHandler, notFoundHandler } = require("./middleware/errorHandler");
const routes = require("./routes");

function createApp() {
  const app = express();

  app.disable("x-powered-by");
  if (env.trustProxy) {
    app.set("trust proxy", 1);
  }

  app.use(securityHeaders);

  const corsOptions = createCorsOptions();
  app.use(cors(corsOptions));
  app.options("*", cors(corsOptions));

  // Allow larger payloads specifically for Excel analytics export inside reportRoutes
  app.use("/api/reports", express.json({ limit: "5mb" }));
  // Allow larger payloads for ticket image attachments (actual byte size validated against Super Admin setting)
  app.use("/api/tickets", express.json({ limit: "75mb" }));
  app.use(express.json({ limit: "1mb" }));

  const apiLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 180,
    message: "Too many API requests. Please slow down.",
  });
  app.use("/api", apiLimiter);

  app.use(routes);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
