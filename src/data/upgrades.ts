// Technology moves on (2026-12-22): makers keep improving aircraft they already build, and sell upgrade kits for those
// already flying (longer-lasting engine parts, wingtips, sharkskin film). Dates and savings of the real kits come from the
// makers' own announcements; prices, maintenance savings and the kits after 2027 are modelled (docs/DATA_SOURCES.md).
import type { AircraftType } from './aircraft';

export interface Upgrade {
  id: string;
  maker: string;
  /** Aircraft types it fits; engine kits also need the engine (start of its name). */
  types: readonly string[];
  engine?: string;
  /** On sale from ('YYYY-MM'); kits after the real data ends come up to `slipMonths` later, drawn per game. */
  from: string;
  slipMonths?: number;
  /** Aircraft built from this year on have it from the factory. */
  factoryFrom?: number;
  /** Shares saved: fuel burn and hourly maintenance. */
  fuel: number;
  maint: number;
  /** Price per aircraft (2025 US$) and days in the shop when not done with a heavy check. */
  priceUsd: number;
  days: number;
  kind: 'engine' | 'winglet' | 'riblet';
  /** Expected, not announced by the maker. */
  modelled?: boolean;
}

const NEO = ['A19N', 'A20N', 'A21N', 'A21N-XLR'] as const;
const MAX = ['B37M', 'B38M', 'B39M', 'B3XM'] as const;
const DREAMLINER = ['B788', 'B789', 'B78X'] as const;

export const UPGRADES: readonly Upgrade[] = [
  // ── Real kits ──────────────────────────────────────────────────────────────────────────────────────────────────────
  { id: 'scimitar', maker: 'Aviation Partners Boeing', kind: 'winglet', types: ['B738', 'B739'], from: '2014-02', fuel: 0.016, maint: 0, priceUsd: 900_000, days: 6 },
  { id: 'sharklets', maker: 'Airbus', kind: 'winglet', types: ['A319', 'A320'], from: '2015-01', factoryFrom: 2013, fuel: 0.03, maint: 0, priceUsd: 2_000_000, days: 14 },
  { id: 'riblet777', maker: 'Lufthansa Technik', kind: 'riblet', types: ['B772', 'B77L', 'B77W', 'B77L-F'], from: '2023-01', fuel: 0.01, maint: 0, priceUsd: 1_000_000, days: 10 },
  { id: 'leap1a', maker: 'CFM International', kind: 'engine', types: NEO, engine: 'LEAP-1A', from: '2024-12', factoryFrom: 2025, fuel: 0, maint: 0.08, priceUsd: 1_500_000, days: 8 },
  { id: 'leap1b', maker: 'CFM International', kind: 'engine', types: MAX, engine: 'LEAP-1B', from: '2026-07', factoryFrom: 2027, fuel: 0, maint: 0.08, priceUsd: 1_500_000, days: 8 },
  { id: 'trent1000', maker: 'Rolls-Royce', kind: 'engine', types: DREAMLINER, engine: 'Trent 1000', from: '2025-06', factoryFrom: 2026, fuel: 0, maint: 0.1, priceUsd: 3_500_000, days: 10 },
  { id: 'trent7000', maker: 'Rolls-Royce', kind: 'engine', types: ['A338', 'A339'], engine: 'Trent 7000', from: '2026-01', factoryFrom: 2026, fuel: 0, maint: 0.06, priceUsd: 3_000_000, days: 10 },
  { id: 'gtfHsPlus', maker: 'Pratt & Whitney', kind: 'engine', types: NEO, engine: 'PW1100G', from: '2027-01', slipMonths: 12, factoryFrom: 2027, fuel: 0, maint: 0.12, priceUsd: 2_500_000, days: 10 },
  // ── Expected kits (modelled) ───────────────────────────────────────────────────────────────────────────────────────
  { id: 'riblet330', maker: 'Lufthansa Technik', kind: 'riblet', types: ['A332', 'A333'], from: '2028-01', slipMonths: 18, fuel: 0.02, maint: 0, priceUsd: 1_500_000, days: 12, modelled: true },
  { id: 'gtfSmall', maker: 'Pratt & Whitney', kind: 'engine', types: ['BCS1', 'BCS3', 'E290', 'E295'], from: '2028-06', slipMonths: 24, factoryFrom: 2029, fuel: 0, maint: 0.1, priceUsd: 2_200_000, days: 10, modelled: true },
  { id: 'xwb', maker: 'Rolls-Royce', kind: 'engine', types: ['A359', 'A35K', 'A35F'], from: '2029-01', slipMonths: 24, factoryFrom: 2030, fuel: 0.01, maint: 0.06, priceUsd: 4_000_000, days: 10, modelled: true },
  { id: 'ribletNarrow', maker: 'Lufthansa Technik', kind: 'riblet', types: ['A319', 'A320', 'A321', ...NEO, 'B738', 'B739', ...MAX], from: '2030-01', slipMonths: 36, fuel: 0.012, maint: 0, priceUsd: 500_000, days: 7, modelled: true },
  { id: 'genx', maker: 'GE Aerospace', kind: 'engine', types: DREAMLINER, engine: 'GEnx', from: '2030-06', slipMonths: 24, factoryFrom: 2031, fuel: 0.01, maint: 0.05, priceUsd: 4_000_000, days: 10, modelled: true },
  { id: 'leapPip', maker: 'CFM International', kind: 'engine', types: [...NEO, ...MAX], engine: 'LEAP', from: '2032-01', slipMonths: 24, factoryFrom: 2033, fuel: 0.012, maint: 0.03, priceUsd: 2_500_000, days: 8, modelled: true },
  { id: 'gtfPip', maker: 'Pratt & Whitney', kind: 'engine', types: NEO, engine: 'PW1100G', from: '2033-01', slipMonths: 24, factoryFrom: 2034, fuel: 0.012, maint: 0.03, priceUsd: 2_500_000, days: 8, modelled: true },
];

export const upgradeById: ReadonlyMap<string, Upgrade> = new Map(UPGRADES.map((u) => [u.id, u]));

/** Kits are written off over this many years (leased aircraft: at the latest when the lease ends). */
export const UPGRADE_YEARS = 8;

/** New-built aircraft burn a little less every year (cleaner aerodynamics, lighter parts, engine tweaks); the big steps come
 * with new types. The database describes aircraft built in 2026, or in a later type's first year. */
export const BUILD_TREND = { from: 2026, perYear: 0.003, max: 0.05 } as const;

/** Fuel burn of an aircraft built in a year against the database figure of its type. */
export const buildFuelFactor = (type: Pick<AircraftType, 'eis'>, builtYear: number): number =>
  1 - Math.min(BUILD_TREND.max, BUILD_TREND.perYear * Math.max(0, builtYear - Math.max(BUILD_TREND.from, type.eis)));

/** Fuel and maintenance factors of the kits fitted (1 = none). */
export function kitFactors(ids: readonly string[] | undefined): { fuel: number; maint: number } {
  let fuel = 1;
  let maint = 1;
  for (const id of ids ?? []) {
    const u = upgradeById.get(id);
    if (u) {
      fuel *= 1 - u.fuel;
      maint *= 1 - u.maint;
    }
  }
  return { fuel, maint };
}
