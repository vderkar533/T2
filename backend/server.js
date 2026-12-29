const env = require("./src/config/env");
const { createApp } = require("./src/app");
const pool = require("./src/db");
const {
  ensureGovernanceSchema,
  ensureImageAttachmentSchema,
  ensureTicketSlaSchema,
  ensureUserAuthSchema,
} = require("./src/services/schemaService");
const { startAutomaticEscalationMonitor, stopAutomaticEscalationMonitor } = require("./src/services/escalationService");

const app = createApp();

const server = app.listen(env.port, env.host, () => {
  console.log(`Server running on port ${env.port}`);
});

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error(`Port ${env.port} is already in use. Stop the existing process or set a different PORT in backend/.env.`);
    process.exit(1);
  }
  console.error("[server:error]", error.message);
  process.exit(1);
});

async function bootstrap() {
  try {
    await ensureUserAuthSchema();
    console.log("User auth schema is ready.");
  } catch (error) {
    console.error("Unable to prepare user auth schema:", error.message);
  }

  try {
    await ensureGovernanceSchema();
    console.log("Governance schema is ready.");
  } catch (error) {
    console.error("Unable to prepare governance schema:", error.message);
  }

  try {
    await ensureTicketSlaSchema();
    console.log("Ticket SLA schema is ready.");
    startAutomaticEscalationMonitor();
  } catch (error) {
    console.error("Unable to prepare ticket SLA schema:", error.message);
  }

  try {
    await ensureImageAttachmentSchema();
    console.log("Image attachment schema is ready.");
  } catch (error) {
    console.error("Unable to prepare image attachment schema:", error.message);
  }
}

bootstrap();

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[server] Received ${signal}; shutting down gracefully.`);
  stopAutomaticEscalationMonitor();
  server.close(async () => {
    try {
      await pool.close();
    } catch (error) {
      console.error("[server] Error closing DB pool:", error.message);
    }
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 5000).unref();
}

["SIGINT", "SIGTERM", "SIGHUP"].forEach((signal) => process.on(signal, () => shutdown(signal)));
