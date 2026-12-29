export function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
}

export function isValidEmployeeId(value) {
  return /^\d{1,20}$/.test(String(value ?? "").trim());
}

export function titleCase(value) {
  return String(value || "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function roleLabel(role) {
  switch (String(role || "").toLowerCase()) {
    case "admin_user":
    case "admin":
    case "super_admin":
      return "Admin";
    case "service_person":
      return "Service Person";
    default:
      return "User";
  }
}

export function formatDate(value) {
  if (!value) return "-";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
  } catch {
    return value;
  }
}

export function formatDateOnly(value) {
  if (!value) return "-";
  try {
    return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(value));
  } catch {
    return value;
  }
}

export function getServiceTimeLimitKey(siteArea, serviceType, serviceName) {
  return `${siteArea}||${serviceType}||${serviceName}`;
}

export function normalizeTimeLimitUnit(value) {
  return String(value || "").toLowerCase() === "minutes" ? "minutes" : "hours";
}

export function formatServiceTimeLimit(value, unit) {
  const normalizedValue = Math.max(0, Number(value) || 0);
  if (normalizedValue <= 0) return "No auto escalation";
  return `${normalizedValue} ${normalizeTimeLimitUnit(unit) === "minutes" ? "minute(s)" : "hour(s)"}`;
}

export function isOthersOption(value) {
  const v = String(value || "").trim().toLowerCase();
  return v === "others" || v === "other";
}

export function compareOthersLast(a, b) {
  const aOther = isOthersOption(a);
  const bOther = isOthersOption(b);
  if (aOther !== bOther) return aOther ? 1 : -1;
  return String(a || "").localeCompare(String(b || ""), undefined, { sensitivity: "base" });
}

export function sortOptionsOthersLast(list, getLabel = (item) => item) {
  return [...(Array.isArray(list) ? list : [])].sort((a, b) =>
    compareOthersLast(getLabel(a), getLabel(b))
  );
}
