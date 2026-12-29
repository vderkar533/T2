const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const rootDir = __dirname;
const nodeBin = process.execPath;

const services = [
  {
    name: "backend",
    script: path.join(rootDir, "backend", "server.js"),
    cwd: path.join(rootDir, "backend"),
    env: {
      PORT: process.env.BACKEND_PORT || process.env.PORT || "5003",
    },
  },
  {
    name: "frontend",
    script: path.join(rootDir, "frontend_react", "server.js"),
    cwd: path.join(rootDir, "frontend_react"),
    env: {
      PORT: process.env.FRONTEND_PORT || "85",
      HOST: process.env.FRONTEND_HOST || "0.0.0.0",
    },
  },
];

const children = new Map();
let shuttingDown = false;

function prefixStream(stream, prefix, target) {
  let buffer = "";

  stream.on("data", (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || "";

    for (const line of lines) {
      if (line.trim().length) {
        target.write(`[${prefix}] ${line}\n`);
      }
    }
  });

  stream.on("end", () => {
    if (buffer.trim().length) {
      target.write(`[${prefix}] ${buffer}\n`);
      buffer = "";
    }
  });
}

function stopAll(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;

  for (const child of children.values()) {
    if (!child.killed) {
      child.kill("SIGTERM");
    }
  }

  setTimeout(() => process.exit(exitCode), 500);
}

function startService(service) {
  if (!fs.existsSync(service.script)) {
    throw new Error(`Missing service script: ${service.script}`);
  }

  const child = spawn(nodeBin, [service.script], {
    cwd: service.cwd,
    env: {
      ...process.env,
      ...service.env,
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });

  children.set(service.name, child);
  prefixStream(child.stdout, service.name, process.stdout);
  prefixStream(child.stderr, service.name, process.stderr);

  child.on("exit", (code, signal) => {
    children.delete(service.name);

    if (shuttingDown) return;

    const reason = code !== null ? `code ${code}` : `signal ${signal}`;
    process.stderr.write(`[${service.name}] exited with ${reason}\n`);
    stopAll(code || 1);
  });
}

for (const service of services) {
  startService(service);
}

["SIGINT", "SIGTERM", "SIGHUP"].forEach((signal) => {
  process.on(signal, () => stopAll(0));
});

process.on("uncaughtException", (error) => {
  process.stderr.write(`[orchestrator] uncaught exception: ${error.stack || error.message}\n`);
  stopAll(1);
});

process.on("unhandledRejection", (reason) => {
  process.stderr.write(`[orchestrator] unhandled rejection: ${reason}\n`);
  stopAll(1);
});

process.stdout.write("[orchestrator] backend and frontend services started under one process\n");
