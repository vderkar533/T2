const http = require("http");
const fs = require("fs");
const path = require("path");

const HOST = process.env.HOST || "0.0.0.0";
const PORT = Number(process.env.PORT || 85);
const buildDir = path.resolve(__dirname, "build");
const indexFile = path.join(buildDir, "index.html");

const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
};

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(self), microphone=(), geolocation=()",
  "Cross-Origin-Resource-Policy": "same-site",
};

function sendText(res, statusCode, message) {
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    "Content-Type": "text/plain; charset=utf-8",
  });
  res.end(message);
}

function sendFile(res, filePath, isHead = false) {
  fs.readFile(filePath, (error, content) => {
    if (error) {
      if (error.code === "ENOENT") {
        sendText(res, 404, "Not found");
        return;
      }
      sendText(res, 500, "Unable to read file");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const cacheControl =
      ext === ".html"
        ? "no-cache, no-store, must-revalidate"
        : filePath.includes(`${path.sep}static${path.sep}`)
          ? "public, max-age=31536000, immutable"
          : "public, max-age=3600";

    res.writeHead(200, {
      ...SECURITY_HEADERS,
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
      "Cache-Control": cacheControl,
    });
    res.end(isHead ? undefined : content);
  });
}

function resolveRequestPath(rawUrl) {
  const pathPart = String(rawUrl || "/").split("?")[0];
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathPart);
  } catch {
    return { errorStatus: 400, filePath: null };
  }

  if (decodedPath.includes("\0")) {
    return { errorStatus: 400, filePath: null };
  }

  const normalizedRel = (decodedPath === "/" ? "/index.html" : decodedPath).replace(/^\/+/, "");
  const segments = normalizedRel.split(/[/\\]+/).filter(Boolean);
  if (segments.some((seg) => seg.startsWith("."))) {
    return { errorStatus: 403, filePath: null };
  }

  const resolved = path.resolve(buildDir, normalizedRel);
  if (resolved !== buildDir && !resolved.startsWith(`${buildDir}${path.sep}`)) {
    return { errorStatus: 403, filePath: null };
  }

  return { errorStatus: null, filePath: resolved };
}

const server = http.createServer((req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    sendText(res, 405, "Method not allowed");
    return;
  }

  if (!fs.existsSync(indexFile)) {
    sendText(res, 503, "Frontend build not found. Run `npm run build` in frontend_react first.");
    return;
  }

  const { errorStatus, filePath } = resolveRequestPath(req.url || "/");
  if (errorStatus) {
    sendText(res, errorStatus, errorStatus === 400 ? "Bad request" : "Forbidden");
    return;
  }

  const isHead = req.method === "HEAD";
  fs.stat(filePath, (error, stats) => {
    if (!error && stats.isFile()) {
      sendFile(res, filePath, isHead);
      return;
    }

    // React Router / SPA fallback for non-file routes.
    sendFile(res, indexFile, isHead);
  });
});

if (require.main === module) {
  server.listen(PORT, HOST, () => {
    console.log(`Frontend server running at http://${HOST}:${PORT}`);
  });
}

module.exports = { resolveRequestPath };
