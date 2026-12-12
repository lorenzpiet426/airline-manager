// The glossary (2026-12-12): airline terms explained in plain words, then how real airlines use them.
// Texts live in i18n under `help.terms.<id>` ({ name, short, real }); this file only lists the terms and groups.

export type TermGroup = 'money' | 'network' | 'fleet' | 'people' | 'sales' | 'company' | 'rules';

export const TERM_GROUPS: TermGroup[] = ['money', 'network', 'fleet', 'people', 'sales', 'company', 'rules'];

export const TERMS: Record<string, TermGroup> = {
  // Money: how an airline's week is measured.
  result: 'money',
  margin: 'money',
  ask: 'money',
  rpk: 'money',
  loadFactor: 'money',
  rask: 'money',
  cask: 'money',
  caskExFuel: 'money',
  yield: 'money',
  breakEven: 'money',
  utilisation: 'money',
  blockHours: 'money',
  ancillary: 'money',
  // Network and operations.
  hub: 'network',
  transfer: 'network',
  mct: 'network',
  wave: 'network',
  frequency: 'network',
  turnaround: 'network',
  nightStop: 'network',
  rotation: 'network',
  iataSeason: 'network',
  onTime: 'network',
  lowVisibility: 'network',
  deicing: 'network',
  fdp: 'people',
  discretion: 'people',
  standby: 'people',
  slipCrew: 'people',
  remoteStand: 'network',
  base: 'network',
  // Fleet and maintenance.
  lease: 'fleet',
  acmi: 'fleet',
  saleLeaseback: 'fleet',
  backlog: 'fleet',
  aCheck: 'fleet',
  heavyCheck: 'fleet',
  aog: 'fleet',
  mro: 'fleet',
  reserves: 'fleet',
  spare: 'fleet',
  etops: 'fleet',
  p2f: 'fleet',
  // People.
  typeRating: 'people',
  captain: 'people',
  agencyCrew: 'people',
  union: 'people',
  delegation: 'people',
  // Selling.
  fareBuckets: 'sales',
  bookingCurve: 'sales',
  dripPricing: 'sales',
  ffp: 'sales',
  codeshare: 'sales',
  alliance: 'sales',
  charter: 'sales',
  belly: 'sales',
  gsa: 'sales',
  hardBlock: 'sales',
  // The company.
  pnl: 'company',
  balanceSheet: 'company',
  equity: 'company',
  depreciation: 'company',
  rating: 'company',
  hedging: 'company',
  collateral: 'company',
  ipo: 'company',
  boardConfidence: 'company',
  // Rules.
  slot: 'rules',
  slotRule: 'rules',
  curfew: 'rules',
  eu261: 'rules',
  trafficRights: 'rules',
  ets: 'rules',
  saf: 'rules',
};

export const isTerm = (id: string): boolean => id in TERMS;
