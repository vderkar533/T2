export const IDLE_LOGOUT_MS = 10 * 60 * 1000;

export const ADMIN_ROLES = ["admin", "admin_user", "super_admin"];
export const ADMIN_ROLE_SET = new Set(ADMIN_ROLES);
export const SUPER_ADMIN_ROLE = "super_admin";
export const USER_ROLE_SET = new Set(["normal_user", "employee", "user"]);

export const SITE_KEYS = ["Plant", "Guesthouse", "Colony", "Hostel"];
export const ALL_SERVICES_OPTION = "All Services";

export const TIME_LIMIT_UNITS = [
  { value: "hours", label: "Hours" },
  { value: "minutes", label: "Minutes" },
];

export const ESCALATION_TRIGGER_UNITS = [
  { value: "minutes", label: "Minutes" },
  { value: "hours", label: "Hours" },
  { value: "days", label: "Days" },
];

export const AREA_ICON_OPTIONS = [
  { value: "industry", label: "Industry / Plant" },
  { value: "hotel", label: "Hotel / Guesthouse" },
  { value: "city", label: "City / Colony" },
  { value: "building", label: "Building / Hostel" },
  { value: "warehouse", label: "Warehouse" },
  { value: "utensils", label: "Canteen / Mess" },
  { value: "hospital", label: "Medical / Clinic" },
  { value: "bolt", label: "Power / Utility" },
  { value: "shield-halved", label: "Security" },
  { value: "location-dot", label: "General Site" },
];

export const AREA_COLOR_OPTIONS = [
  "#c81e27",
  "#231f20",
  "#8e1318",
  "#b9191e",
  "#52525b",
  "#7f1d1d",
];

export function buildAdminNavItems({ areas = [], isSuperAdmin = false } = {}) {
  const siteItems = areas.map((area) => [
    `site:${area.areaName}`,
    area.areaName,
    area.iconName || "building",
  ]);

  return [
    ["home", "Home", "chart-line"],
    ...siteItems,
    ["escalations", "Escalations", "triangle-exclamation"],
    ["catalog", "Service Management", "sliders"],
    ["service", "Service Group", "users"],
    ["analytics", "Analytics", "chart-pie"],
    ...(isSuperAdmin ? [["superadmin", "Super Admin", "shield-halved"]] : []),
  ];
}

export const ADMIN_NAV_ITEMS = [
  ["home", "Home", "chart-line"],
  ["site:Plant", "Plant", "industry"],
  ["site:Guesthouse", "Guesthouse", "hotel"],
  ["site:Colony", "Colony", "city"],
  ["site:Hostel", "Hostel", "building"],
  ["escalations", "Escalations", "triangle-exclamation"],
  ["catalog", "Service Management", "sliders"],
  ["service", "Service Group", "users"],
  ["analytics", "Analytics", "chart-pie"],
];

export const USER_TABS = [
  ["home", "Home", "house"],
  ["tickets", "Tickets", "ticket"],
];

export const SERVICE_TABS = [
  ["home", "Home", "house"],
  ["tickets", "Tickets", "screwdriver-wrench"],
  ["profile", "Profile", "user"],
];

export const LOGIN_ROLE_OPTIONS = [
  { value: "normal_user", label: "User", hint: "Raise tickets and track your profile" },
  { value: "admin_user", label: "Admin", hint: "Manage tickets, teams, and approvals" },
  { value: "service_person", label: "Service", hint: "View assigned tickets and send updates" },
];

export const USER_FORGOT_PASSWORD_URL =
  process.env.REACT_APP_USER_FORGOT_PASSWORD_URL || "https://myassist.lloyds.in:98";

export const USER_REGISTER_URL =
  process.env.REACT_APP_USER_REGISTER_URL || "https://myassist.lloyds.in:98";
