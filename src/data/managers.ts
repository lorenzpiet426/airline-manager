// Managers (Phase 8.3): heads of department the airline can hire. Candidates are made-up people (names typical of the
// hub country) with a skill level, years of experience, a specialty and a salary that rises steeply with skill.
// Salaries are modelled on published pay for airline department heads (vice-president level at a mid-size European
// airline ≈ €150–400k a year; the very best are paid much more and are poached by others).

export type Department = 'hr' | 'revenue' | 'network' | 'fleet' | 'maintenance' | 'operations' | 'product' | 'cargo' | 'charter' | 'finance' | 'safety' | 'flightops';
export const DEPARTMENTS: readonly Department[] = ['network', 'revenue', 'charter', 'cargo', 'fleet', 'product', 'maintenance', 'operations', 'flightops', 'hr', 'finance', 'safety'];
/** advise = advice only; approve = every decision waits for the CEO's OK; limits = a delegation of authority like real
 * airlines' (2026-12-19: the department's own day-to-day decisions and others up to a limit alone, the rest to the
 * CEO); auto = everything alone. */
export type Delegation = 'advise' | 'approve' | 'limits' | 'auto';

/**
 * Delegation of authority (2026-12-19). Every airline has a written table of who may decide what, mostly by money and by
 * how hard a decision is to undo. Revenue management changes fares and seat limits every day within a pricing policy;
 * schedulers move flights, ops and HR plan within their budgets; new routes, closures, aircraft, bases, union deals,
 * borrowing, alliances and the business model go to the CEO and executive committee (and the biggest on to the board).
 * Kinds not listed are decided alone up to a limit on their yearly effect.
 */
export const OWN_KINDS: ReadonlySet<string> = new Set([
  'cardTender',
  'fares', 'matchSale', 'flightFares', 'bucketLimits', 'bucketPrice', 'overbook', 'cargoRate', 'retime', 'tailSwap', 'chainShift', 'onAircraft',
  'moveAircraft', 'splitDays', 'specialDays', 'crewPlan', 'gatesMore', 'gatesReturn', 'requestSlots', 'refitAtCheck', 'financeHedge',
  'financePermits', 'financeRepay', 'spareSet', 'spareRelease', 'bufferTime', 'standby', 'payDown', 'closeFindings',
]);
export const CEO_KINDS: ReadonlySet<string> = new Set([
  'leaseOutAd', 'leaseOutDeal', 'lesseeCut', 'lesseeCutNo', 'lesseeExtend', 'lesseeExtendNo', 'airportGrowth', 'trainingCentre', 'simulator', 'pilotSchool', 'cadetClass', 'gateContract', 'ownPier', 'facility', 'airportWork', 'arrivalCabin', 'openRoute', 'closeRoute', 'basePlan', 'acquire', 'fleetOrder', 'growthOrder', 'startupPlan', 'returnLease',
  'sellAircraft', 'retireAircraft', 'extendLease', 'leaseFreighter', 'convertFreighter', 'openFreightRoute', 'closeFreightRoute',
  'switchModel', 'foundSubsidiary', 'crewReduce', 'unbundle', 'wageOffer', 'applyAlliance', 'signCodeshare', 'startLoyalty', 'buildHangar',
  'buildLounge', 'financeLoan', 'financeSaleLeaseback', 'financeDividend', 'financeIpo', 'winterPlan', 'seasonSchedule',
  'sponsoring', 'cardDeal', 'foundHolidays', 'closeHolidays', 'holidayBeds', 'cabinProgramme', 'wifiProgramme', 'catererTender', 'cabinLook', 'crewCare', 'newUniform', 'renewLounge', 'crisisPlan', 'crisisReturn', 'crisisEnd',
]);
/** The limit per department: a share of the airline's yearly revenue (effect a year, either way), within bounds. A
 * department head at a mid-size European airline signs off roughly €0.5–3 m. */
export type AuthorityLimit = 'tight' | 'standard' | 'wide';
export const AUTHORITY_SHARE: Readonly<Record<AuthorityLimit, number>> = { tight: 0.0003, standard: 0.001, wide: 0.003 };
export const AUTHORITY_MIN_USD = 50_000;
export const AUTHORITY_MAX_USD = 10_000_000;

/** What a manager is especially good at (decisions matching it are judged better). */
export const SPECIALTIES: Readonly<Record<Department, readonly string[]>> = {
  network: ['shortHaul', 'longHaul'],
  revenue: ['shortHaul', 'longHaul', 'premium'],
  fleet: ['leasing', 'narrowbody', 'widebody'],
  maintenance: ['narrowbody', 'widebody'],
  hr: ['negotiation', 'recruiting'],
  operations: ['shortHaul', 'longHaul'],
  product: ['shortHaul', 'longHaul', 'premium'],
  cargo: ['longHaul', 'pharma', 'ecommerce'],
  // Charter and wet-lease sales (2026-12-13): tour operators' flying, or renting out aircraft with crews.
  charter: ['leisure', 'acmi'],
  // Finance (2026-12-13): the treasury (cash, hedging) or the capital markets (loans, bonds, shareholders).
  finance: ['treasury', 'capitalMarkets'],
  // Safety and flight operations (2026-12-24).
  safety: ['audits', 'training'],
  flightops: ['shortHaul', 'longHaul'],
};

/** Yearly salary (2025 USD, Austrian wage level) by skill 1–5. */
export const SALARY_USD = [120_000, 165_000, 230_000, 320_000, 450_000] as const;
/** How likely candidates of each skill are (good ones are rare). */
export const SKILL_ODDS = [0.2, 0.35, 0.28, 0.13, 0.04] as const;
/** How far off a manager's estimates are (share of the effect), by skill 1–5; a matching specialty narrows it. */
export const JUDGEMENT_NOISE = [0.45, 0.3, 0.2, 0.12, 0.06] as const;
export const SPECIALTY_NOISE = 0.65;
/**
 * The job market for department heads (2026-12-09): people come onto the market and leave it again (hired by someone
 * else) every week. Arrivals per department and week at a typical airline; a big, well-known airline attracts more and
 * better people, a recession puts more on the market. Executive searches of this kind typically fill a vice-president
 * post in 2–4 months with a handful of serious candidates (search firms' published averages).
 */
export const ARRIVALS_PER_WEEK = 0.45;
/** Weeks a candidate stays on the market, by skill 1–5 (the best are snapped up soonest). */
export const STAY_WEEKS: readonly (readonly [number, number])[] = [[4, 12], [4, 10], [3, 9], [2, 7], [2, 5]];
/** At most this many candidates per department at once. */
export const MAX_CANDIDATES = 8;
/** Share of candidates from abroad (international management hires). */
export const FOREIGN_CANDIDATES = 0.18;
/** A headhunter (retained executive search): fee as a share of a 3-star head's yearly salary, weeks, candidates found. */
export const HEADHUNT = { feeShare: 0.3, weeks: [4, 8] as const, found: [2, 3] as const, stayWeeks: [4, 8] as const };
/** Severance when a manager is let go (months of salary). */
export const MANAGER_SEVERANCE_MONTHS = 6;
/** Managers leaving each month: everyone a little, the best are poached more often. */
export const MANAGER_QUIT = 0.006;
export const POACHED = 0.01;
/** Proposals wait this long for an answer; decisions are judged this long afterwards. */
export const PROPOSAL_DAYS = 14;
export const REVEAL_DAYS = 28;

/** Names typical of a region (made-up combinations of common first and last names). */
const NAMES: Readonly<Record<string, { first: readonly string[]; last: readonly string[] }>> = {
  de: {
    first: ['Anna', 'Lukas', 'Katharina', 'Michael', 'Julia', 'Stefan', 'Sabine', 'Thomas', 'Lena', 'Andreas', 'Eva', 'Markus', 'Sophie', 'Florian', 'Birgit', 'Matthias',
      'Christina', 'Martin', 'Daniela', 'Alexander', 'Claudia', 'Wolfgang', 'Petra', 'Bernhard', 'Nina', 'Georg', 'Theresa', 'Johannes', 'Verena', 'Christoph', 'Melanie', 'Philipp',
      'Elisabeth', 'Robert', 'Barbara', 'Simon', 'Karin', 'Tobias', 'Monika', 'Dominik', 'Susanne', 'Manuel', 'Isabella', 'Jakob', 'Carina', 'Patrick', 'Marlene', 'Gerald'],
    last: ['Gruber', 'Huber', 'Wagner', 'Bauer', 'Müller', 'Pichler', 'Steiner', 'Moser', 'Hofer', 'Leitner', 'Berger', 'Fuchs', 'Schmid', 'Weber', 'Mayer', 'Winkler',
      'Eder', 'Schwarz', 'Reiter', 'Brunner', 'Lang', 'Baumgartner', 'Auer', 'Wimmer', 'Egger', 'Lehner', 'Haas', 'Schuster', 'Holzer', 'Koller', 'Wolf', 'Aigner',
      'Schneider', 'Fischer', 'Becker', 'Hoffmann', 'Koch', 'Richter', 'Klein', 'Neumann', 'Zimmermann', 'Krüger', 'Hartmann', 'Lange', 'Krause', 'Schulz', 'Kaiser', 'Vogel'],
  },
  en: {
    first: ['James', 'Emma', 'Oliver', 'Charlotte', 'Daniel', 'Sarah', 'Thomas', 'Laura', 'Michael', 'Hannah', 'David', 'Rachel', 'Andrew', 'Grace', 'Robert', 'Megan',
      'Jessica', 'Matthew', 'Emily', 'Christopher', 'Sophie', 'Richard', 'Katherine', 'Jonathan', 'Amy', 'Paul', 'Lucy', 'Mark', 'Olivia', 'Steven', 'Natalie', 'Ben'],
    last: ['Smith', 'Jones', 'Taylor', 'Brown', 'Wilson', 'Evans', 'Walker', 'Wright', 'Robinson', 'Thompson', 'Hughes', 'Clarke', 'Hall', 'Green', 'Baker', 'Turner',
      'Johnson', 'Williams', 'Miller', 'Davis', 'Anderson', 'Martin', 'Moore', 'Jackson', 'White', 'Harris', 'Lewis', 'Young', 'King', 'Scott', 'Mitchell', 'Carter'],
  },
  fr: {
    first: ['Camille', 'Julien', 'Claire', 'Nicolas', 'Sophie', 'Antoine', 'Élodie', 'Mathieu', 'Céline', 'Pierre', 'Manon', 'Laurent'],
    last: ['Martin', 'Bernard', 'Dubois', 'Durand', 'Lefèvre', 'Moreau', 'Laurent', 'Simon', 'Michel', 'Garnier', 'Rousseau', 'Fontaine'],
  },
  it: {
    first: ['Giulia', 'Marco', 'Chiara', 'Luca', 'Francesca', 'Andrea', 'Elena', 'Matteo', 'Sara', 'Paolo', 'Valentina', 'Davide'],
    last: ['Rossi', 'Russo', 'Ferrari', 'Esposito', 'Bianchi', 'Romano', 'Colombo', 'Ricci', 'Marino', 'Greco', 'Bruno', 'Gallo'],
  },
  es: {
    first: ['Lucía', 'Javier', 'María', 'Carlos', 'Elena', 'Pablo', 'Carmen', 'Diego', 'Laura', 'Alejandro', 'Ana', 'Sergio'],
    last: ['García', 'Fernández', 'González', 'Rodríguez', 'López', 'Martínez', 'Sánchez', 'Pérez', 'Gómez', 'Ruiz', 'Díaz', 'Moreno'],
  },
  nl: {
    first: ['Sanne', 'Daan', 'Lotte', 'Bram', 'Femke', 'Thijs', 'Anouk', 'Ruben', 'Eline', 'Jeroen'],
    last: ['de Jong', 'Jansen', 'de Vries', 'van den Berg', 'Bakker', 'Visser', 'Smit', 'Meijer', 'Mulder', 'Bos'],
  },
  nordic: {
    first: ['Emma', 'Lars', 'Ingrid', 'Erik', 'Sofia', 'Magnus', 'Linnea', 'Anders', 'Maja', 'Henrik'],
    last: ['Andersson', 'Johansson', 'Nielsen', 'Hansen', 'Larsen', 'Karlsson', 'Lindqvist', 'Berg', 'Olsen', 'Virtanen'],
  },
  pl: {
    first: ['Anna', 'Piotr', 'Katarzyna', 'Tomasz', 'Magdalena', 'Paweł', 'Agnieszka', 'Marcin', 'Joanna', 'Jakub'],
    last: ['Nowak', 'Kowalski', 'Wiśniewska', 'Wójcik', 'Kamińska', 'Lewandowski', 'Zielińska', 'Szymański', 'Dąbrowska', 'Kozłowski'],
  },
  intl: {
    first: ['Ana', 'Ali', 'Mei', 'Ravi', 'Yuki', 'Omar', 'Lina', 'Kenji', 'Priya', 'Mateo', 'Sara', 'Arjun', 'Leila', 'Chen', 'Nadia', 'Hugo'],
    last: ['Silva', 'Khan', 'Wang', 'Sharma', 'Tanaka', 'Haddad', 'Kim', 'Nakamura', 'Patel', 'Costa', 'Ahmed', 'Singh', 'Rahman', 'Li', 'Okafor', 'Reyes'],
  },
};
const REGION: Readonly<Record<string, string>> = {
  AT: 'de', DE: 'de', CH: 'de', LI: 'de', DW: 'de', DD: 'de',
  GB: 'en', IE: 'en', US: 'en', CA: 'en', AU: 'en', NZ: 'en',
  FR: 'fr', BE: 'fr', LU: 'fr', MC: 'fr',
  IT: 'it', SM: 'it', MT: 'it',
  ES: 'es', MX: 'es', AR: 'es', CO: 'es', CL: 'es', PE: 'es', PT: 'es', BR: 'es',
  NL: 'nl',
  SE: 'nordic', NO: 'nordic', DK: 'nordic', FI: 'nordic', IS: 'nordic',
  PL: 'pl', CZ: 'pl', SK: 'pl',
};

/** A made-up name typical of the country (two numbers in [0, 1) pick it). */
export function managerName(country: string, a: number, b: number, abroad?: number): string {
  // Some candidates come from abroad (a third number picks where from).
  const regions = Object.keys(NAMES);
  const n = NAMES[abroad !== undefined ? regions[Math.floor(abroad * regions.length)]! : (REGION[country] ?? 'intl')]!;
  return `${n.first[Math.floor(a * n.first.length)]} ${n.last[Math.floor(b * n.last.length)]}`;
}

/**
 * The head of finance (2026-12-13), like an airline's treasury: keeps enough cash (airlines hold roughly 3–6 months of
 * costs; IATA's liquidity reports put the industry near 25–35 % of a year's revenue), borrows when it runs short,
 * repays dear loans when cash piles up, keeps the fuel and dollar hedges, buys emission permits ahead when they are
 * cheap, and proposes dividends after a good year (European airlines paid out about 20–40 % of profits in good years).
 */
export const TREASURY = {
  /** Cash kept, in months of costs: borrow below `low`, repay or pay out only above `high`. */
  low: 3,
  /** For an airline whose group keeps the cash (owner a group, or a parent airline): borrow only below this. */
  pooledLow: 1,
  /** Days between two borrowing proposals (unless cash is below a month of costs). */
  borrowEveryDays: 90,
  high: 6,
  /** After repaying or paying out, at least this many months stay. */
  keep: 4,
  /** A loan is worth repaying early when it costs this many points more than cash earns. */
  repaySpread: 1.5,
  /** Share of the last 12 months' profit proposed as dividend, and the month it is paid (after the yearly results). */
  payout: 0.3,
  dividendMonth: 3,
  /** Permits: bought ahead for this many months of EU emissions when the price is at least this much below its year's average. */
  permitMonths: 6,
  permitCheap: 0.05,
};
