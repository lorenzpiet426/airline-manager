// The complete game state: everything a save game contains. Plain data only (no classes, no Maps),
// so it can be sent to the screen thread, saved as JSON and compared in tests.
import type { Stance } from '../data/outlook';
import type { SafetyEvent, SafetyMeasure } from '../data/safety';
import type { TeamSize, TeamTraining } from '../data/teams';
import type { Chief, Traits } from '../data/careers';
import type { Direction } from '../data/directions';
import type { Ambition, GoalKind } from '../data/budget';
import type { WxKind } from '../data/weather';
import type { StartupAirline } from './startups';
import type { FlightSpec } from './schedule';
import type { Lever, Levers, ModelId } from '../data/businessModels';
import type { Currency, FxRates, Money } from './money';
import type { SimTime } from './time';
import type { Command } from './commands';
import type { CabinStyle } from './cabins';
import type { AuthorityLimit, Delegation, Department } from '../data/managers';
import type { DelayCause } from '../data/delays';
import type { FareBucket } from '../data/fares';
import type { Tier } from '../data/loyalty';
import type { HedgePolicy } from '../data/hedging';
import type { HolderKind } from '../data/shares';

/** Bump when the shape of GameState changes, and add a migration for older saves. */
export const SAVE_VERSION = 11;

/** Real-time with speeds, turn-based weeks, or tied to the real clock (Phase 3: 1 game minute = 1 real minute). */
export type TimeMode = 'realtime' | 'weekly' | 'realclock';
export type Realism = 'realistic' | 'hardcore';
export type Controller = 'human' | 'ai';
/** Simple = weekly frequency per route, the game sets the times; Detailed = the player's own timetable. */
export type Scheduling = 'simple' | 'detailed';

export interface GameOptions {
  timeMode: TimeMode;
  realism: Realism;
  scheduling: Scheduling;
  /** Real clock: game time = real UTC time + this many minutes (a game that was ahead of today when it switched). */
  clockOffset?: number;
  /** Historical games (Phase 5.3): the start year. The world then has the airports of each date and modelled carriers
   * instead of today's real airlines; prices, fares and exchange rates are those of the time. Unset = started in 2026. */
  startYear?: number;
  /** Hardcore games (Phase 12.4): exchange rates when the game became Hardcore (ground costs in local money start here). */
  hardcoreFx?: Record<string, number>;
  /** Sandbox (Phase 13.1): endless money, no board, no bankruptcy. */
  sandbox?: boolean;
}

/** A purchase option from an order (fleet plan): the right to order one more aircraft at the agreed price for a delivery
 * position, until a deadline. */
export interface PurchaseOption {
  id: string;
  typeId: string;
  cabin: CabinStyle;
  /** Agreed price (USD) and the fee paid for the option (counts as the deposit when firmed). */
  priceUsd: number;
  feeUsd: number;
  /** Delivery position, and the last day to firm it up. */
  slotAt: SimTime;
  deadline: SimTime;
  /** Terms agreed in a deal: share paid before delivery, support credit. */
  pdp?: number;
  creditUsd?: number;
}

/** Why a maker wants an order more or less. */
export interface DealReason {
  key: 'size' | 'rival' | 'alone' | 'conquest' | 'captive' | 'yearEnd' | 'slump' | 'fullBook' | 'weakRating' | 'goodwill' | 'badBlood';
  v: number;
}
/** One maker's offer in a campaign (shares are shares of `baseUsd`, the usual price for the order size). */
export interface DealOffer {
  maker: string;
  typeId: string;
  cabin: CabinStyle;
  fit?: import('./commands').PlannedCabin;
  baseUsd: number;
  off: number;
  /** What it could still give. Never shown: the head of fleet guesses it. */
  room: number;
  /** Months earlier than its first positions. */
  earlier: number;
  pdp: number;
  support: number;
  slots: SimTime[];
  /** The round in which another customer took its early positions. */
  slotsLost?: number;
  newFamily: boolean;
  weak: boolean;
  reasons: DealReason[];
  mood: 'open' | 'final';
  pressed?: boolean;
  log: { round: number; ask: import('../data/deals').DealAsk; press?: boolean; reply: 'gave' | 'final' | 'atLimit' | 'noMore' | 'bluff'; off: number; earlier: number; pdp: number; support: number }[];
}
/** Makers competing for an order: waiting for offers or answers while `dueAt` is set. */
export interface OrderCampaign {
  id: string;
  startedAt: SimTime;
  firm: number;
  options: number;
  items: { typeId: string; cabin: CabinStyle; fit?: import('./commands').PlannedCabin }[];
  round: number;
  dueAt?: SimTime;
  expiresAt?: SimTime;
  asks?: Record<string, { ask: import('../data/deals').DealAsk; press?: boolean }>;
  offers: DealOffer[];
  byHead?: boolean;
  plans?: (AircraftPlan | null)[];
}
export interface PastCampaign {
  endedAt: SimTime;
  types: string[];
  firm: number;
  options: number;
  signed?: { typeId: string; maker: string; priceUsd: number; savedUsd: number; earlier: number };
}

/** A goal of the business plan: a figure from its value at the start to a target. */
export interface PlanGoal {
  kind: import('../data/businessPlan').PlanGoalKind;
  from: number;
  target: number;
  /** Since when it is reached (absent again if the figure falls back). */
  reachedAt?: SimTime;
  /** The player has been told once. */
  told?: boolean;
}
export interface BusinessPlan {
  startedAt: SimTime;
  until: SimTime;
  goals: PlanGoal[];
  /** The figures on the first of each month. */
  checks: { at: SimTime; values: Partial<Record<PlanGoal['kind'], number>> }[];
  ended?: { at: SimTime; met: number; dropped?: boolean };
}

export interface Airline {
  /** A crisis the heads watch, and the plan against it (2026-12-25, engine/crisis.ts). */
  crisis?: CrisisState;
  id: string;
  name: string;
  /** Two-character airline designator, IATA style (e.g. OS). */
  iata: string;
  /** Three-letter ICAO designator (e.g. AUA). */
  icao: string;
  controller: Controller;
  hubId: string;
  /** Safety and compliance, and since when the airline flies the fuel-saving way (2026-12-24, engine/safety.ts). */
  safety?: SafetyState;
  efficientFlying?: SimTime;
  /** Purchase options from fleet-plan orders. */
  purchaseOptions?: PurchaseOption[];
  colors: { primary: string; secondary: string };
  /** The airline keeps its books in this currency. */
  currency: Currency;
  cash: Money;
  foundedAt: SimTime;
  /** A subsidiary's routes coming from its parent on the day its certificate is ready (2026-12-19). */
  handover?: { routes: string[]; at: SimTime };
  /** Climate (Phase 12.2): voluntary SAF share, EU permits bought ahead, this year's emissions. */
  climate?: AirlineClimate;
  /** Aircraft-days on the ground per fleet grounding and what the manufacturer owes / has paid (USD; 2026-12-13). */
  groundings?: Record<string, { days: number; paidDays: number; usd?: number; paidUsd?: number }>;
  /** Airport incentives: deals asked for and offered, contracts signed with routes (2026-12-13). */
  incentives?: import('./incentives').Incentives;
  /** Meals, drinks, kits and bedding (2026-12-13; absent = typical for the business model). */
  service?: import('./onboard').ServiceSettings;
  /** When each part of the product was last decided (2026-12-27, engine/productMemory.ts). */
  productSettled?: Record<string, SimTime>;
  /** Named products (2026-12-26): the names of the standard ones, and the airline's own, flown on chosen routes. */
  productBook?: ProductBook;
  /**
   * The airline's liveries, oldest first (Phase 4.3): the last one is current; aircraft not repainted yet keep an older
   * one (their `paint`). Old liveries no aircraft wears any more are set to null to keep saves small.
   */
  liveries?: (Livery | null)[];
  /** The real airline the player took over (Phase 6.2), e.g. "AUA": it no longer flies as an AI airline. */
  realId?: string;
  /** Real airlines of the same group (Phase 6.2): they leave this airline's routes alone and feed it passengers. */
  partners?: string[];
  /** Partners that are airlines of companies the player controls (Phase 10.5). */
  subsidiaryPartners?: string[];
  /** Business model (Phase 11.2; absent = the network way, as before). */
  business?: BusinessSetup;
  /** Traffic rights (Phase 12.1): designations under bilateral agreements. */
  rights?: import('./trafficRights').AirlineRights;
  /** Night quota shares held per airport: weekly movements and Quota Count points (Phase 12.3). */
  nightQuota?: Record<string, { movements: number; qc: number }>;
  /** Corporate income tax in Hardcore games (Phase 12.4): booked this year, losses carried forward. */
  tax?: { year: number; booked: number; losses: number; paidYear: number; lastResult?: number; usedLastYear?: number; rate?: number };
  /** Freight (Phase 11.5a): rate level asked (share of the market rate) for all routes and per route. */
  cargo?: { rate?: number; routes?: Record<string, number> };
  /** Ops control (2026-12-08): when it may wet-lease an aircraft for a rotation that has none (off; for planned
   * checks, refits and repaints; or also after failures). Absent = planned. */
  occ?: { wetLease: 'off' | 'planned' | 'all' };
  /** Standard cabin layouts, up to three per aircraft type (2026-12-08). */
  layouts?: CabinStandard[];
  /** The caterer under contract (absent = local caterers, no contract) and the next one signed (2026-12-26). */
  catering?: CateringContract;
  cateringNext?: CateringContract;
  /** Cabin crew service (2026-12-26): training (done −1 … 1), the uniform worn and the next one, the share of the extra crew
   * promised in products that is there. */
  crewTraining?: { level: import('../data/crewService').TrainingLevel; done: number };
  uniform?: import('../data/crewService').UniformDesign & { since: SimTime };
  uniformNext?: import('../data/crewService').UniformDesign & { tested: boolean; launchAt: SimTime };
  careStaffed?: number;
  /** The cabin design aircraft get one after the other (2026-12-26). */
  cabinLook?: import('../data/cabinLook').CabinLook & { since: SimTime; told?: boolean };
  /** Cabin programmes: new seats or Wi-Fi for a fleet, running and finished (2026-12-26). */
  cabinProgrammes?: CabinProgramme[];
  /** Alliance membership, an own alliance and codeshare agreements (Phase 11.1). */
  allianceMembership?: AllianceMembership;
  ownAlliance?: OwnAlliance;
  codeshares?: { partnerId: string; since: SimTime }[];
  /** Timetable packages approved for a later day (the next season): applied on that day. */
  /** Timetables of the coming seasons, planned ahead (2026-12-23), by first day. */
  seasonPlans?: SeasonPlan[];
  plannedTimetables?: { at: SimTime; routes: { routeId: string; flights: (FlightSpec | FlightPair)[] }[]; label: string; historic?: boolean; partial?: boolean }[];
  /** Subsidiaries at the hub whose aircraft and routes became this airline's (Phase 6.4). */
  absorbed?: string[];
  /** Gates rented at the hub (Phase 7.3): contact gates (jet bridge) and remote stands (bus). */
  gates?: { contact: number; remote: number };
  /** Own lounges (Phase 7.3). */
  /** Contact gates rented for years, and own piers, planned and open (2026-12-29). */
  gateDeals?: GateDeal[];
  /** Own handling, transfer team or baggage system, cargo centre (2026-12-29, facilities.ts). */
  facilities?: Facility[];
  /** Own aircraft on offer to other airlines, and those leased out (2027-01-01, engine/leaseOut.ts). */
  leaseAds?: import('./leaseOut').LeaseAd[];
  leasedOut?: import('./leaseOut').LeasedOut[];
  /** Own simulators, cadets and pilot school (2026-12-31, engine/training.ts). */
  training?: import('./training').TrainingBook;
  /** Money for airports' own projects (2026-12-29, airportWorks.ts). */
  workStakes?: WorkStake[];
  piers?: Pier[];
  lounges?: Lounge[];
  /** Bases away from the hub (Phase 7.4). */
  bases?: Base[];
  /** Pilots and cabin crew (Phase 8.1); absent in games from before until first used. */
  crew?: AirlineCrew;
  /** Collective agreements with the crews' unions (Phase 8.2), keyed "country|group". */
  labour?: Record<string, Agreement>;
  /** Heads of department, what they may decide, their proposals and decisions (Phase 8.3). */
  mgmt?: Management;
  /** Quarterly reports, oldest first (2026-12-23). */
  reports?: QuarterReport[];
  /** The yearly forecasts of the result, oldest first, and how far people believe them (0–100; 2026-12-24). */
  outlooks?: Outlook[];
  outlookTrust?: number;
  /** The CEO's business plan and the earlier ones (2026-12-27, engine/businessPlan.ts). */
  strategy?: { now?: BusinessPlan; past: BusinessPlan[] };
  /** Makers competing for an aircraft order, earlier campaigns, and what makers remember (2026-12-27, engine/deals.ts). */
  campaign?: OrderCampaign;
  /** The airline's own holiday company (2026-12-31, engine/holidays.ts). */
  holidays?: import('./holidays').HolidayCompany;
  /** Marketing campaigns: planned, running and finished (2026-12-30, engine/marketing.ts). */
  adverts?: import('../data/marketing').Campaign[];
  campaigns?: PastCampaign[];
  makers?: Record<string, { value: number; at: SimTime }>;
  /** Fare buckets per cabin class (Phase 9.3; absent until first used: the default buckets). */
  fares?: Partial<Record<CabinClass, FareBucket[]>>;
  /** How much each cabin overbooks (2026-12-12; absent = normal). */
  overbook?: Partial<Record<CabinClass, import('../data/fares').OverbookLevel>>;
  /** Frequent-flyer programme (Phase 9.4): own, a group's (partner), or none. */
  loyalty?: Loyalty;
  /** Loans and bonds (Phase 10.1). */
  loans?: Loan[];
  /** Since when the cash has been below zero (insolvency after a grace period), and when the airline went bankrupt. */
  cashNegativeSince?: SimTime;
  bankruptAt?: SimTime;
  /** Interest owed (or earned, negative) since the last monthly payment. */
  interestDue?: number;
  /** A parent's credit standing lenders count on (a group or the state; Phase 10.1), e.g. 'BBB'. */
  parentRating?: string;
  /** Fuel and currency hedging (Phase 10.2). */
  hedging?: Hedging;
  /** Stakes in other airline companies (Phase 10.5), by listed id; a takeover offer under way. */
  holdings?: Record<string, Holding>;
  takeover?: TakeoverBid;
  /** Shares, shareholders and the share price (Phase 10.3). */
  equity?: Equity;
  /** The board: owners' targets, its confidence in the CEO, reviews (Phase 10.4). */
  board?: Board;
  /** An own subsidiary (Phase 11.3): the player's airline that owns it. */
  parentId?: string;
  /** A new airline's air operator certificate arrives on this day: no flights before (Phase 11.3). */
  certificateAt?: SimTime;
}

export type OwnerKind = 'investors' | 'public' | 'state' | 'group';
export type TargetKind = 'margin' | 'onTime' | 'transfer' | 'sharePrice' | 'jobs' | 'destinations' | 'cash';

/** One of the owners' targets for the year: `goal` null until the board has a baseline (a new CEO's first months). */
export interface BoardTarget {
  kind: TargetKind;
  weight: number;
  goal: number | null;
  /** Starting point for relative targets (share price and market mood, staff, destinations). */
  base?: number;
  base2?: number;
}

export interface BoardReview {
  at: SimTime;
  confidence: number;
  delta: number;
  /** Per target: the value measured and its score (−1 … +1). */
  results: { kind: TargetKind; value: number; goal: number; score: number }[];
  crisis: boolean;
  outcome: 'fine' | 'concern' | 'warning' | 'dismissed';
}

export interface Board {
  owner: OwnerKind;
  /** Version of the goal rules (absent = 1; see BOARD_RULES). */
  rules?: number;
  /** The player became CEO. */
  since: SimTime;
  /** The year the targets are for. */
  year: number;
  targets: BoardTarget[];
  /** 0–100: the board's confidence in the CEO. */
  confidence: number;
  /** A formal warning was given (lifted when confidence recovers). */
  warnedAt?: SimTime;
  reviews: BoardReview[];
  /** Events between reviews that changed the confidence (strikes, cash below zero). */
  events: { at: SimTime; kind: 'strike' | 'cashNegative' | 'capitalInjection' | 'ownerHelp' | 'forecastMet' | 'forecastBeaten' | 'forecastMissed' | 'forecastLowered' | 'forecastCautious' | 'forecastBold' | 'planMet' | 'planPartly' | 'planMissed' | 'planDropped' | 'jobTalks'; delta: number }[];
  dismissedAt?: SimTime;
}

/** A finished job as CEO (Phase 10.4). */
export interface CareerJob {
  airline: string;
  realId?: string;
  from: SimTime;
  to: SimTime;
  reason: 'dismissed' | 'bankrupt' | 'left';
  /** Profit margin over the whole time in office. */
  margin: number | null;
  /** Aircraft in service on the last day, subsidiaries included (2027-01-01). */
  aircraft?: number;
}

/** A conversation about a job (engine/jobs.ts). */
export interface JobOffer {
  realId: string;
  /** called = the headhunter rang; interview = the board decides on `until`; offer = the contract is ready to sign. */
  status: 'called' | 'interview' | 'offer';
  at: SimTime;
  until: SimTime;
}

/** The player's career carried from game to game: earlier jobs and personal wealth (EUR, money of `to`). */
export interface Career {
  jobs: CareerJob[];
  wealthEur: number;
  /** Goal scenarios finished (Phase 13.1): medal 0 none, 1 bronze, 2 silver, 3 gold. */
  medals?: { scenario: string; medal: number; at: SimTime; airline: string }[];
  /** Achievements reached (Phase 13.3), by id: when and with which airline. No rewards. */
  achievements?: Record<string, { at: SimTime; airline: string }>;
  /** Talks with other airlines (2027-01-01); airlines that don't call again until; headhunters told not to call. */
  offers?: JobOffer[];
  rest?: Record<string, SimTime>;
  notLooking?: boolean;
}

export interface Shareholder {
  kind: HolderKind;
  name: string;
  shares: number;
}

/** How the airline is run (Phase 11.2): the model chosen, its nine levers, and lever changes still to take effect. */
export interface BusinessSetup {
  model: ModelId;
  levers: Levers;
  pending: { lever: Lever; value: string; at: SimTime }[];
}

/** The player's alliance (Phase 11.1): a global one applied for, invited to, joining or joined, or an own one. */
export interface AllianceMembership {
  alliance: 'star' | 'oneworld' | 'skyteam' | 'own';
  status: 'applied' | 'invited' | 'joining' | 'member' | 'rejected';
  /** Since when in this status; when the next step comes (review done, invitation ends, joining done). */
  at: SimTime;
  readyAt?: SimTime;
  /** Points the alliance found missing when it rejected the application. */
  reasons?: string[];
  /** A taken-over airline's real membership (not stored, worked out from history). */
  historic?: boolean;
}

/** An airline's climate settings and permit bank (Phase 12.2). */
export interface AirlineClimate {
  /** Voluntary SAF bought on top of the mandate (share of all fuel). */
  safExtra?: number;
  /** EU allowances held (tonnes of CO2) and their average cost (euros per tonne). */
  permits?: number;
  permitCostEur?: number;
  /** EU ETS tonnes to pay for, accumulated by the day's flights (settled each day). */
  euTonnesDue?: number;
  /** This year: tonnes of CO2 emitted and costs by scheme (book currency). */
  year?: { year: number; co2: number; ets: number; corsia: number; saf: number; taxPax: number };
}

/** An alliance founded by the player (Phase 11.1) with the real airlines that joined. */
export interface OwnAlliance {
  name: string;
  founded: SimTime;
  members: { id: string; since: SimTime }[];
}

/** A stake in another listed airline company (Phase 10.5), as a share of all its shares. */
export interface Holding {
  share: number;
  /** What it cost (book currency), for the gain or loss. */
  cost: number;
  since: SimTime;
  /** The highest announced threshold (EU disclosure rules) and the highest price paid (euros per share, with when). */
  disclosed: number;
  highestPaid?: [number, SimTime];
  /** Bought on the market this week (share; at most a few per cent a week). */
  week?: [SimTime, number];
  /** Member airlines merged into the player's airline (their part of the company is gone from it). */
  merged?: string[];
}

/** A takeover offer for a listed airline company (Phase 10.5): acceptance period, then the competition authority. */
export interface TakeoverBid {
  listedId: string;
  /** Euros per share. */
  price: number;
  /** The offer only goes through with at least this share of all shares (player's own included). */
  minAcceptance: number;
  stage: 'offer' | 'review';
  until: SimTime;
  /** Share the player will own once paid (after the acceptance period). */
  accepted?: number;
  /** Routes both airlines fly ("A|B"), and whether the authority opened an in-depth (phase 2) review. */
  overlaps?: string[];
  phase2?: boolean;
}

/** A takeover offer for the player's own listed airline (Phase 10.5). */
export interface HostileBid {
  bidder: string;
  /** Price per share (book currency). */
  price: number;
  until: SimTime;
  /** The player offers their own shares too. */
  tender: boolean;
}

/** A listed airline company on the game's stock market (Phase 10.5): its price (euros per share) and who bought it. */
export interface ListedState {
  price: number;
  history: [SimTime, number][];
  /** Taken over by another company (listed id) or by the player's airline (airline id), and when. */
  ownedBy?: string;
  ownedAt?: SimTime;
}

/** A flight of the weekly timetable the crisis plan took out, to be flown again later. */
export interface CrisisFlight { dep: number; days: number; groundMin: number }
/** An aircraft the crisis plan parks: the flights it gave up, and routes that rest because only it flew them. */
export interface CrisisParked {
  aircraftId: string;
  flights: ({ routeId: string } & CrisisFlight)[];
  suspended: { originId: string; destinationId: string; fareFactor: number; classFares?: ClassFares; flights: CrisisFlight[]; openedAt: SimTime; season?: RouteSeason }[];
}
/** The crisis plan in force (2026-12-25, engine/crisis.ts). */
export interface CrisisPlan {
  level: import('../data/crisis').CrisisLevel;
  at: SimTime;
  /** The day the smaller timetable starts and its aircraft are parked. */
  start: SimTime;
  /** An earlier plan has been in force since then (its savings go on until the harder one starts). */
  since?: SimTime;
  /** Travellers against normal times when it was decided. */
  index: number;
  /** Aircraft leaving service on `start`. */
  parking?: string[];
  parked: CrisisParked[];
  /** Flights a week before the plan, and taken out by it. */
  before: number;
  cut: number;
}
/** A crisis the heads have warned of, with the plan against it once the CEO has chosen one. */
export interface CrisisState {
  cause: import('../data/crisis').CrisisCause;
  since: SimTime;
  /** Travellers on the airline's routes against normal times, week by week (the last year), and the lowest so far. */
  index: [SimTime, number][];
  low: number;
  /** When the heads last worked out a plan or the way back. */
  lookedAt?: SimTime;
  plan?: CrisisPlan;
}

export interface Equity {
  bid?: HostileBid;
  shares: number;
  listed: boolean;
  listedAt?: SimTime;
  holders: Shareholder[];
  /** Price per share (book currency) and its weekly history (two years). */
  price: number;
  history: [SimTime, number][];
  /** What the last forecast added to (or took from) the price; fades as real figures come in (2026-12-24). */
  forecastTilt?: number;
  /** Money the shareholders have put in (book currency). */
  paidIn: number;
  /** The player's own money (book currency): salary, dividends, sales of shares. */
  playerCash: number;
  dividends: { at: SimTime; perShare: number; total: number }[];
}

/** A hedge contract for one future month (Phase 10.2). */
export interface HedgeContract {
  id: string;
  kind: 'fuelSwap' | 'fuelCall' | 'fxForward';
  /** The month it covers ("YYYY-MM"), settled against that month's average price. */
  month: string;
  /** US gallons of jet fuel, or US dollars bought. */
  amount: number;
  /** Fixed price or strike: USD per gallon, or book currency per US dollar. */
  price: number;
  /** Option premium paid (book currency). */
  premium?: number;
  tradedAt: SimTime;
}

export interface Hedging {
  policy: HedgePolicy;
  contracts: HedgeContract[];
  /** Cash held by the banks as security for open losses. */
  collateral: number;
  /** Collateral at the last margin-call message (the next one only when half as much again is needed). */
  called?: number;
  /** Prices of the running month (sums of daily prices) and monthly averages (newest last, 13 months). */
  running: { month: string; fuel: number; fx: number; days: number };
  monthly: { month: string; fuel: number; fx: number }[];
  /** Settled months (newest last, 24): result of fuel and currency hedges and option premiums (book currency). */
  settled: { month: string; fuel: number; fx: number; premiums: number }[];
  /** Value of the open contracts at today's prices (book currency) at the last weekly valuation. */
  value: number;
}

/** A loan or bond (Phase 10.1), in the airline's book currency. */
export interface Loan {
  id: string;
  kind: 'bank' | 'aircraft' | 'bond';
  lender: string;
  /** Borrowed and still owed. */
  original: number;
  outstanding: number;
  /** Fixed interest, per cent a year. */
  rate: number;
  startAt: SimTime;
  endAt: SimTime;
  /** Repaid in equal monthly parts (bank and aircraft loans) or all at the end (bonds). */
  amortizing: boolean;
  /** The aircraft securing it (aircraft loans: it can't be sold until the loan is repaid). */
  aircraftId?: string;
}

export interface Loyalty {
  kind: 'own' | 'partner';
  name: string;
  startedAt: SimTime;
  /** Own programmes: points per euro, status thresholds (EUR spend a year), award seats per flight, expiry. */
  earn: number;
  thresholds: Record<Tier, number>;
  awardShare: number;
  expiryMonths: number;
  /** Share of passengers who are members (grows towards its target). */
  memberShare: number;
  /** Members' points not yet redeemed or expired (own programmes). */
  points: number;
  /** Share of economy seats taken by award passengers this week (used when flights open for sale). */
  awardRate: number;
  /** The last 26 weeks (newest last). */
  weeks: LoyaltyWeek[];
  /** How easily members find an award seat lately (0–1; absent = easily). */
  ease?: number;
  /** The credit card with the airline's name (2026-12-31, engine/cards.ts). */
  card?: import('./cards').CardBook;
}

export interface LoyaltyWeek {
  start: SimTime;
  members: number;
  memberShare: number;
  tiers: Record<Tier, number>;
  earned: number;
  redeemed: number;
  expired: number;
  awards: number;
  /** Net cost of the programme that week (EUR; negative = it earned money). */
  costEur: number;
}

export interface Manager {
  id: string;
  dept: Department;
  name: string;
  /** 1–5 stars. */
  skill: number;
  experience: number;
  specialty: string | null;
  /** Yearly salary in 2025 USD at Austrian wage level (scaled by the hub country and the price level). */
  salaryUsd: number;
  hiredAt?: SimTime;
  /** A candidate: on the job market until this day (then hired by someone else). */
  until?: SimTime;
  /** A candidate found by a headhunter. */
  headhunted?: boolean;
  /** Goals and budgets (2026-12-23): factor on the errors in their judgement and on the chance they leave; a formal
   * warning. */
  focus?: number;
  /** Told to go against their advice (directions, 2026-12-24). */
  grudge?: boolean;
  restless?: number;
  warnedAt?: SimTime;
  /** Personality and career (2026-12-24, engine/careers.ts). Traits follow from the id unless set. */
  traits?: Traits;
  /** The CEO knows them already (headhunter's references, a former colleague, a taken-over airline's heads). */
  known?: boolean;
  /** A former head on the job market again. */
  returning?: boolean;
  /** On the executive board, leading the other heads of the area. */
  chief?: Chief;
  /** Error factor through a good chief; still sour about a refused raise (both refreshed daily). */
  led?: number;
  unhappy?: boolean;
  slightedAt?: SimTime;
  settledUntil?: SimTime;
  trainedAt?: SimTime;
  /** Stars before moving to a new department (back after a year). */
  skillWas?: number;
  /** The deputy running the department until the CEO decides (engine/teams.ts). */
  acting?: boolean;
  actingSince?: SimTime;
  /** What the team does to their judgement (error factor) and to how much they look at (refreshed daily). */
  team?: number;
  reach?: number;
  /** Extra posts this head fills; in a second post: their own department. */
  posts?: number;
  alsoOf?: Department;
  notice?: { at: SimTime; why: 'offer' | 'resigned' | 'retired'; to?: string };
  career?: CareerEvent[];
}
export interface CareerEvent {
  at: SimTime;
  what: 'hired' | 'star' | 'raise' | 'raiseNo' | 'stayed' | 'notice' | 'retiring' | 'trained' | 'promoted' | 'passedOver' | 'moved' | 'acting' | 'confirmed';
  params?: Record<string, string | number>;
}
/** A head asks for a raise, or has another airline's offer (`payUsd` like `salaryUsd`). Unanswered counts as a no. */
export interface HeadRequest {
  id: string;
  dept: Department;
  managerId: string;
  kind: 'raise' | 'offer';
  payUsd: number;
  from?: string;
  at: SimTime;
  until: SimTime;
}
/** The people under a head (2026-12-24). */
export interface Team {
  size: TeamSize;
  training: TeamTraining;
  /** People needed at the airline's size, and there. */
  need: number;
  staff: number;
  /** 0…1; usual are 0.5 and 0.6. */
  experience: number;
  mood: number;
  deputy?: Manager;
  /** Since when the post of deputy is empty. */
  deputySince?: SimTime;
}
/** A former head of department. */
export interface Alumnus extends Pick<Manager, 'id' | 'dept' | 'name' | 'skill' | 'experience' | 'specialty' | 'traits' | 'hiredAt'> {
  leftAt: SimTime;
  why: 'offer' | 'resigned' | 'retired' | 'letGo';
  to?: string;
}

/** A head's goal for a year: last year's figure (or the last 12 months'), what they offered (in normal yearly steps) and
 * how ambitious the CEO made it. */
export interface BudgetGoal {
  dept: Department;
  /** What is measured (absent: goals agreed before 2026-12-24). */
  kind?: GoalKind;
  managerId: string;
  name: string;
  base: number;
  steps: number;
  ambition: Ambition;
  /** The CEO gave a direction that pulls the other way: a step easier. */
  eased?: boolean;
  /** What the head of finance thinks of the offer. */
  view?: 'easy' | 'fair' | 'hard';
  /** Score at the end of each quarter (the year so far). */
  quarters?: (number | null)[];
  /** The year's review. */
  score?: number;
  actual?: number;
  target?: number;
  bonus?: number;
}
export interface Budget {
  year: number;
  proposedAt: SimTime;
  approvedAt?: SimTime;
  settledAt?: SimTime;
  goals: BudgetGoal[];
  /** Finance's plan per quarter (book currency). */
  plan: { revenue: number[]; costs: number[] };
}

/** Something a manager suggests (or did): the command it runs, the manager's forecast and the true effect. */
export interface Proposal {
  /** Options already taken from this choice. */
  taken?: number;
  /** The meeting it belongs to (2026-12-24); `held` until that meeting puts it on the table. */
  meeting?: { kind: 'weekly' | 'monthly' | 'quarterly' | 'extra'; at: SimTime };
  held?: boolean;
  /** Why it couldn't wait for a meeting. */
  urgent?: { reason: string; at?: SimTime };
  id: string;
  dept: Department;
  kind: string;
  params: Record<string, string | number>;
  /** What is changed (a route, an aircraft …): one open proposal per target. */
  target: string;
  command: Command;
  /** The manager's estimate of the effect (USD a week; null where there is no money effect to estimate). */
  forecastUsd: number | null;
  /** The real effect (USD a week), shown only some weeks after the decision. */
  actualUsd: number | null;
  at: SimTime;
  expiresAt: SimTime;
  /** Advice only (the department may not act): the player does it in the screens. */
  advice: boolean;
  /** A timetable package (Phase 11.1 network planning): every flight that changes, for the preview. */
  changes?: TimetableChangeView[];
  /** The package takes effect on this day (the next IATA season); otherwise at once. */
  effectiveAt?: SimTime;
  /** A choice: the manager's options (best first; the fields above are the first one's). */
  options?: ProposalOption[];
  /** Only one option can be taken (fares, timetable changes of one route); otherwise one or more. */
  exclusive?: boolean;
  /** How many alternatives the manager turned down (decisions taken alone). */
  alternatives?: number;
  /** The other heads' views (2026-12-08). */
  opinions?: Opinion[];
  /** A joint plan: each department's part of it (2026-12-09). */
  parts?: PackagePart[];
  /** The player asked the managers about their own idea (2026-12-13); option a is the idea. */
  asked?: boolean;
}

/** One department's part of a joint plan (e.g. network: the routes; HR: the crews), approved together. */
export interface PackagePart {
  dept: Department;
  /** The head who prepared it (absent: the department has none). */
  name?: string;
  key: string;
  params: Record<string, string | number>;
}

/** Another head's view of a proposal: support, concern or against, and why (they can be wrong). */
export interface Opinion {
  dept: Department;
  name: string;
  skill: number;
  stance: 'support' | 'concern' | 'against';
  reason: string;
  params?: Record<string, string | number>;
  /** The head misjudged it (not shown to the player). */
  misjudged?: boolean;
}

/** One department's matter in the monthly management meeting. */
/** An airline on the day a quarter closed (2026-12-23), in its book currency; the parent with its subsidiaries. */
export interface QuarterFacts {
  cash: number;
  /** Loans and future lease payments. */
  debt: number;
  equity: number;
  aircraft: number;
  idle: number;
  staff: number;
  brand?: number;
}
/** What a head of department says about the quarter: the figure, what is behind it, where to look next. */
export interface QuarterNote {
  dept: Department;
  name: string;
  skill: number;
  key: string;
  tone: 'good' | 'bad' | 'flat';
  params: Record<string, string | number>;
  cause?: { key: string; params: Record<string, string | number> };
  next?: { key: string; params: Record<string, string | number>; routeId?: string };
}
/** A decision as the quarterly report keeps it. */
export type ReportDecision = Pick<Decision, 'id' | 'dept' | 'kind' | 'params' | 'by' | 'decidedAt' | 'forecastUsd' | 'actualUsd' | 'revealAt'>;
export interface QuarterReport {
  year: number;
  quarter: number;
  closedAt: SimTime;
  readyAt: SimTime;
  ready?: boolean;
  /** The head of finance who prepared it (absent: an outside accountant). */
  by?: string;
  facts: QuarterFacts;
  notes: QuarterNote[];
  /** The fourth quarter's: about the whole year. */
  annualNotes?: QuarterNote[];
  decisions: ReportDecision[];
  /** What a listed airline's share price did on the day of the report. */
  price?: { from: number; to: number; move: number };
  /** Listed rivals' figures for the quarter, and (fourth quarter) for the year. */
  rivals?: RivalFigures[];
  annualRivals?: RivalFigures[];
}
/** A listed airline company's published figures (money in the player's book currency). */
export interface RivalFigures {
  id: string;
  name: string;
  revenue: number;
  /** The revenue in euros, for next year's comparison (exchange rates left out). */
  eur: number;
  margin: number;
  /** Revenue against the same period a year before. */
  growth: number;
  /** Flies on the player's routes. */
  shared: number;
}
/** The forecast of a year's result: finance suggests it, the CEO decides (money in the book currency). */
export interface Outlook {
  year: number;
  low: number;
  high: number;
  revenue: number;
  /** What the market reckoned with before the forecast. */
  expected: number;
  stance: Stance;
  /** Who worked it out (absent: an outside accountant), and their stars. */
  by?: string;
  skill: number;
  proposedAt: SimTime;
  /** Without a decision by then, finance's suggestion counts. */
  dueAt: SimTime;
  publishedAt?: SimTime;
  /** Finance now expects something else: a raise or a profit warning waiting for the CEO. */
  change?: { low: number; high: number; revenue: number; by?: string; dueAt: SimTime };
  /** The CEO kept the forecast although finance expected less ('high') or more ('low'). */
  kept?: 'high' | 'low';
  log: { at: SimTime; kind: 'published' | 'confirmed' | 'raised' | 'lowered' | 'kept'; low: number; high: number; move?: number }[];
  settled?: { at: SimTime; result: number; verdict?: 'met' | 'beaten' | 'missed' };
}

export interface MeetingItem {
  dept: Department;
  name?: string;
  key: string;
  level: 'normal' | 'info' | 'caution' | 'warning';
  params: Record<string, string | number>;
}

export interface MeetingReport {
  at: SimTime;
  items: MeetingItem[];
  /** What is planned for the next three months. */
  plan: { at: SimTime; key: string; params: Record<string, string | number> }[];
  /** Proposals waiting for the CEO. */
  waiting: number;
}

/** One option of a choice, with the numbers of a decision memo. */
/** One reason in the managers' answer to the player's own idea (2026-12-13). */
export interface AskReason {
  key: string;
  tone: 'good' | 'bad' | 'info';
  params?: Record<string, string | number>;
}

export interface ProposalOption {
  id: string;
  kind: string;
  params: Record<string, string | number>;
  command: Command;
  forecastUsd: number | null;
  actualUsd: number | null;
  changes?: TimetableChangeView[];
  effectiveAt?: SimTime;
  memo: OptionMemo;
  /** Why it can't be taken any more (after another option of the choice was taken), as an error code. */
  unavailable?: string;
  /** The other heads' views of this option (2026-12-08). */
  opinions?: Opinion[];
  /** A joint plan: each department's part (2026-12-09). */
  parts?: PackagePart[];
  /** The player's own idea and the heads' alternatives (2026-12-13): their verdict and reasons. */
  verdict?: 'go' | 'doubt' | 'against';
  reasons?: AskReason[];
}

/** A decision memo: the manager's estimate with its range, the cash it needs now, when it starts, and facts to compare. */
export interface OptionMemo {
  /** The manager's range for the weekly effect (USD; about 8 in 10 outcomes fall inside). */
  low: number;
  high: number;
  /** Cash needed now (USD): deposits, purchase prices, payments due. */
  cashNowUsd: number;
  /** When it starts (arrival, first flight, effective day). */
  startAt: SimTime;
  /** Facts for comparing (keys are labels in the screen: seats, fuelPerSeat, distanceKm …). */
  facts: Record<string, string | number>;
}

/** One line of a timetable package's preview: a flight before and after (empty = new or dropped). */
export interface TimetableChangeView {
  route: string;
  flight: string;
  before: string;
  after: string;
}

export interface Decision extends Proposal {
  by: 'manager' | 'player';
  decidedAt: SimTime;
  revealAt: SimTime;
}

/** A head's answer to a direction (2026-12-24). */
export interface DirectionAnswer {
  stance: 'agrees' | 'doubts' | 'objects';
  name: string;
  reasons: { key: string; params?: Record<string, number>; pro: boolean }[];
  /** What the head would rather do. */
  suggest?: Direction;
}
/** A direction the CEO gave a department, and how it worked out after a quarter. */
export interface DirectionState {
  to: Direction;
  since: SimTime;
  status: 'agreed' | 'halfway' | 'insisted' | 'objected';
  answer: DirectionAnswer;
  /** The watched figure in the 13 weeks before; after a quarter what it became and what the season alone would give. */
  before?: number;
  report?: { at: SimTime; after: number; expected: number; seasonal: boolean; verdict: 'helped' | 'little' | 'hurt' };
}

export interface SafetyState {
  /** 0–100, about 70 at a usual airline. */
  level: number;
  /** Measures and until when they run. */
  measures: Partial<Record<SafetyMeasure, SimTime>>;
  nextAudit: SimTime;
  lastAudit?: { at: SimTime; count: number };
  /** Open findings of the last audit. */
  findings?: { count: number; due: SimTime };
  /** The last events that damaged an aircraft (newest last), and the level at the start of each month. */
  log: { at: SimTime; kind: SafetyEvent; registration: string; hours: number }[];
  months: { start: SimTime; level: number }[];
}

export interface Management {
  /** Proposals about a route the CEO turned down (kind and target → when): not brought again for a while (2026-12-28). */
  declined?: Record<string, SimTime>;
  /** Posts filled by the head of another department (post → that department), and when that ends for an airline that
   * outgrew it (2026-12-24, engine/posts.ts). */
  shared?: Partial<Record<Department, Department>>;
  postsUntil?: SimTime;
  /** Directions in force, and objections waiting for the CEO's word (2026-12-24). */
  directions?: Partial<Record<Department, DirectionState>>;
  objections?: Partial<Record<Department, DirectionState>>;
  /** Yearly goals and budgets (2026-12-23), oldest first, and each month's market (fare level through fuel, demand). */
  budgets?: Budget[];
  market?: Record<string, [number, number]>;
  /** The biggest decisions of the last quarters, for the quarterly report (`decisions` only holds the last 60). */
  biggest?: ReportDecision[];
  /** The head of product's service reviews so far (2026-12-13: one class and flight length each time). */
  serviceReviews?: number;
  /** Ground extras reviewed so far (2026-12-22), to take them in turn. */
  groundReviews?: number;
  /** Mondays in a row each crew group ("station|family|role") has been more than needed (2026-12-19). */
  crewSurplus?: Record<string, number>;
  heads: Partial<Record<Department, Manager>>;
  delegation: Record<Department, Delegation>;
  candidates: Manager[];
  /** Heads waiting for the CEO's answer, and former heads (2026-12-24). */
  requests?: HeadRequest[];
  teams?: Partial<Record<Department, Team>>;
  alumni?: Alumnus[];
  /** Executive searches running (a headhunter looks for a department's head). */
  searches?: { dept: Department; readyAt: SimTime }[];
  proposals: Proposal[];
  /** Decisions the heads took alone since Monday (one message a week). */
  weekActed?: number;
  /** What each regular task of a department came to last time (2026-12-24): when, decisions taken, proposals made. */
  work?: Record<string, { at: SimTime; acted: number; proposed: number; note?: { key: string; pct: number } }>;
  /** The last decisions (newest last). */
  decisions: Decision[];
  /** When each route's fares were last reviewed; since when aircraft have stood idle. */
  reviewed: Record<string, SimTime>;
  idleSince: Record<string, SimTime>;
  /** Heads who left for another airline and weren't replaced yet: department → name (on Ops until someone is hired). */
  left?: Partial<Record<Department, string>>;
  /** The network head looks for a new route again on this day (agency crews booked for it arrive). */
  recheckOpen?: SimTime;
  /** The head of fleet's last monthly look at the fleet's future. */
  fleetReport?: FleetReviewReport;
  /** The last monthly management meetings (2026-12-08; newest last). */
  meetings?: MeetingReport[];
  /** Delegation of authority (2026-12-19): each department's limit (absent = standard). */
  limits?: Partial<Record<Department, AuthorityLimit>>;
  /** Set once old games' "after my OK" departments moved to "within limits". */
  authorityV?: number;
}

/** What the head of fleet's review found: needs looked at, proposals made, needs whose options were all too expensive, and
 * the best estimate seen (USD a week, null when nothing could be weighed). */
export interface FleetReviewReport {
  /** No growth because the flights don't earn enough (2026-12-29). */
  losing?: boolean;
  at: SimTime;
  needs: number;
  proposed: number;
  tooExpensive: number;
  bestUsd: number | null;
  /** The last look at long-range aircraft for the business plan (best estimate a week; null: no aircraft to be had, or no route it could fly pays). */
  long?: { at: SimTime; bestUsd: number | null; noRoute?: boolean };
}

/** A collective agreement with the pilots' or cabin crew's union in one country (Phase 8.2). */
export interface Agreement {
  country: string;
  group: 'pilots' | 'cabin';
  /** Pay level agreed, relative to the market (1 = market pay). */
  pay: number;
  /** The agreed raise for the second year, applied on `at`. */
  step?: { at: SimTime; factor: number; left?: number };
  /** Rosters agreed over the years (2026-12-27): + better (fewer hours), − more flexible. */
  roster?: number;
  /** Aircraft in the country promised until the agreement ends. */
  guarantee?: number;
  /** A yearly bonus from the airline's profit. */
  bonus?: true;
  /** Runs until (peace obligation until then). */
  until: SimTime;
  /** The crews' mood: −1 angry … 0 neutral … +1 content. */
  mood: number;
  talks?: WageTalks;
  /** Strikes announced or under way. */
  strikes: Strike[];
}

/** An offer to a union (2026-12-27): the yearly raise and what comes with it. */
export interface WageTerms {
  raise: number;
  /** Years the agreement runs (2 if absent). */
  years?: number;
  /** One-off payment on signing (share of a year's pay). */
  oneOff?: number;
  /** +1 better rosters, −1 more flexible ones. */
  roster?: number;
  /** The fleet in the country is kept (at least 90 %). */
  guarantee?: boolean;
  bonus?: boolean;
}
export interface WageTalks {
  opened: SimTime;
  round: number;
  /** The union's demand and the least it will accept (yearly raises, 0.04 = 4 %). */
  demand: number;
  floor: number;
  /** Inflation the talks start from. */
  inflation: number;
  /** The airline's best offer so far, as the union counts it (a yearly raise), and what it held. */
  offer?: number;
  terms?: WageTerms;
  /** What the union says would move it. */
  hint?: 'oneOff' | 'roster' | 'guarantee' | 'bonus';
  /** Strikes and warning strikes called in these talks. */
  actions?: number;
  /** When the next offer can be made. */
  nextRound: SimTime;
  /** Mediation under way until … (peace meanwhile), then the mediator's proposal waits for an answer. */
  mediationUntil?: SimTime;
  proposal?: number;
  proposalUntil?: SimTime;
}

export interface Strike {
  from: SimTime;
  until: SimTime;
  announced: SimTime;
  /** A warning strike (a few hours, part of the day's flights). */
  warning: boolean;
}

export type CrewRole = 'captain' | 'firstOfficer' | 'cabin';

/** Crews hired or retrained who start flying on `readyAt` (paid from now). */
export interface CrewBatch {
  role: CrewRole;
  /** Licence family (null for cabin crew). */
  family: string | null;
  count: number;
  readyAt: SimTime;
  source: 'hire' | 'rating' | 'upgrade' | 'agency' | 'cadet';
}

/** The crews of one station (hub or base). */
export interface StationCrew {
  pilots: Record<string, { captains: number; firstOfficers: number }>;
  cabin: number;
  /** Pay on top of the collective agreement (1–1.3; 0.8–1.3 relative to the market before Phase 8.2). */
  pay: number;
  pipeline: CrewBatch[];
  /** Of `pilots` and `cabin`, those on contract from an agency (dearer; ended first when no longer needed). */
  contract?: { pilots: Record<string, { captains: number; firstOfficers: number }>; cabin: number };
}

export interface AirlineCrew {
  stations: Record<string, StationCrew>;
  /** The HR department plans hiring and training automatically. */
  auto: boolean;
  /** Hires this month per station (the job market limits them). */
  hired: Record<string, { month: string; pilots: number; cabin: number; captains: number; rated: number; agencyPilots?: number; agencyCaptains?: number; agencyCabin?: number }>;
  /** Standby crews per day by "station|family" set by the player (crew duty limits, 2026-12-12); missing = default. */
  standby?: Record<string, number>;
  /** Share of crews on seasonal contracts, paid only while needed (2026-12-12); missing = the model's default. */
  seasonal?: number;
}

/** A base (Phase 7.4): an airport where aircraft and crews are stationed, with its own gates. */
export interface Base {
  airportId: string;
  openedAt: SimTime;
  gates?: { contact: number; remote: number };
}

export type LoungeQuality = 'standard' | 'premium' | 'flagship';

/** An own lounge: size in seats, quality, open from `readyAt` (built for `builtUsd`, prices of its year). */
export interface Lounge {
  airportId: string;
  seats: number;
  quality: LoungeQuality;
  readyAt: SimTime;
  builtUsd: number;
  /** Rooms and services (2026-12-26), and when it was last renewed (absent = when it opened). */
  features?: import('../data/lounges').LoungeFeature[];
  renewedAt?: SimTime;
}

/** Colour of a livery part: one of the three livery colours, white or dark grey. */
export type PaintSlot = 'p' | 's' | 'a' | 'w' | 'k';
export type FuselageStyle = 'plain' | 'cheatline' | 'belly' | 'twoTone' | 'sweep' | 'nose' | 'stripes' | 'full';
export type TailStyle = 'solid' | 'split' | 'stripes' | 'chevron' | 'band' | 'sweep' | 'disc' | 'gradient';
export type LiveryFont = 'sans' | 'bold' | 'italic' | 'serif' | 'mono' | 'wide';

/** A freehand stroke on the side view (coordinates in the 1000 × 320 drawing frame, x and y in turn). */
export interface Stroke {
  color: string;
  width: number;
  points: number[];
}

/** An airline livery (Phase 4.3): patterns and colours for every part, a logo, titles and an optional drawing layer. */
export interface Livery {
  /** Primary, secondary and accent colour (#rrggbb). */
  colors: [string, string, string];
  /** Colour of the fuselage under the patterns. */
  base: 'w' | 'grey' | 'metal' | 'p';
  fuselage: FuselageStyle;
  fuselageColor: PaintSlot;
  tail: TailStyle;
  engines: PaintSlot;
  logo:
    | { kind: 'none' }
    | { kind: 'symbol'; symbol: string; color: PaintSlot }
    | { kind: 'letters'; text: string; font: LiveryFont; color: PaintSlot }
    /** An uploaded picture, as a small data: URL (WebP or PNG). */
    | { kind: 'image'; image: string };
  titles: { text: string; font: LiveryFont; color: PaintSlot; size: 's' | 'm' | 'l'; position: 'front' | 'middle' } | null;
  drawing: Stroke[];
}

export interface Lease {
  lessor: string;
  /** Lease rent is agreed in US dollars, as is usual in the industry. */
  monthlyRent: Money;
  deposit: Money;
  startAt: SimTime;
  endAt: SimTime;
  /** The player was told the lease ends soon. */
  warned?: boolean;
  /** Maintenance reserves paid to the lessor per flight hour (USD), for the airframe checks (Phase 4.2). */
  reserveUsdPerFh?: number;
  /** A summer-only lease (2026-12-12): ends with the IATA summer, can't be extended. */
  summer?: boolean;
}

export type AircraftStatus = 'delivering' | 'active';

/** When a check was last done, and the aircraft's flight hours at that time. */
export interface CheckRecord {
  at: SimTime;
  fh: number;
}

/** Maintenance of one aircraft (Phase 4.2): flight hours, last checks, the next planned heavy check, downtime. */
export interface MaintState {
  /** Flight (block) hours since new. */
  fh: number;
  a: CheckRecord;
  c: CheckRecord;
  d: CheckRecord;
  /** The next heavy check, planned by the game (`moved` once the player chose the date). */
  plan?: { kind: 'C' | 'D'; start: SimTime; bookedAt: SimTime; moved?: boolean };
  /** In a check until `until` (flights are cancelled). */
  inCheck?: { kind: 'A' | 'C' | 'D'; until: SimTime; where: 'mro' | 'hangar' };
  /** Grounded by a technical failure (flights departing in this window are cancelled). */
  aog?: { from: SimTime; until: SimTime; hours: number; cause?: SafetyEvent };
  /** Heavy-check costs written off day by day until the next check of the kind (book currency). */
  amort?: { perDay: number; until: SimTime };
  /** Leased aircraft: maintenance reserves the lessor holds for this aircraft (USD). */
  reserves?: number;
  /** An A-check done overnight at the base (2026-12-10): the aircraft is free again at this time, so ops control gives it
   * no line leaving earlier that day. */
  nightCheck?: SimTime;
}

/** Contact gates at a station rented for years at a fixed rent (2026-12-29, gates.ts). */
export interface GateDeal {
  airportId: string;
  contact: number;
  years: import('../data/gates').GateDealYears;
  signedAt: SimTime;
  until: SimTime;
  /** Per gate and year (USD). */
  rentUsd: number;
}

/** A project of an airport (airportWorks.ts). */
export interface AirportWork {
  id: string;
  airportId: string;
  kind: import('../data/airportProjects').WorkKind;
  name?: string;
  status: 'planned' | 'building' | 'open' | 'refused';
  /** US dollars. */
  usd: number;
  /** Movements an hour gained (share of today's), contact gates, rise of the airport's charges. */
  slots: number;
  gates: number;
  rise: number;
  chance: number;
  announcedAt: SimTime;
  decisionAt?: SimTime;
  buildFrom?: SimTime;
  /** As planned; moves when a delay becomes known. */
  opensAt: SimTime;
  /** When it opened or was refused. */
  endedAt?: SimTime;
  courts?: number;
  /** A delay to come: not to be shown before `known`. */
  slip?: { months: number; dearer: number; knownAt: SimTime; known?: boolean };
  /** What the player's airlines said about it. */
  says?: Record<string, 'support' | 'oppose' | 'pay'>;
}
export interface AirportRoom {
  /** Share of movements gained, and how much of it was there before the last project. */
  slots: number;
  before: number;
  gates: number;
  charges: number;
  openedAt: SimTime;
}
export interface WorkStake {
  workId: string;
  airportId: string;
  share: number;
  usd: number;
  paidUsd: number;
  /** Paid so far in the books' currency. */
  price: number;
}

/** Something the airline runs itself at a station (facilities.ts). */
export interface Facility {
  id: string;
  airportId: string;
  kind: import('../data/facilities').FacilityKind;
  /** Cargo centre: thousand tonnes a year. */
  size?: import('../data/facilities').CargoSize;
  startedAt: SimTime;
  readyAt: SimTime;
  open?: boolean;
  /** Cargo centre: share of the own freight it can take. */
  fits?: number;
  /** Rest of the price, due when it opens (USD), and what was paid (books' currency). */
  dueUsd: number;
  price: number;
  /** Also works for other airlines, since then. */
  othersSince?: SimTime;
}

/** An own pier: paid while it is built, open from `opensAt`. */
export interface Pier {
  id: string;
  airportId: string;
  gates: number;
  style: import('../data/gates').PierStyle;
  /** The airline's part (1 = all of it, else built with the airport). */
  share: number;
  startedAt: SimTime;
  plannedAt: SimTime;
  /** The real day and the extra cost, shown once `known`. */
  opensAt: SimTime;
  overrun: number;
  known?: boolean;
  open?: boolean;
  /** The airline's part of the cost as planned, and what is paid so far (USD). */
  usd: number;
  paidUsd: number;
  /** Paid so far in the books' currency. */
  price: number;
}

/** An airline's own maintenance hangar (Phase 4.2). */
export interface Hangar {
  id: string;
  airlineId: string;
  airportId: string;
  size: 'narrow' | 'wide';
  /** Building cost (book currency), written off over its life from `readyAt`. */
  price: number;
  orderedAt: SimTime;
  readyAt: SimTime;
  /** Second payment made and in use. */
  ready?: boolean;
  /** Free bays also for other airlines, since then (2026-12-29). */
  othersSince?: SimTime;
}

/** An aircraft the airline owns (Phase 4.1): bought used or delivered from its own factory order. */
export interface Ownership {
  /** What it cost, in the book currency. */
  price: number;
  boughtAt: SimTime;
  /** Written off in a straight line down to this value (book currency) … */
  residual: number;
  /** … by this time. */
  writtenOffAt: SimTime;
}

/** A payment to the manufacturer for an aircraft on order (USD). */
export interface OrderPayment {
  due: SimTime;
  usd: number;
  kind: 'deposit' | 'predelivery' | 'balance';
  /** Paid amount in the book currency (set when paid). */
  paid?: number;
}

/** An aircraft ordered new from the factory (Phase 4.1). */
export interface FactoryOrder {
  orderedAt: SimTime;
  /** Agreed price (USD). */
  priceUsd: number;
  payments: OrderPayment[];
  /** Support agreed in a deal: a credit on delivery (USD). */
  creditUsd?: number;
}

/** Cabin classes: first, business, premium economy, economy. */
export type CabinClass = 'F' | 'J' | 'W' | 'Y';
/** Seat products (see cabins.ts): what a seat is, from an economy seat to a first-class suite. */
export type SeatProduct =
  | 'suite'
  | 'flat'
  | 'angled'
  | 'recliner'
  | 'euro'
  | 'premium'
  | 'economy'
  // 2026-12-22: more seat types.
  | 'slim'
  | 'couch'
  | 'cradle'
  | 'flatClose'
  | 'door';

/** One class of a cabin: its seat product, seat pitch in inches and number of seats. */
export interface CabinSection {
  cls: CabinClass;
  product: SeatProduct;
  pitch: number;
  seats: number;
  /** A named seat from a cabin programme (src/data/seatModels.ts), and how far it is made to the airline's wishes. */
  model?: string;
  finish?: import('../data/seatModels').SeatFinish;
}

/** A cabin layout, front to back (F, J, W, Y; each class at most once). */
export type CabinLayout = CabinSection[];

export type ProgrammeStage = 'design' | 'approval' | 'first' | 'rollout' | 'done' | 'stopped';
/** New seats or Wi-Fi for all aircraft of a type: ordered, approved, tried on one aircraft, then fitted one by one. */
export interface CabinProgramme {
  id: string;
  kind: 'seats' | 'wifi';
  typeId: string;
  name: string;
  /** Seats: the new cabin. Wi-Fi: what is fitted, and by whom. */
  cabin?: CabinLayout;
  hardware?: import('./onboard').Hardware;
  supplier?: string;
  stage: ProgrammeStage;
  startedAt: SimTime;
  /** End of the design stage, and the day the first aircraft goes in (as planned on signing, and as expected now). */
  designUntil: SimTime;
  plannedFirst: SimTime;
  expectedFirst: SimTime;
  /** The delay the makers will have (days), known to nobody before `delayKnownAt`. */
  delayDays: number;
  delayKnownAt: SimTime;
  /** Hangar lines working side by side, or 'checks': with each aircraft's next heavy check. */
  rollout: 'lines' | 'checks';
  lines: number;
  /** No aircraft goes in during the summer peak (15 June – 15 September). */
  restSummer: boolean;
  paused?: boolean;
  /** All aircraft of the type, also ones arriving later (absent: only the ones chosen). */
  all?: boolean;
  /** The standard layout it became (seats, once approved); the aircraft whose parts came late. */
  layoutId?: string;
  late?: string;
  /** Aircraft still to do, and those done. */
  queue: string[];
  done: string[];
  /** When each hangar line takes its next aircraft. */
  nextAt: SimTime[];
  /** One-off costs still to be shared out over the aircraft (book currency), the budget and what is spent (USD). */
  sharedLeft: number;
  budgetUsd: number;
  spentUsd: number;
  /** Set once told: no money for the next aircraft. */
  short?: boolean;
  endedAt?: SimTime;
}

/** One of an airline's standard layouts for an aircraft type (e.g. "A320 Europe"). */
export interface CabinStandard {
  id: string;
  typeId: string;
  name: string;
  cabin: CabinLayout;
}

/** Fares of the premium classes relative to their market fares (economy uses the route's fareFactor). */
export type ClassFares = Record<'W' | 'J' | 'F', number>;

/** Why an aircraft was planned in (fleet planning). */
export type PlanReason = 'more' | 'newRoute' | 'bigger' | 'smaller' | 'renewal' | 'startup' | 'growth' | 'commonality';
export interface AircraftPlan {
  reason: PlanReason;
  /** Its station (hub or base). */
  station: string;
  /** The full route it adds flights to ('more'). */
  routeId?: string;
  /** The new destination it is for ('newRoute'). */
  destinationId?: string;
  /** A start-up plan's routes for it, opened on arrival (the founders' plan). */
  destinations?: string[];
  /** Round trips a week planned for each of `destinations` (absent: as many as fit). */
  frequencies?: number[];
  /** Entry fare (of the market fare) planned for each of `destinations` (absent: the market fare). */
  fares?: number[];
  /** Season each of `destinations` flies in (2026-12-10; null = all year; absent: all all year). */
  seasons?: ('summer' | 'winter' | null)[];
  /** The exact route settings and timetable of each of `destinations` (2026-12-24; null: worked out when it opens). */
  open?: (import('./routeStart').PlannedRoute | null)[];
  /** Crews weren't there on arrival: the routes open on this day (agency crews booked). */
  retryAt?: SimTime;
  /** A replacement waits for its crews at most until this day (2026-12-24). */
  waitUntil?: SimTime;
  /** The aircraft whose flights it takes over and that then leaves the fleet ('bigger', 'smaller', 'renewal'). */
  replaces?: string;
}

export interface Aircraft {
  /** The base the aircraft is stationed at (Phase 7.4); absent = the hub. */
  baseId?: string;
  id: string;
  typeId: string;
  airlineId: string;
  registration: string;
  builtYear: number;
  /** Total seats (the sum of the cabin's classes). */
  seats: number;
  cabin: CabinLayout;
  status: AircraftStatus;
  deliveryAt: SimTime;
  /** Where the aircraft is (after delivery: the airline's hub). */
  locationId: string;
  /** Leased aircraft (since Phase 4.1 an aircraft is leased, owned or on order). */
  lease?: Lease;
  /** Owned aircraft. */
  owned?: Ownership;
  /** Ordered from the factory and not delivered yet (becomes `owned` on delivery). */
  order?: FactoryOrder;
  /** In the hangar for a cabin refit until this time (flights are cancelled). */
  refitUntil?: SimTime;
  /** Year the cabin was last refurbished (passengers judge the cabin's age; absent = as old as the aircraft). */
  cabinYear?: number;
  /** A cabin refurbishment waits for the next heavy check. */
  refurbishAtCheck?: boolean;
  /** Hush kit fitted: a Chapter 2 jet now meets Chapter 3 (Phase 12.3). */
  hushkit?: boolean;
  /** The player was warned of a coming noise ban (Phase 12.3). */
  noiseWarned?: boolean;
  /** Passenger-to-freighter conversion (Phase 11.5b): a shop slot from `startAt`, back as `toTypeId` at `until`; the
   * price (USD) was paid when the slot was booked (`paid` in the book currency, added to the book value when done). */
  /** No buyer at auction, or taken back (2026-12-30): not again so soon. */
  auctionedAt?: SimTime;
  conversion?: { toTypeId: string; shop: string; startAt: SimTime; until: SimTime; costUsd: number; paid?: number; started?: boolean };
  /** Refit costs written off day by day (book currency), until `until`. */
  cabinDepreciation?: { perDay: number; until: SimTime };
  /** Checks, failures and reserves (Phase 4.2; set when the aircraft enters service). */
  maint?: MaintState;
  /** The airline livery (index into `Airline.liveries`) the aircraft wears (Phase 4.3; set on delivery). */
  paint?: number;
  /** In the paint hangar until this time (flights are cancelled). */
  paintUntil?: SimTime;
  /** Repaint into the current livery during the next C- or D-check (no extra days). */
  repaintAtCheck?: boolean;
  /** A spare aircraft (2026-12-08): no rotation of its own; ops control uses it when another aircraft of its subfleet
   * at its base is late, broken or in a check. */
  spare?: boolean;
  /** Its engines where the type has a choice (e.g. "PW1100G" or "LEAP-1A"; absent = picked by the makes' shares). */
  engine?: string;
  /** On the ground by an authority's order or an engine inspection since a day (2026-12-13). */
  grounding?: { id: string; since: SimTime };
  /** Winter work (2026-12-12): parked or sub-leased to another airline for the IATA winter (rent USD a month). */
  winter?: { kind: 'park' | 'sublease'; crisis?: boolean; from: SimTime; until: SimTime; rentUsd?: number; lessee?: string };
  /** Seat covers, light and colours fitted by the player (2026-12-26; absent = usual for the airline, light as built). */
  look?: import('../data/cabinLook').CabinLook;
  /** Wi-Fi and entertainment fitted by the player (2026-12-13; absent = typical for the airline's model and year). */
  onboard?: import('./onboard').Hardware;
  /** Wi-Fi/entertainment to be fitted at the next heavy check. */
  onboardAtCheck?: { wifi: import('../data/onboard').WifiLevel; ife: import('../data/onboard').IfeLevel };
  /** Fitting costs written off day by day (book currency), until `until`. */
  onboardDepreciation?: { perDay: number; until: SimTime };
  /** Upgrade kits fitted, or waiting for the next heavy check (2026-12-22; src/data/upgrades.ts), and their write-off. */
  upgrades?: string[];
  upgradesAtCheck?: string[];
  upgradeDepreciation?: { perDay: number; until: SimTime };
  /** Its standard cabin layout (Airline.layouts), and whether it gets it at the next heavy check (2026-12-08). */
  layoutId?: string;
  refitAtCheck?: boolean;
  /** What the head of fleet got this aircraft for (fleet planning): on arrival it takes the flights of the aircraft it
   * replaces, or the head of network plans its flights. */
  plan?: AircraftPlan;
}

/** A used aircraft for sale (Phase 4.1). */
export interface SaleOffer {
  id: string;
  typeId: string;
  seller: string;
  builtYear: number;
  seats: number;
  cabin: CabinLayout;
  priceUsd: number;
  /** Days for the inspection, paperwork and repaint until it flies for you. */
  deliveryDays: number;
  expiresAt: SimTime;
}

/** A sale of used aircraft by auction (2026-12-30, auctions.ts). */
export interface AuctionLot {
  id: string;
  /** open: rounds in the room, everybody sees the highest bid; sealed: one secret bid each. */
  kind: 'open' | 'sealed';
  /** failed / court: an airline that closed or shrinks in court; lessor; airline (renewing its fleet); own: the player's. */
  why: 'failed' | 'court' | 'lessor' | 'airline' | 'own';
  seller: string;
  typeId: string;
  count: number;
  builtYear: number;
  seats: number;
  cabin: CabinLayout;
  /** The first offer (open) or the seller's minimum (sealed), for all aircraft together (USD). */
  floorUsd: number;
  deliveryDays: number;
  listedAt: SimTime;
  /** Bids are opened, or the auction begins. */
  closesAt: SimTime;
  /** The player follows it. */
  watch?: boolean;
  /** The head of fleet has looked at it. */
  hinted?: boolean;
  /** The inspection's report arrives (its result: `conditionOf` in auctions.ts, only to be shown from then on). */
  inspectAt?: SimTime;
  /** The player's secret bid, or the most somebody may bid for them in the room. */
  bid?: { airlineId: string; usd: number; depositUsd: number; plan?: AircraftPlan; fit?: { name: string; cabin: CabinLayout } };
  /** The room, once the auction has begun. Other bidders' limits are secret: never show them. */
  room?: AuctionRoom;
  /** The player's own aircraft. */
  own?: { airlineId: string; aircraftId: string };
}

export interface AuctionRoom {
  priceUsd: number;
  /** Who leads: a bidder's name, or null for the player. */
  leader: string | null;
  bidders: { name: string; kind: 'airline' | 'lessor' | 'breaker'; limitUsd: number; out?: boolean }[];
  round: number;
  log: { who: string | null; usd: number; out?: boolean }[];
}

/** How a sale ended (the last ones the player had to do with, or airlines' ends). */
export interface AuctionResult {
  at: SimTime;
  lotId: string;
  kind: AuctionLot['kind'];
  why: AuctionLot['why'];
  seller: string;
  typeId: string;
  count: number;
  builtYear: number;
  /** null: nobody bid enough. */
  winner: string | null;
  usd: number;
  /** The player's highest bid, and whether it won. */
  yourUsd?: number;
  won?: boolean;
  /** The next best bid. */
  nextUsd?: number;
}

export interface LeaseOffer {
  id: string;
  typeId: string;
  lessor: string;
  builtYear: number;
  seats: number;
  /** The layout of the aircraft's previous operator (can be changed for free before delivery). */
  cabin: CabinLayout;
  monthlyRent: Money;
  deposit: Money;
  termMonths: number;
  /** Days from signing until the aircraft arrives in your colours. */
  deliveryDays: number;
  /** The offer is withdrawn at this time. */
  expiresAt: SimTime;
}

/** A scheduled connection from the hub, flown as round trips by one aircraft. */
export interface Route {
  /** Announced closing: tickets are sold only for flights before this day (2026-12-23). */
  closesAt?: SimTime;
  id: string;
  airlineId: string;
  originId: string;
  destinationId: string;
  distanceKm: number;
  aircraftId: string;
  /** Round trips per week. */
  frequency: number;
  /** Economy fare relative to the market fare (1 = market fare, 0.8 = 20 % cheaper). */
  fareFactor: number;
  /** Premium classes' fares relative to their market fares. */
  classFares: ClassFares;
  /** Outbound flight number (odd, e.g. 101); the return flight is the next number. */
  flightNumber: number;
  openedAt: SimTime;
  /** When the player, the founders or a manager last decided this route's timetable / fares (2026-12-13): managers
   * leave a fresh decision alone for a while (see `protectedRoute` in managers.ts). */
  decidedAt?: SimTime;
  faresAt?: SimTime;
  /** Seats each fare bucket may sell, as a share of the cabin (Phase 9.3; per class and bucket id; null = no limit). */
  bucketLimits?: Partial<Record<CabinClass, Record<string, number | null>>>;
  /** This route's own onboard service per class (2026-12-22; absent = the airline's standard). */
  service?: RouteService;
  /** The airline's own named product flown here instead of the standard one, per class (2026-12-26). */
  products?: Partial<Record<CabinClass, string>>;
  /** This route's own overbooking per cabin (2026-12-12; absent = the airline's). */
  overbook?: Partial<Record<CabinClass, import('../data/fares').OverbookLevel>>;
  /** A charter route (Phase 11.4): the contract it flies for. It exists only while the contract's flights operate,
   * sells no tickets and carries no connecting passengers; the tour operator pays per flight. */
  charter?: string;
  /** Seasonal route (2026-12-10): flies only in this IATA season (and period inside it); absent = all year. */
  season?: RouteSeason;
  /** A freighter route (Phase 11.5b): flown by freighters, carries freight only; optionally with one stop on the way
   * (out: origin → via → destination, back the other way round). `distanceKm` is then the distance flown. */
  freight?: { viaId?: string };
}

/** A product the airline created itself: what isn't set follows the standard product of its class. */
export interface NamedProduct {
  id: string;
  name: string;
  cls: CabinClass;
  meals?: Partial<Record<import('../data/onboard').Band, import('../data/onboard').MealLevel>>;
  drinks?: Partial<Record<import('../data/onboard').Band, import('../data/dining').DrinkLevel>>;
  menu?: import('../data/dining').MenuLevel;
  style?: import('../data/dining').ServiceStyle;
  crew?: import('../data/crewService').CareLevel;
  kit?: import('../data/onboard').KitLevel;
  ground?: Partial<Record<import('../data/ground').GroundExtra, import('../data/ground').GroundMode>>;
  extras?: Partial<Record<import('../data/onboardSales').SaleExtra, import('../data/onboardSales').SaleMode>>;
}
/** A catering contract (2026-12-26): price against local caterers, from `since` until `until`. */
export interface CateringContract {
  id: string;
  since: SimTime;
  until: SimTime;
  price: number;
  /** The kitchen knows the airline (renewed or long there): no rough first weeks. */
  settled?: boolean;
  warned?: boolean;
}
export interface ProductBook {
  /** Names the player gave the standard products ("Y|near" …). */
  names?: Record<string, string>;
  own?: NamedProduct[];
}

/** A route's own meals per class and kits for premium classes (2026-12-22); classes not set follow the airline. */
export interface RouteService {
  meals?: Partial<Record<CabinClass, import('../data/onboard').MealLevel>>;
  kits?: Partial<Record<'J' | 'F', import('../data/onboard').KitLevel>>;
}

/** When a seasonal route flies: an IATA season, optionally only between two dates ("MM-DD") inside it. */
export interface RouteSeason {
  kind: 'summer' | 'winter';
  from?: string;
  until?: string;
}

/**
 * One round trip in the timetable: outbound from the hub at a local time on some weekdays, a ground time at the
 * destination, and the return flight (flight number + 1).
 */
export interface FlightPair {
  id: string;
  airlineId: string;
  routeId: string;
  aircraftId: string;
  /** Outbound flight number (odd); the return flight is the next number. */
  flightNumber: number;
  /** Outbound departure, minutes after midnight hub local time. */
  dep: number;
  /** Weekdays of the outbound departure, bit 0 = Monday … bit 6 = Sunday. */
  days: number;
  /** Minutes on the ground at the destination before the return flight. */
  groundMin: number;
  /** Fares of the outbound and the return flight relative to the route's fares (1 = route fare): airlines price each
   * flight by its time, e.g. a Friday-evening or early business flight dearer, a late or very early one cheaper. */
  fares?: [number, number];
  /** Dates (00:00 UTC of the outbound's day) on which this flight rests, e.g. Christmas Eve (2026-12-23). */
  off?: SimTime[];
}

/** The next IATA season's timetable, planned ahead (2026-12-23): complete new flights of the routes that change. */
export interface SeasonPlan {
  /** The season's first day. */
  start: SimTime;
  routes: Record<string, FlightPair[]>;
  /** A real airline's own season schedule: its slots are historic rights. */
  historic?: boolean;
  /** Slot requests handed in, answered by the airports, tickets on sale. */
  submittedAt?: SimTime;
  answeredAt?: SimTime;
  publishedAt?: SimTime;
  /** Flights that got another time (`from`/`to`, local minutes) or none. */
  answers?: { pairId: string; airportId: string; from?: number; to?: number }[];
  /** Slots reserved for the season beyond those held: airport → per hour of the week. */
  slots?: Record<string, number[]>;
}

/** An extra round trip on one date (2026-12-23), outside the weekly timetable. `days` holds only its weekday. */
export interface ExtraFlight extends FlightPair {
  date: SimTime;
}

/** Profit-and-loss lines in the airline's book currency (costs are positive numbers). */
export interface PnlLines {
  revenue: number;
  fuel: number;
  crew: number;
  maintenance: number;
  airport: number;
  handling: number;
  navigation: number;
  distribution: number;
  lease: number;
  /** Head office, IT, marketing, insurance. */
  overhead: number;
  /** Catering, amenities and lounges (Phase 2 cabins). */
  service: number;
  /** Write-off of investments: owned aircraft and cabin refits. */
  depreciation: number;
  /** Losses on selling or scrapping aircraft (gains are negative). */
  disposals: number;
  /** Compensation and care for passengers of cancelled flights (Phase 4.2). */
  disruption: number;
  /** Frequent-flyer programme: running costs, status perks, group fees, minus partner income (Phase 9.4). */
  loyalty?: number;
  /** Marketing campaigns on top of everyday advertising (2026-12-30). */
  marketing?: number;
  /** The own holiday company: hotels, transfers, selling, its office (2026-12-31). */
  holidayCosts?: number;
  /** Part of the revenue: hotels and transfers sold by the own holiday company. Not a cost. */
  holidays?: number;
  /** Part of the revenue: a bank's payments for the airline's credit card (2026-12-31). Not a cost. */
  cards?: number;
  /** Part of the revenue: rent for aircraft leased out to other airlines (2027-01-01). Not a cost. */
  rentals?: number;
  /** Interest paid on loans and bonds minus interest earned on cash (Phase 10.1). */
  interest?: number;
  /** Losses minus gains on fuel and currency hedges, including option premiums (Phase 10.2). */
  hedging?: number;
  /** Other airlines: dividends and subsidiaries' results (income negative), integration costs (Phase 10.5). */
  investments?: number;
  /** Emissions trading, CORSIA offsets and the SAF premium (Phase 12.2). */
  climate?: number;
  /** Manufacturers' compensation for grounded aircraft (income, negative; 2026-12-13). */
  manufacturer?: number;
  /** Corporate income tax (Hardcore, Phase 12.4). Not part of the operating costs: the result after tax subtracts it. */
  tax?: number;
  /** Part of the revenue: extras sold (bags, seats, food; Phase 11.2). Not a cost. */
  ancillary?: number;
  /** Part of the revenue: paid by tour operators and airlines for charters, seat blocks and ACMI (Phase 11.4). Not a cost. */
  charter?: number;
  /** Part of the revenue: freight carried (Phase 11.5). Not a cost. */
  cargo?: number;
  /** Airport charges not paid and marketing money thanks to airport incentives (already in the airport line; 2026-12-13). */
  incentives?: number;
}

/** One flight of the day as it really goes (Phase 9.1): scheduled UTC times, delays, what happened. */
export interface OpsFlight {
  airlineId: string;
  routeId: string;
  pairId: string;
  dir: 0 | 1;
  aircraftId: string;
  flightNumber: number;
  fromId: string;
  toId: string;
  /** Scheduled departure and arrival (UTC). */
  dep: SimTime;
  arr: SimTime;
  /** Minutes late at departure and arrival (arrival can be negative: early). */
  depDelay: number;
  arrDelay: number;
  cause: DelayCause | null;
  /** What began it, for a delay carried over from earlier flights or into a night ban (2026-12-28). */
  root?: DelayCause;
  status: 'ok' | 'diverted' | 'cancelled';
  /** Why it was cancelled (maintenance, technical, closure, crew, strike, curfew, noAircraft). */
  reason?: string;
  /** The rotation it belongs to (the timetable's aircraft) when another aircraft flies it (2026-12-08). */
  line?: string;
  /** Flown by an aircraft swapped in on the day by ops control, or by a wet-leased aircraft. */
  swapped?: boolean;
  wet?: boolean;
  divertedTo?: string;
  /** Passengers and transfer passengers expected (last week's average per flight). */
  pax: number;
  transfer: number;
  /** How bad the weather was at departure and arrival (0 fine … 1 very bad). */
  weather?: [number, number];
  /** Which weather it was at each end (detailed weather, 2026-12-12; null = none). */
  wx?: [WxKind | null, WxKind | null];
  /** De-iced before departure (snow). */
  deiced?: boolean;
  /** Crew duty limits on the day (2026-12-12): the captain extended the duty, or a standby crew took over. */
  duty?: 'discretion' | 'standby';
  /** What the flight really carried and earned (book currency; Phase 9.2), known after the day. */
  econ?: FlightEcon;
  /** Its delay costs, care, compensation, diversion and missed connections (book currency), known after the day. */
  disruption?: number;
}

export interface FlightEcon {
  seats: number;
  pax: number;
  transfer: number;
  revenue: number;
  classes: Partial<Record<CabinClass, ClassStats>>;
  /** Costs caused by the flight (fuel, maintenance, airport, handling, navigation, distribution, service). */
  costs: Record<string, number>;
  /** Seats sold per class and fare bucket, and the booking curve (days before departure → seats; Phase 9.3). */
  buckets?: Partial<Record<CabinClass, Record<string, number>>>;
  curve?: Record<string, number>;
  /** Freight carried (Phase 11.5): tonnes, space (tonnes) and revenue (book currency; part of `revenue`). */
  cargo?: { tonnes: number; capacity: number; revenue: number };
  /** Boarding (2026-12-12): no-shows, upgrades, volunteers, denied boarding and their cost (book currency). */
  boarding?: Boarding;
  /** Passengers and ticket revenue (book currency) by kind of traveller (2026-12-22). */
  mix?: TravellerMix;
}

export interface Boarding {
  noShows: number;
  upgrades: number;
  volunteers: number;
  denied: number;
  cost: number;
}

export interface OpsState {
  /** The UTC day of `flights`. */
  day: SimTime;
  flights: OpsFlight[];
  /** The day before (for the screens). */
  prev: OpsFlight[];
  /** The last seven days' flights, settled (Phase 9.2; newest last). */
  history?: OpsFlight[];
  /** When each aircraft is ready again after its last flight of the day (delays carried into the next morning). */
  ready: Record<string, SimTime>;
  /** What began the delay an aircraft carries (2026-12-28). */
  roots?: Record<string, DelayCause>;
  /** Ops control (2026-12-08): which aircraft flies each rotation on a day (by UTC day, then by the rotation's own
   * aircraft). Absent = every rotation flies on its own aircraft. */
  lines?: Record<string, Record<string, LineDay>>;
  /** Aircraft covering for one with a technical failure, until it is repaired. */
  covers?: { aircraftId: string; by: string; from: SimTime; until: SimTime }[];
}

/** One line's day: the aircraft flying it (an aircraft id, "wet" for a wet-leased one, "none" = cancelled). Since
 * 2026-12-10 ops control gives every line a tail each day (tail assignment), not only when its own aircraft is out. */
export interface LineDay {
  tail: string;
  /** Why the line has no aircraft of its own subfleet (maintenance, technical, other, noAircraft): set on wet-leased or
   * cancelled lines. Before 2026-12-10 also on lines flown by another aircraft because their own was out. */
  reason?: string;
}

export interface RouteStats {
  flights: number;
  seats: number;
  pax: number;
  revenue: number;
  /** Costs caused by flying the route (fuel, maintenance, fees, handling, sales); no crew or lease. */
  directCosts: number;
  /** Available seat-km (seats × distance) and revenue passenger-km (Phase 1.5; missing in older periods). */
  ask?: number;
  rpk?: number;
  /** Block hours flown. */
  blockHours?: number;
  /** Passengers who changed planes at the hub (Phase 6.1; missing in older periods). */
  transfer?: number;
  /** Seats, passengers and revenue per cabin class (Phase 2 cabins; missing in older periods). */
  classes?: Partial<Record<CabinClass, ClassStats>>;
  /** Punctuality (Phase 9.1): flights operated with a known arrival, of them within 15 minutes, minutes late in all,
   * diverted flights, delay minutes by cause. */
  opsFlights?: number;
  onTime?: number;
  delayMin?: number;
  diverted?: number;
  causes?: Partial<Record<DelayCause, number>>;
  /** Freight (Phase 11.5): tonnes carried, tonnes of space, revenue (part of `revenue`). */
  cargoT?: number;
  cargoCap?: number;
  cargoRevenue?: number;
  /** Boarding (2026-12-12): booked passengers who didn't turn up, moved up a cabin, volunteered for a later flight,
   * denied boarding. */
  noShows?: number;
  upgrades?: number;
  volunteers?: number;
  denied?: number;
  /** Passengers and ticket revenue by kind of traveller (2026-12-22; missing in older periods). */
  mix?: TravellerMix;
}

export interface ClassStats {
  seats: number;
  pax: number;
  revenue: number;
}

/** Why passengers travel (2026-12-22): business travellers, holidaymakers and people visiting friends or family
 * (leisure; award passengers and tour operators' seat blocks count here), and connecting passengers changing planes. */
export type TravellerKind = 'business' | 'leisure' | 'transfer';

/** Passengers and ticket revenue (fares only: no extras, freight or charter money) by kind of traveller. */
export interface TravellerMix {
  pax: Record<TravellerKind, number>;
  revenue: Record<TravellerKind, number>;
}

/**
 * Passengers' experience summed over a week (each value × passengers): their seat compared with what the class
 * normally offers, the aircraft's age, value for money and how crowded the cabin was. 60 = as expected.
 */
export interface ExperienceSums {
  pax: number;
  product: number;
  age: number;
  value: number;
  crowd: number;
  /** Cancelled flights (Phase 4.2; missing in older weeks). */
  disruption?: number;
  /** On the ground (Phase 7.3): gate or bus, lounge (missing in older weeks). */
  ground?: number;
}

/** What passengers think of an airline (Phase 2): reputation from experience, awareness from being seen. */
export interface Reputation {
  /** Brand reputation 0–100 (60 = neutral). */
  score: number;
  /** Ratings per class 0–100 (missing until somebody flew it). */
  classes: Partial<Record<CabinClass, number>>;
  /** How well known the airline is in its markets (0–1). */
  awareness: number;
  /** The running week and the last complete week. */
  week: Partial<Record<CabinClass, ExperienceSums>>;
  lastWeek: Partial<Record<CabinClass, ExperienceSums>>;
  /** Weekly values, oldest first (two years). */
  history: { start: SimTime; score: number; awareness: number }[];
}

/** One week (Monday to Sunday, UTC) of an airline's accounts. */
export interface PnlWeek {
  start: SimTime;
  lines: PnlLines;
  routes: Record<string, RouteStats>;
}

export interface AirlineFinance {
  week: PnlWeek;
  /** Completed weeks, oldest first (the last two years). */
  history: PnlWeek[];
  /** The running calendar month (UTC). */
  month: PnlWeek;
  /** Completed months, oldest first (kept for the whole game: quarters and years are built from them). */
  months: PnlWeek[];
}

/**
 * What the AI airlines have changed compared with the real-world data (Phase 2.1b). Only changes are stored:
 * the unchanged networks stay in the read-only data files, so saves stay small.
 */
export interface AiRouteState {
  weeklyAB: number;
  weeklyBA: number;
  /** Fare relative to the market fare. */
  fare: number;
  /** The airline stopped flying this route. */
  closed?: boolean;
  /** A route the airline opened during the game (not in the real-world data). */
  added?: boolean;
  /** Monthly reviews in a row with losses (the airline gives up after a few, depending on its type). */
  badReviews: number;
  /** The airline already added flights to defend this route against the player. */
  defended?: boolean;
  /** Weekly flights before the airline began adding flights to a full, profitable route it shares with the player. */
  grownFrom?: number;
  /** Flights a week (both ways) the route had when the AI first changed it (0 for routes opened in the game): what it
   * adds beyond takes slots and crews (2026-12-13). */
  base?: number;
  since: SimTime;
}

export interface AiAirlineState {
  /** 'player': taken over by the player (Phase 6.2), flown by them instead of the AI. */
  status: 'active' | 'bankrupt' | 'player';
  /** Rolling profit margin of the airline's network (−1 … +1). */
  health: number;
  /** Routes settled for a year are reviewed a third a month: each third's profit against the real starting point,
   * revenue and profit (USD a week) at its last review (2026-12-22). */
  settled?: [number, number, number][];
  /** Punctuality against its usual level, from the weather, strikes and congestion at its hubs, about the last half year
   * (−0.3 … +0.1; 2026-12-13). */
  punctual?: number;
  /** Block hours a week of extra flying started this month (limited by the pilots it can hire). */
  grown?: { month: number; hours: number };
  since?: SimTime;
  /** In trouble (engine/rivalFailures.ts, 2026-12-26). Money worries built up over the last months (0…1). */
  strain?: number;
  /** In court protection from its creditors, and until when. */
  court?: { since: SimTime; until: SimTime };
  /** Share of its flights it has given up. */
  cut?: number;
  /** Out of danger until (new money from the state or the court's plan), and when the state last saved it. */
  safeUntil?: SimTime;
  aided?: SimTime;
  /** Closed: share of its flights the others on its routes have taken over. */
  refilled?: number;
}

/** Slots held at one coordinated airport (Phase 7.2), per hour of the week (local time, Monday 00–01 = 0). */
export interface SlotHolding {
  held: number[];
  /** Slots of each hour used, added up week by week this season (use it or lose it). */
  used: number[];
  weeks: number;
  /** Slots asked for in the next season's allocation. */
  requests: number[];
}

/** An order of a rival airline: `years` = how long its deliveries take from `from` on (2026-12-22). */
export interface RivalOrder {
  type: string;
  count: number;
  done: number;
  from: SimTime;
  years: number;
  /** Placed during the game (else from the real order book). */
  own?: boolean;
}
/** A rival's fleet as it develops in this game (engine/rivalFleets.ts): replaced, never changed in place. */
export interface RivalFleet {
  /** Quarter of its last review. */
  quarter: number;
  /** Average age at the start (years). */
  age0: number;
  /** Aircraft the airline wants. */
  target: number;
  /** [type, year built, aircraft] */
  fleet: [string, number, number][];
  book: RivalOrder[];
  /** Points passengers give for a younger (or take for an older) fleet than at the start. */
  youth?: number;
}

export interface AiState {
  /** Key: "airline|A|B" with A < B (airport ids). */
  routes: Record<string, AiRouteState>;
  /** Routes opened during the game, by airport pair "A|B": airline ids. */
  added: Record<string, string[]>;
  airlines: Record<string, AiAirlineState>;
  /** Fictional airlines founded during the game (Phase 6.4), by id ("*S1" …). */
  startups?: Record<string, StartupAirline>;
  /** Share of each rival's flying lost to fleet groundings this week (2026-12-13). */
  grounded?: Record<string, number>;
  /** Rivals' fleets and order books from Oct 2026 on (2026-12-22). */
  fleets?: Record<string, RivalFleet>;
}

export const emptyAi = (): AiState => ({ routes: {}, added: {}, airlines: {} });

export type WorldEventKind =
  | 'recession' | 'fuelShock' | 'pandemic' | 'pandemicSevere'
  | 'volcano' | 'airspace' | 'atcStrike' | 'airportStrike' | 'winterStorm' | 'hurricane' | 'typhoon'
  // Real history (Phase 5.2): travellers staying away, flight bans between countries, other airport closures, milestones.
  | 'crisis' | 'flightBan' | 'disruption' | 'milestone';

/** Something happening in the world (Phase 5.1): where, from when until when, and how strong. */
export interface WorldEvent {
  id: string;
  kind: WorldEventKind;
  start: SimTime;
  end: SimTime;
  /** Economy and health events: the continents hit (all = worldwide). */
  continents?: string[];
  /** Closures: whole countries … */
  countries?: string[];
  /** … or single airports. */
  airports?: string[];
  /** Strength 0–1: the demand drop at its worst, the fuel price rise, or the share of flights cancelled. */
  depth: number;
  /** A name for the news (e.g. the volcano). */
  label?: string;
  /** Real events (Phase 5.2): the id in the history data (its name and text are translated under `hist.<id>`). */
  historic?: string;
  /** Strength over time as [time, 0–1] points instead of the standard shape. */
  profile?: [SimTime, number][];
  /** Flight bans: only flights to/from these countries. */
  pairWith?: string[];
  /** Demand effect only inside the area (no global spill-over). */
  local?: boolean;
  /** Still going on when the real data ends: its end date in this game is not shown to the player. */
  openEnded?: boolean;
}

/** The simulated world after the real data ends (Phase 5.1). */
export interface WorldState {
  /** Jet fuel spot price (USD per gallon). */
  fuel: number;
  /** Weekly fuel prices, oldest first (ten years). */
  fuelHistory: [SimTime, number][];
  /** Exchange rates against the US dollar when the simulation started (currencies drift back towards them). */
  fxBase: Record<string, number>;
  /** US dollars per euro at each month start, oldest first. */
  fxHistory: [SimTime, number][];
  /** Events running now and those of the last two years. */
  events: WorldEvent[];
  /** Carbon prices after the real data (Phase 12.2): EU and UK allowances, CORSIA units. */
  carbon?: { euaEur: number; ukaGbp: number; corsiaUsd: number };
}

/** Things that will happen at a fixed time. Processed in time order by advance(). */
export type ScheduledEvent =
  | { at: SimTime; seq: number; kind: 'monthStart' }
  | { at: SimTime; seq: number; kind: 'dayStart' }
  | { at: SimTime; seq: number; kind: 'delivery'; aircraftId: string }
  | { at: SimTime; seq: number; kind: 'refitDone'; aircraftId: string }
  | { at: SimTime; seq: number; kind: 'shopDone'; aircraftId: string }
  | { at: SimTime; seq: number; kind: 'checkDone'; aircraftId: string }
  | { at: SimTime; seq: number; kind: 'failure'; aircraftId: string }
  | { at: SimTime; seq: number; kind: 'hangarReady'; hangarId: string }
  | { at: SimTime; seq: number; kind: 'repaintDone'; aircraftId: string }
  | { at: SimTime; seq: number; kind: 'loungeReady'; airlineId: string; airportId: string };

/** A line in the ops message log. The screen translates `kind` and fills in `params`. */
export interface GameMessage {
  id: number;
  at: SimTime;
  airlineId: string | null;
  kind:
    | 'planGoalReached' | 'planEnded'
    | 'dealOffers' | 'dealAnswers' | 'dealFinal' | 'dealExpired'
    | 'founded' | 'startupNoPlan' | 'noProfitableRoute' | 'subsidiaryFounded' | 'subsidiaryHandover' | 'certificateReady' | 'groupTransfer' | 'groupAircraft' | 'groupSupport' | 'takenOver' | 'takeoverRoutes' | 'subsidiaryJoined' | 'startupFounded' | 'slotsBought' | 'slotSeason' | 'gatesRented' | 'loungeOrdered' | 'loungeReady' | 'baseOpened' | 'crewReady' | 'crewLeft' | 'crewCancellations' | 'flightDiverted' | 'loyaltyMilestone' | 'loanTaken' | 'loanRepaid' | 'insolvencyWarning' | 'bankrupt' | 'saleLeaseback' | 'hedgeSettled' | 'marginCall' | 'ipoDone' | 'sharesIssued' | 'dividendPaid' | 'sharesBoughtBack' | 'ceoGrant' | 'ownTrade' | 'modelSwitch' | 'leverChanged' | 'timetableApplied' | 'timetableFailed' | 'extraCancelled' | 'scheduleChanged' | 'seasonSubmitted' | 'seasonAnswers' | 'seasonOnSale' | 'allianceApplied' | 'allianceInvited' | 'allianceRejected' | 'allianceJoining' | 'allianceJoined' | 'allianceLeft' | 'ownAllianceFounded' | 'ownAllianceJoined' | 'codeshareSigned' | 'codeshareEnded' | 'stakeDisclosed' | 'stakeNews' | 'takeoverOffered' | 'offerFailed' | 'reviewPhase2' | 'takeoverProhibited' | 'takeoverDone' | 'airlineMerged' | 'aiTakeover' | 'stakeTendered' | 'delisted' | 'bidReceived' | 'bidFailed' | 'airlineSold' | 'boardReview' | 'boardWarning' | 'boardTargets' | 'ceoDismissed' | 'jobCall' | 'jobOffer' | 'jobNo' | 'jobLapsed' | 'jobLeak' | 'capitalInjection' | 'talksOpened' | 'unionAnswer' | 'agreementSigned' | 'staffBonus' | 'guaranteeBroken' | 'hrOffer' | 'strikeAnnounced' | 'strikeCancellations' | 'mediationStarted' | 'mediationProposal' | 'mediationRejected' | 'directionReport' | 'headCareer' | 'safetyEvent' | 'safetyAudit' | 'auditLate' | 'postsOutgrown' | 'postsEnded' | 'headAsks' | 'budgetProposed' | 'budgetApproved' | 'yearReview' | 'managerHired' | 'managerLeft' | 'headhuntDone' | 'managerActions' | 'proposalsWaiting' | 'leaseSigned' | 'delivered' | 'rentPaid' | 'cashNegative' | 'routeOpened' | 'routeClosed' | 'weekReport'
    // AI airlines (2.1b): reactions on the player's routes and world news (airlineId null).
    | 'rivalOrder' | 'rivalNewType' | 'rivalLastOf'
    | 'rivalsCut' | 'rivalsBack' | 'aiFare' | 'aiFrequency' | 'aiEnter' | 'aiExit' | 'aiNewRoute' | 'aiBankrupt' | 'aiCourt' | 'aiCourtOut' | 'aiRescued' | 'stakeDiluted'
    // Cabins (Phase 2).
    | 'cabinChanged' | 'refitStarted' | 'refitDone' | 'cabinRefurbished' | 'brandFalling'
    // Buying and selling (Phase 4.1).
    | 'ordered' | 'orderPayment' | 'orderCancelled' | 'fleetOrdered' | 'optionFirmed' | 'optionLapsed' | 'bought' | 'sold' | 'scrapped'
    | 'auctionAnnounced' | 'auctionHint' | 'inspectionReady' | 'auctionToday' | 'auctionWon' | 'auctionLost' | 'auctionDefault' | 'auctionSold' | 'auctionUnsold' | 'leaseEnding' | 'leaseEnded' | 'leaseExtended'
    | 'leaseReturned'
    // Historical games (Phase 5.3): the euro or a re-based currency, an airport closing.
    | 'currencyChanged' | 'airportMoved'
    // Real airlines starting and stopping on their real dates (Phase 6.3).
    | 'airlineFounded' | 'airlineCeased'
    // Maintenance (Phase 4.2).
    | 'checkPlanned' | 'checkMoved' | 'checkStarted' | 'checkDone' | 'aCheckGrounded' | 'failure' | 'hangarOrdered' | 'hangarReady'
    // Liveries (Phase 4.3).
    | 'liveryChanged' | 'repaintStarted' | 'repaintDone'
    // Charter and tour operators (Phase 11.4).
    | 'charterTenders' | 'charterWon' | 'charterLost' | 'charterBidInvalid' | 'charterStarted' | 'charterEnded' | 'charterCancelled' | 'charterBroken' | 'acmiGrounded' | 'cmiShort' | 'cargoTenders' | 'cargoAgentReport' | 'slotsAtRisk' | 'winterParked' | 'winterSubleased' | 'winterBack' | 'crisisWarning' | 'crisisStarted' | 'crisisParked' | 'crisisReturned' | 'crisisOver' | 'ownerHelp' | 'ordersDeferred'
    // Traffic rights (Phase 12.1).
    | 'designationGranted' | 'designationRefused' | 'designationApplied'
    // Ops control (2026-12-08).
    | 'occDay' | 'occCover' | 'layoutRefit' | 'conversionBooked' | 'conversionStarted' | 'conversionDone' | 'managementMeeting' | 'quarterReport' | 'outlookPublished' | 'outlookRaised' | 'outlookLowered'
    | 'planArrived' | 'planPartMissing' | 'replacementDone' | 'replacementWaits' | 'replacementFailed' | 'planWaitsCrews' | 'planWaitsRights' | 'hushkitFitted' | 'noiseBanSoon' | 'hardcoreOn' | 'scenarioResult' | 'awardsPresented' | 'awardWon' | 'achievement' | 'achievements' | 'planRoutesOpened' | 'planRoutesFailed'
    // World events (Phase 5.1).
    | 'worldEvent' | 'eventAffects' | 'eventCancellations'
    // Fleet groundings and engine inspections (2026-12-13).
    | 'groundingNews' | 'groundingOverNews' | 'groundingStarted' | 'groundingEnded' | 'groundingCompensation' | 'deliveryHeld'
    | 'programmeLaunched' | 'programmeFirstFlight' | 'programmeCertified' | 'programmeInService' | 'programmeDelayed'
    | 'programmeCancelled' | 'programmeShelved' | 'ordersDelayed' | 'ordersCancelledByMaker'
    // Airport incentives (2026-12-13).
    | 'workPlanned' | 'workApproved' | 'workRefused' | 'workCourt' | 'workLate' | 'workOpened' | 'facilityStarted' | 'facilityOpened' | 'gateDealEnded' | 'gateDealCut' | 'gatesTaken' | 'pierStarted' | 'pierLate' | 'pierOpened' | 'pierSold' | 'pierStopped'
    | 'campaignStarted' | 'campaignDone' | 'rivalsMatch' | 'rivalsAdvertise' | 'rivalSale' | 'holidaysOpen' | 'cardOffers' | 'cardStarted' | 'cardEnded'
    | 'leaseOutOffer' | 'leaseOutSigned' | 'leaseOutBack' | 'lesseeFailed' | 'lesseeGivesBack' | 'lesseeCut' | 'lesseeStays' | 'lesseeLeaves'
    | 'trainingStarted' | 'trainingOpen' | 'simulatorReady' | 'schoolOpen' | 'cadetsStarted' | 'cadetsDone'
    | 'uniformOrdered' | 'uniformLaunched' | 'uniformTrouble' | 'loungeRebuild'
    | 'catererSigned' | 'catererStarts' | 'catererEnding' | 'lookDone'
    | 'onboardFitted' | 'cabinProgStart' | 'cabinProgDelay' | 'cabinProgFirst' | 'cabinProgApproved' | 'cabinProgAircraft' | 'cabinProgLate' | 'cabinProgShort' | 'cabinProgDone' | 'cabinProgStopped'
    | 'upgradeAvailable' | 'upgradeFitted'
  | 'incentiveOffer' | 'incentiveAsked' | 'incentiveRefused' | 'incentiveSigned' | 'incentiveBroken' | 'incentiveEnded' | 'incentiveWarning'
    | 'talkAnswer' | 'growthOffer' | 'growthFinal' | 'growthRefused' | 'growthSigned' | 'growthPaid' | 'growthMissed' | 'growthDropped' | 'growthEnded' | 'growthExpired';
  level: 'normal' | 'info' | 'caution' | 'warning';
  params: Record<string, string | number>;
}

export type LedgerKind =
  | 'capital' | 'leaseDeposit' | 'leaseRent' | 'refit'
  // An aircraft parked or sub-leased for the winter, day by day.
  | 'parking' | 'sublease'
  // Emission permits bought ahead and settled against the ETS bill (Phase 12.2).
  | 'climate'
  // Manufacturers paying back part of a grounding's loss (2026-12-13).
  | 'manufacturer'
  // Airport incentives paid back when a deal's route closes early (2026-12-13).
  | 'incentivePayback'
  | 'airportRebate'
  | 'staffBonus'
  | 'hushkit'
  | 'tax'
  // Passenger-to-freighter conversions (Phase 11.5b).
  | 'conversion'
  // Charter penalties: flights flown by another airline, contracts broken (Phase 11.4).
  | 'charter'
  | 'orderPayment' | 'purchase' | 'sale' | 'leaseReturnFee' | 'depositBack'
  | 'check' | 'repair' | 'compensation' | 'hangar' | 'repaint'
  // Slots bought at airports where trading is allowed (Phase 7.2): an asset, not a cost of the year.
  | 'slotPurchase'
  // Looking at an aircraft before an auction (2026-12-30).
  | 'inspection'
  // Building an own lounge (Phase 7.3).
  | 'lounge'
  | 'pier'
  | 'gateDeal'
  | 'facility'
  | 'trainingCentre'
  // Aircraft leased out: deposits, handing over, fetching back.
  | 'rentedOut'
  | 'airportWork'
  // Setting up a base (Phase 7.4).
  | 'base'
  // Type ratings, upgrades, cabin training, severance (Phase 8.1).
  | 'training'
  // Managers' salaries and severance (Phase 8.3).
  | 'management'
  // Frequent-flyer programme (Phase 9.4).
  | 'loyalty'
  | 'marketing'
  | 'holidays'
  | 'cards'
  // Loans and bonds: money borrowed, interest, repayments; sale-and-leaseback (Phase 10.1).
  | 'loan'
  | 'interest'
  | 'repayment'
  | 'saleLeaseback'
  // Hedging: option premiums, settlements, collateral (Phase 10.2).
  | 'hedge'
  // Shares of other airlines: buying, selling, dividends, takeovers, integration (Phase 10.5).
  | 'investment'
  // Alliance fees, own alliance, codeshare set-up and running costs (Phase 11.1).
  | 'alliance'
  // Business model: rebranding, severance for head-office cuts (Phase 11.2).
  | 'business'
  // Money between the airlines of the player's group, set-up of an own subsidiary (Phase 11.3).
  | 'group'
  | 'collateral'
  // Shares: money raised, dividends, buybacks (Phase 10.3).
  | 'shares'
  | 'dividend';

/** One booking in an airline's accounts, in its book currency (and the original if converted). */
export interface LedgerEntry {
  at: SimTime;
  airlineId: string;
  kind: LedgerKind;
  amount: Money;
  original?: Money;
  ref?: string;
}

/** One upcoming flight's bookings (Phase 9.3), kept from the day it opens for sale until it has flown. */
export interface BookingRecord {
  airlineId: string;
  routeId: string;
  /** "pairId:dir" and the scheduled departure (UTC). */
  key: string;
  dep: SimTime;
  /** Seats per class (F, J, W, Y) when sales opened (economy includes the curtain's spare business rows). */
  cap: number[];
  /** Seats sold per class and bucket (bucket ids as in the airline's fares). */
  sold: Partial<Record<CabinClass, Record<string, number>>>;
  /** Of them transfer passengers, per class. */
  transfer: Partial<Record<CabinClass, number>>;
  /** Of them business travellers, per class, and the value (seats × price factor) sold to business travellers and
   * to transfer passengers (2026-12-22). */
  business?: Partial<Record<CabinClass, number>>;
  /** Set on flights put on sale since 2026-12-22, whose kinds of traveller are counted from the first sale. */
  mix?: 1;
  businessValue?: Partial<Record<CabinClass, number>>;
  transferValue?: Partial<Record<CabinClass, number>>;
  /** Of them customers of the airline's own holiday company (2026-12-31). */
  holiday?: number;
  /** Economy seats kept for award passengers (frequent flyers paying with points; Phase 9.4). */
  awards?: number;
  /** Economy seats sold to a tour operator as a block (Phase 11.4), and its contract. */
  block?: number;
  blockContract?: string;
  /** Seats sold × the bucket's price factor at the time of sale, per class (revenue = this × the class's fare). */
  value: Partial<Record<CabinClass, number>>;
  /** Total sold at the booking-curve marks (days before departure → seats). */
  curve: Record<string, number>;
  /** The last day processed. */
  last: SimTime;
}

export interface GameState {
  /** What the player pinned (2027-01-01, pins.ts). */
  pins?: string[];
  /** The player's earlier jobs and wealth brought into this game (Phase 10.4). */
  career?: Career;
  /** The player was dismissed (or the airline went bankrupt): the game stands still from here. */
  dismissed?: SimTime;
  /** Industry awards of the last years (Phase 13.2). */
  awards?: import('./rankings').Award[];
  /** A goal scenario being played (Phase 13.1): its id, start, deadline and, once decided, the medal. */
  goal?: { id: string; startedAt: SimTime; deadline?: SimTime; result?: { medal: 0 | 1 | 2 | 3; at: SimTime } };
  /** The stock market's mood (1 = normal) and its weekly history (Phase 10.3). */
  stocks?: { mood: number; history: [SimTime, number][]; listed?: Record<string, ListedState> };
  /** Upcoming flights' bookings by "pairId:dir:dep" (Phase 9.3; absent in older games until used). */
  bookings?: Record<string, BookingRecord>;
  /** Tour operators' tenders, charter and ACMI contracts, trust (Phase 11.4; absent until first used). */
  charter?: CharterState;
  /** Today's and yesterday's flights of the player with their delays (Phase 9.1; absent in older games until used). */
  ops?: OpsState;
  version: number;
  seed: number;
  /** Current state of the random number generator (see rng.ts). */
  rng: number;
  time: SimTime;
  startTime: SimTime;
  options: GameOptions;
  fx: FxRates;
  fxDate: string;
  airlines: Record<string, Airline>;
  aircraft: Record<string, Aircraft>;
  /** `availability`: the aircraft market's cycle this month (1 = normal, above = plenty, below = tight; 2026-12-09). */
  /** Airports' own projects, and what those that opened have changed (2026-12-29, airportWorks.ts). */
  airportWorks?: AirportWork[];
  /** Rivals' own campaigns on the player's routes, running and lately finished (2026-12-30, engine/rivalAds.ts). */
  rivalAds?: import('../data/marketing').RivalAd[];
  airportRoom?: Record<string, AirportRoom>;
  market: { offers: LeaseOffer[]; sales: SaleOffer[]; availability?: number; auctions?: AuctionLot[]; auctionResults?: AuctionResult[] };
  routes: Record<string, Route>;
  /** The timetable: flight pairs of all routes (Phase 2.2). */
  flights: Record<string, FlightPair>;
  /** Extra round trips on single dates (2026-12-23), by id. */
  extraFlights?: Record<string, ExtraFlight>;
  finance: Record<string, AirlineFinance>;
  /** Changes made by the real airlines' AI (2.1b). */
  ai: AiState;
  /** The player's slots at coordinated airports (Phase 7.2), by airport; absent in games from before 7.2 until first used. */
  slots?: Record<string, SlotHolding>;
  /** Which list of coordinated airports the slots were granted for (2 = since 2026-12-29; see ensureSlots). */
  slotList?: number;
  /** Economy, fuel, exchange rates and events after the real data ends (Phase 5.1). */
  world: WorldState;
  /** Own maintenance hangars (Phase 4.2). */
  hangars: Record<string, Hangar>;
  /** Reputation of the player's airlines (real airlines use a value by airline type). */
  reputation: Record<string, Reputation>;
  queue: ScheduledEvent[];
  messages: GameMessage[];
  ledger: LedgerEntry[];
  /** Counter for unique ids. */
  nextId: number;
}

export const MAX_MESSAGES = 200;
export const MAX_PNL_WEEKS = 104;

export const emptyPnl = (): PnlLines => ({
  revenue: 0, fuel: 0, crew: 0, maintenance: 0, airport: 0, handling: 0, navigation: 0, distribution: 0, lease: 0, overhead: 0,
  service: 0, depreciation: 0, disposals: 0, disruption: 0, loyalty: 0, interest: 0, hedging: 0,
});

/** Revenue that has nothing to do with seats flown: holiday packages, the bank card, rent for aircraft leased out. Figures per seat-km leave it out. */
export const otherRevenue = (l: PnlLines): number => (l.holidays ?? 0) + (l.cards ?? 0) + (l.rentals ?? 0);

export const pnlCosts = (l: PnlLines): number =>
  l.fuel + l.crew + l.maintenance + l.airport + l.handling + l.navigation + l.distribution + l.lease + l.overhead +
  (l.service ?? 0) + (l.depreciation ?? 0) + (l.disposals ?? 0) + (l.disruption ?? 0) + (l.loyalty ?? 0) + (l.marketing ?? 0) + (l.holidayCosts ?? 0) + (l.interest ?? 0) + (l.hedging ?? 0) + (l.investments ?? 0) + (l.climate ?? 0) + (l.manufacturer ?? 0);

// ─── Charter (Phase 11.4) ──────────────────────────────────────────────────────

/** Series charter (a whole aircraft once or twice a week for a season), a block of seats on a scheduled route, a single
 * trip for a group, or an aircraft with crew for another airline (ACMI). */
/** Passenger charter (Phase 11.4) and cargo contracts (Phase 11.5c): block space for forwarders, a freighter with crew
 * for an integrator (cargoAcmi), crews, maintenance and insurance for an integrator's own freighter (cmi). */
export type CharterKind = 'series' | 'block' | 'adhoc' | 'acmi' | 'cargoBlock' | 'cargoAcmi' | 'cmi';

/** A request for flying that airlines bid for. Prices in USD: per round trip (series, ad-hoc), per seat and round
 * trip (block), per block hour (ACMI, cargo ACMI, CMI), per kg (cargo blocks). */
export interface CharterTender {
  id: string;
  kind: CharterKind;
  /** A tour operator's id (data/charter.ts), a real airline's id (ACMI), or the kind of group (ad-hoc). */
  client: string;
  /** The client's name (tour operators and airlines; groups and unnamed operators are named by the screens). */
  who?: string;
  /** The airline it was offered to (the player's airline or a subsidiary at that station). */
  airlineId: string;
  /** Where the flights start (series, block, ad-hoc: an own station; ACMI: the other airline's hub). */
  originId: string;
  destinationId?: string;
  /** Seat blocks: the own route. */
  routeId?: string;
  /** Weekdays of the outbound flights (bit 0 = Monday). */
  days: number;
  /** First operating day (00:00 UTC) and the day after the last one. */
  from: SimTime;
  until: SimTime;
  /** Departure time the client wants (local minutes at the origin), and the time on the ground before the return. */
  depWindow?: [number, number];
  groundMin?: number;
  /** Seats the aircraft needs at least (series, ad-hoc, ACMI), or the seats per flight wanted (block). */
  seats: number;
  /** ACMI: guaranteed block hours a month and the aircraft size wanted. */
  hoursPerMonth?: number;
  wide?: boolean;
  /** Cargo blocks: tonnes on each outbound flight and outbound flights a week; CMI: the client's freighter type. */
  tonnes?: number;
  perWeek?: number;
  typeId?: string;
  /** The client's reference price (what flying it costs a typical airline plus a margin). */
  refUsd: number;
  /** Bids are decided on this day. */
  closesAt: SimTime;
  bid?: CharterBid;
  /** The player withdrew a bid made for them (cargo blocks): no new automatic bid. */
  noAuto?: boolean;
}

export interface CharterBid {
  airlineId: string;
  aircraftId?: string;
  /** Outbound departure (local minutes at the origin). */
  dep?: number;
  priceUsd: number;
  at: SimTime;
  /** Made for the airline by whoever sells its freight space (cargo blocks): its GSA, group cargo company or head. */
  by?: 'gsa' | 'group' | 'own';
}

export interface CharterContract {
  id: string;
  kind: CharterKind;
  client: string;
  who?: string;
  airlineId: string;
  originId: string;
  destinationId?: string;
  /** Blocks: the scheduled route; series and ad-hoc: the charter route while it flies. */
  routeId?: string;
  aircraftId?: string;
  days: number;
  from: SimTime;
  until: SimTime;
  dep?: number;
  groundMin?: number;
  seats: number;
  hoursPerMonth?: number;
  tonnes?: number;
  perWeek?: number;
  typeId?: string;
  /** Great-circle distance of the trip (series, ad-hoc, block). */
  km?: number;
  priceUsd: number;
  flightNumber?: number;
  status: 'upcoming' | 'live' | 'ended' | 'broken';
  /** Flights (round trips) flown and cancelled; ACMI: days flown and lost. */
  flown: number;
  cancelled: number;
  /** Earned and paid in penalties so far (book currency). */
  revenue: number;
  penalties: number;
}

/** A decided tender, for the list of results. */
export interface CharterResult {
  tenderId: string;
  kind: CharterKind;
  client: string;
  who?: string;
  airlineId: string;
  originId: string;
  destinationId?: string;
  at: SimTime;
  won: boolean;
  priceUsd: number;
  winner: string;
  winnerPriceUsd: number;
}

export interface CharterState {
  tenders: Record<string, CharterTender>;
  contracts: Record<string, CharterContract>;
  /** Trust of each client in each of the player's airlines (0…1). */
  trust: Record<string, Record<string, number>>;
  /** When each kind of tender was last made (by "kind|station|season"). */
  made: Record<string, SimTime>;
  /** The last decided tenders (newest last). */
  results: CharterResult[];
}
