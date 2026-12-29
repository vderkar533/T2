const BASE_SERVICES = {
  Housekeeping: [
    "Floor Cleaning",
    "Desk Cleaning",
    "Washroom Cleaning",
    "Peripheral Cleaning",
    "Chair Cleaning",
    "Sofa Cleaning",
    "Others",
  ],
  Plumbing: [
    "Washroom",
    "Floor Area",
    "External Plumbing",
    "Water Leakage",
    "Tank Cleaning",
    "Drain Choke",
    "Others",
  ],
  "Pest Control": [
    "General Pest Control",
    "Snake Control",
    "Honeybee Control",
    "Bedbug",
    "Insect Control",
    "Others",
  ],
  Carpenter: ["Door", "Window", "Sliding-Balcony", "Furniture", "Others"],
  Electrical: ["Fan", "Power Failure", "Lights", "Additional Work", "AC", "Gyser", "Others"],
  Water: ["Drinking Water", "Flush Water", "Kitchen Water", "Raw Water", "STP", "Others"],
  Others: ["Others"],
};

function cloneServices(extra = {}) {
  const cloned = {};
  Object.entries(BASE_SERVICES).forEach(([type, names]) => {
    cloned[type] = [...names];
  });
  Object.entries(extra).forEach(([type, names]) => {
    cloned[type] = [...names];
  });
  return cloned;
}

const serviceCatalog = {
  Plant: cloneServices(),
  Guesthouse: cloneServices(),
  Colony: cloneServices(),
  Hostel: cloneServices({
    Accommodation: ["Book Hostel Room", "Others"],
  }),
};

const locationCatalog = {
  Plant: [
    "Plant Admin Block",
    "Boiler Section",
    "Control Room",
    "Workshop Bay",
    "Production Line 1",
    "Raw Material Yard",
  ],
  Guesthouse: [
    "Guesthouse Reception",
    "Room 101",
    "Room 102",
    "Dining Hall",
    "Kitchen Area",
    "Conference Lounge",
  ],
  Colony: [
    "Colony Gate",
    "Block A",
    "Block B",
    "Community Hall",
    "Park Area",
    "Water Tank Zone",
  ],
  Hostel: [
    "Hostel Reception",
    "Hostel Lobby",
    "Room 101",
    "Room 102",
    "Dining Area",
    "Common Room",
  ],
};

const siteColors = {
  Plant: "#c62828",
  Guesthouse: "#212121",
  Colony: "#8e0000",
  Hostel: "#c62828",
};

const DEFAULT_SITE_AREAS = Object.keys(locationCatalog);
const ALL_SERVICES_OPTION = "All Services";

module.exports = {
  ALL_SERVICES_OPTION,
  DEFAULT_SITE_AREAS,
  locationCatalog,
  serviceCatalog,
  siteColors,
};
