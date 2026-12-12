// Winter work for aircraft (2026-12-12). Leisure airlines fly far less from November to March. Real ones (TUI, Jet2,
// Condor, Smartwings, SunExpress, Small Planet) park part of their fleet and do the heavy checks then, sub-lease aircraft
// to airlines in the other hemisphere, wet-lease them out with crews (South America, Australia, Canada's winter-sun
// airlines, Hajj and Umrah flights from Saudi Arabia), lease extra aircraft only for the summer, and employ part of
// their crews on seasonal contracts. Figures are typical market values (ACMI and lessor press, ch-aviation news
// summaries, airline annual reports), modelled.

/** Monthly storage and preservation of a parked aircraft (USD, today's money). */
export const PARK_USD_MONTH = { turboprop: 4_000, regional: 6_000, narrowbody: 12_000, widebody: 25_000 } as const;
/** A winter sub-lease pays this share of the type's normal monthly rent (lessees in the other hemisphere pay less
 * for a few months, and the aircraft has to be repainted or re-registered at both ends). */
export const WINTER_SUBLEASE_RENT = 0.55;
/** One-off cost of handing an aircraft over and back for a sub-lease (re-registration, checks, positioning; USD). */
export const SUBLEASE_HANDOVER_USD = { turboprop: 60_000, regional: 80_000, narrowbody: 150_000, widebody: 300_000 } as const;
/** A summer-only lease (April–October) costs this much more a month than a normal lease. */
export const SUMMER_LEASE_RENT = 1.35;
/** Countries whose airlines wet-lease extra aircraft for the northern winter (their summer or their peak). */
export const WINTER_ACMI_COUNTRIES = new Set(['AR', 'BR', 'CL', 'PE', 'UY', 'PY', 'BO', 'AU', 'NZ', 'ZA', 'SA', 'CA', 'MX', 'DO', 'CU']);
/** Winter wet-lease requests per month from August to October (for the whole world's lessees, per player airline). */
export const WINTER_ACMI_PER_MONTH = 1.5;
/** Default share of crews on seasonal contracts (paid only while needed) by business model. */
export const SEASONAL_CREW_DEFAULT: Record<string, number> = { leisure: 0.3, charter: 0.3, lowcost: 0.1, ultralowcost: 0.1 };
export const SEASONAL_CREW_MAX = 0.5;
/** The head of fleet's winter plan: looked at in August, for aircraft flying less than this share of their hours. */
export const WINTER_IDLE_SHARE = 0.4;
