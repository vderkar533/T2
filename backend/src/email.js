const env = require("./config/env");
const { stripHeaderInjection } = require("./utils/validation");

const EMAIL_BRAND = "MY COMPLAIN";
const EMAIL_SYSTEM_NAME = "FACILITY MANAGEMENT SYSTEM";
const EMAIL_SYSTEM_TITLE = "Facility Management System";
const EMAIL_GREETING = "Dear Sir/Mam,";
const EMAIL_CLOSING = "Thanks & Regards,";
const EMAIL_TEAM = "MY COMPLAIN TEAM";

let cachedTransporter = null;

function canSend() {
  return Boolean(env.smtp.host && env.smtp.user && env.smtp.pass);
}

function getTransporter() {
  if (cachedTransporter) return cachedTransporter;
  const nodemailer = require("nodemailer");
  cachedTransporter = nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.secure,
    auth: {
      user: env.smtp.user,
      pass: env.smtp.pass,
    },
  });
  return cachedTransporter;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getBadgeStyles(statusText) {
  const s = String(statusText || "").trim().toLowerCase();
  if (s.includes("assign")) return { bg: "#3f3f46", fg: "#ffffff" };
  if (s.includes("resolved") || s.includes("active") || s.includes("approved")) {
    return { bg: "#18181b", fg: "#ffffff" };
  }
  if (s.includes("escalat") || s.includes("cancel") || s.includes("not resolved") || s.includes("alert")) {
    return { bg: "#c81e27", fg: "#ffffff" };
  }
  if (s.includes("hold") || s.includes("pending")) {
    return { bg: "#52525b", fg: "#ffffff" };
  }
  return { bg: "#3f3f46", fg: "#ffffff" };
}

function renderBrandedEmailHtml({
  title = "Ticket Notification",
  greeting = EMAIL_GREETING,
  messageLines = [],
  sectionTitle = "TICKET INFORMATION",
  details = [],
  highlightCode = null,
  highlightCodeLabel = "One-Time Verification Code",
  highlightCodeNote = "This code expires in 10 minutes. Do not share it with anyone.",
  footerNote = "",
}) {
  const safeTitle = escapeHtml(title);
  const safeGreeting = escapeHtml(greeting);
  const safeSectionTitle = escapeHtml(String(sectionTitle || "DETAILS").toUpperCase());

  const paragraphsHtml = (Array.isArray(messageLines) ? messageLines : [messageLines])
    .filter(Boolean)
    .map(
      (line) =>
        `<p style="margin:0 0 12px 0;font-size:14px;line-height:1.6;color:#334155;">${escapeHtml(line)}</p>`
    )
    .join("");

  const codeBoxHtml = highlightCode
    ? `
      <div style="margin:14px 0 18px 0;padding:18px 16px;background:#ffffff;border:1px dashed #c81e27;border-radius:10px;text-align:center;">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#64748b;margin-bottom:8px;">
          ${escapeHtml(highlightCodeLabel)}
        </div>
        <div style="font-size:30px;font-weight:800;letter-spacing:0.28em;color:#0f172a;font-family:'Segoe UI',Arial,sans-serif;padding-left:0.28em;">
          ${escapeHtml(highlightCode)}
        </div>
        ${
          highlightCodeNote
            ? `<div style="margin-top:8px;font-size:12px;color:#64748b;">${escapeHtml(highlightCodeNote)}</div>`
            : ""
        }
      </div>
    `
    : "";

  const detailRowsHtml = (Array.isArray(details) ? details : [])
    .filter((item) => item && item.label)
    .map((item) => {
      const safeLabel = escapeHtml(item.label);
      const rawVal = item.value === undefined || item.value === null || String(item.value).trim() === ""
        ? "-"
        : String(item.value);
      let valueHtml;
      if (item.badge) {
        const tone = getBadgeStyles(item.badgeTone || rawVal);
        valueHtml = `<span style="display:inline-block;padding:4px 12px;border-radius:999px;background:${tone.bg};color:${tone.fg};font-size:12px;font-weight:700;line-height:1.2;">${escapeHtml(rawVal)}</span>`;
      } else {
        valueHtml = `<span style="color:#0f172a;font-weight:${item.bold ? "700" : "500"};word-break:break-word;">${escapeHtml(rawVal)}</span>`;
      }
      return `
        <tr>
          <td style="padding:7px 10px 7px 0;font-size:13px;color:#64748b;vertical-align:top;width:36%;white-space:nowrap;">${safeLabel}:</td>
          <td style="padding:7px 0;font-size:13px;color:#0f172a;vertical-align:top;">${valueHtml}</td>
        </tr>
      `;
    })
    .join("");

  const infoCardHtml =
    detailRowsHtml || codeBoxHtml
      ? `
      <div style="margin:20px 0 6px 0;padding:18px 20px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">
        <div style="font-size:11px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;color:#1e293b;margin-bottom:12px;">
          ${safeSectionTitle}
        </div>
        ${codeBoxHtml}
        ${
          detailRowsHtml
            ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;">${detailRowsHtml}</table>`
            : ""
        }
      </div>
    `
      : "";

  const extraFooterHtml = footerNote
    ? `<p style="margin:12px 0 0 0;font-size:11px;color:#94a3b8;line-height:1.5;">${escapeHtml(footerNote)}</p>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
</head>
<body style="margin:0;padding:24px 12px;background:#f1f5f9;font-family:'Segoe UI',Roboto,Arial,Helvetica,sans-serif;color:#0f172a;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:600px;margin:0 auto;border-collapse:separate;border-spacing:0;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;box-shadow:0 6px 24px rgba(15,23,42,0.06);">
    <!-- Branded Header -->
    <tr>
      <td style="background:#0f172a;padding:18px 24px;border-bottom:3px solid #c81e27;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;">
          <tr>
            <td style="vertical-align:middle;">
              <div style="font-size:21px;font-weight:900;letter-spacing:0.04em;color:#ffffff;line-height:1.1;">
                ${EMAIL_BRAND}
              </div>
              <div style="font-size:10px;font-weight:600;letter-spacing:0.1em;color:#cbd5e1;margin-top:3px;text-transform:uppercase;">
                ${EMAIL_SYSTEM_NAME}
              </div>
            </td>
            <td align="right" style="vertical-align:middle;padding-left:12px;">
              <span style="display:inline-block;background:#c81e27;color:#ffffff;padding:6px 12px;border-radius:4px;font-size:11px;font-weight:800;letter-spacing:0.08em;white-space:nowrap;">
                LLOYDS METALS
              </span>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Body Content -->
    <tr>
      <td style="padding:26px 28px 22px 28px;">
        <h2 style="margin:0 0 10px 0;font-size:19px;font-weight:800;color:#0f172a;line-height:1.25;">
          ${safeTitle}
        </h2>
        <div style="height:1px;background:#e2e8f0;margin-bottom:18px;"></div>

        <p style="margin:0 0 14px 0;font-size:14px;font-weight:700;color:#0f172a;">
          ${safeGreeting}
        </p>

        ${paragraphsHtml}
        ${infoCardHtml}
      </td>
    </tr>

    <!-- Branded Footer -->
    <tr>
      <td style="padding:18px 28px 24px 28px;border-top:1px solid #f1f5f9;text-align:center;background:#ffffff;">
        <p style="margin:0 0 4px 0;font-size:13px;font-weight:700;color:#0f172a;">${EMAIL_CLOSING}</p>
        <p style="margin:0 0 2px 0;font-size:12px;font-weight:700;letter-spacing:0.05em;color:#475569;text-transform:uppercase;">
          ${EMAIL_TEAM}
        </p>
        <p style="margin:0 0 12px 0;font-size:12px;font-weight:600;color:#c81e27;">
          ${EMAIL_SYSTEM_TITLE}
        </p>
        <p style="margin:0;font-size:11px;color:#94a3b8;line-height:1.5;">
          This is an automated system notification from the ${EMAIL_BRAND} ${EMAIL_SYSTEM_NAME}. Please do not reply directly to this email.
        </p>
        ${extraFooterHtml}
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function formatEmailText(text, { title, details = [], highlightCode = null, greeting = EMAIL_GREETING } = {}) {
  const body = String(text || "").trim();
  const lines = [];

  lines.push(`${EMAIL_BRAND} - ${EMAIL_SYSTEM_TITLE}`);
  if (title) lines.push(title);
  lines.push("----------------------------------------");
  lines.push(greeting);
  if (body) {
    lines.push("");
    lines.push(body);
  }
  if (highlightCode) {
    lines.push("");
    lines.push(`Verification Code: ${highlightCode}`);
  }
  if (Array.isArray(details) && details.length) {
    lines.push("");
    details.forEach((item) => {
      if (item && item.label) {
        const val = item.value === undefined || item.value === null || String(item.value).trim() === ""
          ? "-"
          : String(item.value);
        lines.push(`${item.label}: ${val}`);
      }
    });
  }
  lines.push("");
  lines.push(EMAIL_CLOSING);
  lines.push(EMAIL_TEAM);
  lines.push(EMAIL_SYSTEM_TITLE);
  lines.push("");
  lines.push(
    `This is an automated system notification from the ${EMAIL_BRAND} ${EMAIL_SYSTEM_NAME}. Please do not reply directly to this email.`
  );
  return lines.join("\n");
}

function sanitizeRecipients(list) {
  const arr = Array.isArray(list) ? list : [list];
  const unique = new Set();
  arr.forEach((item) => {
    const cleaned = stripHeaderInjection(item);
    if (cleaned) unique.add(cleaned);
  });
  return Array.from(unique);
}

async function sendEmail({ to, cc, subject, text, html, template }) {
  const recipients = sanitizeRecipients(to);
  const ccRecipients = sanitizeRecipients(cc);
  const safeSubject = stripHeaderInjection(subject);
  if (!recipients.length) return;

  const finalHtml = html || (template ? renderBrandedEmailHtml(template) : renderBrandedEmailHtml({
    title: safeSubject || "System Notification",
    messageLines: String(text || "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean),
    sectionTitle: "NOTIFICATION DETAILS",
    details: [],
  }));

  const finalText = template
    ? formatEmailText((template.messageLines || []).join("\n"), {
        title: template.title,
        details: template.details,
        highlightCode: template.highlightCode,
        greeting: template.greeting || EMAIL_GREETING,
      })
    : formatEmailText(text);

  if (!canSend()) {
    console.log("[email:skipped]", { count: recipients.length, ccCount: ccRecipients.length, subject: safeSubject });
    return;
  }

  let transporter;
  try {
    transporter = getTransporter();
  } catch (_err) {
    console.log("[email:missing-nodemailer]", { subject: safeSubject });
    return;
  }

  await transporter.sendMail({
    from: stripHeaderInjection(env.smtp.from),
    to: recipients.join(","),
    cc: ccRecipients.length ? ccRecipients.join(",") : undefined,
    subject: safeSubject,
    text: finalText,
    html: finalHtml,
  });
}

module.exports = {
  EMAIL_BRAND,
  EMAIL_SYSTEM_NAME,
  escapeHtml,
  formatEmailText,
  renderBrandedEmailHtml,
  sendEmail,
};
