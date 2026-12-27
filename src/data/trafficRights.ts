// Traffic rights (Phase 12.1): which airlines may fly between two countries.
//
// Sources:
// - US open-skies agreements: US Department of State, Bureau of Economic and Business Affairs, "Open Skies Partners"
//   (list of 19 August 2013, 111 partners; as published in ICAO's Compendium on fair competition,
//   icao.int/…/List partners OSA US.pdf, read 2026-12-10). A work of the US government (public domain). The date is the
//   day the agreement was applied (in force, provisionally or on comity and reciprocity); agreements marked "N/A" there
//   (signed but not applied in 2013: Benin, Barbados, Brazil, Suriname) are left out. "All-cargo 7ths" = the agreement lets
//   the partner's airlines fly freighters between the US and any third country. Footnote 1 of the list: the EU–US
//   agreement (signed 30 April 2007) was applied on 30 March 2008 for all EU member states; earlier dates are the states'
//   own bilateral open-skies agreements. Later partners (after August 2013) are not in this list: those pairs count as
//   bilateral agreements in the game.
// - Multilateral Agreement on the Liberalization of International Air Transportation (MALIAT), signed 1 May 2001 by the
//   US, Brunei, Chile, New Zealand and Singapore (footnote 2 of the same list marks Samoa, Tonga and the Cook Islands as
//   members too; they count from their dates in the list).
// - EU–UK Trade and Cooperation Agreement, applied from 1 January 2021 (Wikipedia "Brexit and aviation" / "EU–UK Trade
//   and Cooperation Agreement", read 2026-12-10): EU and UK airlines may fly between any point of the EU and the UK
//   (third and fourth freedoms) without limits; no fifth freedoms, no cabotage.
// - Australia–New Zealand single aviation market, 1996 (Wikipedia "Freedoms of the air", read 2026-12-10; year only).
// - Elsewhere: bilateral air services agreements, modelled (see src/engine/trafficRights.ts and docs/DATA_SOURCES.md).

/** US open-skies partners: ISO country code → [day applied (YYYY-MM-DD), all-cargo 7th freedom]. */
export const US_OPEN_SKIES: Readonly<Record<string, readonly [string, boolean]>> = {
  NL: ['1992-10-14', false], BE: ['1995-03-01', false], FI: ['1995-03-24', false], DK: ['1995-04-26', false],
  NO: ['1995-04-26', false], SE: ['1995-04-26', false], LU: ['1995-06-06', true], AT: ['1995-06-14', false],
  IS: ['1995-06-14', true], CH: ['1995-06-15', true], CZ: ['1995-12-08', true], DE: ['1996-02-29', true],
  JO: ['1996-11-10', false], SG: ['1997-01-22', true], TW: ['1997-02-28', false], CR: ['1997-05-08', false],
  SV: ['1997-05-08', true], GT: ['1997-05-08', true], HN: ['1997-05-08', true], NI: ['1997-05-08', false],
  PA: ['1997-05-08', true], NZ: ['1997-05-29', true], BN: ['1997-06-20', true], MY: ['1997-06-21', true],
  AW: ['1997-09-18', true], CL: ['1997-10-28', true], UZ: ['1998-02-27', true], KR: ['1998-04-23', false],
  PE: ['1998-06-10', true], CW: ['1998-07-14', true], SX: ['1998-07-14', true], BQ: ['1998-07-14', true],
  RO: ['1998-07-15', false], IT: ['1998-11-11', false], AE: ['1999-04-13', true], PK: ['1999-04-29', true],
  BH: ['1999-05-24', true], TZ: ['1999-11-03', true], PT: ['1999-12-22', true], SK: ['2000-01-07', true],
  NA: ['2000-02-04', false], BF: ['2000-02-09', true], TR: ['2000-03-22', false], GM: ['2000-05-02', true],
  NG: ['2000-08-26', true], MA: ['2000-10-05', true], GH: ['2000-10-11', true], RW: ['2000-10-11', true],
  MT: ['2000-10-12', true], SN: ['2000-12-15', true], PL: ['2001-05-31', true], OM: ['2001-09-16', true],
  QA: ['2001-10-03', true], FR: ['2001-10-19', true], LK: ['2001-11-01', false], UG: ['2002-06-04', true],
  CV: ['2002-06-21', true], WS: ['2002-07-04', true], JM: ['2002-10-30', false], TO: ['2003-09-19', true],
  AL: ['2003-09-24', true], MG: ['2004-03-10', true], GA: ['2004-05-26', true], ID: ['2004-07-26', true],
  UY: ['2004-10-20', true], IN: ['2005-01-15', true], PY: ['2005-05-02', true], MV: ['2005-05-05', true],
  ET: ['2005-05-17', true], TH: ['2005-09-19', true], ML: ['2005-10-17', true], BA: ['2005-11-22', true],
  CM: ['2006-02-16', true], CK: ['2006-02-28', true], TD: ['2006-05-31', true], KW: ['2006-08-30', true],
  LR: ['2007-02-15', true], CA: ['2007-03-12', true], GE: ['2007-06-21', true], AU: ['2008-02-14', true],
  HR: ['2008-03-13', true], KE: ['2008-05-30', false], LA: ['2008-10-03', true], AM: ['2008-10-06', true],
  ZM: ['2010-03-16', true], IL: ['2010-04-23', false], TT: ['2010-05-01', true], JP: ['2010-10-25', false],
  CO: ['2010-11-11', false], SA: ['2011-04-18', false], KN: ['2011-11-28', true], ME: ['2011-12-05', true],
  SL: ['2012-06-26', true], MK: ['2012-08-23', false], SC: ['2012-12-12', true], YE: ['2012-12-12', true],
  GY: ['2013-03-25', true], BD: ['2013-08-15', true],
  // EU–US agreement, applied 30 March 2008 for the EU states without an earlier own agreement (the list's 4/30/07 rows).
  BG: ['2008-03-30', false], CY: ['2008-03-30', false], EE: ['2008-03-30', false], GR: ['2008-03-30', false],
  HU: ['2008-03-30', false], IE: ['2008-03-30', false], LV: ['2008-03-30', false], LT: ['2008-03-30', false],
  SI: ['2008-03-30', false], ES: ['2008-03-30', false], GB: ['2008-03-30', false],
};
/** The EU–US agreement: from this day every EU airline may fly from any EU airport to the US (not only from home). */
export const EU_US_FROM = '2008-03-30';

/** EU–UK Trade and Cooperation Agreement (air transport title). */
export const EU_UK_FROM = '2021-01-01';

/** MALIAT members and the day they count from. */
export const MALIAT: Readonly<Record<string, string>> = {
  US: '2001-05-01', BN: '2001-05-01', CL: '2001-05-01', NZ: '2001-05-01', SG: '2001-05-01',
  WS: '2002-07-04', TO: '2003-09-19', CK: '2006-02-28',
};
/** Australia–New Zealand single aviation market. */
export const ANZ_SAM_FROM = '1996-01-01';

/**
 * Several airlines per country before the single market (2026-12-27): from 1988 each of the twelve EC states had to accept
 * any number of airlines another member designated (Council Decision 87/602/EEC, "multiple designation on a country-pair
 * basis"; its limits per single route are left out), and the UK's liberal agreements before that (Hansard 1984–85;
 * Ireland after Morrell, day modelled).
 */
const EC_MULTIPLE_FROM = '1988-01-01';
const EC12 = new Set(['BE', 'DK', 'DE', 'GR', 'ES', 'FR', 'IE', 'IT', 'LU', 'NL', 'PT', 'GB']);
const UK_LIBERAL: Readonly<Record<string, string>> = { NL: '1984-06-01', DE: '1984-12-01', LU: '1985-03-01', BE: '1985-10-01', CH: '1985-12-01', IE: '1986-05-01' };
export function anyNumberDesignated(a: string, b: string, day: string): boolean {
  if (EC12.has(a) && EC12.has(b) && day >= EC_MULTIPLE_FROM) return true;
  const uk = a === 'GB' ? UK_LIBERAL[b] : b === 'GB' ? UK_LIBERAL[a] : undefined;
  return !!uk && day >= uk;
}

/**
 * Holiday charters needed no designation in Europe: the Paris agreement on non-scheduled air services of 1956, with the
 * day it took effect for each state (ICAO's list of parties).
 */
const CHARTER_1956: Readonly<Record<string, string>> = {
  AT: '1957-08-21', BE: '1960-07-22', HR: '1999-10-02', DK: '1957-12-12', EE: '2001-07-04', FI: '1958-02-06', FR: '1957-09-05',
  DE: '1959-12-11', HU: '1994-02-14', IS: '1961-12-25', IE: '1961-11-02', IT: '1957-01-23', LU: '1964-03-23', NL: '1958-04-20',
  NO: '1957-11-05', PT: '1959-01-17', ES: '1957-08-30', SE: '1957-11-13', CH: '1957-08-21', TR: '1959-02-04', GB: '1960-04-11',
};
/** Not parties, but they let foreign holiday charters in to bring tourists (modelled). */
const CHARTER_WELCOME = new Set(['GR', 'CY', 'MT', 'TN', 'MA', 'BG', 'HR', 'SI', 'ME']);
/** May a holiday airline of `side` fly charters to a holiday country without a designation? */
export function charterFree(side: string, other: string, day: string): boolean {
  const party = (c: string) => CHARTER_1956[c] !== undefined && CHARTER_1956[c]! <= day;
  return party(side) && (party(other) || CHARTER_WELCOME.has(other));
}

/** Bilateral agreements (modelled). */
export const BILATERAL = {
  /** Weekly flights a side may fly: the busier side's flights today × this, rounded up to whole daily flights … */
  capHeadroom: 1.3,
  /** … and at least this many (before 1990 / since). */
  capMin: [7, 14] as const,
  /** Airlines each side may designate, by flights a week between the two countries (all airlines of both sides):
   * below the first number one airline (two since 1990), below the second two (three since 1990), else any number.
   * While fares between the two countries are regulated: one airline, two from the second number. */
  designationSteps: [14, 70] as const,
  /** Days until the other government answers an application. */
  decisionDays: [28, 56] as const,
  /** After a refusal, a new application only after this many days. */
  retryDays: 180,
  /** Routes whose weekly flights are unknown in the data count with this many flights a week. */
  unknownWeekly: 5,
  /** Flights a week left on a bilateral before a planner looks at a route there. */
  plannerMin: 3,
};
