// Own subsidiary airlines (Phase 11.3, 2026-12-07): what it takes to found one. A new airline needs its own air
// operator certificate (AOC) and operating licence. In the EU (Regulation 1008/2008) the licence asks for proof that
// the airline can pay its costs for the first three months without any income and has a plan for two years; national
// authorities take a few months, faster for groups that already run an airline (manuals, people and systems exist):
// e.g. Level (IAG, Spain) about 6 months from announcement to first flight in 2017, Eurowings Europe (Austria) and
// Lauda Europe (Malta) similar. Set-up costs (certificate, manuals, IT and booking system, brand, recruiting of the
// accountable managers) are a few million dollars. See docs/DATA_SOURCES.md.

export const SUBSIDIARY = {
  /** Months until the certificate: in the parent's home country (the authority knows the group), elsewhere. */
  certificateMonths: { home: 6, abroad: 9 },
  /** Set-up costs (US$ 2025), paid by the parent at founding. */
  setupUsd: 4_000_000,
  /** Starting capital at least (US$ 2025): about three months of a small airline's costs without income. */
  minCapitalUsd: 15_000_000,
  /** A subsidiary below zero cash for this many days gets money from its parent (if the parent has it). */
  supportAfterDays: 14,
  /** The parent then puts in enough for this many months of the subsidiary's costs on top. */
  supportMonths: 2,
} as const;
