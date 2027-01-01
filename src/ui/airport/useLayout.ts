import { useEffect, useState } from 'react';
import { dataFile } from '../../data/dataFile';
import { hasLayout } from '../../data/layoutCounts';
import type { AirportLayout } from '../../data/layoutTypes';
import type { SimTime } from '../../engine/time';

const FILES = import.meta.glob<string>('../../data/generated/layouts/*.json', { query: '?url', import: 'default', eager: true });
const loaded = new Map<string, AirportLayout>();

/** The real layout of an airport: null = it has none (or not in this year), undefined = on its way. */
export function useLayout(airportId: string, time: SimTime): AirportLayout | null | undefined {
  const url = hasLayout(airportId, time) ? FILES[`../../data/generated/layouts/${airportId}.json`] : undefined;
  const [, done] = useState('');
  const [failed, setFailed] = useState('');
  useEffect(() => {
    if (!url || loaded.has(airportId)) return;
    dataFile<AirportLayout>(url).then(
      (l) => {
        loaded.set(airportId, l);
        done(airportId);
      },
      () => setFailed(airportId),
    );
  }, [url, airportId]);
  return !url || failed === airportId ? null : loaded.get(airportId);
}
