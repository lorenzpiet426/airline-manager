// What good flight times are (2026-12-23), and that the planners use them.
import { describe, expect, it } from 'vitest';
import { ODD_MIN } from '../data/flightTimes';
import { goodGround, legMisfit, longDepartures, timeNotes, tripMisfit, type TripShape } from './flightTimes';

const h = (x: number, m = 0) => x * 60 + m;
// Vienna's clocks in summer.
const NEW_YORK: TripShape = { out: h(9), back: h(8, 20), shift: -h(6) };
const BANGKOK: TripShape = { out: h(10), back: h(11, 15), shift: h(5) };
const PARIS: TripShape = { out: 125, back: 115, shift: 0 };

describe('flight times', () => {
  it('west by day, east overnight; nothing in the small hours', () => {
    expect(tripMisfit(NEW_YORK, h(10, 30), 90)).toEqual([0, 0]);
    expect(legMisfit(h(3), NEW_YORK.out, NEW_YORK.shift)).toBeGreaterThan(ODD_MIN);
    // To Asia in the morning loses a day and lands late; in the evening it lands the next morning.
    expect(legMisfit(h(7), BANGKOK.out, BANGKOK.shift)).toBeGreaterThanOrEqual(ODD_MIN);
    expect(legMisfit(h(20), BANGKOK.out, BANGKOK.shift)).toBe(0);
    expect(legMisfit(h(7), PARIS.out, PARIS.shift)).toBe(0);
    expect(legMisfit(h(2), PARIS.out, PARIS.shift)).toBeGreaterThan(ODD_MIN);
  });

  it('waits at the destination for a good return, but not on short routes', () => {
    expect(goodGround(PARIS, h(23), 40)).toBe(40);
    const dep = h(17);
    const ground = goodGround(BANGKOK, dep, 90);
    expect(tripMisfit(BANGKOK, dep, ground)[1]).toBeLessThan(ODD_MIN + 1);
  });

  it('spreads several long flights a day and gives airlines different times', () => {
    const two = longDepartures(NEW_YORK, 2, 120, 1);
    expect(Math.abs(two[0]!.dep - two[1]!.dep)).toBeGreaterThanOrEqual(120);
    for (const x of two) expect(tripMisfit(NEW_YORK, x.dep, x.ground)[0]).toBeLessThan(ODD_MIN);
    expect(new Set([0, 1, 2, 3].map((s) => longDepartures(BANGKOK, 1, 120, s)[0]!.dep)).size).toBeGreaterThan(1);
  });

  it('says which end is unusual', () => {
    expect(timeNotes(PARIS, h(7), 40)).toEqual([]);
    expect(timeNotes(PARIS, h(22), 60)).toEqual([{ leg: 1, end: 'arr', time: h(3) }]);
  });
});
