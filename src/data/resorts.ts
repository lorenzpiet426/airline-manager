// Holiday airports (2026-12-22): how much of an airport's traffic is holidaymakers rather than business travellers.
// 1 = a pure resort (islands, beach and ski resorts), around 0.5 = a resort city with its own business life (Málaga,
// Catania, Honolulu, Las Vegas). Airports not listed count as 0 (the share then follows the two places' wealth).
// Hand-entered from the holiday airports of the big leisure airlines (src/data/charter.ts) and the best-known resort
// airports elsewhere; business shares on such routes are about 3–10 % in passenger surveys (UK CAA Passenger Survey:
// Palma, Alicante, Faro ≈ 3–6 % business; Heathrow ≈ 30 %).
export const RESORTS: Readonly<Record<string, number>> = {
  // Spain, Portugal: Balearics, Canaries, Costas, Algarve, Madeira, Azores.
  LEPA: 0.9, LEIB: 1, LEMH: 1, LEMG: 0.6, LEAL: 0.7, LERS: 0.9, LEGE: 0.5,
  GCTS: 1, GCLP: 0.8, GCRR: 1, GCFV: 1, GCHI: 1, GCGM: 1, LPFR: 0.9, LPMA: 0.9, LPPS: 1,
  // Greece, Cyprus, Malta.
  LGIR: 0.9, LGRP: 1, LGKR: 1, LGKO: 1, LGSA: 0.8, LGSR: 1, LGMK: 1, LGZA: 1, LGPZ: 1, LGKF: 1, LGSM: 1, LGKV: 0.8,
  LCLK: 0.7, LCPH: 1, LMML: 0.7,
  // Türkiye, the Balkans' coasts, the Black Sea.
  LTAI: 0.9, LTBS: 1, LTFE: 1, LDSP: 0.8, LDDU: 1, LDPL: 1, LDZD: 1, LYTV: 0.9, LBWN: 0.8, LBBG: 0.9,
  // Italy: islands and the south.
  LIEO: 1, LIEA: 1, LIEE: 0.6, LICC: 0.5, LICJ: 0.5, LIBD: 0.4, LIRN: 0.4,
  // North Africa, Red Sea, Atlantic islands.
  HEGN: 1, HESH: 1, HEMA: 1, DTMB: 1, DTTJ: 1, DTNH: 1, GMAD: 1, GMMX: 0.8, GVAC: 1, GVBA: 1,
  // Alps and Lapland in winter.
  LFLB: 0.8, EFRO: 0.6, EFKT: 1,
  // Indian Ocean, Africa.
  VRMM: 1, FSIA: 1, FIMP: 0.7, HTZA: 1, HKMO: 0.6,
  // Caribbean, Mexico, Florida, Hawaii, US resorts.
  MDPC: 1, MDPP: 1, MMUN: 1, MMPR: 1, MMSD: 1, MUVR: 1, MUHG: 1, MKJS: 1, TNCA: 1, MBPV: 1, MYNN: 0.8, MWCR: 0.6,
  TBPB: 0.8, KEYW: 1, KPSP: 0.8, KMCO: 0.6, KLAS: 0.6, PHOG: 1, PHKO: 1, PHLI: 1, PHNL: 0.6,
  // Asia, Pacific.
  VTSP: 1, VTSM: 1, VTCC: 0.5, WADD: 1, WMKL: 1, VVPQ: 1, VVCR: 1, VOGO: 1, RKPC: 0.9, ROAH: 0.6, RPVM: 0.5,
  YBCG: 0.9, YBCS: 0.8, NZQN: 1, NFFN: 1, NTAA: 0.9,
};

/** How much fewer business travellers a route has when one end is a resort: at a pure resort 80 % fewer. */
export const RESORT_BUSINESS_CUT = 0.8;
/** The lowest business share of any route. */
export const MIN_BUSINESS_SHARE = 0.03;
