const path = require("path");
const { spawn } = require("child_process");

const SCRIPT_PATH = path.resolve(__dirname, "../../scripts/export_analytics_report.py");
const MAX_OUTPUT_BYTES = 20 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 30 * 1000;

function generateAnalyticsWorkbookBuffer(payload) {
  const pythonBin = process.env.PYTHON_BIN || "python";
  const serialized = JSON.stringify(payload || {});

  return new Promise((resolve, reject) => {
    const child = spawn(pythonBin, [SCRIPT_PATH], {
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });

    const stdoutChunks = [];
    const stderrChunks = [];
    let totalBytes = 0;
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill("SIGTERM");
      reject(new Error("Analytics report generation timed out."));
    }, DEFAULT_TIMEOUT_MS);

    function finish(err, result) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (err) reject(err);
      else resolve(result);
    }

    child.stdout.on("data", (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_OUTPUT_BYTES) {
        child.kill("SIGTERM");
        finish(new Error("Analytics report exceeded maximum allowed size."));
        return;
      }
      stdoutChunks.push(chunk);
    });

    child.stderr.on("data", (chunk) => {
      stderrChunks.push(chunk);
    });

    child.on("error", (err) => {
      finish(new Error(`Unable to start Python report generator: ${err.message}`));
    });

    child.on("close", (code) => {
      if (code !== 0) {
        const stderrText = Buffer.concat(stderrChunks).toString("utf8").trim();
        finish(new Error(stderrText || `Report generator exited with code ${code}.`));
        return;
      }
      const buffer = Buffer.concat(stdoutChunks);
      if (!buffer.length) {
        finish(new Error("Report generator produced an empty file."));
        return;
      }
      finish(null, buffer);
    });

    child.stdin.on("error", (err) => {
      // Ignore EPIPE if Python exits early; close handler reports the real error.
      if (err.code !== "EPIPE") {
        finish(err);
      }
    });

    child.stdin.end(serialized, "utf8");
  });
}

module.exports = {
  generateAnalyticsWorkbookBuffer,
};
