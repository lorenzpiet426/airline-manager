// The routes list (2026-12-23): one line per route — flights a week, load factor, last week's result with its bar — with
// filters, search and sorting; a tap opens the route's details in place.
import { useEffect, } from 'react';
import { useTranslation } from 'react-i18next';
import { ownSeats } from '../../engine/seatMarket';
import { getAircraftType } from '../../data/aircraft';
import { pairsOfRoute } from '../../engine/schedule';
import { nextPeriod, outOfSeason } from '../../engine/seasons';
import type { Airline, GameState, Route } from '../../engine/state';
import { toDate } from '../../engine/time';
import { localBusinessShare, routeCharacter, type RouteCharacter } from '../../engine/travellerMix';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { ShareBar, ZeroBar } from '../charts/Bars';
import { FilterChips, matches, SearchBox, ShortList, ShortRow, useKept } from '../components/ShortList';
import { TravellerMixBar } from '../components/TravellerMixBar';
import { useEngineWorld, useGameWorld } from '../game/useEngineWorld';
import { hhmmText } from '../game/timetableText';
import { RichText } from '../help/Term';
import { rememberOrder } from '../details/listOrder';
import { hrefFor, useRouteParam } from '../navigation';
import { lfClass } from './lfClass';
import { passesRoute, ROUTE_FILTERS, routeLoad, routeResult, type RouteFilter } from './routeFilters';
import { RouteTrend } from './RouteTrend';
import { SeatMarketBar, useSeatMarket } from './SeatMarketBar';
import { seasonText } from './SeasonPicker';
import { PickBar, PickButton, usePicked } from '../bulk/PickBar';
import { RouteChanges } from '../bulk/RouteChanges';
import { Note } from '../components/Note';

type Sort = 'result' | 'load' | 'number' | 'business';

/** Fare factor as a signed percentage: 0.85 → "−15", 1.1 → "+10". */
export const signedPercent = (factor: number) => {
  const pct = Math.round((factor - 1) * 100);
  return pct > 0 ? `+${pct}` : pct < 0 ? `−${-pct}` : '±0';
};

export function RouteList({ game, airline, routes, onEdit }: { game: GameState; airline: Airline; routes: Route[]; onEdit: (id: string) => void }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const world = useGameWorld();
  const engineWorld = useEngineWorld();
  const [filter, setFilter] = useKept<RouteFilter>('routes.filter', 'all');
  const [kind, setKind] = useKept<'all' | RouteCharacter>('routes.kind', 'all');
  const [sort, setSort] = useKept<Sort>('routes.sort', 'result');
  const [search, setSearch] = useKept('routes.search', '');
  // A link can set the filter (#/network?show=losing from the to-do list); the others are cleared so nothing is hidden.
  const wanted = useRouteParam('show');
  useEffect(() => {
    if (!wanted || !(ROUTE_FILTERS as readonly string[]).includes(wanted)) return;
    setFilter(wanted as RouteFilter);
    setKind('all');
    setSearch('');
    window.history.replaceState(null, '', hrefFor('network'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted]);

  const week = game.finance[airline.id]?.history.at(-1);
  const stats = (r: Route) => week?.routes[r.id];
  const code = (id: string) => world?.airportById.get(id)?.iata ?? id;
  const city = (id: string) => world?.airportById.get(id)?.city ?? '';
  const pool = routes.filter(
    (r) => (kind === 'all' || routeCharacter(stats(r)?.mix) === kind) && (!search || matches(search, `${code(r.originId)} ${code(r.destinationId)} ${city(r.originId)} ${city(r.destinationId)} ${airline.iata} ${airline.iata}${r.flightNumber} ${r.flightNumber}`)),
  );
  const rank = (r: Route): number => {
    if (sort === 'number') return 0;
    if (sort === 'result') return routeResult(stats(r)) ?? -Infinity;
    if (sort === 'load') return routeLoad(stats(r)) ?? -Infinity;
    // Routes with few local passengers (nearly all connecting) say little about business travel: last.
    const m = stats(r)?.mix;
    return m && m.pax.business + m.pax.leisure >= 100 ? (localBusinessShare(m) ?? -1) : -1;
  };
  // Of the losing routes the worst come first.
  const turn = filter === 'losing' && sort === 'result' ? -1 : 1;
  const shown = pool
    .filter((r) => passesRoute(game, r, stats(r), filter))
    .map((r) => ({ r, k: rank(r) }))
    .sort((a, b) => (a.k === b.k ? a.r.flightNumber - b.r.flightNumber : turn * (b.k - a.k)))
    .map((x) => x.r);
  rememberOrder('network', shown.map((r) => r.id));
  const picked = usePicked('routes', routes.filter((r) => !r.charter && !r.freight).map((r) => r.id));
  const pickable = (r: Route) => !r.charter && !r.freight;
  const max = Math.max(1, ...routes.map((r) => Math.abs(routeResult(stats(r)) ?? 0)));

  return (
    <>
      {routes.length > 1 && (
        <>
          <FilterChips
            label={t('lists.filter')}
            value={filter}
            options={ROUTE_FILTERS.map((f) => ({ value: f, label: t(`lists.route.${f}`), count: pool.filter((r) => passesRoute(game, r, stats(r), f)).length }))}
            onChange={setFilter}
          />
          <div className="toolbar-row routes__tools">
            <SearchBox value={search} onChange={setSearch} placeholder={t('lists.searchRoute')} />
            <label className="field field--inline">
              <span className="field__label">{t('mix.sortBy')}</span>
              <select className="input" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                {(['result', 'load', 'number', 'business'] as const).map((v) => (
                  <option key={v} value={v}>
                    {t(`mix.sort.${v}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field field--inline">
              <span className="field__label">{t('mix.show')}</span>
              <select className="input" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
                <option value="all">{t('mix.kindAll', { count: routes.length })}</option>
                {(['business', 'holiday', 'connecting', 'mixed'] as const).map((k) => (
                  <option key={k} value={k}>
                    {t(`mix.character.${k}`)} ({routes.filter((r) => routeCharacter(stats(r)?.mix) === k).length})
                  </option>
                ))}
              </select>
            </label>
            <PickButton picked={picked} />
          </div>
        </>
      )}
      <ShortList
        id="routes"
        items={shown}
        empty={t('lists.none')}
        head={[t('lists.head.route'), t('lists.head.perWeek'), t('lists.head.load'), t('lists.head.balance'), t('lists.head.result')]}
        row={(r) => {
          const s = stats(r);
          const result = routeResult(s);
          const lf = routeLoad(s);
          const resting = outOfSeason(r, game.time);
          return (
            <ShortRow
              key={r.id}
              pick={picked.on && pickable(r) ? { on: picked.picked.includes(r.id), toggle: () => picked.toggle(r.id) } : undefined}
              title={`${code(r.originId)}–${code(r.destinationId)}`}
              sub={`${city(r.destinationId)} · ${airline.iata} ${r.flightNumber}`}
              chips={
                r.closesAt !== undefined ? (
                  <span className="chip chip--caution">{t('seasonPlan.closes', { date: formatGameDate(language, toDate(r.closesAt), false) })}</span>
                ) : resting ? (
                  <span className="chip chip--caution">{t('season.restingUntil', { date: formatGameDate(language, toDate(nextPeriod(r.season, game.time)?.[0] ?? game.time), false) })}</span>
                ) : r.season ? (
                  <span className="chip chip--normal">{seasonText(t, language, r.season)}</span>
                ) : undefined
              }
              cells={[
                <span className="mono">
                  {t('lists.perWeek', { count: r.frequency })}
                  <span className="block small muted">{t('lists.seatsWeek', { value: formatNumber(language, ownSeats(game, r).seats) })}</span>
                </span>,
                lf === null ? <span className="muted">—</span> : <ShareBar share={lf} text={`${formatNumber(language, lf * 100, 0)} %`} />,
                result === null ? null : <ZeroBar value={result} max={max} />,
              ]}
              value={result === null ? t('lists.noData') : formatMoney(language, { amount: Math.round(result), currency: airline.currency })}
              tone={result === null ? 'muted' : result >= 0 ? 'text--normal' : 'text--warning'}
            >
              <RouteDetails game={game} airline={airline} route={r} onEdit={() => onEdit(r.id)} />
            </ShortRow>
          );
        }}
      />
      <Note>{t('charts.routesNote')}</Note>
      <PickBar kind="route" game={game} airline={airline} picked={picked} shown={shown.filter(pickable).map((r) => r.id)}>
        {engineWorld && (
          <RouteChanges
            game={game}
            world={engineWorld}
            airline={airline}
            routes={picked.picked.map((id) => game.routes[id]!)}
            name={(id) => `${code(game.routes[id]!.originId)}–${code(game.routes[id]!.destinationId)}`}
          />
        )}
      </PickBar>
    </>
  );
}

/** A quick look when the line is open; everything else is on the route's page. */
function RouteDetails({ game, airline, route, onEdit }: { game: GameState; airline: Airline; route: Route; onEdit: () => void }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const world = useGameWorld();
  const from = world?.airportById.get(route.originId);
  const pairs = pairsOfRoute(game, route.id);
  const fleet = [...new Set(pairs.map((p) => p.aircraftId))].map((id) => game.aircraft[id]).filter((a) => a !== undefined);
  const departures = [...new Set(pairs.map((p) => p.dep))].sort((a, b) => a - b);
  const history = game.finance[airline.id]?.history ?? [];
  const stats = history[history.length - 1]?.routes[route.id];
  const character = routeCharacter(stats?.mix);
  const engineWorld = useEngineWorld();
  const plain = !route.freight && !route.charter;
  const seats = useSeatMarket(game, engineWorld, airline, plain ? engineWorld?.airportById.get(route.originId) : undefined, plain ? engineWorld?.airportById.get(route.destinationId) : undefined);

  return (
    <>
      <p className="chip-row">
        {character && <span className={`chip tmix__chip tmix__chip--${character}`}>{t(`mix.character.${character}`)}</span>}
        {route.service && <span className="chip chip--planned">{t('routeService.chip')}</span>}
      </p>
      <dl className="facts facts--compact">
        <dt>{t('network.aircraft')}</dt>
        <dd className="mono">
          {fleet.map((aircraft) => (
            <span key={aircraft.id} className="block">
              <a href={hrefFor('plane', { id: aircraft.id })}>{aircraft.registration}</a> · {getAircraftType(aircraft.typeId).name}
              {aircraft.status === 'delivering' && <span className="text--caution"> · {t('network.waitingDelivery')}</span>}
            </span>
          ))}
        </dd>
        <dt>{t('timetable.departuresFrom', { airport: from?.iata ?? route.originId })}</dt>
        <dd className="mono">{departures.map(hhmmText).join(' · ') || '—'}</dd>
        <dt>{t('network.fare')}</dt>
        <dd className="mono">{t('network.farePercent', { value: signedPercent(route.fareFactor) })}</dd>
        {stats ? (
          <>
            <dt>{t('network.lastWeekPax')}</dt>
            <dd className="mono">
              {formatNumber(language, Math.round(stats.pax))} ·{' '}
              <span className={lfClass(stats.pax / Math.max(1, stats.seats))}>
                {formatNumber(language, (stats.pax / Math.max(1, stats.seats)) * 100)} % {t('network.lfShort')}
              </span>
            </dd>
            {stats.mix && (
              <>
                <dt>
                  <RichText text={`[[travellerMix|${t('mix.title')}]]`} />
                </dt>
                <dd>
                  <TravellerMixBar mix={stats.mix} money={(v) => formatMoney(language, { amount: v, currency: airline.currency }, false)} />
                </dd>
              </>
            )}
          </>
        ) : (
          <>
            <dt>{t('network.lastWeekPax')}</dt>
            <dd className="muted">{t('network.noDataYet')}</dd>
          </>
        )}
      </dl>
      {seats && engineWorld && <SeatMarketBar m={seats} world={engineWorld} compact />}
      <RouteTrend history={history} routeId={route.id} currency={airline.currency} />
      <div className="toolbar-row">
        <a className="button button--small button--primary" href={hrefFor('route', { id: route.id })}>
          {t('detail.openPage', { name: `${from?.iata ?? route.originId}–${world?.airportById.get(route.destinationId)?.iata ?? route.destinationId}` })}
        </a>
        <button type="button" className="button button--small" onClick={onEdit}>
          {t('network.edit')}
        </button>
      </div>
    </>
  );
}
