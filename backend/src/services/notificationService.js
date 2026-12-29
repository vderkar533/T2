const env = require("../config/env");
const { sendEmail } = require("../email");
const { optionalText } = require("../utils/formatters");

function getEscalationCcRecipients(level) {
  return env.escalationLevelCc[Number(level)] || [];
}

function buildTicketDetailsList(row, extraDetails = []) {
  const details = [
    { label: "Ticket ID", value: `#${optionalText(row.ticket_number)}`, bold: true },
    { label: "Site Area", value: optionalText(row.site_area) },
    { label: "Service", value: `${optionalText(row.service_type)} / ${optionalText(row.service_name)}` },
    { label: "Location", value: optionalText(row.location_name) },
    { label: "Current Status", value: optionalText(row.status), badge: true },
    { label: "Requested By", value: optionalText(row.requested_by) },
    { label: "Assigned To", value: row.assigned_person_name ? optionalText(row.assigned_person_name) : "Unassigned" },
  ];

  if (Number(row.escalation_level) > 0) {
    details.push({
      label: "Escalation Level",
      value: `Level ${Number(row.escalation_level)}`,
      badge: true,
      badgeTone: "escalated",
    });
  }

  return [...details, ...extraDetails.filter(Boolean)];
}

function buildTicketEmailDetails(row, extraLines = []) {
  const lines = [
    `Ticket: ${optionalText(row.ticket_number)}`,
    `Site Area: ${optionalText(row.site_area)}`,
    `Service: ${optionalText(row.service_type)} / ${optionalText(row.service_name)}`,
    `Location: ${optionalText(row.location_name)}`,
    `Status: ${optionalText(row.status)}`,
    `Requested By: ${optionalText(row.requested_by)}`,
    `Assigned To: ${row.assigned_person_name ? optionalText(row.assigned_person_name) : "-"}`,
  ];

  return [...extraLines.filter(Boolean), "", ...lines].join("\n");
}

function notifyTicketEmail({
  to,
  cc = [],
  subject,
  title = "Ticket Notification",
  introLines = [],
  extraDetails = [],
  ticketRow,
}) {
  const cleanIntro = introLines.filter(Boolean);
  return sendEmail({
    to,
    cc,
    subject,
    text: buildTicketEmailDetails(ticketRow, cleanIntro),
    template: {
      title,
      messageLines: cleanIntro.length
        ? cleanIntro
        : [`Ticket #${optionalText(ticketRow.ticket_number)} has been updated.`],
      sectionTitle: "TICKET INFORMATION",
      details: buildTicketDetailsList(ticketRow, extraDetails),
    },
  }).catch((err) => console.error("[email:error]", err.message));
}

module.exports = {
  buildTicketDetailsList,
  buildTicketEmailDetails,
  getEscalationCcRecipients,
  notifyTicketEmail,
};
