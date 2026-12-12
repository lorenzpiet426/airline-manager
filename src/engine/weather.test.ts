// Detailed weather (2026-12-12): real climates per airport, weather systems, effects on flights, forecasts.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import weatherJson from '../data/generated/weather.json';
import { WX_KINDS } from '../data/weather';
import type { Airport } from '../data/types';
import { flightWeather, forecast, monthlyShare, snowPrepared, weatherOn, type Climate } from './weather';
import { simTime } from './time';

const airports = airportsJson as Airport[];
const ap = (id: string) => airports.find((a) => a.id === id)!;
const DAY = 1440;
const start = simTime(2027, 1, 1);

describe('detailed weather', () => {
  it('uses the stations’ real climate: Vienna fog in winter, Singapore thunderstorms, Moscow snow', () => {
    const days = (id: string, kind: (typeof WX_KINDS)[number], month: number) => (monthlyShare(ap(id), kind, month) / 1000) * 30;
    expect(days('LOWW', 'fog', 11)).toBeGreaterThan(2);
    expect(days('LOWW', 'fog', 6)).toBeLessThan(0.5);
    expect(days('WSSS', 'storm', 10)).toBeGreaterThan(12);
    expect(days('UUEE', 'snow', 0)).toBeGreaterThan(18);
    expect(days('OMDB', 'snow', 0)).toBe(0);
    expect(Object.keys((weatherJson as unknown as Climate).airports).length).toBeGreaterThan(3500);
  });

  it('days with each kind match the climate over four years, and weather comes in spells', () => {
    const ids = ['LOWW', 'EDDF', 'EGLL', 'KORD', 'UUEE', 'VHHH', 'WSSS', 'LEMD', 'KJFK', 'RJTT'];
    for (const kind of WX_KINDS) {
      let got = 0;
      let want = 0;
      let runs = 0;
      for (const id of ids) {
        let prev = false;
        for (let i = 0; i < 365 * 4; i++) {
          const has = weatherOn(ap(id), start + i * DAY)[kind] > 0;
          if (has) got++;
          if (has && !prev) runs++;
          prev = has;
        }
        for (let m = 0; m < 12; m++) want += (monthlyShare(ap(id), kind, m) / 1000) * 365 * 4 / 12;
      }
      expect(got / want).toBeGreaterThan(0.85);
      expect(got / want).toBeLessThan(1.2);
      // Measured at the stations: fog 1.55, snow 2.84, storms 1.61, wind 1.44, rain 1.2 days in a row.
      expect(got / runs).toBeGreaterThan(1.1);
      expect(got / runs).toBeLessThan(3.3);
    }
  });

  it('nearby airports share their weather, far ones don’t', () => {
    const shared = (a: string, b: string) => {
      let both = 0;
      let one = 0;
      for (let i = 0; i < 365 * 4; i++) {
        const x = weatherOn(ap(a), start + i * DAY).snow > 0;
        if (x) one++;
        if (x && weatherOn(ap(b), start + i * DAY).snow > 0) both++;
      }
      return both / one;
    };
    expect(shared('LOWW', 'LZIB')).toBeGreaterThan(0.6);
    expect(shared('LOWW', 'EGLL')).toBeLessThan(0.2);
  });

  it('snow means de-icing; fog in the morning slows arrivals; snowy airports are better prepared', () => {
    const vie = ap('LOWW');
    const lhr = ap('EGLL');
    const snowDay = Array.from({ length: 365 }, (_, i) => start + i * DAY).find((d) => weatherOn(vie, d).snow > 0.5)!;
    const fw = flightWeather(vie, lhr, snowDay + 8 * 60, snowDay + 10 * 60, 9, 10, [true, true], () => 10, () => 0.99);
    expect(fw.deice).toBe(true);
    expect(fw.kinds[0]).not.toBeNull();
    const fogDay = Array.from({ length: 365 * 2 }, (_, i) => start + i * DAY).find((d) => weatherOn(vie, d).fog > 0.5 && weatherOn(lhr, d).fog === 0)!;
    const minutes = (hour: number) => {
      let total = 0;
      flightWeather(lhr, vie, fogDay, fogDay + 120, hour, hour, [true, true], (_k, chance, mean) => (total += chance * mean, chance * mean), () => 0.99);
      return total;
    };
    expect(minutes(8)).toBeGreaterThan(2 * minutes(16));
    expect(snowPrepared(ap('UUEE'))).toBeGreaterThan(0.6);
    expect(snowPrepared(lhr)).toBeLessThan(0.15);
  });

  it('forecasts: today is what happens; what will happen tomorrow shows as likely', () => {
    const vie = ap('LOWW');
    for (let i = 0; i < 60; i++) {
      const d = start + i * DAY;
      const w = weatherOn(vie, d + DAY);
      const f = forecast(vie, d, 1);
      for (const kind of WX_KINDS) if (kind !== 'snow' && w[kind] > 0.15) expect(f.some((x) => x.kind === kind && x.chance === 'likely')).toBe(true);
    }
  });
});
