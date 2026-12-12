// Crew duty limits (2026-12-12): the EU flight time limitations, Regulation (EU) No 965/2012 Annex III Subpart FTL
// (ORO.FTL.205, .210, .220) and EASA's certification specifications CS FTL.1 (read 2026-12-12 on easa.europa.eu).
//  - A flight duty period (FDP) runs from reporting for duty to the end of the last flight (engines off, "on blocks").
//  - Its longest allowed length depends on the local time at which it starts and on the number of flights (sectors):
//    13:00 h for 1–2 sectors starting 06:00–13:29, down to 11:00 h for duties starting 17:00–04:59, 30 minutes less for
//    each sector after the second, never below 9:00 h (ORO.FTL.205(b)(1)).
//  - A relief crew (3 or 4 pilots) with an in-flight rest facility allows up to 16/17 h (bunks, class 1, wide-bodies)
//    or 14/15 h (a reclining seat, class 3, narrow-bodies) (CS FTL.1.205(c)).
//  - A break of 3 h or more on the ground in a hotel ("split duty") lengthens the FDP by half the break (CS FTL.1.220).
//  - Rest away from the home base: at least as long as the duty before it, and at least 10 h (ORO.FTL.235).
//  - After crossing 4 or more time zones the crew is not adapted to the local time ("unknown state of
//    acclimatisation"): 11:00 h for 1–2 sectors (ORO.FTL.205(b)(3)).
//  - On the day the captain may extend the FDP by up to 2 h (3 h with a relief crew) after unforeseen delays
//    ("commander's discretion", ORO.FTL.205(f)), and may refuse when the crew is too tired.
// Reporting 60 min before departure (75 min long-haul) and 30 min after landing are common operator values.

/** Minutes before departure the crew reports, by aircraft category. */
export const REPORT_MIN = { narrowbody: 60, regional: 60, turboprop: 45, widebody: 75 } as const;
/** Minutes after the last landing that still count as duty. */
export const POST_FLIGHT_MIN = 30;
/** Least rest away from base (minutes); at least as long as the duty before it. */
export const REST_AWAY_MIN = 10 * 60;
/** Each sector after the second shortens the limit by this much; never below the floor. */
export const SECTOR_PENALTY_MIN = 30;
export const FDP_FLOOR_MIN = 9 * 60;
/** A crew not adapted to the local time (≥ 4 time zones away, < 3 days there). */
export const UNKNOWN_STATE_FDP_MIN = 11 * 60;
export const ACCLIMATISE_ZONES_MIN = 4 * 60;
/** Split duty: a break of at least this long lengthens the FDP by half of it. */
export const SPLIT_BREAK_MIN = 3 * 60;
/** Relief crews: limits with 3 / 4 pilots, wide-bodies (bunks) and others (a seat). */
export const AUGMENTED_FDP_MIN = { bunk: { 3: 16 * 60, 4: 17 * 60 }, seat: { 3: 14 * 60, 4: 15 * 60 } } as const;
/** Commander's discretion: extra minutes allowed after unforeseen delays; the share of cases a captain accepts. */
export const DISCRETION_MIN = 120;
export const DISCRETION_AUGMENTED_MIN = 180;
export const DISCRETION_ACCEPT = 0.85;
/** Hotel and allowances per crew member and night away from base (2025 USD). */
export const HOTEL_NIGHT_USD = 160;
/** What a relief pilot costs per hour of duty (2025 USD), to compare with hotel nights when choosing how to crew a pair. */
export const RELIEF_PILOT_HOUR_USD = 200;
/** Standby crews at a base: by default one crew (per licence family) per this many pairs flown a day. */
export const STANDBY_PER_PAIRS = 10;
/** A standby day costs about a working day of block hours per crew member (for headcount). */
export const STANDBY_DAY_HOURS = 4;

/** Longest FDP for 1–2 sectors starting at a local minute of the day (ORO.FTL.205 table 2, acclimatised). */
export function fdpBaseMin(localMinute: number): number {
  const m = ((Math.round(localMinute) % 1440) + 1440) % 1440;
  if (m >= 360 && m < 810) return 780;
  if (m >= 1020 || m < 300) return 660;
  if (m < 360) return 720 + 15 * Math.floor((m - 300) / 15); // 05:00 12:00 … 05:45 12:45
  return 765 - 15 * Math.floor((m - 810) / 30); // 13:30 12:45 … 16:30 11:15
}

/** The limit with the number of sectors. */
export const fdpLimitMin = (localMinute: number, sectors: number, base = fdpBaseMin(localMinute)): number =>
  Math.max(FDP_FLOOR_MIN, base - SECTOR_PENALTY_MIN * Math.max(0, sectors - 2));

/** Ops control cancels a pair rather than fly it this late (aircraft stuck at a destination, a diversion …). */
export const RECOVERY_CANCEL_MIN = 6 * 60;
