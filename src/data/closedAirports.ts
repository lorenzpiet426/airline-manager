// Airports without scheduled passenger flights since a day, although the open airport data still lists them as
// served (found in the 2026-12-13 play-test: the head of network opened Vienna–Doha International). Hand-checked:
// - OTBD Doha International: all airlines moved to Hamad International (OTHH) on 27 May 2014; used again only for
//   shuttle flights during the 2022 World Cup (https://en.wikipedia.org/wiki/Doha_International_Airport).
export const NO_SCHEDULED_SINCE: Readonly<Record<string, string>> = {
  OTBD: '2014-05-27',
};

/** Whether an airport has scheduled passenger flights on a day ("YYYY-MM-DD"). */
export const scheduledOn = (id: string, day: string): boolean => {
  const since = NO_SCHEDULED_SINCE[id];
  return !since || day < since;
};
