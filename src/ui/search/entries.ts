// What the quick search finds: the screens (and their important tabs), the player's routes and aircraft, airports,
// airlines, aircraft types and glossary terms.
import type { TFunction } from 'i18next';
import { AIRCRAFT_TYPES, getAircraftType } from '../../data/aircraft';
import { DEPARTMENTS } from '../../data/managers';
import { groupIds } from '../../engine/group';
import type { Airline, GameState } from '../../engine/state';
import type { EngineWorld } from '../../engine/world';
import { countryName } from '../../i18n/format';
import type { Language } from '../../settings/settings';
import { airlineName } from '../game/airlineName';
import { TERMS } from '../help/glossary';
import { hrefFor, navItem, type Route } from '../navigation';
import { CITY_ALIASES } from './aliases';
import type { SearchEntry } from './searchIndex';

interface Place {
  /** Its search words are `search.words.<key>`. */
  key: string;
  route: Route;
  query?: Record<string, string>;
  /** Title when it isn't the screen's own name. */
  labelKey?: string;
  /** Also there when no game is running. */
  always?: boolean;
}

/** Every place in the game worth jumping to. */
export const PLACES: readonly Place[] = [
  { key: 'ops', route: 'ops' },
  { key: 'messages', route: 'ops', query: { tab: 'messages' }, labelKey: 'search.place.messages' },
  { key: 'today', route: 'ops', query: { tab: 'today' }, labelKey: 'search.place.today' },
  { key: 'week', route: 'week' },
  { key: 'map', route: 'map', always: true },
  { key: 'routes', route: 'network' },
  { key: 'losing', route: 'network', query: { show: 'losing' }, labelKey: 'search.place.losing' },
  { key: 'markets', route: 'markets' },
  { key: 'compare', route: 'compare' },
  { key: 'flows', route: 'flows' },
  { key: 'hubFlows', route: 'flows', query: { tab: 'hub' }, labelKey: 'flows.tab.hub' },
  { key: 'timetable', route: 'timetable' },
  { key: 'seasonPlan', route: 'timetable', query: { tab: 'season' }, labelKey: 'seasonPlan.title' },
  { key: 'fares', route: 'fares' },
  { key: 'overbooking', route: 'fares', query: { tab: 'overbooking' }, labelKey: 'overbook.title' },
  { key: 'connections', route: 'hub', query: { tab: 'connections' }, labelKey: 'areas.network.cards.connections.title' },
  { key: 'gates', route: 'hub', query: { tab: 'gates' }, labelKey: 'search.place.gates' },
  { key: 'bases', route: 'hub', query: { tab: 'bases' }, labelKey: 'areas.network.cards.bases.title' },
  { key: 'slots', route: 'rules', query: { tab: 'slots' }, labelKey: 'areas.network.cards.slots.title' },
  { key: 'airportDeals', route: 'rules', query: { tab: 'incentives' }, labelKey: 'search.place.airportDeals' },
  { key: 'rights', route: 'rules', query: { tab: 'rights' }, labelKey: 'areas.network.cards.rights.title' },
  { key: 'fleet', route: 'fleet' },
  { key: 'idle', route: 'fleet', query: { show: 'idle' }, labelKey: 'search.place.idle' },
  { key: 'lease', route: 'acquire', query: { tab: 'market' }, labelKey: 'search.place.lease' },
  { key: 'buy', route: 'acquire', query: { tab: 'buy' }, labelKey: 'search.place.buy' },
  { key: 'auctions', route: 'acquire', query: { tab: 'auction' }, labelKey: 'search.place.auctions' },
  { key: 'order', route: 'acquire', query: { tab: 'order' }, labelKey: 'search.place.order' },
  { key: 'deals', route: 'acquire', query: { tab: 'order' }, labelKey: 'search.place.deals' },
  { key: 'maintenance', route: 'maintenance' },
  { key: 'crews', route: 'crews' },
  { key: 'leaseOut', route: 'fleet', query: { tab: 'leased' }, labelKey: 'leaseOut.title' },
  { key: 'trainingCentre', route: 'crews', query: { tab: 'training' }, labelKey: 'training.title' },
  { key: 'management', route: 'management' },
  { key: 'departments', route: 'management', query: { tab: 'departments' }, labelKey: 'dept.gridTitle' },
  { key: 'goals', route: 'management', query: { tab: 'goals' }, labelKey: 'budget.title' },
  { key: 'record', route: 'management', query: { tab: 'record' }, labelKey: 'mgmt.record' },
  { key: 'livery', route: 'livery' },
  { key: 'business', route: 'business' },
  { key: 'cabins', route: 'product', query: { tab: 'cabins' }, labelKey: 'search.place.cabins' },
  { key: 'onboard', route: 'product', query: { tab: 'products' }, labelKey: 'search.place.onboard' },
  { key: 'catering', route: 'product', query: { tab: 'catering' }, labelKey: 'search.place.catering' },
  { key: 'crewsvc', route: 'product', query: { tab: 'crew' }, labelKey: 'search.place.crewsvc' },
  { key: 'look', route: 'product', query: { tab: 'look' }, labelKey: 'search.place.look' },
  { key: 'ground', route: 'product', query: { tab: 'lounges' }, labelKey: 'search.place.ground' },
  { key: 'product', route: 'product' },
  { key: 'marketing', route: 'marketing' },
  { key: 'holidays', route: 'holidays' },
  { key: 'loyalty', route: 'loyalty' },
  { key: 'bankCard', route: 'loyalty', query: { tab: 'card' }, labelKey: 'card.title' },
  { key: 'alliances', route: 'alliances' },
  { key: 'charter', route: 'charter' },
  { key: 'cargo', route: 'cargo' },
  { key: 'freighters', route: 'cargo', query: { tab: 'freighters' }, labelKey: 'cargo.freighters.title' },
  { key: 'cargoContracts', route: 'cargo', query: { tab: 'contracts' }, labelKey: 'cargo.contracts.title' },
  { key: 'plan', route: 'plan' },
  { key: 'finance', route: 'finance' },
  { key: 'balance', route: 'finance', query: { tab: 'cash' }, labelKey: 'tabs.finance.cash' },
  { key: 'loans', route: 'finance', query: { tab: 'loans' }, labelKey: 'tabs.finance.loans' },
  { key: 'hedging', route: 'finance', query: { tab: 'hedging' }, labelKey: 'tabs.finance.hedging' },
  { key: 'climate', route: 'finance', query: { tab: 'climate' }, labelKey: 'tabs.finance.climate' },
  { key: 'report', route: 'report' },
  { key: 'shares', route: 'shares' },
  { key: 'board', route: 'board' },
  { key: 'career', route: 'career' },
  { key: 'group', route: 'group' },
  { key: 'investments', route: 'investments' },
  { key: 'rankings', route: 'rankings' },
  { key: 'airlines', route: 'airlines', always: true },
  { key: 'aircraft', route: 'aircraft', labelKey: 'search.place.types', always: true },
  { key: 'achievements', route: 'achievements' },
  { key: 'history', route: 'history', always: true },
  { key: 'saves', route: 'saves', always: true },
  { key: 'settings', route: 'settings', always: true },
  { key: 'help', route: 'help', always: true },
  { key: 'sources', route: 'sources', always: true },
  { key: 'new', route: 'new', always: true },
];

const SIZE_WEIGHT = { large: 6, medium: 3, small: 0 } as const;

export function buildEntries(o: { t: TFunction; language: Language; game: GameState | null; airline: Airline | null; world: EngineWorld | null }): SearchEntry[] {
  const { t, language, game, airline, world } = o;
  const out: SearchEntry[] = [];

  for (const p of PLACES) {
    if (!p.always && !airline) continue;
    out.push({
      kind: 'screen',
      key: `screen:${p.key}`,
      title: t(p.labelKey ?? navItem(p.route).labelKey),
      href: hrefFor(p.route, p.query),
      icon: navItem(p.route).icon,
      words: t(`search.words.${p.key}`),
    });
  }
  if (airline)
    for (const d of DEPARTMENTS)
      out.push({ kind: 'screen', key: `dept:${d}`, title: t('search.head', { dept: t(`mgmt.dept.${d}`) }), sub: airline.mgmt?.heads[d]?.name, href: hrefFor('management', { dept: d }), icon: 'people', words: t('search.words.management') });

  const used = new Map<string, number>();
  if (game && airline && world) {
    const ids = groupIds(game, airline.id);
    const code = (id: string) => world.airportById.get(id)?.iata ?? id;
    const several = ids.length > 1;
    const numbers = new Map<string, number[]>();
    for (const f of Object.values(game.flights ?? {})) (numbers.get(f.routeId) ?? numbers.set(f.routeId, []).get(f.routeId)!).push(f.flightNumber);
    for (const r of Object.values(game.routes)) {
      if (!ids.includes(r.airlineId)) continue;
      const own = game.airlines[r.airlineId]!;
      const [a, b] = [world.airportById.get(r.originId), world.airportById.get(r.destinationId)];
      const [ca, cb] = [code(r.originId), code(r.destinationId)];
      used.set(r.destinationId, (used.get(r.destinationId) ?? 0) + 1);
      const flights = [...new Set([r.flightNumber, ...(numbers.get(r.id) ?? [])])].flatMap((n) => [`${own.iata}${n}`, `${own.iata}${n + 1}`]);
      const what = r.charter ? t('nav.charter') : r.freight ? t('nav.cargo') : null;
      out.push({
        kind: 'route',
        key: `route:${r.id}`,
        title: `${ca}–${cb}`,
        sub: [several ? own.name : null, `${a?.city ?? ''} – ${b?.city ?? ''}`, `${own.iata} ${r.flightNumber}`, what].filter(Boolean).join(' · '),
        href: hrefFor('route', { id: r.id }),
        icon: 'network',
        codes: [cb, b?.icao ?? '', `${ca}${cb}`, `${cb}${ca}`, ...flights].filter(Boolean),
        names: `${b?.city ?? ''}, ${b?.iata ? (CITY_ALIASES[b.iata] ?? '') : ''}, ${b ? countryName(language, b.country, b.country) : ''}`,
        words: `${a?.iata ? (CITY_ALIASES[a.iata] ?? '') : ''} ${b?.name ?? ''}`,
        airlineId: r.airlineId,
      });
    }
    for (const a of Object.values(game.aircraft)) {
      if (!ids.includes(a.airlineId)) continue;
      const type = getAircraftType(a.typeId);
      out.push({
        kind: 'plane',
        key: `plane:${a.id}`,
        title: a.registration || t('network.waitingDelivery'),
        sub: [several ? game.airlines[a.airlineId]!.name : null, type.name, a.builtYear].filter(Boolean).join(' · '),
        href: hrefFor('plane', { id: a.id }),
        icon: 'fleet',
        codes: a.registration ? [a.registration, a.registration.split('-').at(-1)!] : [],
        words: `${type.manufacturer} ${a.typeId}`,
        airlineId: a.airlineId,
      });
    }
  }

  for (const a of world?.airportById.values() ?? []) {
    const country = countryName(language, a.country, a.country);
    out.push({
      kind: 'airport',
      key: `airport:${a.id}`,
      title: `${a.iata ?? a.icao ?? a.id} · ${a.name}`,
      sub: `${a.city ? `${a.city}, ` : ''}${country}`,
      href: hrefFor('map', { airport: a.id }),
      icon: 'map',
      codes: [a.iata ?? '', a.icao ?? ''].filter(Boolean),
      names: `${a.name}, ${a.city}, ${a.iata ? (CITY_ALIASES[a.iata] ?? '') : ''}${a.size === 'large' ? `, ${country}` : ''}`,
      weight: SIZE_WEIGHT[a.size] + Math.min(3, a.marketPop / 3_000_000),
    });
  }
  for (const a of world?.realAirlines?.byId.values() ?? [])
    out.push({
      kind: 'airline',
      key: `airline:${a.id}`,
      title: airlineName(t, language, a.name),
      sub: [a.iata, a.icao, countryName(language, a.country ?? '', a.country ?? '')].filter(Boolean).join(' · '),
      href: hrefFor('airlines', { id: a.id }),
      icon: 'airlines',
      codes: [a.iata ?? '', a.icao ?? ''].filter(Boolean),
    });
  for (const type of AIRCRAFT_TYPES)
    out.push({ kind: 'type', key: `type:${type.id}`, title: `${type.manufacturer} ${type.name}`, href: hrefFor('aircraft', { id: type.id }), icon: 'types', codes: [type.id, type.name], names: type.name });
  for (const id of Object.keys(TERMS))
    out.push({ kind: 'term', key: `term:${id}`, title: t(`help.terms.${id}.name`), sub: t(`help.terms.${id}.short`), href: hrefFor('help', { term: id }), icon: 'help' });
  return out;
}
