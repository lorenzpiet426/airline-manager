// Aircraft programmes (2026-12-22): types that haven't entered service yet. Dates are what manufacturers said publicly by
// the end of 2026 (launch, first flight, certification, entry into service) or, for types not launched yet, when they are
// widely expected (trade press, manufacturers' own outlooks). Each game draws its own delays and, for some, a cancellation
// (`src/engine/programmes.ts`): new aircraft almost always arrive late (787 ≈ 3 years, A380 ≈ 2, 777-9 ≈ 6, MC-21 ≈ 6,
// C919 ≈ 6, A350-1000 on time). Types not yet named by their makers carry working names. Sources: docs/DATA_SOURCES.md.

export interface Programme {
  id: string;
  maker: string;
  /** Aircraft types the programme brings (ids in the aircraft database). */
  types: string[];
  /** 'launched' = taking firm orders by the end of 2026; 'planned' = announced or studied, launch expected later. */
  status: 'launched' | 'planned';
  /** Planned dates ('YYYY-MM') as known at the end of 2026; real ones for stages already reached. */
  launch: string;
  firstFlight: string;
  certified: string;
  eis: string;
  /** Typical delay of entry into service (years) and its spread (log-normal); `onTime` = chance of no delay at all. */
  delay: { median: number; spread: number; onTime: number };
  /** Chance the programme is cancelled (planned ones: shelved before launch). */
  cancel: number;
  /** Planned programmes only: the launch may slip by up to this many years (everything after it moves too). */
  launchSlip?: number;
  /** A working name the maker hasn't confirmed. */
  workingName?: boolean;
}

export const PROGRAMMES: readonly Programme[] = [
  // ── Already flying in tests, entering service soon ────────────────────────────────────────────────────────────────
  {
    id: 'b777x', maker: 'Boeing', types: ['B779'], status: 'launched',
    launch: '2013-11', firstFlight: '2020-01', certified: '2027-03', eis: '2027-07',
    delay: { median: 0.4, spread: 0.6, onTime: 0.3 }, cancel: 0,
  },
  {
    id: 'b777-8f', maker: 'Boeing', types: ['B778-F'], status: 'launched',
    launch: '2022-01', firstFlight: '2027-06', certified: '2028-06', eis: '2028-07',
    delay: { median: 0.6, spread: 0.6, onTime: 0.2 }, cancel: 0,
  },
  {
    id: 'b737-7-10', maker: 'Boeing', types: ['B37M', 'B3XM'], status: 'launched',
    launch: '2011-08', firstFlight: '2018-03', certified: '2027-01', eis: '2027-04',
    delay: { median: 0.3, spread: 0.6, onTime: 0.35 }, cancel: 0,
  },
  {
    id: 'a350f', maker: 'Airbus', types: ['A35F'], status: 'launched',
    launch: '2021-07', firstFlight: '2027-01', certified: '2027-09', eis: '2027-10',
    delay: { median: 0.3, spread: 0.6, onTime: 0.35 }, cancel: 0,
  },
  // ── Launched, in development ─────────────────────────────────────────────────────────────────────────────────────
  {
    // Paused in 2022 (US pilot contracts limit regional jets' weight); Embraer said it could come back around 2030.
    id: 'e175e2', maker: 'Embraer', types: ['E275'], status: 'launched',
    launch: '2013-06', firstFlight: '2019-12', certified: '2030-01', eis: '2030-06',
    delay: { median: 0.8, spread: 0.7, onTime: 0.15 }, cancel: 0.3,
  },
  {
    // Hybrid-electric 30-seater (batteries + a small turbine), a start-up with many letters of intent.
    id: 'es30', maker: 'Heart Aerospace', types: ['ES30'], status: 'launched',
    launch: '2022-09', firstFlight: '2028-06', certified: '2029-12', eis: '2030-06',
    delay: { median: 1.5, spread: 0.7, onTime: 0.05 }, cancel: 0.4,
  },
  {
    // China's wide-body (COMAC); certified in China first, so only Chinese airlines can count on it.
    id: 'c929', maker: 'COMAC', types: ['C929'], status: 'launched',
    launch: '2017-05', firstFlight: '2030-06', certified: '2032-12', eis: '2033-06',
    delay: { median: 2, spread: 0.6, onTime: 0.05 }, cancel: 0.15,
  },
  // ── Announced or studied, launch expected ─────────────────────────────────────────────────────────────────────────
  {
    id: 'a220-500', maker: 'Airbus', types: ['BCS5'], status: 'planned',
    launch: '2027-06', firstFlight: '2030-09', certified: '2031-09', eis: '2032-01',
    delay: { median: 0.8, spread: 0.6, onTime: 0.2 }, cancel: 0.25, launchSlip: 2,
  },
  {
    // ATR's next generation (about 20 % less fuel, ready for sustainable fuel and hybrid engines).
    id: 'atr-evo', maker: 'ATR', types: ['AT7E'], status: 'planned',
    launch: '2027-06', firstFlight: '2030-06', certified: '2031-06', eis: '2032-01',
    delay: { median: 0.8, spread: 0.6, onTime: 0.15 }, cancel: 0.3, launchSlip: 1.5,
  },
  {
    id: 'embraer-tp', maker: 'Embraer', types: ['E3TP'], status: 'planned', workingName: true,
    launch: '2028-01', firstFlight: '2031-06', certified: '2032-06', eis: '2033-01',
    delay: { median: 1, spread: 0.6, onTime: 0.15 }, cancel: 0.45, launchSlip: 2,
  },
  {
    // A320 successor: new wing and an open-fan or very-high-bypass engine (CFM RISE), about 20–25 % less fuel.
    id: 'airbus-ngsa', maker: 'Airbus', types: ['ANSA-200', 'ANSA-240'], status: 'planned', workingName: true,
    launch: '2029-06', firstFlight: '2035-06', certified: '2037-01', eis: '2037-07',
    delay: { median: 1.2, spread: 0.6, onTime: 0.1 }, cancel: 0.05, launchSlip: 2,
  },
  {
    // 737 successor; Boeing has said it will come once the technology gives a big enough step.
    id: 'boeing-nsa', maker: 'Boeing', types: ['BNSA-180', 'BNSA-220'], status: 'planned', workingName: true,
    launch: '2031-01', firstFlight: '2036-06', certified: '2038-01', eis: '2038-07',
    delay: { median: 1.5, spread: 0.6, onTime: 0.1 }, cancel: 0.1, launchSlip: 3,
  },
  {
    id: 'boeing-nwb', maker: 'Boeing', types: ['BNWB'], status: 'planned', workingName: true,
    launch: '2036-01', firstFlight: '2042-01', certified: '2043-06', eis: '2044-01',
    delay: { median: 1.8, spread: 0.6, onTime: 0.1 }, cancel: 0.15, launchSlip: 3,
  },
  {
    id: 'airbus-nwb', maker: 'Airbus', types: ['ANWB'], status: 'planned', workingName: true,
    launch: '2037-01', firstFlight: '2043-01', certified: '2044-06', eis: '2045-01',
    delay: { median: 1.5, spread: 0.6, onTime: 0.1 }, cancel: 0.1, launchSlip: 3,
  },
];

/** The programme of a type, if it hasn't entered service (in the real world) by the end of 2026. */
export const programmeOfType: ReadonlyMap<string, Programme> = new Map(PROGRAMMES.flatMap((p) => p.types.map((t) => [t, p] as const)));

/** Launch customers pay less: before the first flight and until entry into service (share off the usual price). */
export const LAUNCH_DISCOUNT = { beforeFirstFlight: 0.12, beforeService: 0.06 } as const;

/** Types added for the future (2026-12-22); rivals start using them with "rivals renew their fleets". */
export const FUTURE_TYPE_IDS: ReadonlySet<string> = new Set(
  PROGRAMMES.filter((p) => !['b777x', 'b777-8f', 'b737-7-10', 'a350f'].includes(p.id)).flatMap((p) => p.types),
);
