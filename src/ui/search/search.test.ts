// The quick search (2026-12-23): what a player types leads to the thing they mean.
import { describe, expect, it } from 'vitest';
import i18next from 'i18next';
import en from '../../i18n/en.json';
import de from '../../i18n/de.json';
import airportsJson from '../../data/generated/airports.json';
import countriesJson from '../../data/generated/countries.json';
import type { Airport, Country } from '../../data/types';
import type { Airline, GameState } from '../../engine/state';
import { buildEngineWorld } from '../../engine/world';
import { AREAS, navItem } from '../navigation';
import { buildEntries, PLACES } from './entries';
import { prepare, search } from './searchIndex';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);
const airline = { id: 'A1', name: 'Test Air', iata: 'OS', controller: 'human', foundedAt: 0 } as unknown as Airline;
const game = {
  airlines: { A1: airline },
  routes: {
    R1: { id: 'R1', airlineId: 'A1', originId: 'LOWW', destinationId: 'LEMD', flightNumber: 101 },
    R2: { id: 'R2', airlineId: 'A1', originId: 'LOWW', destinationId: 'EBBR', flightNumber: 235 },
    R3: { id: 'R3', airlineId: 'X', originId: 'LOWW', destinationId: 'LEMD', flightNumber: 7 },
  },
  flights: { P1: { id: 'P1', routeId: 'R2', flightNumber: 237 } },
  aircraft: { AC1: { id: 'AC1', airlineId: 'A1', typeId: 'A320', registration: 'D-AYCV', builtYear: 2015 } },
} as unknown as GameState;

const i18n = i18next.createInstance();
await i18n.init({ resources: { en: { translation: en }, de: { translation: de } }, lng: 'en', interpolation: { escapeValue: false } });
const index = (language: 'en' | 'de', g: GameState | null = game) => prepare(buildEntries({ t: i18n.getFixedT(language), language, game: g, airline: g ? airline : null, world }));
const [enIndex, deIndex] = [index('en'), index('de')];
const top = (q: string, ix = enIndex) => search(ix, q).hits[0]?.key;
const keys = (q: string, ix = enIndex) => search(ix, q).hits.map((h) => h.key);

describe('quick search', () => {
  it('a city leads to your route there, then its airport', () => {
    expect(keys('Madrid').slice(0, 2)).toEqual(['route:R1', 'airport:LEMD']);
    expect(top('MAD')).toBe('route:R1');
    expect(top('vienna madrid')).toBe('route:R1');
    expect(top('VIE-MAD')).toBe('route:R1');
    expect(top('Brüssel')).toBe('route:R2');
    expect(keys('spain').slice(0, 1)).toEqual(['route:R1']);
    expect(keys('spain')[1]).toMatch(/^airport:(LE|GC)/);
    expect(keys('Madrid')).not.toContain('route:R3');
  });

  it('codes: airports, registrations and flight numbers, however they are typed', () => {
    expect(top('LOWW')).toBe('airport:LOWW');
    expect(top('Wien')).toBe('airport:LOWW');
    expect(top('zurich')).toBe('airport:LSZH');
    for (const q of ['D-AYCV', 'daycv', 'aycv', 'd ayc']) expect(top(q), q).toBe('plane:AC1');
    for (const q of ['OS 237', 'os238', 'OS235']) expect(top(q), q).toBe('route:R2');
  });

  it('plain words lead to the right screen, in both languages', () => {
    for (const [q, key] of [['fares', 'fares'], ['loan', 'loans'], ['hedging', 'hedging'], ['profit', 'finance'], ['strike', 'crews'], ['wifi', 'onboard'], ['lounge', 'ground'], ['language', 'settings'], ['idle', 'idle'], ['losing', 'losing'], ['tour operator', 'charter']] as const)
      expect(top(q), q).toBe(`screen:${key}`);
    for (const [q, key] of [['Preise', 'fares'], ['Kredit', 'loans'], ['Gewinn', 'finance'], ['Streik', 'crews'], ['WLAN', 'onboard'], ['Sprache', 'settings'], ['Verlust', 'losing'], ['Piloten', 'crews'], ['Tochter', 'group']] as const)
      expect(top(q, deIndex), q).toBe(`screen:${key}`);
  });

  it('aircraft types and terms; nothing for nonsense; one kind never fills the list', () => {
    expect(keys('A320')).toContain('type:A320');
    expect(keys('load factor')).toContain('term:loadFactor');
    expect(search(enIndex, 'qqxxzz').hits).toEqual([]);
    expect(search(enIndex, ' ').hits).toEqual([]);
    const many = search(enIndex, 'san');
    expect(many.hits.length).toBeLessThanOrEqual(20);
    expect(many.more).toBeGreaterThan(0);
  });

  it('every menu screen can be found; without a game only the world and the settings', () => {
    const found = new Set(PLACES.map((p) => p.route));
    for (const a of AREAS) for (const s of a.screens) if (s !== 'flight' && s !== 'flights') expect(found.has(s), s).toBe(true);
    for (const p of PLACES) for (const l of ['en', 'de']) for (const k of [`search.words.${p.key}`, p.labelKey ?? navItem(p.route).labelKey]) expect(i18n.exists(k, { lng: l }), k).toBe(true);
    const none = keys('fares', index('en', null));
    expect(none).not.toContain('screen:fares');
  });
});
