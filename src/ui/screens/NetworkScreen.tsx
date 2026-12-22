import { SubfleetTable } from '../game/OccPanel';
import { Waterfall } from '../charts/Bars';
import { RoutesGlance } from '../network/RoutesGlance';
import { groupExtra } from '../../engine/group';
import { useEffect, useMemo, useState } from 'react';
import { airlineName } from '../game/airlineName';
import { conditionsOf } from '../../engine/worldEvents';
import { faresFreeFrom } from '../../data/eras';
import { Segmented } from '../components/Segmented';
import { DeparturesBoard } from '../network/DeparturesBoard';
import { nextSpec, TimetableEditor } from '../network/TimetableEditor';
import { FaresView } from '../network/FaresView';
import { loyaltyPull } from '../../engine/loyalty';
import { ConnectionsView } from '../network/ConnectionsView';
import { SlotsView } from '../network/SlotsView';
import { designationFor } from '../../engine/trafficRights';
import { RightsNote, RightsView } from '../network/RightsView';
import { TaxesNote } from '../network/TaxesNote';
import { IncentivesNote, IncentivesView } from '../network/Incentives';
import { paybackUsd } from '../../engine/incentives';
import { climateOf } from '../../engine/climate';
import { HubView } from '../network/HubView';
import { BasesView } from '../network/BasesView';
import { SeasonPicker, seasonText } from '../network/SeasonPicker';
import { nextPeriod, outOfSeason } from '../../engine/seasons';
import { daysText, hhmmText, weekdayNames } from '../game/timetableText';
import { useTranslation } from 'react-i18next';
import { Panel } from '../components/Panel';
import { SourceTag } from '../components/SourceTag';
import { TailFin } from '../components/TailFin';
import { AirportSearch } from '../map/AirportSearch';
import { usePlayer } from '../game/usePlayer';
import { useEngineWorld } from '../game/useEngineWorld';
import { getAircraftType } from '../../data/aircraft';
import { useGameWorld } from '../game/useEngineWorld';
import {
  aircraftHours,
  applyCommand,
  draftRoute,
  FARE_FACTOR_RANGE,
  fareRange,
  MAX_FREQUENCY,
  validateRoute,
  type Command,
  type CommandError,
  type FlightSpec,
} from '../../engine/commands';
import { planFor } from '../../engine/operations';
import { dailyDepreciation } from '../../engine/fleet';
import { pairsOfRoute, validateSpecs } from '../../engine/schedule';
import { dayCount } from '../../engine/timetable';
import {
  competitorCabin,
  competitorDepartures,
  competitorsOn,
  crewCostPerDayUsd,
  market,
  marketFareUsd,
  nearbyCounted,
  roundTripHours,
  routeWeek,
  totalCosts,
  WEEKLY_AVAILABLE_HOURS,
} from '../../engine/economics';
import { distanceKm } from '../../engine/geo';
import { convert, money } from '../../engine/money';
import type { Airline, CabinClass, ClassFares, GameState, Route, RouteSeason, TravellerMix, PnlWeek } from '../../engine/state';
import { Sparkline } from '../game/Dashboard';
import { addMix, emptyMix, localBusinessShare, routeCharacter, type RouteCharacter } from '../../engine/travellerMix';
import { RouteService } from '../network/RouteService';
import { TravellerMixBar } from '../components/TravellerMixBar';
import { RichText } from '../help/Term';
import { CLASSES, classFareRatio, DEFAULT_CLASS_FARES, haul } from '../../engine/cabins';
import { fromDate, toDate } from '../../engine/time';
import { sendCommand } from '../../game/store';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { hrefFor, useRouteParam } from '../navigation';
import { routeTransfers } from '../../engine/transfers';
import { groundContext } from '../../engine/hub';
import { stationOf, stationsOf } from '../../engine/bases';
import { nextSeasonStart, slotPriceUsd, type SlotShortfall } from '../../engine/slots';

/** Load factor colours (ECAM logic): green good, amber weak, red poor. */
export const lfClass = (lf: number) => (lf >= 0.75 ? 'text--normal' : lf >= 0.55 ? 'text--caution' : 'text--warning');

/** Fare factor as a signed percentage: 0.85 → "−15", 1.1 → "+10". */
const signed = (factor: number) => {
  const pct = Math.round((factor - 1) * 100);
  return pct > 0 ? `+${pct}` : pct < 0 ? `−${-pct}` : '±0';
};

type Editing = { mode: 'new' } | { mode: 'edit'; routeId: string } | null;

/** Rights problems the planner's rights note explains itself (Phase 12.1). */
const RIGHTS_SHOWN = new Set<string>(['noDesignation', 'designationPending', 'cabotage', 'fifthFreedom', 'flightBan', 'rightsCap', 'nightQuota']);

/** The Network area's screens (2026-12-12: they were eight tabs of one screen). */
export type NetworkPage = 'network' | 'timetable' | 'fares' | 'hub' | 'rules';
/** Where the old tab links (#/network?tab=…) lead now: a screen, and a sub-tab on Hub & bases or Slots & rights. */
const OLD_TABS: Record<string, [NetworkPage, string?]> = {
  timetable: ['timetable'],
  fares: ['fares'],
  connections: ['hub', 'connections'],
  hub: ['hub', 'gates'],
  bases: ['hub', 'bases'],
  slots: ['rules', 'slots'],
  rights: ['rules', 'rights'],
};
type HubTab = 'connections' | 'gates' | 'bases';
type RulesTab = 'slots' | 'rights' | 'incentives';

export function NetworkScreen({ page = 'network' }: { page?: NetworkPage }) {
  const { t } = useTranslation();
  const { game, airline } = usePlayer();
  const world = useGameWorld();
  const engineWorld = useEngineWorld();
  const [editing, setEditing] = useState<Editing>(null);
  // Links can still open an old tab (#/network?tab=slots): send them to the screen that has it now.
  const wanted = useRouteParam('tab');
  useEffect(() => {
    if (page !== 'network' || !wanted || !OLD_TABS[wanted]) return;
    const [to, sub] = OLD_TABS[wanted]!;
    window.location.replace(hrefFor(to, sub ? { tab: sub } : undefined));
  }, [page, wanted]);
  const [hubTab, setHubTab] = useState<HubTab>('connections');
  const [rulesTab, setRulesTab] = useState<RulesTab>('slots');
  useEffect(() => {
    if (page === 'hub' && (wanted === 'connections' || wanted === 'gates' || wanted === 'bases')) setHubTab(wanted);
    if (page === 'rules' && (wanted === 'slots' || wanted === 'rights' || wanted === 'incentives')) setRulesTab(wanted);
  }, [page, wanted]);
  useEffect(() => setEditing(null), [page]);
  // Hub & bases: the hub or one of the bases (Phase 7.4).
  const [station, setStation] = useState(airline?.hubId ?? '');
  // Routes list (2026-12-22): sort and filter by who flies.
  const [routeSort, setRouteSort] = useState<'number' | 'business' | 'result'>('number');
  const [routeKind, setRouteKind] = useState<'all' | RouteCharacter>('all');
  const title = t(`nav.${page === 'network' ? 'routes' : page}`);

  if (!game || !airline) {
    return (
      <div className="screen">
        <h1 className="screen__title">{title}</h1>
        <Panel title={title}>
          <p className="muted">{t('fleet.noGame')}</p>
          <a href={hrefFor('new')} className="button button--primary">
            {t('ops.newGame')}
          </a>
        </Panel>
      </div>
    );
  }

  // Charter flights (Phase 11.4) are on the Charter screen.
  const lastWeek = game.finance[airline.id]?.history.at(-1);
  const allRoutes = Object.values(game.routes).filter((r) => r.airlineId === airline.id && !r.charter && !r.freight);
  const bizOf = (r: Route) => {
    // Routes with few local passengers (nearly all connecting) say little about business travel: last.
    const m = lastWeek?.routes[r.id]?.mix;
    return m && m.pax.business + m.pax.leisure >= 100 ? (localBusinessShare(m) ?? -1) : -1;
  };
  const resultOf = (r: Route) => {
    const s = lastWeek?.routes[r.id];
    return s ? s.revenue - s.directCosts : -Infinity;
  };
  const routes = allRoutes
    .filter((r) => routeKind === 'all' || routeCharacter(lastWeek?.routes[r.id]?.mix) === routeKind)
    .sort((a, b) => (routeSort === 'business' ? bizOf(b) - bizOf(a) : routeSort === 'result' ? resultOf(b) - resultOf(a) : 0) || a.flightNumber - b.flightNumber);
  const hasAircraft = Object.values(game.aircraft).some((a) => a.airlineId === airline.id);
  const code = (id: string) => world?.airportById.get(id)?.iata ?? id;
  const detailed = game.options.scheduling === 'detailed';
  const switchToDetailed = async () => {
    if (!window.confirm(t('timetable.switchConfirm'))) return;
    await sendCommand({ type: 'SetScheduling', airlineId: airline.id, payload: { scheduling: 'detailed' } });
  };
  const stationId = stationsOf(airline).includes(station) ? station : airline.hubId;

  return (
    <div className="screen">
      <h1 className="screen__title">{title}</h1>
      {editing ? (
        <RoutePlanner
          key={editing.mode === 'edit' ? editing.routeId : 'new'}
          game={game}
          airline={airline}
          route={editing.mode === 'edit' ? game.routes[editing.routeId] : undefined}
          onDone={() => setEditing(null)}
        />
      ) : page === 'network' ? (
        <>
          <div className="toolbar-row">
            <p className="muted">{t(detailed ? 'network.introDetailed' : 'network.intro')}</p>
            {hasAircraft ? (
              <button type="button" className="button button--primary" onClick={() => setEditing({ mode: 'new' })} data-guide="openRoute">
                {t('network.open')}
              </button>
            ) : (
              <a href={hrefFor('acquire')} className="button button--primary">
                {t('ops.leaseFirst')}
              </a>
            )}
          </div>
          {allRoutes.length > 1 && (
            <div className="toolbar-row routes__tools">
              <label className="field field--inline">
                <span className="field__label">{t('mix.sortBy')}</span>
                <select className="input" value={routeSort} onChange={(e) => setRouteSort(e.target.value as typeof routeSort)}>
                  <option value="number">{t('mix.sort.number')}</option>
                  <option value="business">{t('mix.sort.business')}</option>
                  <option value="result">{t('mix.sort.result')}</option>
                </select>
              </label>
              <label className="field field--inline">
                <span className="field__label">{t('mix.show')}</span>
                <select className="input" value={routeKind} onChange={(e) => setRouteKind(e.target.value as typeof routeKind)}>
                  <option value="all">{t('mix.kindAll', { count: allRoutes.length })}</option>
                  {(['business', 'holiday', 'connecting', 'mixed'] as const).map((k) => (
                    <option key={k} value={k}>
                      {t(`mix.character.${k}`)} ({allRoutes.filter((r) => routeCharacter(lastWeek?.routes[r.id]?.mix) === k).length})
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          <RoutesGlance game={game} airline={airline} routes={routes} code={code} />
          {routes.length === 0 && allRoutes.length > 0 ? (
            <p className="muted">{t('mix.noneOfKind')}</p>
          ) : routes.length === 0 ? (
            <Panel title={t('network.routes')}>
              <p className="muted">{t('network.empty')}</p>
            </Panel>
          ) : (
            <ul className="cards">
              {routes.map((route) => (
                <RouteCard key={route.id} game={game} airline={airline} route={route} onEdit={() => setEditing({ mode: 'edit', routeId: route.id })} />
              ))}
            </ul>
          )}
        </>
      ) : !engineWorld ? null : page === 'timetable' ? (
        <>
          <div className="toolbar-row">
            <span className="muted small">
              {t(`timetable.mode.${game.options.scheduling}`)}
              {!detailed && (
                <>
                  {' '}
                  <button type="button" className="button button--small" onClick={() => void switchToDetailed()}>
                    {t('timetable.switch')}
                  </button>
                </>
              )}
            </span>
          </div>
          <Panel title={t('occ.subfleetsTitle')} code="ROT">
            <p className="small muted">{t('occ.rotationsIntro')}</p>
            <SubfleetTable game={game} world={engineWorld} airline={airline} />
          </Panel>
          <Panel title={t('timetable.board')} code="FIDS">
            <DeparturesBoard game={game} world={engineWorld} airline={airline} code={code} />
          </Panel>
        </>
      ) : page === 'fares' ? (
        <FaresView game={game} world={engineWorld} airline={airline} code={code} />
      ) : page === 'hub' ? (
        <>
          <div className="toolbar-row">
            <Segmented<HubTab>
              label={t('nav.hub')}
              value={hubTab}
              options={[
                { value: 'connections', label: t('connections.tab') },
                { value: 'gates', label: t('hub.tab') },
                { value: 'bases', label: t('bases.tab') },
              ]}
              onChange={setHubTab}
            />
            {hubTab !== 'bases' && (airline.bases?.length ?? 0) > 0 && (
              <Segmented label={t('bases.station')} value={stationId} options={stationsOf(airline).map((id) => ({ value: id, label: code(id) }))} onChange={setStation} />
            )}
          </div>
          {hubTab === 'connections' ? (
            <ConnectionsView game={game} world={engineWorld} airline={airline} code={code} airportId={stationId} />
          ) : hubTab === 'gates' ? (
            <HubView game={game} world={engineWorld} airline={airline} airportId={stationId} />
          ) : (
            <BasesView game={game} world={engineWorld} airline={airline} code={code} />
          )}
        </>
      ) : (
        <>
          <div className="toolbar-row">
            <Segmented<RulesTab>
              label={t('nav.rules')}
              value={rulesTab}
              options={[
                { value: 'slots', label: t('slots.tab') },
                { value: 'rights', label: t('rights.tab') },
                { value: 'incentives', label: t('incentives.tab') },
              ]}
              onChange={setRulesTab}
            />
          </div>
          {rulesTab === 'slots' ? (
            <SlotsView game={game} world={engineWorld} airline={airline} code={code} />
          ) : rulesTab === 'rights' ? (
            <RightsView game={game} world={engineWorld} airline={airline} />
          ) : (
            engineWorld && <IncentivesView game={game} world={engineWorld} airline={airline} />
          )}
        </>
      )}
    </div>
  );
}

function RouteCard({ game, airline, route, onEdit }: { game: GameState; airline: Airline; route: Route; onEdit: () => void }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const world = useGameWorld();
  const to = world?.airportById.get(route.destinationId);
  const from = world?.airportById.get(route.originId);
  const pairs = pairsOfRoute(game, route.id);
  const fleet = [...new Set(pairs.map((p) => p.aircraftId))].map((id) => game.aircraft[id]).filter((a) => a !== undefined);
  const departures = [...new Set(pairs.map((p) => p.dep))].sort((a, b) => a - b);
  const numbers = [...new Set(pairs.map((p) => p.flightNumber))].sort((a, b) => a - b);
  const history = game.finance[airline.id]?.history ?? [];
  const stats = history[history.length - 1]?.routes[route.id];
  const result = stats ? stats.revenue - stats.directCosts : null;
  const character = routeCharacter(stats?.mix);
  const [onboard, setOnboard] = useState(false);

  return (
    <li className="card">
      <div className="card__head">
        <div className="card__title">
          <span className="card__reg mono">
            {from?.iata ?? route.originId} ⇄ {to?.iata ?? route.destinationId}
          </span>
          <span className="muted">
            <span className="mono">
              {airline.iata} {numbers.length > 1 ? numbers.join(', ') : `${route.flightNumber}/${route.flightNumber + 1}`}
            </span>{' '}
            · {to?.city ?? ''}
          </span>
        </div>
        <span className="chip chip--normal">{t('network.perWeek', { count: route.frequency })}</span>
        {character && <span className={`chip tmix__chip tmix__chip--${character}`}>{t(`mix.character.${character}`)}</span>}
        {route.service && <span className="chip chip--planned">{t('routeService.chip')}</span>}
        {route.season && (
          <span className={`chip ${outOfSeason(route, game.time) ? 'chip--caution' : 'chip--normal'}`}>
            {outOfSeason(route, game.time)
              ? t('season.restingUntil', { date: formatGameDate(language, toDate(nextPeriod(route.season, game.time)?.[0] ?? game.time), false) })
              : seasonText(t, language, route.season)}
          </span>
        )}
      </div>
      <dl className="facts facts--compact">
        <dt>{t('network.aircraft')}</dt>
        <dd className="mono">
          {fleet.map((aircraft) => (
            <span key={aircraft.id} className="block">
              {aircraft.registration} · {getAircraftType(aircraft.typeId).name}
              {aircraft.status === 'delivering' && <span className="text--caution"> · {t('network.waitingDelivery')}</span>}
            </span>
          ))}
        </dd>
        <dt>{t('timetable.departuresFrom', { airport: from?.iata ?? route.originId })}</dt>
        <dd className="mono">{departures.map(hhmmText).join(' · ') || '—'}</dd>
        <dt>{t('network.distance')}</dt>
        <dd className="mono">{formatNumber(language, route.distanceKm)} km</dd>
        <dt>{t('season.label')}</dt>
        <dd>{seasonText(t, language, route.season)}</dd>
        <dt>{t('network.fare')}</dt>
        <dd className="mono">{t('network.farePercent', { value: signed(route.fareFactor) })}</dd>
        {stats ? (
          <>
            <dt>{t('network.lastWeekPax')}</dt>
            <dd className="mono">
              {formatNumber(language, Math.round(stats.pax))} ·{' '}
              <span className={lfClass(stats.pax / Math.max(1, stats.seats))}>
                {formatNumber(language, (stats.pax / Math.max(1, stats.seats)) * 100)} % {t('network.lfShort')}
              </span>
            </dd>
            {stats.transfer !== undefined && stats.pax > 0 && (
              <>
                <dt>{t('network.transferPax')}</dt>
                <dd className="mono">
                  {formatNumber(language, Math.round(stats.transfer))} · {formatNumber(language, (stats.transfer / stats.pax) * 100)} %
                </dd>
              </>
            )}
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
            {stats.classes && Object.keys(stats.classes).length > 1 && (
              <>
                <dt>{t('network.classLf')}</dt>
                <dd className="mono">
                  {CLASSES.filter((cls) => stats.classes?.[cls])
                    .map((cls) => {
                      const c = stats.classes![cls]!;
                      return `${cls} ${formatNumber(language, (c.pax / Math.max(1, c.seats)) * 100)} %`;
                    })
                    .join(' · ')}
                </dd>
              </>
            )}
            <dt>{t('network.lastWeekResult')}</dt>
            <dd className={`mono ${result! >= 0 ? 'text--normal' : 'text--warning'}`}>
              {formatMoney(language, { amount: result!, currency: airline.currency })}
            </dd>
          </>
        ) : (
          <>
            <dt>{t('network.lastWeekPax')}</dt>
            <dd className="muted">{t('network.noDataYet')}</dd>
          </>
        )}
      </dl>
      <RouteTrend history={history} routeId={route.id} currency={airline.currency} />
      <div className="toolbar-row">
        <button type="button" className="button" onClick={onEdit}>
          {t('network.edit')}
        </button>
        <a className="button" href={hrefFor('flights', { route: route.id })}>
          {t('flight.lastFlights')}
        </a>
        {!route.freight && !route.charter && (
          <button type="button" className="button" aria-expanded={onboard} onClick={() => setOnboard(!onboard)}>
            {t('routeService.button')}
          </button>
        )}
      </div>
      {onboard && <RouteService game={game} airline={airline} route={route} />}
    </li>
  );
}

function RoutePlanner({ game, airline, route, onDone }: { game: GameState; airline: Airline; route?: Route; onDone: () => void }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const world = useGameWorld();
  const engineWorld = useEngineWorld();
  // Where the route starts (Phase 7.4): the hub or a base; only aircraft stationed there can fly it.
  const [originId, setOriginId] = useState(route?.originId ?? airline.hubId);
  const fleet = Object.values(game.aircraft).filter((a) => a.airlineId === airline.id && stationOf(airline, a) === originId);
  const detailed = game.options.scheduling === 'detailed';
  const code = (id: string) => world?.airportById.get(id)?.iata ?? id;

  const [destinationId, setDestinationId] = useState<string | null>(route?.destinationId ?? null);
  const [aircraftId, setAircraftId] = useState(route?.aircraftId ?? fleet[0]?.id ?? '');
  const [frequency, setFrequency] = useState(route?.frequency ?? 7);
  const [fareFactor, setFareFactor] = useState(route?.fareFactor ?? 1);
  const [classFares, setClassFares] = useState<ClassFares>(route?.classFares ?? DEFAULT_CLASS_FARES);
  const [specs, setSpecs] = useState<FlightSpec[]>(() =>
    route ? pairsOfRoute(game, route.id).map((p) => ({ id: p.id, aircraftId: p.aircraftId, dep: p.dep, days: p.days, groundMin: p.groundMin })) : [],
  );
  // Seasonal routes (2026-12-10): all year, or summer or winter only.
  const [season, setSeason] = useState<RouteSeason | null>(route?.season ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<CommandError | null>(null);
  // Phase 7.2: the airport and hours without a free slot, after a refused plan; and a note after asking for slots.
  const [shortfall, setShortfall] = useState<SlotShortfall | null>(null);
  const [requested, setRequested] = useState(false);
  // Phase 12.1: the agreement whose weekly flights a refused plan would exceed.
  const [rightsOver, setRightsOver] = useState<{ side: string; other: string; allowed: number; used: number } | null>(null);
  const [nightOver, setNightOver] = useState<{ airport: string; movements: number; allowedMovements: number; qc: number; allowedQc: number } | null>(null);

  const hub = world?.airportById.get(originId);
  const dest = destinationId ? world?.airportById.get(destinationId) : undefined;
  // Before deregulation fares could only move a little around the regulated fare (historical games).
  const fares = hub && dest ? fareRange(game, hub, dest) : FARE_FACTOR_RANGE;
  const regulated = fares !== FARE_FACTOR_RANGE;
  useEffect(() => {
    const clamp = (v: number) => Math.min(fares[1], Math.max(fares[0], v));
    setFareFactor(clamp);
    setClassFares((f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, clamp(v)])) as ClassFares);
  }, [fares]);
  const aircraft = game.aircraft[aircraftId];
  const draft = useMemo(() => {
    if (!hub || !dest) return null;
    const base: Route = { ...(route ?? draftRoute(airline.id, hub, dest)) };
    if (season) base.season = season;
    else delete base.season;
    return base;
  }, [hub, dest, route, airline.id, season]);
  const settings = detailed
    ? { originId, aircraftId: specs[0]?.aircraftId ?? '', frequency: 0, fareFactor, classFares, flights: specs, season }
    : { originId, aircraftId, frequency, fareFactor, classFares, season };
  // A seasonal route's forecast is for the middle of its next period (out of season it flies nothing).
  const period = nextPeriod(season ?? undefined, game.time);
  const forecastAt = period ? Math.round((period[0] + period[1]) / 2) : game.time;
  // The classes the route's aircraft offer (fares can be set for each of them).
  const offered = CLASSES.filter((cls) =>
    (detailed ? specs.map((x) => x.aircraftId) : [aircraftId]).some((id) => game.aircraft[id]?.cabin.some((s) => s.cls === cls)),
  );
  const problem =
    engineWorld && destinationId ? validateRoute(game, engineWorld, airline.id, destinationId, settings, route?.id) : null;
  const specProblem = detailed && engineWorld && draft ? validateSpecs(game, engineWorld, draft, specs) : null;
  const rightsWait = problem === 'noDesignation' || problem === 'designationPending';
  const duplicate =
    !route &&
    destinationId &&
    Object.values(game.routes).some(
      (r) => r.airlineId === airline.id && !r.charter && !r.freight && ((r.originId === originId && r.destinationId === destinationId) || (r.originId === destinationId && r.destinationId === originId)),
    );

  const book = (usd: number) => convert(money(usd, 'USD'), airline.currency, game.fx);
  const fmt = (usd: number) => formatMoney(language, book(usd), false);

  const pickDestination = (id: string) => {
    setDestinationId(id);
    const to = world?.airportById.get(id);
    if (detailed && !specs.length && engineWorld && hub && to) setSpecs([nextSpec(game, engineWorld, draftRoute(airline.id, hub, to), [], fleet.map((a) => a.id))]);
  };

  // The forecast runs the command on a copy of the game: same timetable the engine will fly (Simple: the game's own
  // times for this aircraft; Detailed: the player's flights).
  const forecast = useMemo(() => {
    if (!engineWorld || !hub || !dest || (problem && !rightsWait) || duplicate) return null;
    const sim = structuredClone(game);
    // Without the designation yet (Phase 12.1): the forecast as if it were granted.
    if (rightsWait) {
      const need = designationFor(sim, engineWorld, sim.airlines[airline.id]!, hub, dest);
      if (need) ((sim.airlines[airline.id]!.rights ??= { designations: {} }).designations[`${need.side}|${need.other}`] = { status: 'granted', at: sim.time });
    }
    const command: Command = route
      ? { type: 'UpdateRoute', airlineId: airline.id, payload: { routeId: route.id, ...settings } }
      : { type: 'OpenRoute', airlineId: airline.id, payload: { destinationId: dest.id, ...settings } };
    const result = applyCommand(sim, engineWorld, command);
    const simRoute = result.ok && result.id ? sim.routes[result.id] : undefined;
    const plan = simRoute ? planFor(sim, engineWorld, simRoute, forecastAt, true) : null;
    if (!simRoute || !plan) return null;
    const date = toDate(forecastAt);
    const rep = game.reputation[airline.id];
    const conditions = conditionsOf(game, engineWorld);
    // Passengers connecting between your own flights at the hub, with this route as planned (Phase 6.1); a seasonal
    // route counts as flying (the forecast is for its season).
    delete simRoute.season;
    const transfer = routeTransfers(engineWorld, sim, simRoute);
    const ground = groundContext(sim, engineWorld, airline.id);
    const loyalty = loyaltyPull(sim, sim.airlines[airline.id]);
    const week = routeWeek(engineWorld, hub, dest, { ...plan, rampUp: 1 }, date, {
      transfer,
      ai: game.ai,
      brand: rep ? { reputation: rep.score, awareness: rep.awareness } : undefined,
      checksSeparate: true,
      conditions,
      ...(ground ? { ground } : {}),
      ...(loyalty ? { loyalty } : {}),
      // Your other group airline's flights on the same route share its travellers (Phase 11.3).
      ...groupExtra(sim, engineWorld, airline.id, hub.id, dest.id),
      // Free permits and voluntary SAF (Phase 12.2).
      ...climateOf(sim, sim.airlines[airline.id], engineWorld),
    });
    const pairs = pairsOfRoute(sim, simRoute.id).filter((p) => sim.aircraft[p.aircraftId]);
    const used = [...new Set(pairs.map((p) => p.aircraftId))].map((id) => game.aircraft[id]!).filter(Boolean);
    const type = aircraft ? getAircraftType(aircraft.typeId) : null;
    return {
      market: market(engineWorld, hub, dest),
      growth: conditions.growth(hub, dest),
      // Competitors' flights grow with the market (historical games: far fewer flights than today).
      // Flights between the same cities from their other airports (Paris CDG for an Orly route …).
      nearby: nearbyCounted(engineWorld, hub, dest, game.ai),
      competitors: competitorsOn(engineWorld, hub, dest, undefined, game.ai)?.map((c) => ({ ...c, weekly: Math.max(1, Math.round(c.weekly * conditions.growth(hub, dest))) })) ?? null,
      marketFare: marketFareUsd(engineWorld, hub, dest, date, conditions.fuelSpot / conditions.levels.prices) * conditions.levels.fares,
      week,
      flightNumbers: week.timetable.map((f, i) => pairs[i >> 1]!.flightNumber + f.dir),
      aircraftWeekUsd: used.reduce(
        (sum, a) =>
          sum +
          crewCostPerDayUsd(engineWorld, getAircraftType(a.typeId), a.seats, hub.country, a.cabin) * conditions.levels.costs * 7 +
          (a.lease
            ? convert(a.lease.monthlyRent, 'USD', game.fx).amount * (12 / 52)
            : a.owned
              ? convert(money(dailyDepreciation(a.owned, game.time) * 7, airline.currency), 'USD', game.fx).amount
              : 0),
        0,
      ),
      registrations: used.map((a) => a.registration).join(', '),
      roundTrip: type ? roundTripHours(type, distanceKm(hub, dest)) : 1,
      available: type && aircraft ? WEEKLY_AVAILABLE_HOURS[type.category] - aircraftHours(game, aircraft.id, route?.id, season ?? undefined) : 0,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engineWorld, hub, dest, aircraftId, frequency, fareFactor, classFares, specs, game, route?.id, problem, duplicate, season, forecastAt]);
  const classMarketFare = (cls: CabinClass) =>
    forecast ? (forecast.week.byClass[cls]?.marketFareUsd ?? forecast.marketFare * classFareRatio(cls, haul(forecast.market.distanceKm))) : 0;

  const maxFrequency = forecast ? Math.max(0, Math.min(MAX_FREQUENCY, Math.floor(forecast.available / forecast.roundTrip))) : MAX_FREQUENCY;

  const submit = async () => {
    if (!destinationId) return;
    setBusy(true);
    const result = await sendCommand(
      route
        ? { type: 'UpdateRoute', airlineId: airline.id, payload: { routeId: route.id, ...settings } }
        : { type: 'OpenRoute', airlineId: airline.id, payload: { destinationId, ...settings } },
    );
    setBusy(false);
    if (result.ok) onDone();
    else {
      setError(result.error);
      setShortfall(result.slots ?? null);
      setRightsOver(result.rights ?? null);
      setNightOver(result.nightQuota ?? null);
      setRequested(false);
    }
  };

  const buyMissing = async () => {
    if (!shortfall) return;
    setBusy(true);
    const bought = await sendCommand({ type: 'BuySlots', airlineId: airline.id, payload: shortfall });
    setBusy(false);
    if (!bought.ok) setError(bought.error);
    else await submit();
  };

  const requestMissing = async () => {
    if (!shortfall) return;
    await sendCommand({ type: 'RequestSlots', airlineId: airline.id, payload: shortfall });
    setRequested(true);
  };

  const close = async () => {
    if (!route) return;
    // Leaving a deal early costs a payback (airport incentives, 2026-12-13).
    const owed = (airline.incentives?.contracts ?? []).filter((c) => c.routeId === route.id).reduce((n, c) => n + paybackUsd(c, game.time), 0);
    const text = owed > 0 ? `${t('network.closeConfirm')} ${t('incentives.closeWarning', { amount: formatMoney(language, convert(money(owed, 'USD'), airline.currency, game.fx), false) })}` : t('network.closeConfirm');
    if (!window.confirm(text)) return;
    await sendCommand({ type: 'CloseRoute', airlineId: airline.id, payload: { routeId: route.id } });
    onDone();
  };

  const w = forecast?.week;
  const contribution = w ? w.revenue - totalCosts(w.costs) : 0;
  const shown = problem ?? (duplicate ? 'routeExists' : null) ?? error;
  const numbers = new Map(route ? pairsOfRoute(game, route.id).map((p) => [p.id, p.flightNumber] as const) : []);
  const time = fromDate(toDate(game.time));

  return (
    <div className="planner">
      <Panel title={route ? t('network.editTitle') : t('network.openTitle')} code={`${hub?.iata ?? ''} ⇄ ${dest?.iata ?? '···'}`}>
        {!route && (airline.bases?.length ?? 0) > 0 && (
          <>
            <span className="field__label">{t('bases.origin')}</span>
            <div className="choices" role="radiogroup" aria-label={t('bases.origin')}>
              {stationsOf(airline).map((id) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={id === originId}
                  className="choice"
                  onClick={() => {
                    setOriginId(id);
                    setSpecs([]);
                    setAircraftId(Object.values(game.aircraft).find((a) => a.airlineId === airline.id && stationOf(airline, a) === id)?.id ?? '');
                  }}
                >
                  <span className="choice__title mono">{code(id)}</span>
                  <span className="muted small">{id === airline.hubId ? t('bases.hub') : t('bases.base')}</span>
                </button>
              ))}
            </div>
          </>
        )}
        <span className="field__label">{t('network.destination')}</span>
        {dest ? (
          <div className="hubcard">
            <span className="hubcard__code mono">{dest.iata ?? dest.id}</span>
            <span className="hubcard__text">
              <span>{dest.name}</span>
              <span className="muted small">
                {dest.city} · {formatNumber(language, forecast?.market.distanceKm ?? (hub ? distanceKm(hub, dest) : 0))} km
              </span>
            </span>
            {!route && (
              <button type="button" className="button" onClick={() => setDestinationId(null)}>
                {t('network.change')}
              </button>
            )}
          </div>
        ) : (
          world && <AirportSearch world={world} onPick={(a) => pickDestination(a.id)} />
        )}

        <SeasonPicker value={season} onChange={setSeason} />
        {period && <p className="muted small">{t('season.forecastFor', { date: formatGameDate(language, toDate(forecastAt), false) })}</p>}

        {!detailed && (
          <>
            <span className="field__label">{t('network.aircraft')}</span>
            <div className="choices choices--list" role="radiogroup" aria-label={t('network.aircraft')}>
              {fleet.map((a) => {
                const type = getAircraftType(a.typeId);
                const used = aircraftHours(game, a.id, route?.id, season ?? undefined);
                return (
                  <button key={a.id} type="button" role="radio" aria-checked={a.id === aircraftId} className="choice" onClick={() => setAircraftId(a.id)}>
                    <span className="choice__title mono">
                      {a.registration} · {type.name}
                    </span>
                    <span className="muted small">
                      {t('network.hoursUsed', { used: Math.round(used), max: WEEKLY_AVAILABLE_HOURS[type.category] })} ·{' '}
                      {t('network.rangeKm', { km: formatNumber(language, type.rangeKm) })}
                      {a.status === 'delivering' && ` · ${t('network.waitingDelivery')}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </>
        )}

        <div className="field-row">
          {!detailed && (
            <div className="field">
              <span className="field__label">{t('network.frequency')}</span>
              <div className="stepper">
                <button type="button" className="button" aria-label="−" onClick={() => setFrequency((f) => Math.max(1, f - 1))}>
                  −
                </button>
                <span className="stepper__value mono">{t('network.perWeek', { count: frequency })}</span>
                <button type="button" className="button" aria-label="+" onClick={() => setFrequency((f) => Math.min(MAX_FREQUENCY, f + 1))}>
                  +
                </button>
              </div>
              <span className="muted small">{t('network.maxFrequency', { count: maxFrequency })}</span>
            </div>
          )}
          {regulated && <p className="muted small">{t('network.regulatedFares', { date: formatGameDate(language, new Date(`${faresFreeFrom(hub!.country, dest!.country)}T00:00:00Z`), false) })}</p>}
          {(offered.length ? offered : (['Y'] as CabinClass[])).map((cls) => {
            const value = cls === 'Y' ? fareFactor : classFares[cls];
            const set = (v: number) => (cls === 'Y' ? setFareFactor(v) : setClassFares((f) => ({ ...f, [cls]: v })));
            return (
              <label key={cls} className="field">
                <span className="field__label">
                  {offered.length > 1 ? t('network.classFare', { cls: t(`cabin.class.${cls}`) }) : t('network.fare')}:{' '}
                  {t('network.farePercent', { value: signed(value) })}
                </span>
                <input
                  type="range"
                  className="slider"
                  min={fares[0] * 100}
                  max={fares[1] * 100}
                  step={5}
                  value={Math.round(value * 100)}
                  onChange={(e) => set(Number(e.target.value) / 100)}
                />
                {forecast && (
                  <span className="muted small">{t('network.fareValue', { fare: fmt(classMarketFare(cls) * value), market: fmt(classMarketFare(cls)) })}</span>
                )}
              </label>
            );
          })}
        </div>

        {engineWorld && hub && dest && !route && <RightsNote game={game} world={engineWorld} airline={airline} from={hub} to={dest} />}
        {engineWorld && hub && dest && !route && <IncentivesNote game={game} world={engineWorld} airline={airline} from={hub} to={dest} />}
        {hub && dest && <TaxesNote game={game} from={hub} to={dest} fareUsd={forecast ? classMarketFare('Y') : 0} />}
        {shown && !RIGHTS_SHOWN.has(shown) && <p className="notice notice--error">{t(`errors.${shown}`)}</p>}
        {shown === 'nightQuota' && nightOver && (
          <p className="notice notice--error">
            {t(Number.isFinite(nightOver.allowedQc) ? 'noise.quotaNoteQc' : 'noise.quotaNote', {
              airport: engineWorld?.airportById.get(nightOver.airport)?.iata ?? nightOver.airport,
              movements: nightOver.movements,
              allowed: nightOver.allowedMovements,
              qc: nightOver.qc,
              allowedQc: nightOver.allowedQc,
            })}
          </p>
        )}
        {shown === 'rightsCap' && rightsOver && (
          <p className="notice notice--error">{t('rights.capNote', { side: rightsOver.side, other: rightsOver.other, allowed: rightsOver.allowed, used: rightsOver.used })}</p>
        )}
        {shown === 'noSlot' && shortfall && (
          <SlotShortfallNote
            game={game}
            airline={airline}
            shortfall={shortfall}
            busy={busy}
            requested={requested}
            onBuy={() => void buyMissing()}
            onRequest={() => void requestMissing()}
          />
        )}
      </Panel>

      {detailed && draft && engineWorld && (
        <Panel title={t('timetable.title')} code={t('network.perWeek', { count: specs.reduce((sum, x) => sum + dayCount(x.days), 0) })}>
          <TimetableEditor
            game={game}
            world={engineWorld}
            route={draft}
            specs={specs}
            numbers={numbers}
            errorIndex={specProblem?.index ?? null}
            onChange={(next) => {
              setSpecs(next);
              setError(null);
            }}
            code={code}
          />
        </Panel>
      )}

      {forecast && w && (
        <Panel title={t('network.forecast')} code={t('network.perWeekShort')}>
          <dl className="facts">
            <dt>{t('network.market')}</dt>
            <dd className="mono">
              {t('network.marketValue', { pax: formatNumber(language, Math.round((forecast.market.annualPax * forecast.growth) / 1000) * 1000) })}{' '}
              {/* Measured today; in other years scaled by the economy of the time (an estimate). */}
              <SourceTag tag={forecast.market.observed && Math.abs(forecast.growth - 1) < 0.01 ? 'official' : 'modelled'} />
            </dd>
            <dt>{t('network.competition')}</dt>
            <dd>
              {forecast.competitors && forecast.competitors.length > 0 ? (
                <ul className="competitors">
                  {forecast.competitors.map((c) => {
                    const other = engineWorld?.realAirlines?.byId.get(c.airlineId);
                    const deps = engineWorld && hub && dest ? competitorDepartures(engineWorld, c.airlineId, hub, dest, c.weekly, time) : [];
                    return (
                      <li key={c.airlineId} className="competitor">
                        {other && <TailFin primary={other.colors.primary} secondary={other.colors.secondary} size={22} />}
                        <a href={hrefFor('airlines', { id: c.airlineId })} className="competitor__name">
                          {airlineName(t, language, c.name)}
                        </a>
                        <span className="mono">{t('network.perWeek', { count: c.weekly })}</span>
                        <span className="muted small">
                          {t(`airlines.model.${c.model}`)} · {competitorCabin(c.model, forecast.market.distanceKm > 3250).map((x) => t(`cabin.productName.${x.product}`)).join(' + ')}
                        </span>
                        <span className={`small mono ${c.fareFactor < 0.95 ? 'text--caution' : 'muted'}`}>
                          {t('network.fareLevel', { value: signed(c.fareFactor) })}
                        </span>
                        {c.changed && <span className="chip chip--planned">{t('network.reacted')}</span>}
                        <SourceTag tag={c.source} />
                        {deps.length > 0 && (
                          <span className="competitor__times mono small muted">
                            {t('timetable.departuresFrom', { airport: hub?.iata ?? '' })}: {deps.map((d) => hhmmText(d.dep) + (d.weight < 0.99 ? '*' : '')).join(' · ')}{' '}
                            <SourceTag tag="modelled" />
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                t('network.noCompetition')
              )}
              {forecast.competitors && forecast.competitors.length > 0 && w && (
                <FlightShare
                  mine={w.flights / 2}
                  mineLabel={airline.iata}
                  others={forecast.competitors.map((c) => ({ id: c.airlineId, label: airlineName(t, language, c.name), weekly: c.weekly, color: engineWorld?.realAirlines?.byId.get(c.airlineId)?.colors.primary }))}
                />
              )}
              {forecast.nearby.length > 0 && (
                <>
                  <span className="field__label">{t('network.nearbyTitle')}</span>
                  <ul className="plain-list small">
                    {forecast.nearby.map((n) => (
                      <li key={`${n.from.id}${n.to.id}`}>
                        <span className="mono">
                          {n.from.iata ?? n.from.id}–{n.to.iata ?? n.to.id}
                        </span>{' '}
                        <span className="muted">{t('network.nearbyWeight', { percent: Math.round(n.s * 100) })}</span>:{' '}
                        {n.competitors.map((c) => `${airlineName(t, language, c.name)} ${t('network.perWeek', { count: Math.round(c.weekly) })}`).join(' · ')}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <span className="muted small">{t('network.plusConnections')}</span>
            </dd>
            <dt>{t('network.season')}</dt>
            <dd className={`mono ${w.season >= 1.05 ? 'text--normal' : w.season <= 0.95 ? 'text--caution' : ''}`}>
              {t('network.seasonValue', { value: signed(w.season) })}
            </dd>
            <dt>{t('network.passengers')}</dt>
            <dd className="mono">
              {formatNumber(language, Math.round(w.pax))} / {formatNumber(language, Math.round(w.seats))} ·{' '}
              <span className={lfClass(w.loadFactor)}>
                {formatNumber(language, w.loadFactor * 100)} % {t('network.lfShort')}
              </span>
            </dd>
            <FactRow
              label={`· ${t('network.transferPax')}`}
              value={`${formatNumber(language, Math.round(w.transferPax))} · ${formatNumber(language, w.pax > 0 ? (w.transferPax / w.pax) * 100 : 0)} %`}
            />
            {(() => {
              const mix = w.byFlight.reduce<TravellerMix | undefined>((m, r) => (r.mix ? (addMix((m ??= emptyMix()), r.mix), m) : m), undefined);
              return mix ? (
                <>
                  <dt>
                    <RichText text={`[[travellerMix|${t('mix.title')}]]`} />
                  </dt>
                  <dd>
                    <TravellerMixBar mix={mix} money={fmt} />
                  </dd>
                </>
              ) : null;
            })()}
            {Object.keys(w.byClass).length > 1 &&
              CLASSES.filter((cls) => w.byClass[cls]).map((cls) => {
                const c = w.byClass[cls]!;
                const lf = c.seats ? c.pax / c.seats : 0;
                return (
                  <FactRow
                    key={cls}
                    label={`· ${t(`cabin.class.${cls}`)}`}
                    value={`${formatNumber(language, Math.round(c.pax))} / ${formatNumber(language, c.seats)} · ${formatNumber(language, lf * 100)} % · ${fmt(c.revenue)}`}
                  />
                );
              })}
            <dt>{t('network.revenue')}</dt>
            <dd className="mono">
              {fmt(w.revenue)} <span className="muted small">{t('network.atClassFares')}</span>
            </dd>
            {(Object.keys(w.costs) as (keyof typeof w.costs)[]).map((k) => (
              <FactRow key={k} label={t(`finance.line.${k}`)} value={`− ${fmt(w.costs[k])}`} />
            ))}
            <dt>
              <strong>{t('network.contribution')}</strong>
            </dt>
            <dd className={`mono ${contribution >= 0 ? 'text--normal' : 'text--warning'}`}>
              <strong>{fmt(contribution)}</strong>
            </dd>
          </dl>
          <span className="field__label">{t('charts.routeMoney')}</span>
          <Waterfall
            label={t('charts.routeMoney')}
            totalLabel={t('charts.afterAircraft')}
            format={fmt}
            steps={[
              { key: 'revenue', label: t('network.revenue'), value: w.revenue },
              ...(Object.keys(w.costs) as (keyof typeof w.costs)[]).map((k) => ({ key: k, label: t(`finance.line.${k}`), value: -w.costs[k] })).filter((x) => Math.round(x.value) !== 0),
              { key: 'aircraft', label: t('charts.aircraftCrews'), value: -forecast.aircraftWeekUsd },
            ]}
          />
          <p className="muted small">{t('charts.routeMoneyNote')}</p>

          <span className="field__label">{t('timetable.perFlight')}</span>
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>{t('timetable.flight')}</th>
                  <th>{t('timetable.from')}</th>
                  <th className="num">{t('timetable.dep')}</th>
                  <th className="num">{t('timetable.arr')}</th>
                  <th>{t('timetable.days')}</th>
                  <th className="num">{t('timetable.paxPerFlight')}</th>
                  <th className="num">{t('network.lfShort')}</th>
                </tr>
              </thead>
              <tbody>
                {w.timetable
                  .map((f, i) => ({ f, r: w.byFlight[i]!, n: forecast.flightNumbers[i]! }))
                  .sort((x, y) => x.f.dir - y.f.dir || x.f.dep - y.f.dep)
                  .map(({ f, r, n }, i) => {
                    const lf = r.seats ? r.pax / r.seats : 0;
                    return (
                      <tr key={i}>
                        <td className="mono">
                          {airline.iata} {n}
                        </td>
                        <td className="mono">{f.dir === 0 ? hub?.iata : dest?.iata}</td>
                        <td className="num mono">{hhmmText(f.dep)}</td>
                        <td className="num mono">{hhmmText(r.arr)}</td>
                        <td className="mono">{daysText(f.days)}</td>
                        <td className="num mono">{formatNumber(language, r.flights ? r.pax / r.flights : 0)}</td>
                        <td className={`num mono ${lfClass(lf)}`}>{formatNumber(language, lf * 100)} %</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
          <p className="muted small">{t('timetable.timesNote')}</p>
          <p className="muted small">
            {t(detailed ? 'network.fixedNoteDetailed' : 'network.fixedNote', {
              cost: fmt(forecast.aircraftWeekUsd),
              registration: forecast.registrations,
              hours: Math.round(w.blockHours),
            })}
          </p>
          <p className="muted small">{t('network.forecastNote')}</p>
        </Panel>
      )}

      <div className="newgame__actions">
        {route && (
          <button type="button" className="button button--danger" onClick={() => void close()}>
            {t('network.close')}
          </button>
        )}
        <button type="button" className="button" onClick={onDone}>
          {t('common.cancel')}
        </button>
        <button type="button" className="button button--primary" disabled={busy || !dest || !!problem || !!duplicate} onClick={() => void submit()}>
          {route ? t('network.save') : t('network.open')}
        </button>
      </div>
    </div>
  );
}

function FactRow({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt>{label}</dt>
      <dd className="mono muted">{value}</dd>
    </>
  );
}

/** A refused plan (Phase 7.2): which slots are missing, and buying them (where trading is allowed) or asking for them. */
export function SlotShortfallNote({
  game,
  airline,
  shortfall,
  busy,
  requested,
  onBuy,
  onRequest,
}: {
  game: GameState;
  airline: Airline;
  shortfall: SlotShortfall;
  busy: boolean;
  requested: boolean;
  onBuy: () => void;
  onRequest: () => void;
}) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const world = useGameWorld();
  const names = weekdayNames(language);
  const airport = world?.airportById.get(shortfall.airportId);
  const hours = [...new Set(shortfall.hours)].sort((a, b) => a - b);
  const prices = shortfall.hours.map((h) => slotPriceUsd(shortfall.airportId, h, game.time));
  const usd = prices.every((p) => p !== null) ? prices.reduce((s: number, p) => s + p!, 0) : null;
  const when = formatGameDate(language, toDate(nextSeasonStart(game.time)), false);
  return (
    <div className="notice">
      <p>
        {t('slots.missing', { count: shortfall.hours.length, airport: airport?.iata ?? shortfall.airportId })}{' '}
        <span className="mono small">{hours.slice(0, 8).map((h) => `${names[Math.floor(h / 24)]} ${String(h % 24).padStart(2, '0')}:00`).join(' · ')}{hours.length > 8 ? ' …' : ''}</span>
      </p>
      <p className="muted small">{usd !== null ? t('slots.tradable') : t('slots.notTradable', { date: when })}</p>
      <div className="toolbar-row">
        {usd !== null && (
          <button type="button" className="button button--primary" disabled={busy} onClick={onBuy}>
            {t('slots.buy', { price: formatMoney(language, convert(money(usd, 'USD'), airline.currency, game.fx), false) })}
          </button>
        )}
        <button type="button" className="button" disabled={busy || requested} onClick={onRequest}>
          {requested ? t('slots.requested', { date: when }) : t('slots.request', { date: when })}
        </button>
      </div>
    </div>
  );
}

/** Who flies how often on a route (2026-12-22): one bar split by flights a week each way, yours first in cyan. */
function FlightShare({ mine, mineLabel, others }: { mine: number; mineLabel: string; others: { id: string; label: string; weekly: number; color?: string }[] }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const all = [{ id: '_me', label: mineLabel, weekly: mine, color: 'var(--cyan)' }, ...[...others].sort((a, b) => b.weekly - a.weekly)];
  const total = all.reduce((n, x) => n + x.weekly, 0);
  if (total <= 0) return null;
  const pct = (n: number) => `${formatNumber(language, (n / total) * 100)} %`;
  return (
    <div className="flightshare">
      <span className="field__label">{t('charts.flightShare')}</span>
      <span className="flightshare__bar" role="img" aria-label={all.map((x) => `${x.label} ${pct(x.weekly)}`).join(', ')}>
        {all.map((x) => (
          <span key={x.id} style={{ width: `${(x.weekly / total) * 100}%`, background: x.color ?? 'var(--text-faint)' }} title={`${x.label}: ${t('network.perWeek', { count: Math.round(x.weekly) })} (${pct(x.weekly)})`} />
        ))}
      </span>
      <span className="small muted">
        {all.slice(0, 5).map((x, i) => (
          <span key={x.id}>
            {i > 0 && ' · '}
            <span className={x.id === '_me' ? 'text--selected' : undefined}>{x.label}</span> {pct(x.weekly)}
          </span>
        ))}
      </span>
    </div>
  );
}

/** A route's last 13 weeks (2026-12-22): its result and load factor as two small trend lines. */
function RouteTrend({ history, routeId, currency }: { history: PnlWeek[]; routeId: string; currency: string }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const [hover, setHover] = useState<number | null>(null);
  const weeks = history.slice(-13);
  const results = weeks.map((w) => (w.routes[routeId] ? w.routes[routeId]!.revenue - w.routes[routeId]!.directCosts : null));
  const lfs = weeks.map((w) => (w.routes[routeId] && w.routes[routeId]!.seats > 0 ? w.routes[routeId]!.pax / w.routes[routeId]!.seats : null));
  if (results.filter((v) => v !== null).length < 3) return null;
  const i = hover ?? weeks.length - 1;
  const week = weeks[i]!;
  return (
    <div className="route-trend">
      <div className="dept-figure">
        <span className="field__label">{t('charts.trendResult')}</span>
        <span className={`dept-figure__value mono ${(results[i] ?? 0) >= 0 ? 'text--normal' : 'text--warning'}`}>
          {results[i] === null ? '—' : formatMoney(language, { amount: Math.round(results[i]!), currency })}
        </span>
        <Sparkline values={results} hover={hover} onHover={setHover} />
      </div>
      <div className="dept-figure">
        <span className="field__label">{t('network.lfShort')}</span>
        <span className={`dept-figure__value mono ${lfs[i] === null ? '' : lfClass(lfs[i]!)}`}>{lfs[i] === null ? '—' : `${formatNumber(language, lfs[i]! * 100)} %`}</span>
        <Sparkline values={lfs} hover={hover} onHover={setHover} />
      </div>
      <span className="small muted route-trend__week">{t('charts.trendWeek', { date: formatGameDate(language, toDate(week.start), false) })}</span>
    </div>
  );
}
