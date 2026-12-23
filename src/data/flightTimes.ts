// What makes a flight's times good (2026-12-23). General practice of airline schedule planning, modelled as "minutes
// off": 0 = a time airlines really use, 60 = as bad as moving a flight an hour from where it should be. Real
// departure times of single flights are only in sources we may not copy.
/** Block time from which a flight is planned like long-haul (night flights are normal and save a day). */
export const LONG_FLIGHT_MIN = 6 * 60;
/** Short and medium flights: comfortable local departure and arrival times. */
export const SHORT_DEP = [5 * 60 + 30, 22 * 60] as const;
export const SHORT_ARR = [6 * 60 + 30, 23 * 60 + 45] as const;
/** Long night flights: leave between early afternoon and just after midnight, land after the airport has woken up. */
export const NIGHT_DEP = [13 * 60, 24 * 60 + 45] as const;
export const NIGHT_ARR = [5 * 60 + 15, 16 * 60] as const;
/** Long day flights: natural flying west (the clock runs along), a lost day flying east or south. */
export const DAY_DEP = [8 * 60, 17 * 60 + 30] as const;
export const DAY_ARR = [9 * 60, 22 * 60 + 30] as const;
export const LOST_DAY_MIN = 60;
/** Time zones from which a flight counts as flying west. */
export const WEST_SHIFT_MIN = -150;
/** Business routes: out for the morning's meetings, back (a second flight) in the late afternoon or evening. */
export const BUSINESS_MORNING = [6 * 60, 8 * 60] as const;
export const BUSINESS_EVENING = [16 * 60 + 30, 19 * 60 + 30] as const;
/** Spare minutes planned after a rotation on top of the shortest turnaround, so small delays don't spread. */
export const PLANNED_BUFFER_MIN = 10;
/** A flight is called "odd" from here (one of its times is clearly off). */
export const ODD_MIN = 60;
/** Longest wait at the destination planned to get a better return time. */
export const LONG_GROUND_MAX = 14 * 60;
