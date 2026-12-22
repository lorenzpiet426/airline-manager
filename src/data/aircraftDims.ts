// Real outside dimensions of aircraft types, for the side views (2026-12-21).
// Lengths, heights, spans and wheel bases are the manufacturers' published figures (Airbus, Boeing, Embraer, ATR,
// De Havilland Canada and Bombardier "Airport Planning" / "Aircraft Characteristics" documents, rounded). Positions
// that those documents show only as drawings (where the wing root, the engines, the doors sit) are read off their
// side-view drawings and are good to about half a metre. All values in metres, measured from the nose (x) and from
// the ground (y). Types without their own row are derived from a relative (A319 from the A320 …) or, for older types,
// from a template of their layout with a length estimated from the old drawing's proportions.

import type { AircraftType } from './aircraft';

export type NoseStyle = 'airbus' | 'boeing' | 'b737' | 'b757' | 'b787' | 'a350' | 'b747' | 'a380' | 'regional' | 'a220' | 'crj' | 'prop' | 'dash8' | 'concorde';
export type WingTip = 'none' | 'fence' | 'sharklet' | 'blended' | 'scimitar' | 'winglet' | 'raked' | 'a350';

export interface EngineSpot {
  /** Front of the nacelle (or the propeller plane). */
  x: number;
  /** Wing engines: bottom of the nacelle above the ground. Rear and propeller engines: centre line. */
  y: number;
  /** How far out along the wing (share of the half span); for the pylon. */
  st: number;
}

export interface Dims {
  /** Overall length, overall height (fin tip), fuselage height and the belly's height above the ground. */
  L: number;
  H: number;
  D: number;
  c: number;
  span: number;
  /** Leading-edge sweep and dihedral of the wing (degrees). */
  sweep: number;
  dih: number;
  wing: 'low' | 'high';
  /** Wing root leading edge, root chord, tip chord as a share of the root. */
  wingX: number;
  chord: number;
  taper: number;
  tip: WingTip;
  engines: 'wing' | 'rear' | 'prop' | 'noseProp';
  /** Nacelle diameter and length. */
  E: number;
  engLen: number;
  /** Engines on the near wing, inboard first (one for twins, two for four-engine types). */
  eng: EngineSpot[];
  /** Propeller diameter (propeller aircraft). */
  prop?: number;
  /** Serrated exhaust (787, 747-8). */
  chevron?: boolean;
  /** Third engine at the fin (DC-10, MD-11, TriStar). */
  tailEngine?: boolean;
  noseGear: number;
  /** Main gear (on the wing) and, for the 747 and A380, the body gear. */
  mainGear: number;
  bodyGear?: number;
  /** Wheel diameter and how many wheels of a bogie are seen one behind the other. */
  wheel: number;
  bogie: 1 | 2 | 3;
  /** Main gear in fuselage pods (ATR) or in the engine nacelles (Dash 8). */
  gearIn?: 'sponson' | 'nacelle';
  /** Passenger doors per side, overwing exits per side. */
  doors: number;
  overwing: number;
  nose: NoseStyle;
  tTail?: boolean;
  /** Dorsal fin fillet (737). */
  dorsal?: boolean;
  /** No horizontal tail (Concorde). */
  delta?: boolean;
  /** Upper deck: the 747's hump (extra height, where it ends) or the A380's full double deck. */
  hump?: { h: number; end: number };
  doubleDeck?: boolean;
  /** Cabin windows: pitch, width, height. */
  win: { pitch: number; w: number; h: number };
  /** Fin root chord and leading-edge sweep (defaults by layout). */
  fin?: { chord: number; sweep: number };
}

const AIRBUS_WIN = { pitch: 0.53, w: 0.23, h: 0.33 };
const BOEING_WIN = { pitch: 0.51, w: 0.24, h: 0.33 };
const B787_WIN = { pitch: 0.61, w: 0.28, h: 0.47 };
const REGIONAL_WIN = { pitch: 0.56, w: 0.23, h: 0.32 };
const PROP_WIN = { pitch: 0.76, w: 0.26, h: 0.34 };

const A320: Dims = {
  L: 37.57, H: 11.76, D: 4.14, c: 1.25, span: 34.1, sweep: 27, dih: 5.1, wing: 'low', wingX: 13.2, chord: 6.6, taper: 0.24,
  tip: 'fence', engines: 'wing', E: 2.1, engLen: 4.4, eng: [{ x: 12.5, y: 0.58, st: 0.33 }],
  noseGear: 5.07, mainGear: 17.71, wheel: 1.14, bogie: 1, doors: 2, overwing: 2, nose: 'airbus', win: AIRBUS_WIN,
};
const A20N: Dims = { ...A320, span: 35.8, tip: 'sharklet', E: 2.45, engLen: 4.9, eng: [{ x: 11.9, y: 0.53, st: 0.33 }] };
const A321: Dims = {
  ...A320, L: 44.51, wingX: 17.47, eng: [{ x: 16.77, y: 0.58, st: 0.33 }], mainGear: 21.97, doors: 4, overwing: 0,
};
const A21N: Dims = { ...A321, span: 35.8, tip: 'sharklet', E: 2.45, engLen: 4.9, eng: [{ x: 16.17, y: 0.53, st: 0.33 }] };

const B738: Dims = {
  L: 39.47, H: 12.55, D: 4.01, c: 1.05, span: 35.8, sweep: 27, dih: 6, wing: 'low', wingX: 15.3, chord: 7.3, taper: 0.2,
  tip: 'blended', engines: 'wing', E: 2.05, engLen: 4.2, eng: [{ x: 13.8, y: 0.46, st: 0.32 }],
  noseGear: 3.9, mainGear: 19.5, wheel: 1.12, bogie: 1, doors: 2, overwing: 2, nose: 'b737', dorsal: true, win: BOEING_WIN,
};
const B38M: Dims = { ...B738, H: 12.3, span: 35.92, tip: 'scimitar', E: 2.2, engLen: 4.6, eng: [{ x: 13.4, y: 0.43, st: 0.32 }] };
const B39M: Dims = { ...B38M, L: 42.16, wingX: 16.7, eng: [{ x: 14.8, y: 0.43, st: 0.32 }], mainGear: 20.95 };

const B788: Dims = {
  L: 56.72, H: 16.92, D: 5.97, c: 1.75, span: 60.12, sweep: 34, dih: 6, wing: 'low', wingX: 21.3, chord: 12, taper: 0.2,
  tip: 'raked', engines: 'wing', E: 3.25, engLen: 5.7, eng: [{ x: 18.3, y: 0.85, st: 0.3 }], chevron: true,
  noseGear: 5.4, mainGear: 28.2, wheel: 1.32, bogie: 2, doors: 4, overwing: 0, nose: 'b787', win: B787_WIN,
};
const B789: Dims = { ...B788, L: 62.81, H: 17.02, wingX: 24.35, eng: [{ x: 21.35, y: 0.85, st: 0.3 }], mainGear: 31.26 };
const B78X: Dims = { ...B789, L: 68.28, wingX: 27.4, eng: [{ x: 24.4, y: 0.85, st: 0.3 }], mainGear: 35.7 };

const A359: Dims = {
  L: 66.8, H: 17.05, D: 6.09, c: 1.85, span: 64.75, sweep: 33, dih: 5.5, wing: 'low', wingX: 25.5, chord: 13.5, taper: 0.2,
  tip: 'a350', engines: 'wing', E: 3.4, engLen: 6, eng: [{ x: 22.6, y: 0.9, st: 0.3 }],
  noseGear: 6.3, mainGear: 34.97, wheel: 1.37, bogie: 2, doors: 4, overwing: 0, nose: 'a350', win: { pitch: 0.53, w: 0.25, h: 0.42 },
};
const A35K: Dims = { ...A359, L: 73.79, H: 17.08, wingX: 29.5, eng: [{ x: 26.6, y: 0.9, st: 0.3 }], mainGear: 38.8, bogie: 3 };

const B77W: Dims = {
  L: 73.86, H: 18.5, D: 6.2, c: 2.0, span: 64.8, sweep: 34, dih: 6, wing: 'low', wingX: 29.5, chord: 13.5, taper: 0.2,
  tip: 'raked', engines: 'wing', E: 3.95, engLen: 7, eng: [{ x: 26, y: 0.95, st: 0.3 }],
  noseGear: 6.3, mainGear: 37.5, wheel: 1.32, bogie: 3, doors: 5, overwing: 0, nose: 'boeing', win: { pitch: 0.53, w: 0.25, h: 0.38 },
};
const B779: Dims = {
  ...B77W, L: 76.72, H: 19.68, c: 2.15, span: 71.8, E: 4.1, engLen: 7.3, wingX: 31, eng: [{ x: 27.3, y: 0.98, st: 0.3 }],
  mainGear: 38.9, win: { pitch: 0.53, w: 0.27, h: 0.42 },
};

const B744: Dims = {
  L: 70.66, H: 19.41, D: 6.6, c: 2.0, span: 64.4, sweep: 40, dih: 7, wing: 'low', wingX: 23.5, chord: 16.5, taper: 0.25,
  tip: 'winglet', engines: 'wing', E: 2.95, engLen: 5.5, eng: [{ x: 27.5, y: 1.35, st: 0.38 }, { x: 35.5, y: 2.4, st: 0.66 }],
  noseGear: 5.5, mainGear: 29.7, bodyGear: 32.6, wheel: 1.24, bogie: 2, doors: 5, overwing: 0, nose: 'b747',
  hump: { h: 1.55, end: 25.5 }, win: BOEING_WIN, fin: { chord: 10.5, sweep: 46 },
};
const B748: Dims = {
  ...B744, L: 76.25, H: 19.35, span: 68.4, tip: 'raked', E: 3.25, engLen: 5.8, wingX: 27.6, chevron: true,
  eng: [{ x: 31.4, y: 1.3, st: 0.38 }, { x: 39.4, y: 2.35, st: 0.66 }], mainGear: 33.8, bodyGear: 36.7, hump: { h: 1.55, end: 29.6 },
};

const A388: Dims = {
  L: 72.72, H: 24.09, D: 8.41, c: 1.95, span: 79.75, sweep: 35, dih: 5.6, wing: 'low', wingX: 27.5, chord: 17.7, taper: 0.23,
  tip: 'fence', engines: 'wing', E: 3.4, engLen: 6, eng: [{ x: 27.5, y: 1.8, st: 0.3 }, { x: 36.5, y: 2.9, st: 0.6 }],
  noseGear: 5.5, mainGear: 35.5, bodyGear: 38.5, wheel: 1.4, bogie: 2, doors: 5, overwing: 0, nose: 'a380', doubleDeck: true,
  win: AIRBUS_WIN, fin: { chord: 13, sweep: 40 },
};

const A333: Dims = {
  L: 63.67, H: 16.79, D: 5.64, c: 1.8, span: 60.3, sweep: 32, dih: 5.5, wing: 'low', wingX: 25.4, chord: 10.6, taper: 0.25,
  tip: 'winglet', engines: 'wing', E: 3.0, engLen: 5.8, eng: [{ x: 22.6, y: 0.85, st: 0.3 }],
  noseGear: 6.1, mainGear: 31.7, wheel: 1.27, bogie: 2, doors: 4, overwing: 0, nose: 'airbus', win: AIRBUS_WIN,
};
const A339: Dims = { ...A333, span: 64, tip: 'sharklet', E: 3.5, engLen: 6.2, eng: [{ x: 22.1, y: 0.75, st: 0.3 }] };
const A343: Dims = {
  ...A333, H: 16.85, E: 2.4, engLen: 4.8, eng: [{ x: 23.4, y: 1.0, st: 0.3 }, { x: 28.2, y: 1.9, st: 0.6 }],
  bodyGear: 33.5,
};

const B763: Dims = {
  L: 54.94, H: 15.85, D: 5.41, c: 1.6, span: 47.57, sweep: 33, dih: 6, wing: 'low', wingX: 21, chord: 10, taper: 0.22,
  tip: 'none', engines: 'wing', E: 2.9, engLen: 5, eng: [{ x: 18.6, y: 0.75, st: 0.3 }],
  noseGear: 4.0, mainGear: 26.8, wheel: 1.24, bogie: 2, doors: 3, overwing: 2, nose: 'boeing', win: BOEING_WIN,
};
const B752: Dims = {
  L: 47.32, H: 13.56, D: 4.11, c: 1.25, span: 38.05, sweep: 27, dih: 6, wing: 'low', wingX: 19, chord: 8, taper: 0.22,
  tip: 'none', engines: 'wing', E: 2.4, engLen: 5, eng: [{ x: 16.6, y: 0.6, st: 0.32 }],
  noseGear: 4.0, mainGear: 22.3, wheel: 1.14, bogie: 2, doors: 3, overwing: 2, nose: 'b757', win: BOEING_WIN,
};

const E190: Dims = {
  L: 36.24, H: 10.57, D: 3.35, c: 1.0, span: 28.72, sweep: 25, dih: 5, wing: 'low', wingX: 15, chord: 5.6, taper: 0.25,
  tip: 'winglet', engines: 'wing', E: 1.7, engLen: 3.8, eng: [{ x: 13.7, y: 0.55, st: 0.33 }],
  noseGear: 3.6, mainGear: 18.5, wheel: 1.0, bogie: 1, doors: 2, overwing: 2, nose: 'regional', win: REGIONAL_WIN,
};
const E195: Dims = { ...E190, L: 38.65, wingX: 16.3, eng: [{ x: 15, y: 0.55, st: 0.33 }], mainGear: 19.8 };
const E175: Dims = {
  ...E190, L: 31.68, H: 9.86, span: 26, wingX: 13.1, chord: 5, E: 1.45, engLen: 3.3, eng: [{ x: 11.9, y: 0.6, st: 0.33 }],
  noseGear: 3.5, mainGear: 16.3,
};
const E290: Dims = {
  ...E190, L: 36.25, H: 10.95, span: 33.72, tip: 'raked', E: 2.0, engLen: 4.0, eng: [{ x: 13.3, y: 0.45, st: 0.33 }],
  mainGear: 18.6,
};
const E295: Dims = { ...E290, L: 41.5, H: 10.9, span: 35.12, wingX: 17.6, eng: [{ x: 15.9, y: 0.45, st: 0.33 }], mainGear: 21.2 };

const BCS1: Dims = {
  L: 35.0, H: 11.5, D: 3.7, c: 1.1, span: 35.1, sweep: 25, dih: 5, wing: 'low', wingX: 14.7, chord: 6.2, taper: 0.25,
  tip: 'raked', engines: 'wing', E: 2.1, engLen: 4.4, eng: [{ x: 13.3, y: 0.5, st: 0.33 }],
  noseGear: 3.5, mainGear: 18.2, wheel: 1.1, bogie: 1, doors: 2, overwing: 0, nose: 'a220', win: { pitch: 0.56, w: 0.28, h: 0.4 },
};
const BCS3: Dims = { ...BCS1, L: 38.71, wingX: 16.7, eng: [{ x: 15.3, y: 0.5, st: 0.33 }], mainGear: 20.2, overwing: 2 };

const CRJ9: Dims = {
  L: 36.2, H: 7.51, D: 2.69, c: 0.9, span: 24.85, sweep: 26, dih: 3, wing: 'low', wingX: 15, chord: 4.3, taper: 0.3,
  tip: 'winglet', engines: 'rear', E: 1.45, engLen: 3.4, eng: [{ x: 27.3, y: 3.3, st: 0 }],
  noseGear: 2.6, mainGear: 19.2, wheel: 0.9, bogie: 1, doors: 2, overwing: 2, nose: 'crj', tTail: true,
  win: { pitch: 0.51, w: 0.23, h: 0.31 }, fin: { chord: 3.8, sweep: 42 },
};

const AT76: Dims = {
  L: 27.17, H: 7.65, D: 2.75, c: 0.95, span: 27.05, sweep: 3, dih: 1, wing: 'high', wingX: 11.5, chord: 2.57, taper: 0.55,
  tip: 'none', engines: 'prop', E: 1.0, engLen: 5.2, eng: [{ x: 9.3, y: 3.6, st: 0.3 }], prop: 3.93,
  noseGear: 2.0, mainGear: 12.9, wheel: 0.8, bogie: 1, gearIn: 'sponson', doors: 2, overwing: 0, nose: 'prop', tTail: true,
  win: PROP_WIN, fin: { chord: 3.7, sweep: 34 },
};
const AT46: Dims = { ...AT76, L: 22.67, H: 7.59, span: 24.57, wingX: 9.6, eng: [{ x: 7.4, y: 3.6, st: 0.33 }], noseGear: 1.9, mainGear: 10.9 };
const DH8D: Dims = {
  L: 32.81, H: 8.34, D: 2.69, c: 1.1, span: 28.4, sweep: 2, dih: 0, wing: 'high', wingX: 12.6, chord: 2.9, taper: 0.55,
  tip: 'none', engines: 'prop', E: 1.15, engLen: 7.4, eng: [{ x: 10.6, y: 3.6, st: 0.3 }], prop: 4.11,
  noseGear: 2.0, mainGear: 14.4, wheel: 0.85, bogie: 1, gearIn: 'nacelle', doors: 2, overwing: 0, nose: 'dash8', tTail: true,
  win: PROP_WIN, fin: { chord: 4.2, sweep: 32 },
};

const CONC: Dims = {
  L: 61.66, H: 12.2, D: 3.32, c: 3.0, span: 25.6, sweep: 70, dih: 0, wing: 'low', wingX: 20, chord: 36, taper: 0.05,
  tip: 'none', engines: 'wing', E: 1.6, engLen: 11, eng: [{ x: 40, y: 1.35, st: 0.25 }],
  noseGear: 13.5, mainGear: 36.5, wheel: 1.2, bogie: 2, doors: 2, overwing: 0, nose: 'concorde', delta: true,
  win: { pitch: 0.53, w: 0.15, h: 0.22 }, fin: { chord: 10.5, sweep: 55 },
};

/** Types with their own measurements. */
export const DIMS: Record<string, Dims> = {
  A320, A20N, A321, A21N, 'A21N-XLR': A21N, B738, B38M, B39M, B788, B789, B78X, A359, A35K, B77W, B779, B744, B748, A388,
  A333, A339, A343, B763, B752, E190, E195, E175, E290, E295, BCS1, BCS3, CRJ9, AT76, AT46, DH8D, CONC,
};

/** Close relatives: a measured type plus the relative's own length and height (positions follow the length). */
const RELATIVES: Record<string, { of: string; L: number; H?: number; over?: Partial<Dims> }> = {
  A318: { of: 'A320', L: 31.44, H: 12.56 },
  A319: { of: 'A320', L: 33.84 },
  A19N: { of: 'A20N', L: 33.84 },
  C919: { of: 'A20N', L: 38.9, H: 11.95 },
  MC21: { of: 'A21N', L: 42.2, H: 11.5 },
  B736: { of: 'B738', L: 31.2 },
  B737: { of: 'B738', L: 33.63 },
  B739: { of: 'B738', L: 42.11 },
  B37M: { of: 'B38M', L: 35.56, H: 12.3 },
  B3XM: { of: 'B39M', L: 43.8 },
  B733: { of: 'B738', L: 33.4, H: 11.13, over: { span: 28.88, tip: 'none', E: 1.9, engLen: 3.9 } },
  B734: { of: 'B738', L: 36.4, H: 11.13, over: { span: 28.88, tip: 'none', E: 1.9, engLen: 3.9 } },
  B735: { of: 'B738', L: 31.0, H: 11.13, over: { span: 28.88, tip: 'none', E: 1.9, engLen: 3.9 } },
  B753: { of: 'B752', L: 54.43 },
  B762: { of: 'B763', L: 48.51 },
  B764: { of: 'B763', L: 61.37, H: 16.87, over: { span: 51.92, tip: 'raked', doors: 4, overwing: 0 } },
  B772: { of: 'B77W', L: 63.73, over: { doors: 4, bogie: 3 } },
  B77L: { of: 'B77W', L: 63.73, over: { doors: 4 } },
  B773: { of: 'B77W', L: 73.86, over: { span: 60.93, tip: 'none' } },
  B778: { of: 'B779', L: 70.86 },
  A332: { of: 'A333', L: 58.82, H: 17.39 },
  A338: { of: 'A339', L: 58.82, H: 17.39 },
  A342: { of: 'A343', L: 59.39 },
  A345: { of: 'A343', L: 67.93, H: 17.53, over: { span: 63.45, E: 2.9, engLen: 5.6 } },
  A346: { of: 'A343', L: 75.36, H: 17.22, over: { span: 63.45, E: 2.9, engLen: 5.6 } },
  A35F: { of: 'A359', L: 70.8 },
  B741: { of: 'B744', L: 70.66, H: 19.33, over: { span: 59.64, tip: 'none', hump: { h: 1.55, end: 17.5 } } },
  B742: { of: 'B744', L: 70.66, H: 19.33, over: { span: 59.64, tip: 'none', hump: { h: 1.55, end: 17.5 } } },
  B743: { of: 'B744', L: 70.66, H: 19.33, over: { span: 59.64, tip: 'none' } },
  B74S: { of: 'B744', L: 56.31, H: 20.06, over: { span: 59.64, tip: 'none', hump: { h: 1.55, end: 17.5 } } },
  E170: { of: 'E175', L: 29.9, H: 9.67 },
  CRJ7: { of: 'CRJ9', L: 32.3, H: 7.57 },
  CRJX: { of: 'CRJ9', L: 39.1, H: 7.5 },
  CRJ2: { of: 'CRJ9', L: 26.77, H: 6.22, over: { span: 21.21, tip: 'winglet', overwing: 1 } },
  CRJ1: { of: 'CRJ9', L: 26.77, H: 6.22, over: { span: 21.21, overwing: 1 } },
  AT45: { of: 'AT46', L: 22.67 },
  AT43: { of: 'AT46', L: 22.67 },
  AT75: { of: 'AT76', L: 27.17 },
  AT72: { of: 'AT76', L: 27.17 },
  DH8C: { of: 'DH8D', L: 25.7, H: 7.49, over: { span: 27.43, engLen: 5.5, prop: 3.96 } },
  DH8A: { of: 'DH8D', L: 22.25, H: 7.49, over: { span: 25.91, engLen: 5.3, prop: 3.96 } },
  DH8B: { of: 'DH8D', L: 22.25, H: 7.49, over: { span: 25.91, engLen: 5.3, prop: 3.96 } },
  // Future types (2026-12-22): sized from the type they grow out of or replace (published targets where known).
  BCS5: { of: 'BCS3', L: 43 },
  E275: { of: 'E290', L: 32.4 },
  AT7E: { of: 'AT76', L: 27.2 },
  E3TP: { of: 'AT76', L: 29.5 },
  ES30: { of: 'AT46', L: 23.5 },
  C929: { of: 'A359', L: 63.8 },
  'ANSA-200': { of: 'A21N', L: 42 },
  'ANSA-240': { of: 'A21N', L: 47 },
  'BNSA-180': { of: 'B39M', L: 40 },
  'BNSA-220': { of: 'B39M', L: 45 },
  BNWB: { of: 'B789', L: 62 },
  ANWB: { of: 'A35K', L: 70 },
};

// ── Types without measurements: a template of their layout, sized by an estimated length ────────────────────────────

/** Layout facts kept from the old drawing (types still without measurements). */
const REAR = new Set([
  'CRJ1', 'CRJ2', 'CRJ7', 'CRJ9', 'CRJX', 'E145', 'E135', 'F100', 'F70', 'F28', 'AJ27', 'B712', 'MD82', 'MD87', 'MD90',
  'DC93', 'DC95', 'BA11', 'T134', 'S210', 'IL62', 'VC10', 'B721', 'B722', 'TRID', 'T154', 'YK40', 'YK42',
]);
const QUAD = new Set([
  'A342', 'A343', 'A345', 'A346', 'A388', 'B741', 'B742', 'B743', 'B744', 'B748', 'B74S', 'RJ1H', 'B462', 'B701', 'B703',
  'B720', 'DC85', 'DC86', 'COMT', 'IL86', 'IL96', 'CONC', 'IL62', 'VC10', 'DC4', 'DC6', 'DC7', 'CONI', 'VISC', 'BRIT', 'L188',
  'IL18', 'DHC7',
]);
const TAIL_ENGINE = new Set(['DC10', 'MD11', 'L101']);
const T_TAIL = new Set([
  ...[...REAR].filter((id) => id !== 'S210'), 'RJ1H', 'B462', 'E120', 'B190', 'BE20', 'D328', 'J328', 'DHC7',
]);
const LOW_WING_PROPS = new Set([
  'SF34', 'SB20', 'E120', 'JS41', 'JS32', 'B190', 'SW4', 'BE20', 'C402', 'DC3', 'DC4', 'DC6', 'DC7', 'CONI', 'CVLP', 'CVLT',
  'VISC', 'BRIT', 'L188', 'IL18', 'A748', 'E110',
]);
const NOSE_PROP = new Set(['C208', 'PC12']);
/** The old drawing's fuselage height (thinner = longer aircraft), used to estimate the length. */
const OLD_HEIGHT: Record<string, number> = {
  B752: 66, B753: 60, MD82: 66, CRJ9: 66, CRJX: 62, E195: 70, E145: 66, DC3: 90, B731: 96, DC93: 72, MD87: 80, F28: 86,
  YK40: 100, B701: 64, B703: 60, DC86: 50, DC85: 60, VC10: 62, IL62: 60, B721: 76, B722: 66, T154: 64, IL86: 70, COMT: 64,
  S210: 74, BA11: 80, CONI: 70, DC7: 66, B720: 70, MD90: 64, T134: 76, B732: 96,
};
/** Published lengths of older types (m), where known well. */
const LENGTHS: Record<string, number> = {
  B712: 37.8, MD82: 45.06, MD87: 39.75, MD90: 46.5, DC93: 36.37, DC95: 40.72, F100: 35.53, F70: 30.91, F28: 27.4,
  E145: 29.87, E135: 26.33, AJ27: 33.46, BA11: 32.61, B721: 40.59, B722: 46.69, T154: 47.9, T134: 37.1, TRID: 39.98,
  IL62: 53.12, VC10: 48.36, YK40: 20.36, YK42: 36.38, S210: 32.01, B732: 30.53, B731: 28.65, B701: 44.07, B703: 46.61,
  B720: 41.25, DC85: 45.9, DC86: 57.12, COMT: 33.99, IL86: 59.54, IL96: 55.35, DC10: 55.5, MD11: 61.6, L101: 54.17,
  A30B: 53.62, A306: 54.08, A310: 46.66, RJ1H: 30.99, B462: 28.6, SU95: 29.94, T204: 46.14, DC3: 19.66, DC4: 28.6,
  DC6: 32.18, DC7: 34.21, CONI: 35.4, VISC: 26.11, BRIT: 37.88, L188: 31.81, IL18: 35.9, F27: 23.56, F50: 25.25,
  A748: 20.42, CVLP: 24.84, CVLT: 24.84, E110: 15.1, E120: 20.0, DHC7: 24.58, SH36: 21.58, SF34: 19.73, SB20: 27.28,
  D328: 21.11, J328: 21.11, JS41: 19.25, JS32: 14.37, B190: 17.63, DHC6: 15.77, L410: 14.42, C208: 12.67, PC12: 14.4,
  BN2P: 10.86, BE20: 13.34, C402: 11.09, C408: 16.81, SW4: 18.09, AN24: 23.53, MA60: 24.71, D228: 16.56,
};

function scaled(base: Dims, L: number, H: number | undefined): Dims {
  const k = L / base.L;
  const x = (v: number) => v * k;
  const hk = H !== undefined ? H / base.H : 1;
  return {
    ...base,
    L,
    H: H ?? base.H,
    // Fin height follows the overall height; the fuselage stays its own size.
    wingX: x(base.wingX),
    chord: base.chord * Math.sqrt(k),
    eng: base.eng.map((e) => ({ ...e, x: base.engines === 'rear' ? L - (base.L - e.x) : e.x + (x(base.wingX) - base.wingX) })),
    noseGear: base.noseGear,
    mainGear: base.mainGear + (x(base.wingX) - base.wingX),
    bodyGear: base.bodyGear !== undefined ? base.bodyGear + (x(base.wingX) - base.wingX) : undefined,
    hump: base.hump ? { ...base.hump } : undefined,
    fin: base.fin ? { chord: base.fin.chord * Math.sqrt(hk), sweep: base.fin.sweep } : undefined,
  };
}

function template(type: AircraftType, id: string): Dims {
  const old = { turboprop: 80, regional: 76, narrowbody: 84, widebody: 76 }[type.category];
  const prop = type.category === 'turboprop';
  const highWing = (prop && !LOW_WING_PROPS.has(id) && id !== 'PC12') || id === 'RJ1H' || id === 'B462';
  let base: Dims;
  if (prop) base = { ...AT76, wing: highWing ? 'high' : 'low', tTail: T_TAIL.has(id), gearIn: highWing ? 'sponson' : 'nacelle' };
  else if (REAR.has(id)) base = { ...CRJ9, tTail: T_TAIL.has(id), tip: 'none' };
  else if (type.category === 'widebody') base = QUAD.has(id) ? { ...A343, tip: 'none' } : { ...A333, tip: 'none' };
  else if (type.category === 'regional') base = { ...E190, tip: 'none' };
  else base = { ...A320, tip: 'none' };
  if (/Boeing|McDonnell|Douglas|Lockheed/.test(type.manufacturer) && !prop) base.nose = 'boeing';
  if (!prop && !REAR.has(id) && QUAD.has(id) && type.category !== 'widebody') {
    // Four-engine narrow-bodies (707, DC-8, VC10 aside, BAe 146): a second engine further out.
    const e0 = base.eng[0]!;
    base.eng = [e0, { x: e0.x + 4, y: e0.y + 0.8, st: 0.62 }];
  }
  const L = LENGTHS[id] ?? base.L * (old / (OLD_HEIGHT[id] ?? old)) ** 1.3;
  const H = base.H * (L / base.L) ** 0.6;
  const d = scaled(base, L, H);
  const grow = (L / base.L) ** 0.45;
  d.D = base.D * grow;
  d.c = base.c * grow;
  d.E = base.E * grow;
  d.engLen = base.engLen * grow;
  d.span = base.span * (L / base.L);
  d.wheel = base.wheel * grow;
  if (base.engines === 'rear') d.eng = [{ x: L - (base.L - base.eng[0]!.x) * grow, y: d.c + d.D * 0.97, st: 0 }];
  if (NOSE_PROP.has(id)) d.engines = 'noseProp';
  if (prop && !highWing) {
    // Low-wing propliners: the nacelles sit on the wing, low on the fuselage, and hold the main gear.
    d.eng = d.eng.map((e) => ({ ...e, y: d.c + 0.42 * d.D }));
  }
  if (!prop && highWing) {
    // BAe 146 / Avro RJ: four engines hanging under a high wing, T-tail.
    const top = d.c + d.D;
    d.wing = 'high';
    d.tTail = true;
    d.eng = [
      { x: d.wingX - 1.4, y: top - d.E - 0.2, st: 0.3 },
      { x: d.wingX - 0.6, y: top - d.E + 0.1, st: 0.6 },
    ];
  }
  if (TAIL_ENGINE.has(id)) d.tailEngine = true;
  if (QUAD.has(id) && prop) {
    const e0 = d.eng[0]!;
    d.eng = [e0, { x: e0.x + 0.4, y: e0.y + 0.1, st: 0.62 }];
  }
  if (/^B74/.test(id)) d.hump = { h: 1.55, end: 17.5 };
  d.doors = type.category === 'widebody' ? 4 : prop || type.category === 'regional' ? 2 : 2;
  return d;
}

const cache = new Map<string, Dims>();

/** The side view's measurements for a type (freighters as their passenger type, without windows). */
export function dimsOf(type: AircraftType): Dims {
  const hit = cache.get(type.id);
  if (hit) return hit;
  const id = type.id === 'A21N-XLR' ? type.id : type.id.replace(/-(F|BCF)$/, '');
  let d: Dims;
  const own = DIMS[id];
  const r = RELATIVES[id];
  const base = r ? DIMS[r.of] : undefined;
  if (own) d = own;
  else if (r && base) {
    d = { ...scaled(base, r.L, r.H), ...r.over };
    if (r.over?.span === undefined) d.span = base.span * Math.min(1, (r.L / base.L) ** 0.15);
  } else d = template(type, id);
  cache.set(type.id, d);
  return d;
}

/** Longest and tallest types (for drawing them all to one scale). */
export const MAX_LENGTH_M = 77;
export const MAX_HEIGHT_M = 24.1;
