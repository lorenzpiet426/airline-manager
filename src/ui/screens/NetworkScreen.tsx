import { RouteIdeas } from '../network/RouteIdeas';
import { modelContext } from '../../engine/businessModel';
import { isFreighter } from '../../data/aircraft';
import { SubfleetTable } from '../game/OccPanel';
import { CHANGE } from '../../data/seasonPlan';
import { priceLevelAt } from '../../engine/era';
import { closingCost } from '../../engine/seasonPlan';
import { Waterfall } from '../charts/Bars';
import { seatMarket, withLoad } from '../../engine/seatMarket';
import { SeatMarketBar, useSeatMarket } from '../network/SeatMarketBar';
import { RouteList, signedPercent as signed } from '../network/RouteList';
import { groupExtra } from '../../engine/group';
import { useEffect, useMemo, useState } from 'react';
import { airlineName } from '../game/airlineName';
import { conditionsOf, flightsNow } from '../../engine/worldEvents';
import { NormalFlights } from '../network/NormalFlights';
import { faresFreeFrom } from '../../data/eras';
import { Segmented } from '../components/Segmented';
import { DeparturesBoard } from '../network/DeparturesBoard';
import { SeasonView } from '../network/SeasonView';
import { SpecialDays } from '../network/SpecialDays';
import { TimelineView } from '../network/TimelineView';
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
import { SeasonPicker, } from '../network/SeasonPicker';
import { nextPeriod, } from '../../engine/seasons';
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
import type { Airline, CabinClass, ClassFares, GameState, Route, RouteSeason, TravellerMix } from '../../engine/state';
import { addMix, emptyMix, } from '../../engine/travellerMix';
import { TravellerMixBar } from '../components/TravellerMixBar';
import { RichText } from '../help/Term';
import { CLASSES, classFareRatio, DEFAULT_CLASS_FARES, haul } from '../../engine/cabins';
import { fromDate, startOfDay, toDate } from '../../engine/time';
import { sendCommand } from '../../game/store';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { hrefFor, useRouteParam } from '../navigation';
import { routeTransfers } from '../../engine/transfers';
import { WaitingRoutes } from '../network/WaitingRoutes';
import { crewsFit, crewsReady } from '../../engine/routeStart';
import { groundContext } from '../../engine/hub';
import { stationOf, stationsOf } from '../../engine/bases';
import { nextSeasonStart, slotPriceUsd, type SlotShortfall } from '../../engine/slots';

/** Load factor colours (ECAM logic): green good, amber weak, red poor. */
export { lfClass } from '../network/lfClass';
import { lfClass } from '../network/lfClass';

type Editing = { mode: 'new'; destinationId?: string; originId?: string; aircraftId?: string } | { mode: 'edit'; routeId: string; page?: boolean } | null;

/** Rights problems the planner's rights note explains itself (Phase 12.1). */
const RIGHTS_SHOWN = new Set<string>(['noDesignation', 'designationPending', 'cabotage', 'fifthFreedom', 'flightBan', 'dividedGermany', 'rightsCap', 'nightQuota']);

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
type TimetableTab = 'timeline' | 'season' | 'dates' | 'board';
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
  const [timetableTab, setTimetableTab] = useState<TimetableTab>('timeline');
  const [hubTab, setHubTab] = useState<HubTab>('gates');
  const [rulesTab, setRulesTab] = useState<RulesTab>('slots');
  useEffect(() => {
    if (page === 'timetable' && (wanted === 'timeline' || wanted === 'season' || wanted === 'dates' || wanted === 'board')) setTimetableTab(wanted);
    if (page === 'hub' && (wanted === 'connections' || wanted === 'gates' || wanted === 'bases')) setHubTab(wanted);
    if (page === 'rules' && (wanted === 'slots' || wanted === 'rights' || wanted === 'incentives')) setRulesTab(wanted);
  }, [page, wanted]);
  useEffect(() => setEditing(null), [page]);
  // From the map (2026-12-22): #/network?open=<airport>&from=<station> opens the planner to there, ?edit=<route> a route.
  const openTo = useRouteParam('open');
  const openFrom = useRouteParam('from');
  const editId = useRouteParam('edit');
  // From an aircraft without flights (2026-12-23): #/network?plan=<aircraft> plans a route with it.
  const planWith = useRouteParam('plan');
  useEffect(() => {
    if (page !== 'network' || (!openTo && !editId && !planWith)) return;
    setEditing(editId ? { mode: 'edit', routeId: editId, page: true } : { mode: 'new', ...(openTo ? { destinationId: openTo } : {}), ...(planWith ? { aircraftId: planWith } : {}), ...(openFrom ? { originId: openFrom } : {}) });
    window.history.replaceState(null, '', hrefFor('network'));
  }, [page, openTo, openFrom, editId, planWith]);
  // A link to a filtered list (#/network?show=losing) leaves the planner.
  const wantedList = useRouteParam('show');
  useEffect(() => {
    if (wantedList) setEditing(null);
  }, [wantedList]);
  // Hub & bases: the hub or one of the bases (Phase 7.4).
  const [station, setStation] = useState(airline?.hubId ?? '');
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
  const allRoutes = Object.values(game.routes).filter((r) => r.airlineId === airline.id && !r.charter && !r.freight);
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
          initialDestination={editing.mode === 'new' ? editing.destinationId : undefined}
          initialOrigin={editing.mode === 'new' ? editing.originId : undefined}
          initialAircraft={editing.mode === 'new' ? editing.aircraftId : undefined}
          onDone={(closed) => {
            // Opened from the route's page (or the map): back to its page, unless the route was closed there.
            if (editing.mode === 'edit' && editing.page && !closed) window.location.hash = hrefFor('route', { id: editing.routeId });
            else setEditing(null);
          }}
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
          <WaitingRoutes game={game} airline={airline} code={code} />
          {allRoutes.length === 0 ? (
            <Panel title={t('network.routes')}>
              <p className="muted">{t('network.empty')}</p>
            </Panel>
          ) : (
            <RouteList game={game} airline={airline} routes={allRoutes} onEdit={(routeId) => setEditing({ mode: 'edit', routeId })} />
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
          <div className="schedule__view">
          <Segmented<TimetableTab>
            label={t('schedule.view')}
            value={timetableTab}
            options={[
              { value: 'timeline', label: t('schedule.tabTimeline') },
              { value: 'season', label: t('seasonPlan.tab') },
              { value: 'dates', label: t('schedule.tabDates') },
              { value: 'board', label: t('schedule.tabBoard') },
            ]}
            onChange={setTimetableTab}
          />
          </div>
          {timetableTab === 'timeline' ? (
            <TimelineView key={airline.id} game={game} world={engineWorld} airline={airline} code={code} />
          ) : timetableTab === 'season' ? (
            <SeasonView key={airline.id} game={game} world={engineWorld} airline={airline} code={code} />
          ) : timetableTab === 'dates' ? (
            <SpecialDays key={airline.id} game={game} world={engineWorld} airline={airline} code={code} />
          ) : (
            <Panel title={t('timetable.board')} code="FIDS">
              <DeparturesBoard game={game} world={engineWorld} airline={airline} code={code} />
            </Panel>
          )}
          <Panel title={t('occ.subfleetsTitle')} code="ROT">
            <p className="small muted">{t('occ.rotationsIntro')}</p>
            <SubfleetTable game={game} world={engineWorld} airline={airline} />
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
                { value: 'gates', label: t('hub.tab') },
                { value: 'connections', label: t('connections.tab') },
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
            <HubView key={stationId} game={game} world={engineWorld} airline={airline} airportId={stationId} />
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

function RoutePlanner({ game, airline, route, onDone, initialDestination, initialOrigin, initialAircraft }: { game: GameState; airline: Airline; route?: Route; onDone: (closed?: boolean) => void; initialDestination?: string; initialOrigin?: string; initialAircraft?: string }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const world = useGameWorld();
  const engineWorld = useEngineWorld();
  // Where the route starts (Phase 7.4): the hub or a base; only aircraft stationed there can fly it.
  const planned = initialAircraft ? game.aircraft[initialAircraft] : undefined;
  const [originId, setOriginId] = useState(route?.originId ?? (planned ? stationOf(airline, planned) : undefined) ?? (initialOrigin && stationsOf(airline).includes(initialOrigin) ? initialOrigin : airline.hubId));
  const fleet = Object.values(game.aircraft).filter((a) => a.airlineId === airline.id && stationOf(airline, a) === originId)
    .sort((a, b) => Number(b.id === initialAircraft) - Number(a.id === initialAircraft));
  const detailed = game.options.scheduling === 'detailed';
  const code = (id: string) => world?.airportById.get(id)?.iata ?? id;

  const [destinationId, setDestinationId] = useState<string | null>(route?.destinationId ?? initialDestination ?? null);
  const [aircraftId, setAircraftId] = useState(() => {
    if (route) return route.aircraftId;
    if (planned) return planned.id;
    // A new route starts with the aircraft that has the most time left.
    const free = (a: (typeof fleet)[number]) => WEEKLY_AVAILABLE_HOURS[getAircraftType(a.typeId).category] - aircraftHours(game, a.id);
    return [...fleet].sort((x, y) => free(y) - free(x))[0]?.id ?? '';
  });
  const [frequency, setFrequency] = useState(route?.frequency ?? 7);
  /** The player chose the number of flights: no more adjusting it to the aircraft's free time. */
  const [chosen, setChosen] = useState(!!route);
  // A new route starts at the fare level you usually charge (2026-12-28: a low-cost airline's forecasts at the average
  // fare looked far worse than its own routes).
  const [fareFactor, setFareFactor] = useState(() => {
    if (route) return route.fareFactor;
    const own = Object.values(game.routes).filter((r) => r.airlineId === airline.id && !r.charter && !r.freight).map((r) => r.fareFactor).sort((a, b) => a - b);
    return own.length ? Math.round(own[own.length >> 1]! * 20) / 20 : 1;
  });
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
  /** Without crews for it now, the route starts when they are there (2026-12-24). */
  const [whenCrewed, setWhenCrewed] = useState(true);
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
  /** Round trips a week to this destination an aircraft still has time for. */
  const roomFor = (a: (typeof fleet)[number]): number => {
    if (!hub || !dest) return 0;
    const type = getAircraftType(a.typeId);
    return Math.max(0, Math.min(MAX_FREQUENCY, Math.floor((WEEKLY_AVAILABLE_HOURS[type.category] - aircraftHours(game, a.id, route?.id, season ?? undefined)) / roundTripHours(type, distanceKm(hub, dest)))));
  };
  const room = aircraft && !detailed ? roomFor(aircraft) : 0;
  // As many flights as fit, at most daily, until you choose the number yourself (2026-12-28: the planner began with
  // seven a week even if the aircraft had time for five, and showed an error instead of a forecast).
  useEffect(() => {
    if (!chosen && !detailed && dest) setFrequency(Math.max(1, Math.min(7, room)));
  }, [chosen, detailed, dest, room]);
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
    // Crews for the flights as planned: how many are missing and about when they are there.
    const crewShort = !!airline.crew && (game.aircraft[detailed ? (specs[0]?.aircraftId ?? '') : aircraftId]?.status === 'delivering' || !crewsFit(game, sim, engineWorld, airline.id));
    const crews = crewShort ? crewsReady(game, sim, engineWorld, airline) : null;
    // Passengers connecting between your own flights at the hub, with this route as planned (Phase 6.1); a seasonal
    // route counts as flying (the forecast is for its season).
    delete simRoute.season;
    const transfer = routeTransfers(engineWorld, sim, simRoute);
    const ground = groundContext(sim, engineWorld, airline.id);
    const loyalty = loyaltyPull(sim, sim.airlines[airline.id]);
    // Paid extras, sales channels and airport deals of the business model (missing here until 2026-12-25).
    const model = modelContext(sim, engineWorld, sim.airlines[airline.id]);
    const week = routeWeek(engineWorld, hub, dest, { ...plan, rampUp: 1 }, date, {
      transfer,
      ai: game.ai,
      brand: rep ? { reputation: rep.score, awareness: rep.awareness } : undefined,
      checksSeparate: true,
      conditions,
      ...(ground ? { ground } : {}),
      ...(loyalty ? { loyalty } : {}),
      ...(model ? { model } : {}),
      // Your other group airline's flights on the same route share its travellers (Phase 11.3).
      ...groupExtra(sim, engineWorld, airline.id, hub.id, dest.id),
      // Free permits and voluntary SAF (Phase 12.2).
      ...climateOf(sim, sim.airlines[airline.id], engineWorld),
    });
    const pairs = pairsOfRoute(sim, simRoute.id).filter((p) => sim.aircraft[p.aircraftId]);
    const used = [...new Set(pairs.map((p) => p.aircraftId))].map((id) => game.aircraft[id]!).filter(Boolean);
    const type = aircraft ? getAircraftType(aircraft.typeId) : null;
    return {
      crews,
      market: market(engineWorld, hub, dest),
      growth: conditions.growth(hub, dest),
      // Competitors' flights grow with the market (historical games: far fewer flights than today).
      // Flights between the same cities from their other airports (Paris CDG for an Orly route …).
      nearby: nearbyCounted(engineWorld, hub, dest, game.ai),
      competitors: competitorsOn(engineWorld, hub, dest, undefined, game.ai)?.map((c) => ({ ...c, ...flightsNow(conditions, hub, dest, c) })) ?? null,
      marketFare: marketFareUsd(engineWorld, hub, dest, date, conditions.fuelSpot / conditions.levels.prices) * conditions.levels.fares,
      week,
      // Travellers and everybody's seats with these flights (2026-12-27).
      seats: withLoad(seatMarket(game, engineWorld, airline.id, hub, dest, { plan: { weekly: week.flights / 2, seats: week.seats / 2, connecting: week.transferPax / 2 }, conditions, at: forecastAt }), week.loadFactor),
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
      /** The part of its aircraft's flying week the route takes. */
      share: Math.min(1, pairs.reduce((n, p) => n + roundTripHours(getAircraftType(sim.aircraft[p.aircraftId]!.typeId), distanceKm(hub, dest)) * dayCount(p.days), 0) / Math.max(1, used.reduce((n, a) => n + WEEKLY_AVAILABLE_HOURS[getAircraftType(a.typeId).category], 0))),
      roundTrip: type ? roundTripHours(type, distanceKm(hub, dest)) : 1,
      available: type && aircraft ? WEEKLY_AVAILABLE_HOURS[type.category] - aircraftHours(game, aircraft.id, route?.id, season ?? undefined) : 0,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engineWorld, hub, dest, aircraftId, frequency, fareFactor, classFares, specs, game, route?.id, problem, duplicate, season, forecastAt]);
  const marketNow = useSeatMarket(game, engineWorld, airline, hub, dest);
  const classMarketFare = (cls: CabinClass) =>
    forecast ? (forecast.week.byClass[cls]?.marketFareUsd ?? forecast.marketFare * classFareRatio(cls, haul(forecast.market.distanceKm))) : 0;

  const maxFrequency = forecast ? Math.max(0, Math.min(MAX_FREQUENCY, Math.floor(forecast.available / forecast.roundTrip))) : MAX_FREQUENCY;

  // One aircraft flies it: the route can wait for its crews (or for the aircraft to arrive).
  const usedIds = detailed ? new Set(specs.map((x) => x.aircraftId)) : new Set([aircraftId]);
  const canWait = !route && usedIds.size === 1;
  const first = game.aircraft[[...usedIds][0] ?? ''];
  const arrives = first?.status === 'delivering' ? first.deliveryAt : null;

  const submit = async () => {
    if (!destinationId) return;
    setBusy(true);
    const result = await sendCommand(
      route
        ? { type: 'UpdateRoute', airlineId: airline.id, payload: { routeId: route.id, ...settings } }
        : { type: 'OpenRoute', airlineId: airline.id, payload: { destinationId, ...settings, ...(canWait && whenCrewed ? { whenCrewed: true } : {}) } },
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

  const close = async (at?: number | null) => {
    if (!route) return;
    // Announced ahead (2026-12-23): sold tickets are refunded, nobody is owed compensation; null = fly on after all.
    if (at !== undefined) {
      const r = await sendCommand({ type: 'CloseRoute', airlineId: airline.id, payload: { routeId: route.id, at } });
      if (r.ok) onDone();
      else setError(r.error);
      return;
    }
    // Leaving a deal early costs a payback (airport incentives, 2026-12-13).
    const owed = (airline.incentives?.contracts ?? []).filter((c) => c.routeId === route.id).reduce((n, c) => n + paybackUsd(c, game.time), 0);
    const text = owed > 0 ? `${t('network.closeConfirm')} ${t('incentives.closeWarning', { amount: formatMoney(language, convert(money(owed, 'USD'), airline.currency, game.fx), false) })}` : t('network.closeConfirm');
    const lost = engineWorld ? closingCost(game, engineWorld, route, startOfDay(game.time)) : { pax: 0, eur: 0 };
    const amount = formatMoney(language, convert(money(Math.round(lost.eur * priceLevelAt(game.time)), 'EUR'), airline.currency, game.fx), false);
    if (!window.confirm(lost.pax >= 1 ? `${text} ${t('seasonPlan.closeBooked', { count: Math.round(lost.pax), amount })}` : text)) return;
    await sendCommand({ type: 'CloseRoute', airlineId: airline.id, payload: { routeId: route.id } });
    onDone(true);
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
          world && (
            <>
              <AirportSearch world={world} onPick={(a) => pickDestination(a.id)} />
              {engineWorld && aircraft && !isFreighter(getAircraftType(aircraft.typeId)) && (
                <RouteIdeas
                  game={game}
                  world={engineWorld}
                  airline={airline}
                  aircraft={aircraft}
                  originId={originId}
                  onPick={(x) => {
                    pickDestination(x.airport.id);
                    if (!x.plan) return;
                    setChosen(true);
                    setFrequency(x.plan.frequency);
                    setFareFactor(x.plan.fare);
                    setSeason(x.plan.season ? { kind: x.plan.season } : null);
                  }}
                />
              )}
            </>
          )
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
                      {t('network.hoursUsed', { used: Math.round(used), max: WEEKLY_AVAILABLE_HOURS[type.category] })}
                      {dest && ` (${t('network.roomFor', { count: roomFor(a) })})`} ·{' '}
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
                <button type="button" className="button" aria-label="−" onClick={() => (setChosen(true), setFrequency((f) => Math.max(1, f - 1)))}>
                  −
                </button>
                <span className="stepper__value mono">{t('network.perWeek', { count: frequency })}</span>
                <button type="button" className="button" aria-label="+" onClick={() => (setChosen(true), setFrequency((f) => Math.min(MAX_FREQUENCY, f + 1)))}>
                  +
                </button>
              </div>
              {forecast && <span className="muted small">{t('network.maxFrequency', { count: maxFrequency })}</span>}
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
        {shown === 'aircraftBusy' && !detailed && (
          <div className="row-actions">
            {room > 0 && (
              <button type="button" className="button button--small button--primary" onClick={() => (setChosen(true), setFrequency(room))}>
                {t('network.flyRoom', { count: room })}
              </button>
            )}
            {fleet.filter((a) => a.id !== aircraftId && roomFor(a) > room).slice(0, 2).map((a) => (
              <button key={a.id} type="button" className="button button--small" onClick={() => setAircraftId(a.id)}>
                {t('network.useOther', { registration: a.registration, count: roomFor(a) })}
              </button>
            ))}
            <a className="button button--small" href={hrefFor('acquire')}>
              {t('network.getAircraft')}
            </a>
          </div>
        )}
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

      {/* Before the first flight is planned: the market as it is. */}
      {!forecast && marketNow && engineWorld && (
        <Panel title={t('seatMarket.panel')} code="MKT">
          <SeatMarketBar m={marketNow} world={engineWorld} />
        </Panel>
      )}

      {forecast && w && (
        <Panel title={t('network.forecast')} code={t('network.perWeekShort')}>
          {/* The answer first (2026-12-28): it stood below twenty lines of market data. */}
          {(() => {
            const result = w.revenue - Object.values(w.costs).reduce((n, c) => n + c, 0);
            return (
              <div className="forecast-head">
                <strong className={`mono startup__result ${result >= 0 ? 'text--normal' : 'text--warning'}`}>
                  {result >= 0 ? '+' : '−'}
                  {fmt(Math.abs(result))}
                </strong>{' '}
                <span className="small muted">{t('network.headWeek', { lf: formatNumber(language, w.seats > 0 ? (w.pax / w.seats) * 100 : 0) })}</span>
                <p className="small">{t(result < 0 ? 'network.headLoss' : result < forecast.aircraftWeekUsd * forecast.share ? 'network.headThin' : 'network.headGood', { registration: forecast.registrations })}</p>
              </div>
            );
          })()}
          {engineWorld && <SeatMarketBar m={forecast.seats} world={engineWorld} />}
          <dl className="facts">
            <dt>{t('network.market')}</dt>
            <dd className="mono">
              {t('network.marketValue', { pax: formatNumber(language, Math.round((forecast.market.annualPax * forecast.growth) / 1000) * 1000) })}{' '}
              {/* Measured today; in other years scaled by the economy of the time (an estimate). */}
              <SourceTag tag={Math.abs(forecast.growth - 1) >= 0.01 || !forecast.market.observed ? 'modelled' : forecast.market.counted ? 'wikipedia' : 'official'} />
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
                        <NormalFlights normally={c.normally} />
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
                        {n.competitors.map((c) => `${airlineName(t, language, c.name)} ${t('network.perWeek', { count: flightsNow(conditionsOf(game, engineWorld!), n.from, n.to, c).weekly })}`).join(' · ')}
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

      {forecast?.crews && forecast.crews.missing > 0 && (
        <div className="notice">
          <p>{t('routeStart.missing', { count: forecast.crews.missing, date: formatGameDate(language, toDate(Math.max(forecast.crews.at, arrives ?? 0)), false) })}</p>
          {canWait ? (
            <label className="check">
              <input type="checkbox" checked={whenCrewed} onChange={(e) => setWhenCrewed(e.target.checked)} /> {t('routeStart.wait')}
            </label>
          ) : (
            <p className="small muted">{t('routeStart.cancelled')}</p>
          )}
        </div>
      )}
      <div className="newgame__actions">
        {route && !route.charter && (route.closesAt === undefined ? (
          <button type="button" className="button" onClick={() => void close(startOfDay(game.time) + CHANGE.announceDays * 1440)}>
            {t('seasonPlan.closeFrom', { date: formatGameDate(language, toDate(startOfDay(game.time) + CHANGE.announceDays * 1440), false) })}
          </button>
        ) : (
          <button type="button" className="button" onClick={() => void close(null)}>
            {t('seasonPlan.keepRoute')}
          </button>
        ))}
        {route && (
          <button type="button" className="button button--danger" onClick={() => void close()}>
            {t('network.close')}
          </button>
        )}
        <button type="button" className="button" onClick={() => onDone()}>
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

