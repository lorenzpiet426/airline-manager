import { describe, expect, it } from 'vitest';
import COUNTS from '../../data/generated/layout-counts.json';
import { LAYOUT_AIRPORTS, LAYOUTS } from '../../data/layoutAirports';
import type { AirportLayout } from '../../data/layoutTypes';
import { clash, mostStands } from '../../data/stands';
import { layoutCounts } from '../../data/layoutCounts';
import { simTime } from '../../engine/time';
import type { PlanInput } from './plan';
import { realPlan, terminalFor, terminalsOf } from './realPlan';

const FILES = import.meta.glob<AirportLayout>('../../data/generated/layouts/*.json', { import: 'default', eager: true });
const layoutOf = (id: string) => FILES[`../../data/generated/layouts/${id}.json`]!;
const input = (over: Partial<PlanInput> = {}): PlanInput => ({ width: 900, contact: { mine: 12, wide: 3, free: 4, other: 20 }, remote: { mine: 5, wide: 1, free: 2 }, parked: { count: 6, wide: 1 }, hangars: [{ size: 'narrow', bays: 2 }], loungeSeats: 200, ...over });

describe('real airport layouts (2027-01-01)', () => {
  it.each([...LAYOUT_AIRPORTS])('%s: every stand belongs to a terminal, the counts fit the drawing', (id) => {
    const l = layoutOf(id);
    const contact = l.stands.filter((s) => s.contact);
    const counts = (COUNTS as Record<string, { contact: number; remote: number }>)[id]!;
    expect(mostStands(contact).length).toBe(counts.contact);
    expect(counts.contact).toBeGreaterThan(10);
    const at = terminalsOf(l);
    expect(contact.filter((s) => at.get(s)! < 0).length / contact.length).toBeLessThan(0.1);
    LAYOUTS[id]!.terminals.forEach((t, i) => expect([t.name, contact.some((s) => at.get(s) === i)]).toEqual([t.name, true]));
    expect(new Set(l.stands.map((s) => s.ref)).size).toBe(l.stands.length);
    expect(l.runways.length).toBeGreaterThan(0);
  });

  it.each([...LAYOUT_AIRPORTS])('%s: your aircraft get places without touching each other, own buildings free ground', (id) => {
    const l = layoutOf(id);
    // (A small airport has fewer gates to give.)
    const gates = Math.min(12, (COUNTS as Record<string, { contact: number }>)[id]!.contact - 4);
    const p = realPlan(l, input({ contact: { mine: gates, wide: 3, free: 2, other: 20 }, own: [{ first: gates, count: 10, wide: 2 }], sites: [{ gates: 12 }], cargoKt: 150 }), {}, () => 0.3);
    const mine = p.spots.filter((s) => s.owner === 'mine');
    expect(mine.filter((s) => s.place === 'contact')).toHaveLength(gates + 10);
    expect(mine.filter((s) => s.place === 'remote')).toHaveLength(5);
    expect(mine.filter((s) => s.place === 'parked')).toHaveLength(6);
    expect(new Set(p.spots.map((s) => `${s.place}${s.no}`)).size).toBe(p.spots.length);
    for (const [i, a] of p.spots.entries()) for (const b of p.spots.slice(i + 1)) expect([a.ref, b.ref, clash(a as never, a.wide, b as never, b.wide)]).toEqual([a.ref, b.ref, false]);
    for (const r of [...p.piers, ...p.sites, p.cargo!]) {
      expect(Math.abs(r.x + r.w / 2)).toBeLessThan(l.size[0] / 2);
      expect(l.stands.some((s) => s.x > r.x && s.x < r.x + r.w && s.y > r.y && s.y < r.y + r.h)).toBe(false);
    }
  });

  it('airlines stand at the terminal they use', () => {
    const name = (id: string, who: Parameters<typeof terminalFor>[1]) => LAYOUTS[id]!.terminals[terminalFor(id, who)]!.name;
    expect(name('LOWW', { realId: 'AUA', alliance: 'star' })).toBe('Terminal 3');
    expect(name('LOWW', { realId: 'RYR', model: 'lowcost' })).toBe('Terminal 1');
    expect(name('EGLL', { realId: 'BAW', alliance: 'oneworld' })).toBe('Terminal 5');
    expect(name('EGLL', { realId: 'AAL', alliance: 'oneworld' })).toBe('Terminal 3');
    expect(name('LEBL', { realId: 'EZY', model: 'lowcost' })).toBe('Terminal 2');
    const mine = realPlan(layoutOf('EGLL'), input(), { realId: 'BAW', alliance: 'oneworld' }, () => 0.3).spots.filter((s) => s.owner === 'mine' && s.place === 'contact');
    expect(mine.every((s) => s.ref.startsWith('5'))).toBe(true);
    expect(name('OMDB', { realId: 'UAE' })).toBe('Concourses A–C');
    expect(name('KORD', { realId: 'UAL', alliance: 'star' })).toBe('Terminal 1');
    expect(name('RJTT', { realId: 'DLH', alliance: 'star' })).toBe('Terminal 3');
  });

  it('a full station still finds a place for everybody', () => {
    const p = realPlan(layoutOf('LOWW'), input({ contact: { mine: 34, wide: 12, free: 0, other: 0 }, remote: { mine: 30, wide: 5, free: 1 }, parked: { count: 25, wide: 4 } }), { alliance: 'star' }, () => 0.3);
    expect(p.spots.filter((s) => s.owner === 'mine')).toHaveLength(89);
  });

  it('counts only from the year the layout fits', () => {
    expect(layoutCounts('LOWW', simTime(2027, 1, 1))?.contact).toBe(34);
    expect(layoutCounts('LOWW', simTime(2005, 1, 1))).toBeUndefined();
    expect(layoutCounts('LOWG', simTime(2027, 1, 1))).toBeUndefined();
  });
});
