export type BuildingKind = "dormitory" | "screen" | "brickworks" | "garden" | "duct" | "chapel";

export interface BuildingType {
  name: string;
  cost: number;
  height: number;
  workers: number;
  text: string;
}

export const BUILDINGS: Record<BuildingKind, BuildingType> = {
  dormitory: { name: "Dormitory", cost: 14, height: 2, workers: 0, text: "Houses 6. Tall." },
  screen: { name: "Salt Screen", cost: 6, height: 2.5, workers: 0, text: "The tallest cover for its price." },
  brickworks: { name: "Brickworks", cost: 12, height: 1, workers: 3, text: "Makes Bricks." },
  garden: { name: "Shade Garden", cost: 12, height: 0.5, workers: 2, text: "Grows Food. Wilts above 42°." },
  duct: {
    name: "Mist Duct",
    cost: 5,
    height: 0.2,
    workers: 0,
    text: "Carries mist on from ring 1 or another Duct.",
  },
  chapel: { name: "Chapel", cost: 20, height: 3, workers: 2, text: "Raises Hope. Very tall." },
};
export const STARTING_BUILDINGS: BuildingKind[] = ["dormitory", "screen", "brickworks"];
export const BEDS_PER_DORMITORY = 6;

export type EdictKind = "shortShifts" | "tallMasonry" | "saltFilters" | "thrift";
export type GiftKind = "openGates" | "buriedStore";
export type Card =
  | { kind: "building"; building: BuildingKind }
  | { kind: "edict"; edict: EdictKind }
  | { kind: "gift"; gift: GiftKind };

export const CARD_TEXT: Record<EdictKind | GiftKind, { name: string; text: string }> = {
  shortShifts: { name: "Short Shifts", text: "40% less heat harm at work, 15% less output." },
  tallMasonry: { name: "Tall Masonry", text: "Every building casts a longer shadow: +0.75 height." },
  saltFilters: { name: "Salt Filters", text: "Full Bore clogs the pump half as fast." },
  thrift: { name: "Rationed Cups", text: "The parish uses 20% less Water." },
  openGates: { name: "Open Gates", text: "4 drifters join today." },
  buriedStore: { name: "Buried Store", text: "Gain 40 Bricks." },
};

export const DECK: readonly Card[] = [
  { kind: "building", building: "garden" },
  { kind: "building", building: "duct" },
  { kind: "building", building: "chapel" },
  { kind: "edict", edict: "shortShifts" },
  { kind: "edict", edict: "tallMasonry" },
  { kind: "edict", edict: "saltFilters" },
  { kind: "edict", edict: "thrift" },
  { kind: "gift", gift: "openGates" },
  { kind: "gift", gift: "buriedStore" },
];
