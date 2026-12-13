// Fleet groundings and engine inspections (2026-12-13): real events on their dates, with the aircraft types (and engine
// makes) they hit, how much of that fleet was out, and roughly what the manufacturer paid airlines back. After the real
// data ends the game adds random ones at about the real rate (engine/groundings.ts).
//
// Sources (Wikipedia unless noted): American Airlines Flight 191 and the DC-10's suspended type certificate (6 Jun –
// 13 Jul 1979); Concorde's withdrawn certificate after Air France 4590 (16 Aug 2000 – 7 Nov 2001); FAA MD-80 wiring
// inspections (8–12 Apr 2008, American cancelled ≈ 3,300 flights); 787 battery grounding (16 Jan – 26 Apr 2013, ANA and
// JAL were compensated); Trent 1000 durability problems on the 787 (2018–2020, Rolls-Royce paid airlines; at the worst
// ≈ 40 of ≈ 300 aircraft on the ground); 737 MAX groundings (from 10–13 Mar 2019; FAA return 18 Nov 2020, Brazil
// 25 Nov 2020, Canada 20 Jan 2021, EASA 27 Jan 2021, India 26 Aug 2021, China 13 Jan 2023; deliveries stopped until
// Dec 2020; Boeing paid airlines about US$ 2.7 bn); Swiss's A220 engine checks (15–17 Oct 2019); PW4000-powered 777s after
// United 328 (21 Feb 2021 – United's return in May 2022); 737 MAX 9 door-plug grounding after Alaska 1282 (6–26 Jan
// 2024; Boeing paid Alaska US$ 160 m); Pratt & Whitney GTF powder-metal inspections (announced Jul 2023, ≈ 600–700
// A320neo-family engines removed by 2026, about 20 % of the GTF fleet on the ground at the peak; Pratt pays airlines
// compensation, e.g. Wizz Air, IndiGo, Lufthansa; expected to last into 2026–27).

export interface RealGrounding {
  id: string;
  /** 'grounding' = an authority order for the whole fleet; 'inspection' = engines or parts taken off for checks. */
  kind: 'grounding' | 'inspection';
  types: string[];
  /** Only aircraft with this engine make (start of its name, e.g. "PW1100G", "Trent 1000", "PW4"). */
  engine?: string;
  start: string;
  end: string;
  /** Share of the matching aircraft on the ground (1 = all); steps from a date on. */
  share: number;
  steps?: [string, number][];
  /** Airlines of these countries only (hub country). */
  countries?: string[];
  /** Earlier or later return in some countries (their authority's own date). */
  endIn?: Record<string, string>;
  /** Share of the lost money the manufacturer pays back (after the grounding, or every quarter while it lasts). */
  compensation: number;
  /** New aircraft of the types aren't delivered while it lasts. */
  holdsDeliveries?: boolean;
  /** Who pays: the aircraft or the engine maker. */
  maker: string;
}

export const MAX_TYPES = ['B37M', 'B38M', 'B39M', 'B3XM'];
export const B787_TYPES = ['B788', 'B789', 'B78X'];
export const NEO_TYPES = ['A19N', 'A20N', 'A21N', 'A21N-XLR'];

export const REAL_GROUNDINGS: RealGrounding[] = [
  { id: 'dc10_1979', kind: 'grounding', types: ['DC10', 'DC10-F'], start: '1979-06-06', end: '1979-07-13', share: 1, compensation: 0, maker: 'McDonnell Douglas' },
  { id: 'concorde_2000', kind: 'grounding', types: ['CONC'], start: '2000-08-16', end: '2001-11-07', share: 1, compensation: 0, maker: 'Airbus' },
  { id: 'md80_2008', kind: 'inspection', types: ['MD82', 'MD87'], start: '2008-04-08', end: '2008-04-13', share: 0.5, countries: ['US'], compensation: 0, maker: 'Boeing' },
  { id: 'b787_2013', kind: 'grounding', types: B787_TYPES, start: '2013-01-16', end: '2013-04-27', share: 1, compensation: 0.3, holdsDeliveries: true, maker: 'Boeing' },
  {
    id: 'trent1000_2018', kind: 'inspection', types: B787_TYPES, engine: 'Trent 1000', start: '2018-04-17', end: '2020-07-01', share: 0.15,
    steps: [['2018-04-17', 0.15], ['2019-01-01', 0.12], ['2020-01-01', 0.06]], compensation: 0.4, maker: 'Rolls-Royce',
  },
  {
    id: 'max_2019', kind: 'grounding', types: MAX_TYPES, start: '2019-03-12', end: '2021-01-27', share: 1, compensation: 0.5, holdsDeliveries: true, maker: 'Boeing',
    endIn: { US: '2020-11-18', BR: '2020-11-25', MX: '2021-01-04', CA: '2021-01-20', IN: '2021-08-26', CN: '2023-01-13' },
  },
  { id: 'a220_2019', kind: 'inspection', types: ['BCS1', 'BCS3'], engine: 'PW1500G', start: '2019-10-15', end: '2019-10-18', share: 1, countries: ['CH'], compensation: 0, maker: 'Pratt & Whitney' },
  { id: 'pw4000_2021', kind: 'grounding', types: ['B772', 'B773'], engine: 'PW4', start: '2021-02-21', end: '2022-05-31', share: 1, compensation: 0.3, maker: 'Pratt & Whitney' },
  { id: 'max9_2024', kind: 'grounding', types: ['B39M'], start: '2024-01-06', end: '2024-01-27', share: 1, compensation: 0.5, maker: 'Boeing' },
  {
    id: 'gtf_2023', kind: 'inspection', types: NEO_TYPES, engine: 'PW1100G', start: '2023-07-25', end: '2027-07-01', share: 0.15,
    steps: [['2023-07-25', 0.04], ['2023-10-01', 0.12], ['2024-03-01', 0.2], ['2025-01-01', 0.18], ['2025-09-01', 0.14], ['2026-06-01', 0.1], ['2027-01-01', 0.05]],
    compensation: 0.45, maker: 'Pratt & Whitney',
  },
  {
    id: 'gtf220_2023', kind: 'inspection', types: ['BCS1', 'BCS3'], engine: 'PW1500G', start: '2023-10-01', end: '2027-07-01', share: 0.08,
    steps: [['2023-10-01', 0.05], ['2024-03-01', 0.1], ['2025-09-01', 0.07], ['2026-06-01', 0.05]], compensation: 0.45, maker: 'Pratt & Whitney',
  },
];

/** Engine makes' share of a type's fleet where there is a choice (rough world fleets); others split evenly. */
export const ENGINE_SHARE: Record<string, Record<string, number>> = {
  'LEAP-1A': { A19N: 0.6, A20N: 0.6, A21N: 0.6, 'A21N-XLR': 0.6 },
  PW1100G: { A19N: 0.4, A20N: 0.4, A21N: 0.4, 'A21N-XLR': 0.4 },
  'GEnx-1B': { B788: 0.65, B789: 0.65, B78X: 0.65 },
  'Trent 1000': { B788: 0.35, B789: 0.35, B78X: 0.35 },
};

/** Engines real airlines chose (ICAO code → engine name start per type, or for all their types). */
export const AIRLINE_ENGINES: Record<string, string> = {
  WZZ: 'PW1100G', WMT: 'PW1100G', WUK: 'PW1100G', WAZ: 'PW1100G', IGO: 'PW1100G', DLH: 'PW1100G', JBU: 'PW1100G', NKS: 'PW1100G',
  HAL: 'PW1100G', VOI: 'PW1100G', AIC: 'LEAP-1A', EZY: 'LEAP-1A', EJU: 'LEAP-1A', AAL: 'LEAP-1A', BAW: 'Trent 1000', VIR: 'Trent 1000',
  ANA: 'Trent 1000', NOZ: 'Trent 1000', SIA: 'Trent 1000', THY: 'GEnx-1B', UAL: 'PW4', JAL: 'PW4', KAL: 'PW4', AAR: 'PW4',
};

/** Random groundings after the real data: events a year, share of full groundings, their lengths and shares. */
export const RANDOM_GROUNDINGS = {
  perYear: 0.4,
  groundingShare: 0.25,
  groundingDays: [20, 540] as const,
  inspectionDays: [90, 720] as const,
  inspectionShare: [0.05, 0.22] as const,
  compensation: { grounding: 0.5, inspection: 0.35 },
};

/** Families the random ones pick from (weights ≈ how common they are). */
export const RANDOM_FAMILIES: { types: string[]; weight: number; maker: string }[] = [
  { types: NEO_TYPES, weight: 5, maker: 'Airbus' },
  { types: MAX_TYPES, weight: 5, maker: 'Boeing' },
  { types: B787_TYPES, weight: 3, maker: 'Boeing' },
  { types: ['A359', 'A35K'], weight: 2, maker: 'Airbus' },
  { types: ['BCS1', 'BCS3'], weight: 1.5, maker: 'Airbus' },
  { types: ['E290', 'E295'], weight: 1, maker: 'Embraer' },
  { types: ['A338', 'A339'], weight: 1, maker: 'Airbus' },
  { types: ['AT76', 'AT46'], weight: 1, maker: 'ATR' },
  { types: ['B779'], weight: 0.7, maker: 'Boeing' },
];

/** Engine makers by the start of an engine's name. */
export const ENGINE_MAKERS: [string, string][] = [
  ['PW', 'Pratt & Whitney'], ['P&W', 'Pratt & Whitney'], ['LEAP', 'CFM International'], ['CFM', 'CFM International'], ['GE', 'GE Aerospace'],
  ['CF', 'GE Aerospace'], ['Trent', 'Rolls-Royce'], ['RB211', 'Rolls-Royce'], ['V2500', 'IAE'], ['IAE', 'IAE'],
];

/** What the manufacturer pays per aircraft-day on the ground, as a multiple of the type's daily market rent (rent plus
 * part of the lost flying). */
export const COMPENSATION_RENT_DAYS = 2.5;
/** Rivals cover part of their grounded aircraft with wet leases, spares and older aircraft kept longer. */
export const RIVAL_COVER = 0.3;
/** Days an aircraft stays out in a rolling engine inspection before another one's turn (an engine shop visit). */
export const INSPECTION_BLOCK_DAYS = 75;
