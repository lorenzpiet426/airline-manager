// Reputation (2026-12-19): a normal trip on a normal airline is rated as expected; punctuality counts.
import { describe, expect, it } from 'vitest';
import { getAircraftType } from '../data/aircraft';
import { expectedScore, seatScore } from './cabins';
import { addExperience, cabinAgePoints, closeReputationWeek, newReputation, ratingOf } from './reputation';

describe('reputation', () => {
  it('Europe\'s usual 29" economy seat is as expected on a short flight; a cabin is judged by its age, not the airframe\'s', () => {
    expect(getAircraftType('A20N')).toBeDefined();
    expect(seatScore('economy', 29, 0) - expectedScore('Y', 0)).toBeCloseTo(0, 5);
    expect(seatScore('economy', 31, 0)).toBeGreaterThan(expectedScore('Y', 0));
    expect(cabinAgePoints(3)).toBe(2);
    expect(cabinAgePoints(12)).toBeCloseTo(0, 5);
    expect(cabinAgePoints(25)).toBeLessThan(-2);
    expect(cabinAgePoints(40)).toBe(-5);
  });

  it('delays and on-time arrivals reach the score (they come without passengers of their own)', () => {
    const late = newReputation();
    const punctual = newReputation();
    for (const rep of [late, punctual]) addExperience(rep, { Y: { pax: 1000, product: 0, age: 0, value: 0, crowd: 0 } });
    addExperience(late, { Y: { pax: 0, product: 0, age: 0, value: 0, crowd: 0, disruption: -3000 } });
    addExperience(punctual, { Y: { pax: 0, product: 0, age: 0, value: 0, crowd: 0, disruption: 1200 } });
    expect(ratingOf(late.week.Y!)).toBeLessThan(60);
    expect(ratingOf(punctual.week.Y!)).toBeGreaterThan(60);
    closeReputationWeek(late, 0);
    closeReputationWeek(punctual, 0);
    expect(late.score).toBeLessThan(punctual.score);
  });
});
