// Filters of your own network on the map (2026-12-28): which routes to draw, by last week's figures, length, aircraft
// type and station. Chips that match nothing are left out, like in the routes list.
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { getAircraftType } from '../../data/aircraft';
import { distanceKm } from '../../engine/geo';
import { pairsOfRoute } from '../../engine/schedule';
import type { Airline, GameState, Route } from '../../engine/state';
import type { EngineWorld } from '../../engine/world';
import { formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { FilterChips, useKept } from '../components/ShortList';
import { lfClass } from '../network/lfClass';
import { passesRoute, ROUTE_FILTERS, routeLoad, routeResult } from '../network/routeFilters';

/** Where the products' long flights begin, too. */
const LONG_HAUL_KM = 4000;

const FILTERS = [...ROUTE_FILTERS, 'long'] as const;
type Filter = (typeof FILTERS)[number];

export interface MapFilterState {
  /** The routes to draw, or null for all of them. */
  ids: ReadonlySet<string> | null;
  total: number;
  chips: { value: Filter; label: string; count: number }[];
  filter: Filter;
  setFilter: (f: Filter) => void;
  types: string[];
  type: string;
  setType: (id: string) => void;
  stations: string[];
  station: string;
  setStation: (id: string) => void;
}

export function useMapFilters(game: GameState | null, world: EngineWorld | null, airline: Airline | null | undefined): MapFilterState {
  const { t } = useTranslation();
  const [filter, setFilter] = useKept<Filter>('map.filter', 'all');
  const [type, setType] = useKept('map.type', '');
  const [station, setStation] = useKept('map.station', '');
  const week = game && airline ? game.finance[airline.id]?.history.at(-1) : undefined;
  // Routes and their aircraft change with commands and weeks, not with every tick of the clock.
  const key = game && airline ? Object.values(game.routes).map((r) => (r.airlineId === airline.id ? r.id : '')).join() + Object.keys(game.flights).length : '';
  return useMemo(() => {
    const none = { ids: null, total: 0, chips: [], filter, setFilter, types: [], type: '', setType, stations: [], station: '', setStation };
    if (!game || !world || !airline) return none;
    const routes = Object.values(game.routes).filter((r) => r.airlineId === airline.id);
    const typesOf = new Map(routes.map((r) => [r.id, new Set([r.aircraftId, ...pairsOfRoute(game, r.id).map((p) => p.aircraftId)].flatMap((id) => (id && game.aircraft[id] ? [game.aircraft[id]!.typeId] : [])))]));
    const types = [...new Set([...typesOf.values()].flatMap((x) => [...x]))].sort((a, b) => getAircraftType(a).name.localeCompare(getAircraftType(b).name));
    const stations = [...new Set(routes.map((r) => r.originId))];
    // A type or base that is gone (or another airline's) no longer filters.
    const ofType = types.includes(type) ? type : '';
    const ofStation = stations.includes(station) ? station : '';
    const long = (r: Route) => {
      const a = world.airportById.get(r.originId);
      const b = world.airportById.get(r.destinationId);
      return !!a && !!b && distanceKm(a, b) >= LONG_HAUL_KM;
    };
    const pass = (r: Route, f: Filter) => (f === 'long' ? long(r) : passesRoute(game, r, week?.routes[r.id], f));
    const pool = routes.filter((r) => (!ofType || typesOf.get(r.id)!.has(ofType)) && (!ofStation || r.originId === ofStation));
    const chosen = filter === 'all' ? pool : pool.filter((r) => pass(r, filter));
    return {
      ...none,
      ids: chosen.length === routes.length ? null : new Set(chosen.map((r) => r.id)),
      total: routes.length,
      chips: FILTERS.map((f) => ({ value: f, label: t(f === 'long' ? 'mapFilter.long' : `lists.route.${f}`), count: pool.filter((r) => pass(r, f)).length })),
      types,
      type: ofType,
      stations,
      station: ofStation,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, week, world, airline?.id, filter, type, station, t]);
}

export function MapFilters({ s, code }: { s: MapFilterState; code: (id: string) => string }) {
  const { t } = useTranslation();
  if (s.total < 2) return null;
  return (
    <div className="map-filters">
      <FilterChips label={t('lists.filter')} value={s.filter} options={s.chips} onChange={s.setFilter} />
      {s.types.length > 1 && (
        <select className="map-filters__select" value={s.type} aria-label={t('mapFilter.type')} onChange={(e) => s.setType(e.target.value)}>
          <option value="">{t('mapFilter.type')}</option>
          {s.types.map((id) => (
            <option key={id} value={id}>
              {getAircraftType(id).name}
            </option>
          ))}
        </select>
      )}
      {s.stations.length > 1 && (
        <select className="map-filters__select" value={s.station} aria-label={t('mapFilter.station')} onChange={(e) => s.setStation(e.target.value)}>
          <option value="">{t('mapFilter.station')}</option>
          {s.stations.map((id) => (
            <option key={id} value={id}>
              {t('mapFilter.from', { code: code(id) })}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}

/** What a route line says when you point at it. */
export function RouteTip({ game, world, airline, id }: { game: GameState; world: EngineWorld | null; airline: Airline; id: string }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const r = game.routes[id];
  if (!r) return null;
  const s = game.finance[airline.id]?.history.at(-1)?.routes[id];
  const code = (x: string) => world?.airportById.get(x)?.iata ?? x;
  const lf = routeLoad(s);
  const result = routeResult(s);
  return (
    <>
      <strong className="mono">
        {code(r.originId)}–{code(r.destinationId)}
      </strong>{' '}
      <span className="muted">{world?.airportById.get(r.destinationId)?.city}</span>
      <br />
      {lf === null || result === null ? (
        <span className="muted">{t('network.noDataYet')}</span>
      ) : (
        <>
          <span className={lfClass(lf)}>{t('mapFilter.full', { value: formatNumber(language, lf * 100) })}</span> ·{' '}
          <span className={`mono ${result >= 0 ? 'text--normal' : 'text--warning'}`}>{formatMoney(language, { amount: Math.round(result), currency: airline.currency })}</span>
        </>
      )}
    </>
  );
}
