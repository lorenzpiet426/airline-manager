// Seat maps (2026-12-22): seat arrangements, rows, and the edits made on the map.
import { describe, expect, it } from 'vitest';
import { getAircraftType } from '../data/aircraft';
import { abreast, rowsOf, seatFuelKgPerHour, seatScore, standardCabin, totalSeats, validateCabin } from './cabins';
import { seatMap, withPitch, withRows } from './seatMap';

describe('seat maps', () => {
  it('draws the real arrangements: 3-3 with blocked middle seats, 1-2-1 flat beds, 3-3-3 economy', () => {
    const a320 = getAircraftType('A20N');
    const geo = seatMap(a320, standardCabin(a320, 'twoShort'));
    const j = geo.rows.find((r) => r.cls === 'J')!;
    expect(j.groups).toEqual([3, 3]);
    expect(j.blocked).toEqual([1, 4]);
    expect(geo.rows.find((r) => r.cls === 'Y')!.groups).toEqual([3, 3]);
    // Rows numbered 1… without gaps; seats add up; the curtain sits behind business.
    expect(geo.rows.map((r) => r.row)).toEqual(geo.rows.map((_, i) => i + 1));
    expect(geo.rows.reduce((n, r) => n + r.seats, 0)).toBe(totalSeats(standardCabin(a320, 'twoShort')));
    expect(geo.monuments.some((m) => m.kind === 'curtain')).toBe(true);
    expect(geo.exits.filter((e) => e.kind === 'overwing').length).toBe(2);

    const b789 = getAircraftType('B789');
    const wide = seatMap(b789, standardCabin(b789, 'threeLong'));
    expect(wide.rows.find((r) => r.cls === 'J')!.groups).toEqual([1, 2, 1]);
    expect(wide.rows.find((r) => r.cls === 'W')!.groups).toEqual([2, 3, 2]);
    expect(wide.rows.find((r) => r.cls === 'Y')!.groups).toEqual([3, 3, 3]);
    expect(wide.aisles).toBe(2);
    expect(wide.freeIn).toBeGreaterThanOrEqual(0);
  });

  it('moving the class border or the legroom refills economy so the cabin still fits', () => {
    const a320 = getAircraftType('A20N');
    const cabin = standardCabin(a320, 'twoShort');
    const j = cabin.find((s) => s.cls === 'J')!;
    const y = cabin.find((s) => s.cls === 'Y')!;
    const more = withRows(a320, cabin, 'J', rowsOf(a320, j) + 3);
    expect(rowsOf(a320, more.find((s) => s.cls === 'J')!)).toBe(rowsOf(a320, j) + 3);
    expect(more.find((s) => s.cls === 'Y')!.seats).toBeLessThan(y.seats);
    expect(validateCabin(a320, more)).toBeNull();
    // More legroom in economy: fewer rows, still valid; less legroom: more seats, never past the exit limit.
    const roomy = withPitch(a320, cabin, 'Y', 33);
    expect(roomy.find((s) => s.cls === 'Y')!.seats).toBeLessThan(y.seats);
    expect(validateCabin(a320, roomy)).toBeNull();
    const dense = withPitch(a320, [{ cls: 'Y', product: 'economy', pitch: 30, seats: 150 }], 'Y', 28);
    expect(totalSeats(dense)).toBeLessThanOrEqual(a320.seats.max);
    expect(validateCabin(a320, dense)).toBeNull();
    // Economy's own rows by hand: never more than fit.
    const tooMany = withRows(a320, cabin, 'Y', 60);
    expect(validateCabin(a320, tooMany)).toBeNull();
    expect(totalSeats(tooMany)).toBeLessThanOrEqual(a320.seats.max);
    expect(abreast(a320, 'economy')).toBe(6);
  });

  it('more seat types (2026-12-22): where they fit, how passengers rate them and what they weigh', () => {
    const a321 = getAircraftType('A21N');
    const b789 = getAircraftType('B789');
    // A suite with a door fits a narrow-body as 1-1 (JetBlue Mint) and a wide-body as 1-2-1; 2-2-2 beds only wide-bodies.
    expect(abreast(a321, 'door')).toBe(2);
    expect(seatMap(a321, [{ cls: 'J', product: 'door', pitch: 46, seats: 16 }, { cls: 'Y', product: 'slim', pitch: 29, seats: 150 }]).rows[0]!.groups).toEqual([1, 1]);
    expect(abreast(b789, 'door')).toBe(4);
    expect(abreast(b789, 'flatClose')).toBe(6);
    expect(abreast(a321, 'flatClose')).toBe(0);
    expect(abreast(b789, 'cradle')).toBe(6);
    expect(abreast(a321, 'couch')).toBe(0);
    expect(validateCabin(b789, [{ cls: 'J', product: 'door', pitch: 46, seats: 28 }, { cls: 'W', product: 'cradle', pitch: 38, seats: 24 }, { cls: 'Y', product: 'couch', pitch: 31, seats: 180 }])).toBeNull();
    expect(validateCabin(a321, [{ cls: 'Y', product: 'couch', pitch: 31, seats: 150 }])).toBe('productInvalid');
    // Overnight: door > staggered bed > 2-2-2 bed; cradle > premium; slimline better on a short hop, worse long-haul.
    expect(seatScore('door', 46, 1)).toBeGreaterThan(seatScore('flat', 46, 1));
    expect(seatScore('flat', 46, 1)).toBeGreaterThan(seatScore('flatClose', 46, 1));
    expect(seatScore('cradle', 38, 1)).toBeGreaterThan(seatScore('premium', 38, 1));
    expect(seatScore('slim', 29, 0)).toBeGreaterThan(seatScore('economy', 29, 0));
    expect(seatScore('slim', 29, 1) - seatScore('economy', 29, 1)).toBeLessThan(seatScore('slim', 29, 0) - seatScore('economy', 29, 0));
    expect(seatScore('couch', 31, 1)).toBeGreaterThan(seatScore('economy', 31, 1));
    // Weight: heavier suites burn fuel, slimline seats save some; the older products count nothing (calibration kept).
    expect(seatFuelKgPerHour([{ cls: 'J', product: 'door', pitch: 46, seats: 28 }])).toBeGreaterThan(30);
    expect(seatFuelKgPerHour([{ cls: 'Y', product: 'slim', pitch: 29, seats: 180 }])).toBeLessThan(0);
    expect(seatFuelKgPerHour(standardCabin(b789, 'threeLong'))).toBe(0);
  });
});
