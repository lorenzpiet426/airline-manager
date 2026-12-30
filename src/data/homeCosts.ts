// What running an airline costs in countries where the general rule (Austrian salaries × the square root of the country's
// wealth) came out too low (2026-12-30). Only for airlines the player runs: the real airlines' costs are fitted to their
// own reports (ai.ts). Read 2026-12-30:
//  - United States: median wage of airline pilots US$ 232,140 and of flight attendants US$ 63,580 (BLS Occupational Outlook
//    Handbook, May 2025), plus about a fifth for pensions and insurance; the rule gave about 158,000 and 53,000 in all.
//    A little below the median here: a young airline's crews have fewer years of service.
//  - Australia: Virgin Australia's accounts for the year to June 2025 (Appendix 4E): cost per seat-km without fuel 11.71
//    Australian cents, a start-up in the game 8.7. Labour 24 % of revenue, technology and other costs another 9 %
//    (about US$ 3.3 m an aircraft); airport, navigation and station costs A$ 52 a passenger without its own ground staff.
//    Rex's Boeing 737 company (nine aircraft; administrators' report, EY, 3 November 2025), year to June 2024, A$ m: revenue
//    274, engineering 52, selling 26, staff 69, port costs 55, flight costs 88, loss before tax 59. A start-up in the game paid
//    A$ 3.5 m an aircraft for maintenance (Rex 5.8 m) and 1.5 % of revenue for selling (Rex 9 %). About halfway here: Rex
//    failed, and part of both is its own doing.
//  - Canada: narrow-body captains about C$ 190,000–260,000, first officers about 75,000–135,000 (press reports on
//    WestJet's 2024 agreement).
// The head office factor for the US and Canada is an estimate after Virgin Australia's.
export interface HomeCosts {
  /** Pilots' and cabin crew's cost against the general rule. */
  pilots: number;
  cabin: number;
  /** Head office, IT, marketing, insurance. */
  office: number;
  /** Ground staff at the airports. */
  ground: number;
  /** Line maintenance, parts and engines (checks are priced on their own). */
  maintenance: number;
  /** Selling tickets: on top of the business model's share of revenue (card fees, booking systems, sales staff, launch offers). */
  selling: number;
}

const USUAL: HomeCosts = { pilots: 1, cabin: 1, office: 1, ground: 1, maintenance: 1, selling: 0 };

const HOME_COSTS: Readonly<Record<string, HomeCosts>> = {
  US: { pilots: 1.65, cabin: 1.4, office: 1.7, ground: 1, maintenance: 1, selling: 0 },
  CA: { pilots: 1.2, cabin: 1, office: 1.7, ground: 1, maintenance: 1, selling: 0 },
  AU: { pilots: 1.3, cabin: 1.2, office: 1.7, ground: 1.3, maintenance: 1.5, selling: 0.03 },
};

export const homeCosts = (country: string | undefined): HomeCosts => HOME_COSTS[country ?? ''] ?? USUAL;
