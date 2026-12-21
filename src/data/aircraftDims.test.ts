import { describe, expect, it } from 'vitest';
import { AIRCRAFT_TYPES, getAircraftType } from './aircraft';
import { dimsOf, MAX_HEIGHT_M, MAX_LENGTH_M } from './aircraftDims';
import { geometry } from '../ui/livery/AircraftSide';

describe('aircraft side views from real dimensions', () => {
  it('every type has believable measurements and fits the frame', () => {
    for (const type of AIRCRAFT_TYPES) {
      const d = dimsOf(type);
      const numbers = [d.L, d.H, d.D, d.c, d.span, d.wingX, d.chord, d.E, d.engLen, d.noseGear, d.mainGear, d.wheel, ...d.eng.flatMap((e) => [e.x, e.y])];
      expect(numbers.every(Number.isFinite), type.id).toBe(true);
      expect(d.L, type.id).toBeGreaterThan(8);
      expect(d.L, type.id).toBeLessThanOrEqual(MAX_LENGTH_M);
      expect(d.H, type.id).toBeLessThanOrEqual(MAX_HEIGHT_M);
      expect(d.H, type.id).toBeGreaterThan(d.c + d.D);
      expect(d.noseGear, type.id).toBeLessThan(d.mainGear);
      expect(d.mainGear, type.id).toBeLessThan(d.L);
      const g = geometry(d);
      expect(g.n, type.id).toBeGreaterThanOrEqual(0);
      expect(g.e, type.id).toBeLessThanOrEqual(1000);
      expect(g.tipY, type.id).toBeGreaterThan(0);
      expect(g.fuselage.includes('NaN') || g.tail.includes('NaN'), type.id).toBe(false);
    }
  });

  it('keeps the real proportions between types', () => {
    const len = (id: string) => dimsOf(getAircraftType(id)).L;
    expect(len('B744') / len('AT76')).toBeCloseTo(2.6, 1);
    expect(len('A321')).toBeGreaterThan(len('A320'));
    expect(len('A319')).toBeLessThan(len('A320'));
    expect(dimsOf(getAircraftType('B744')).hump).toBeDefined();
    expect(dimsOf(getAircraftType('A388')).doubleDeck).toBe(true);
    expect(dimsOf(getAircraftType('A20N')).tip).toBe('sharklet');
    expect(dimsOf(getAircraftType('B38M')).tip).toBe('scimitar');
  });
});
