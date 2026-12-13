// Business models (Phase 11.2): how an airline is run. Five models are starting points; each sets nine levers the
// player can change one by one. Figures are rounded from airlines' reports (2024): ancillary revenue per passenger
// Ryanair ≈ €24, Wizz Air ≈ €40, easyJet ≈ £23 (incl. bags), legacy carriers ≈ €5–10 on short haul; distribution costs
// via travel agents and booking systems (GDS) ≈ 4–6 % of revenue, own website ≈ 1–2 %; low-cost turnarounds 25 min
// (Ryanair) against 40–50 at network airlines; EU flight-time limit 900 block hours a year (EASA ORO.FTL); low-cost
// overheads about half of a network airline's per seat. Secondary airports give low-cost airlines discounts and
// marketing money (e.g. Charleroi, Bratislava, Beauvais). See docs/DATA_SOURCES.md.
import type { AircraftCategory } from './aircraft';

export type ModelId = 'network' | 'regional' | 'leisure' | 'lowcost' | 'ultralowcost';
export const MODELS: readonly ModelId[] = ['network', 'regional', 'leisure', 'lowcost', 'ultralowcost'];

export interface Levers {
  /** Checked bag in the ticket or for a fee. */
  bag: 'included' | 'paid';
  /** Seat choice free or for a fee (with priority boarding). */
  seats: 'free' | 'paid';
  /** Food and drinks on short flights free or sold on board. */
  catering: 'free' | 'paid';
  /** How high the fees for extras are. */
  fees: 'normal' | 'aggressive';
  /** Where tickets are sold: travel agents and booking systems (GDS), mixed, or only the own website and app. */
  sales: 'agents' | 'mixed' | 'direct';
  /** Turnarounds by the book or as short as possible. */
  turnaround: 'standard' | 'quick';
  /** Crew pay against the market. */
  crewPay: 'high' | 'standard' | 'low' | 'veryLow';
  /** Block hours a year per pilot and cabin crew member. */
  crewHours: 'standard' | 'high';
  /** Head office: full, lean or minimal. */
  overhead: 'full' | 'lean' | 'minimal';
}
export type Lever = keyof Levers;
export const LEVER_VALUES: { [K in Lever]: readonly Levers[K][] } = {
  bag: ['included', 'paid'],
  seats: ['free', 'paid'],
  catering: ['free', 'paid'],
  fees: ['normal', 'aggressive'],
  sales: ['agents', 'mixed', 'direct'],
  turnaround: ['standard', 'quick'],
  crewPay: ['high', 'standard', 'low', 'veryLow'],
  crewHours: ['standard', 'high'],
  overhead: ['full', 'lean', 'minimal'],
};
export const LEVERS = Object.keys(LEVER_VALUES) as Lever[];

export const PRESETS: Record<ModelId, Levers> = {
  network: { bag: 'included', seats: 'free', catering: 'free', fees: 'normal', sales: 'agents', turnaround: 'standard', crewPay: 'standard', crewHours: 'standard', overhead: 'full' },
  regional: { bag: 'included', seats: 'free', catering: 'free', fees: 'normal', sales: 'agents', turnaround: 'standard', crewPay: 'low', crewHours: 'standard', overhead: 'lean' },
  leisure: { bag: 'paid', seats: 'paid', catering: 'paid', fees: 'normal', sales: 'mixed', turnaround: 'quick', crewPay: 'standard', crewHours: 'standard', overhead: 'lean' },
  lowcost: { bag: 'paid', seats: 'paid', catering: 'paid', fees: 'normal', sales: 'direct', turnaround: 'quick', crewPay: 'low', crewHours: 'high', overhead: 'lean' },
  ultralowcost: { bag: 'paid', seats: 'paid', catering: 'paid', fees: 'aggressive', sales: 'direct', turnaround: 'quick', crewPay: 'veryLow', crewHours: 'high', overhead: 'minimal' },
};

/** Extras per passenger (euros of 2024, short haul; long haul × 1.5): what an average passenger buys. Aggressive fees
 * raise bag and seat income by 60 %. Selling directly adds commissions (insurance, hotels, car hire). */
export const ANCILLARY_EUR = { bag: 9, seats: 6, catering: 2.5, direct: 2 };
export const ANCILLARY_YEAR = 2024;
export const AGGRESSIVE_FEES = 1.6;
export const LONG_HAUL_ANCILLARY = 1.5;

/** How passengers compare an unbundled airline's price ("drip pricing"): holidaymakers see the ticket price plus only
 * half of the extras they will buy (the other half unnoticed when booking); business travellers count all extras and
 * dislike the fees (30 % on top). So unbundling pays only with a lower ticket price — the low-cost way. */
export const UNNOTICED_LEISURE = 0.5;
export const FEE_DISLIKE_BUSINESS = 0.3;
/** Reputation: each paid extra costs passengers' rating a little (aggressive fees more). */
export const EXTRA_PENALTY = 1.2;
export const AGGRESSIVE_PENALTY = 2;
/** Food sold on board: the airline pays only a quarter of the economy catering. */
export const PAID_CATERING_COST = 0.25;

/** Distribution costs (share of revenue), how many business travellers (booked through agents) find the airline, and
 * how many of its connecting passengers it keeps (2026-12-12): a connection is sold as one ticket with the bags checked
 * through, through booking systems (GDS) and partners' sites; an airline selling only on its own website loses those
 * and keeps only travellers who connect by themselves or through its own small "connect" product (Ryanair at Rome and
 * Milan, Wizz Air, easyJet's "Worldwide": a few per cent of their passengers). */
export const SALES: Record<Levers['sales'], { cost: number; businessReach: number; connections: number }> = {
  agents: { cost: 0.05, businessReach: 1, connections: 1 },
  mixed: { cost: 0.035, businessReach: 0.96, connections: 0.9 },
  direct: { cost: 0.015, businessReach: 0.88, connections: 0.2 },
};

/** Quick turnarounds (minutes) instead of the standard ones. */
export const QUICK_TURN: Record<AircraftCategory, number> = { turboprop: 20, regional: 25, narrowbody: 25, widebody: 75 };

export const CREW_PAY: Record<Levers['crewPay'], number> = { high: 1.1, standard: 1, low: 0.9, veryLow: 0.8 };
export const CREW_HOURS: Record<Levers['crewHours'], number> = { standard: 1, high: 1.12 };
export const OVERHEAD: Record<Levers['overhead'], number> = { full: 1, lean: 0.7, minimal: 0.5 };

/** Deals at secondary airports for airlines run the low-cost way (share off airport charges and handling). */
export const AIRPORT_DEAL: Partial<Record<ModelId, number>> = { lowcost: 0.35, ultralowcost: 0.5, leisure: 0.15 };

/** Days until a lever change takes effect (cuts take longer than improvements: contracts, unions, notice periods). */
export const LEAD_DAYS: Record<Lever, { up: number; down: number }> = {
  bag: { up: 21, down: 21 },
  seats: { up: 21, down: 21 },
  catering: { up: 21, down: 21 },
  fees: { up: 21, down: 21 },
  sales: { up: 56, down: 56 },
  turnaround: { up: 14, down: 14 },
  crewPay: { up: 7, down: 180 },
  crewHours: { up: 30, down: 180 },
  overhead: { up: 30, down: 180 },
};
/** Cutting head office: severance of this many weeks of the money saved. A new model's look: rebranding (US$ 2025, at
 * 25 aircraft; × √(aircraft/25), 0.5…3). */
export const SEVERANCE_WEEKS = 26;
export const REBRAND_USD = 1_500_000;
