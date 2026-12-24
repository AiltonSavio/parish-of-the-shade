export type BuildingKind =
  "dormitory" | "screen" | "brickworks" | "garden" | "duct" | "chapel" | "cistern" | "infirmary" | "lookout";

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
  cistern: {
    name: "Dew Cistern",
    cost: 14,
    height: 0.9,
    workers: 0,
    text: "Collects Water while its tile is below 38°.",
  },
  infirmary: {
    name: "Infirmary",
    cost: 16,
    height: 1.1,
    workers: 2,
    text: "Heals the sick four times faster.",
  },
  lookout: {
    name: "Lookout",
    cost: 12,
    height: 2.8,
    workers: 1,
    text: "Wears down Husks nearby. Very tall.",
  },
};
export const STARTING_BUILDINGS: BuildingKind[] = ["dormitory", "screen", "brickworks"];
export const BEDS_PER_DORMITORY = 6;

export type EdictKind = "shortShifts" | "tallMasonry" | "saltFilters" | "thrift";
export type GiftKind = "openGates" | "buriedStore" | "waterTrain";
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
  waterTrain: { name: "Water Train", text: "Gain 90 Water." },
  buriedStore: { name: "Buried Store", text: "Gain 40 Bricks." },
};

export const DECK: readonly Card[] = [
  { kind: "building", building: "garden" },
  { kind: "building", building: "duct" },
  { kind: "building", building: "chapel" },
  { kind: "building", building: "cistern" },
  { kind: "building", building: "infirmary" },
  { kind: "building", building: "lookout" },
  { kind: "edict", edict: "shortShifts" },
  { kind: "edict", edict: "tallMasonry" },
  { kind: "edict", edict: "saltFilters" },
  { kind: "edict", edict: "thrift" },
  { kind: "gift", gift: "openGates" },
  { kind: "gift", gift: "buriedStore" },
  { kind: "gift", gift: "waterTrain" },
];

export type RelicKind = "mirrorDisc" | "wovenGate" | "brineHeart" | "coldSeed" | "deepBell";
export const RELICS: Record<RelicKind, { name: string; text: string }> = {
  mirrorDisc: { name: "Blackened Mirror", text: "Shadows reach 25% further." },
  wovenGate: { name: "Woven Gate", text: "Buildings shelter 40% further downwind." },
  brineHeart: { name: "Brine Heart", text: "Full Bore cools 5° more." },
  coldSeed: { name: "Cold Seed", text: "Gardens grow in heat up to 48°." },
  deepBell: { name: "Deep Bell", text: "Hope rises a little every hour." },
};

export type VowKind = "coolBeds" | "breakGround" | "raiseWalls" | "noneFall";
export const VOWS: Record<VowKind, { text: string; needed: number }> = {
  coolBeds: { text: "Keep homes at 40° or less for 16 hours", needed: 16 },
  breakGround: { text: "Open a dune", needed: 1 },
  raiseWalls: { text: "Raise 2 buildings", needed: 2 },
  noneFall: { text: "Let nobody collapse", needed: 1 },
};

export const NAMES = (
  "Abel Ada Amos Asa Bethan Boaz Cale Clemence Cyrus Delphine Ebba Eli Enoch Esme Ezra Fennel Gideon Greta Hesper " +
  "Hollis Ida Ines Jonah Juno Kezia Lemuel Linnet Lot Mabel Magda Micah Mira Moss Nell Noor Obed Odile Orrin Perpetua " +
  "Petra Quill Rafe Rhoda Ruth Sable Selah Silas Tamar Tobit Una Ursel Vesper Wren Yael Zeb Zillah"
).split(" ");
