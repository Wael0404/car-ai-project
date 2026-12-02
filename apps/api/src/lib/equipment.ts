/**
 * Equipment and options the owner ticks on a sale listing (keys stored in
 * CarListing.equipment). French labels for Robi's prompts; the app has its
 * own labels in French and Arabic for the same keys.
 */
export const EQUIPMENT = {
  // Comfort
  ac: "Climatisation",
  auto_ac: "Climatisation automatique",
  power_windows: "Vitres électriques",
  power_mirrors: "Rétroviseurs électriques",
  power_steering: "Direction assistée",
  central_locking: "Fermeture centralisée",
  cruise: "Régulateur de vitesse",
  keyless: "Démarrage sans clé",
  leather: "Sièges en cuir",
  heated_seats: "Sièges chauffants",
  sunroof: "Toit ouvrant / panoramique",
  // Multimedia
  bluetooth: "Bluetooth",
  touchscreen: "Écran tactile",
  gps: "GPS",
  carplay: "Apple CarPlay / Android Auto",
  usb: "Prise USB",
  // Safety and driving aids
  abs: "ABS",
  airbags: "Airbags",
  esp: "ESP",
  rear_sensors: "Radar de recul",
  rear_camera: "Caméra de recul",
  auto_lights: "Allumage automatique des feux",
  rain_sensor: "Essuie-glaces automatiques",
  // Exterior
  alloy_wheels: "Jantes alu",
  fog_lights: "Antibrouillards",
  led_lights: "Phares LED / xénon",
  tinted_windows: "Vitres teintées",
  roof_rails: "Barres de toit",
  tow_bar: "Attelage",
  awd: "Transmission intégrale (4x4)",
  // Electric cars
  charge_cable: "Câble de recharge fourni",
  fast_charge: "Recharge rapide",
  // History and papers
  first_hand: "Première main",
  no_accident: "Jamais accidentée",
  service_book: "Carnet d'entretien à jour",
  inspection: "Visite technique à jour",
  new_tires: "Pneus récents",
  gpl: "Kit GPL homologué",
} as const;

export type EquipmentKey = keyof typeof EQUIPMENT;
export const EQUIPMENT_KEYS = Object.keys(EQUIPMENT) as [EquipmentKey, ...EquipmentKey[]];

export const GEARBOXES = { manual: "Manuelle", automatic: "Automatique" } as const;
export type Gearbox = keyof typeof GEARBOXES;

/** Labels of the ticked keys (unknown keys from an older app are skipped). */
export const equipmentLabels = (keys: unknown): string[] =>
  Array.isArray(keys) ? keys.filter((k): k is EquipmentKey => typeof k === "string" && k in EQUIPMENT).map((k) => EQUIPMENT[k]) : [];
