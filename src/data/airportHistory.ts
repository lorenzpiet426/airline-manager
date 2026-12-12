// Which airports existed in which year (Phase 5.3, built by tools/build-airport-history.ts). Loaded on demand (≈ 10 kB).
import type { AirportHistory } from '../engine/era';
import { dataFile } from './dataFile';
import historyUrl from './generated/airport-history.json?url';

export const loadAirportHistory = (): Promise<AirportHistory> =>
  dataFile<AirportHistory>(historyUrl);
