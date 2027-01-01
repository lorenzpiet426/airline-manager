// The page of one route (2026-12-23): last week against the week before, what stands out, proposals waiting, its flights
// one by one, who flies on it, what it earns and costs, the rivals, seats sold ahead and what was decided about it.
import { holidayWorth } from '../../engine/holidays';
import { RivalSales } from '../marketing/RivalCampaigns';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getAircraftType } from '../../data/aircraft';
import { CLASSES } from '../../engine/cabins';
import { competitorsOn } from '../../engine/economics';
import { pairsOfRoute, pairTimes } from '../../engine/schedule';
import { nextPeriod, outOfSeason } from '../../engine/seasons';
import type { Airline, GameState, Route } from '../../engine/state';
import { MINUTES_PER_DAY, toDate } from '../../engine/time';
import { routeCharacter } from '../../engine/travellerMix';
import { weekRoutes } from '../../engine/weekReview';
import type { EngineWorld } from '../../engine/world';
import { conditionsOf, flightsNow } from '../../engine/worldEvents';
import { NormalFlights } from '../network/NormalFlights';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { ShareBar } from '../charts/Bars';
import { Panel } from '../components/Panel';
import { TravellerMixBar } from '../components/TravellerMixBar';
import { bookedAhead, flightsOf, messagesAbout, sumFlights } from '../details/about';
import { DecisionList, DetailNav, Fact, FlightMoney, WaitingPanel } from '../details/DetailParts';
import { airlineName } from '../game/airlineName';
import { MessageLog } from '../game/MessageLog';
import { daysText, hhmmText } from '../game/timetableText';
import { useEngineWorld, useGameWorld } from '../game/useEngineWorld';
import { usePlayer } from '../game/usePlayer';
import { RichText, Term } from '../help/Term';
import { hrefFor, useRouteParam } from '../navigation';
import { SeatMarketBar, useSeatMarket } from '../network/SeatMarketBar';
import { lfClass } from '../network/lfClass';
import { signedPercent } from '../network/RouteList';
import { routeLoad, routeResult } from '../network/routeFilters';
import { RouteService } from '../network/RouteService';
import { PlannedDates } from '../network/SpecialDays';
import { RouteTrend } from '../network/RouteTrend';
import { seasonText } from '../network/SeasonPicker';
import { FlightTable } from './FlightScreen';
import { Note } from '../components/Note';

const LAST_FLIGHTS = 10;

export function RouteScreen() {
  const { t } = useTranslation();
  const { game, airline } = usePlayer();
  const world = useEngineWorld();
  const id = useRouteParam('id') ?? '';
  if (!game || !airline || !world) return null;
  const route = game.routes[id];
  if (!route || route.airlineId !== airline.id) {
    return (
      <div className="screen">
        <Panel title={t('nav.route')}>
          <p className="muted">{t('detail.routeGone')}</p>
          <a className="button button--primary" href={hrefFor('network')}>
            {t('nav.routes')}
          </a>
        </Panel>
      </div>
    );
  }
  return <RoutePage key={id} game={game} world={world} airline={airline} route={route} />;
}

function RoutePage({ game, world, airline, route }: { game: GameState; world: EngineWorld; airline: Airline; route: Route }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const gameWorld = useGameWorld();
  const [onboard, setOnboard] = useState(false);
  const code = (id: string) => world.airportById.get(id)?.iata ?? id;
  const name = (r: Route | undefined) => (r ? `${code(r.originId)}–${code(r.destinationId)}` : '');
  const from = world.airportById.get(route.originId);
  const to = world.airportById.get(route.destinationId);
  const money = (n: number) => formatMoney(language, { amount: Math.round(n), currency: airline.currency });
  const num = (n: number, d = 0) => formatNumber(language, n, d);
  const date = (time: number) => formatGameDate(language, toDate(time), false);

  const history = game.finance[airline.id]?.history ?? [];
  const week = history.at(-1);
  const before = history.at(-2)?.routes[route.id];
  const st = week?.routes[route.id];
  const result = routeResult(st);
  const lf = routeLoad(st);
  const onTime = st?.opsFlights ? (st.onTime ?? 0) / st.opsFlights : null;
  const character = routeCharacter(st?.mix);
  const plain = !route.freight && !route.charter;
  const signals = week ? weekRoutes(game, airline.id, week, history.at(-2)).filter((s) => s.routeId === route.id) : [];

  const flights = flightsOf(game, { route: route.id });
  const sum = sumFlights(flights);
  const pairs = pairsOfRoute(game, route.id).sort((a, b) => a.dep - b.dep);
  const ahead = bookedAhead(game, route.id);
  const messages = messagesAbout(game, airline.id, 'route', name(route));
  const conditions = conditionsOf(game, world);
  const rivals = plain && from && to ? (competitorsOn(world, from, to, undefined, game.ai) ?? []).map((c) => ({ ...c, ...flightsNow(conditions, from, to, c) })).sort((a, b) => b.weekly - a.weekly) : [];
  const seats = useSeatMarket(game, world, airline, plain ? from : undefined, plain ? to : undefined);
  const was = (v: string | null) => (v === null ? undefined : t('detail.weekBefore', { value: v }));
  const beforeResult = routeResult(before);
  const beforeLf = routeLoad(before);

  return (
    <div className="screen">
      <DetailNav list="network" id={route.id} back={t('nav.routes')} label={(id) => name(game.routes[id])} />
      <header className="detail-head">
        <div>
          <h1 className="detail-head__title mono">
            {code(route.originId)} ⇄ {code(route.destinationId)}
          </h1>
          <p className="muted">
            {from?.city} – {to?.city} · {airline.iata} {route.flightNumber} · {num(route.distanceKm)} km
          </p>
          <p className="chip-row">
            {character && <span className={`chip tmix__chip tmix__chip--${character}`}>{t(`mix.character.${character}`)}</span>}
            {route.closesAt !== undefined && <span className="chip chip--caution">{t('seasonPlan.closes', { date: date(route.closesAt) })}</span>}
            {outOfSeason(route, game.time) ? (
              <span className="chip chip--caution">{t('season.restingUntil', { date: date(nextPeriod(route.season, game.time)?.[0] ?? game.time) })}</span>
            ) : (
              route.season && <span className="chip chip--normal">{seasonText(t, language, route.season)}</span>
            )}
            {(airline.seasonPlans ?? []).filter((p) => p.publishedAt !== undefined && p.routes[route.id]).map((p) => (
              <a key={p.start} className="chip chip--planned" href={hrefFor('timetable', { tab: 'season' })}>
                {t('seasonPlan.chip', { date: date(p.start) })}
              </a>
            ))}
            {route.service && <span className="chip chip--planned">{t('routeService.chip')}</span>}
          </p>
        </div>
        <div className="toolbar-row">
          {plain && (
            <a className="button button--primary" href={hrefFor('network', { edit: route.id })}>
              {t('network.edit')}
            </a>
          )}
          {plain && (
            <a className="button" href={hrefFor('compare', { routes: route.id })}>
              {t('compare.button')}
            </a>
          )}
          {route.freight && (
            <a className="button" href={hrefFor('cargo', { tab: 'freighters' })}>
              {t('nav.cargo')}
            </a>
          )}
          {route.charter && (
            <a className="button" href={hrefFor('charter')}>
              {t('nav.charter')}
            </a>
          )}
          {plain && (
            <button type="button" className="button" aria-expanded={onboard} onClick={() => setOnboard(!onboard)}>
              {t('routeService.button')}
            </button>
          )}
        </div>
      </header>

      <div className="grid detail-grid">
        {onboard && plain && (
          <Panel title={t('routeService.button')} className="panel--wide">
            <RouteService game={game} airline={airline} route={route} />
          </Panel>
        )}
        <Panel title={t('detail.lastWeek')} className="panel--wide">
          {signals.length > 0 && (
            <ul className="plain-list">
              {signals.map((s) => (
                <li key={s.signal} className={s.signal === 'losing' ? 'text--caution' : undefined}>
                  {t(`week.route.${s.signal}`, { ...s.params, route: name(route), lf: s.params.lf ?? 0, onTime: s.params.onTime ?? 0, result: money(s.params.result ?? 0) })}
                </li>
              ))}
            </ul>
          )}
          {st ? (
            <div className="dept-figures">
              <Fact label={t('network.lastWeekResult')} value={money(result ?? 0)} tone={(result ?? 0) >= 0 ? 'text--normal' : 'text--warning'} sub={was(beforeResult === null ? null : money(beforeResult))} />
              <Fact label={<Term id="loadFactor">{t('lists.head.load')}</Term>} value={lf === null ? '—' : `${num(lf * 100)} %`} tone={lf === null ? '' : lfClass(lf)} sub={was(beforeLf === null ? null : `${num(beforeLf * 100)} %`)} />
              <Fact label={t('flight.pax')} value={num(st.pax)} sub={was(before ? num(before.pax) : null)} />
              {st.pax > 0 && <Fact label={t('detail.perPax')} value={money(st.revenue / st.pax)} sub={was(before && before.pax > 0 ? money(before.revenue / before.pax) : null)} />}
              {onTime !== null && <Fact label={t('detail.onTime')} value={`${num(onTime * 100)} %`} sub={was(before?.opsFlights ? `${num(((before.onTime ?? 0) / before.opsFlights) * 100)} %` : null)} />}
            </div>
          ) : (
            <p className="muted">{t('network.noDataYet')}</p>
          )}
          <RouteTrend history={history} routeId={route.id} currency={airline.currency} />
        </Panel>

        <WaitingPanel game={game} airline={airline} id={route.id} />

        <Panel title={t('detail.timetable')} code={t('lists.perWeek', { count: route.frequency })} className="panel--wide">
          <div className="table-scroll">
            <table className="table detail-table">
              <thead>
                <tr>
                  <th>{t('board.flight')}</th>
                  <th>{t('detail.days')}</th>
                  <th className="num">{t('flight.lf')}</th>
                  <th className="num">{t('detail.result7')}</th>
                  <th>{t('detail.out')}</th>
                  <th>{t('detail.backLeg')}</th>
                  <th>{t('network.aircraft')}</th>
                </tr>
              </thead>
              <tbody>
                {pairs.map((p) => {
                  const a = game.aircraft[p.aircraftId];
                  const times = a ? pairTimes(world, a.typeId, route, p, game.time) : null;
                  const s = sumFlights(flights.filter((f) => f.pairId === p.id));
                  const share = s.seats > 0 ? s.pax / s.seats : null;
                  const at = (m: number) => hhmmText(((m % 1440) + 1440) % 1440);
                  return (
                    <tr key={p.id}>
                      <td className="mono">
                        {airline.iata} {p.flightNumber}
                      </td>
                      <td className="mono">{daysText(p.days)}</td>
                      <td className={`num mono ${share === null ? '' : lfClass(share)}`}>{share === null ? '—' : `${num(share * 100)} %`}</td>
                      <td className={`num mono ${s.flown && s.result < 0 ? 'text--warning' : ''}`}>{s.flown ? money(s.result) : '—'}</td>
                      <td className="mono">{times ? `${at(times.outDep)} → ${at(times.outArr)}` : hhmmText(p.dep)}</td>
                      <td className="mono">{times ? `${at(times.backDep)} → ${at(times.backArr)}` : '—'}</td>
                      <td>
                        {a ? (
                          <>
                            <a className="mono" href={hrefFor('plane', { id: a.id })}>
                              {a.registration || t('network.waitingDelivery')}
                            </a>{' '}
                            <span className="muted small">{getAircraftType(a.typeId).name}</span>
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {(pairsOfRoute(game, route.id).some((p) => p.off?.length) || Object.values(game.extraFlights ?? {}).some((x) => x.routeId === route.id)) && (
            <>
              <h3 className="small">{t('special.planned')}</h3>
              <PlannedDates game={game} airline={airline} code={code} routeId={route.id} />
            </>
          )}
          <Note>{t('detail.timetableNote')}</Note>
        </Panel>

        {st && st.pax > 0 && (
          <Panel title={t('flight.passengers')}>
            {st.mix && (
              <>
                <span className="field__label">
                  <RichText text={`[[travellerMix|${t('mix.title')}]]`} />
                </span>
                <TravellerMixBar mix={st.mix} money={(v) => formatMoney(language, { amount: v, currency: airline.currency }, false)} />
              </>
            )}
            {st.classes && (
              <>
                <span className="field__label">{t('network.classLf')}</span>
                <ul className="plain-list">
                  {CLASSES.filter((c) => (st.classes?.[c]?.seats ?? 0) > 0).map((c) => {
                    const k = st.classes![c]!;
                    const x = k.pax / k.seats;
                    return (
                      <li key={c} className="detail-class">
                        <span className="small">{t(`cabin.class.${c}`)}</span>
                        <ShareBar share={x} text={`${num(x * 100)} %`} />
                        <span className="mono small muted">{k.pax > 0 ? t('detail.avgFare', { value: money(k.revenue / k.pax) }) : ''}</span>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
            <span className="field__label">{t('network.fare')}</span>
            <p className="small">
              {t('network.farePercent', { value: signedPercent(route.fareFactor) })} · <a href={hrefFor('fares', { tab: 'route', route: route.id })}>{t('nav.fares')}</a>
            </p>
          </Panel>
        )}

        {plain && (
          <Panel title={t('detail.ahead')}>
            {ahead.length ? (
              <>
                <ul className="plain-list">
                  {ahead.map((w) => (
                    <li key={w.from} className="detail-class">
                      <span className="small">{t('detail.fromDate', { date: date(w.from) })}</span>
                      <ShareBar share={w.sold / w.seats} text={`${num((w.sold / w.seats) * 100)} %`} plain />
                      <span className="mono small muted">{t('detail.soldOf', { sold: num(w.sold), seats: num(w.seats) })}</span>
                    </li>
                  ))}
                </ul>
                <Note>{t('detail.aheadNote')}</Note>
              </>
            ) : (
              <Note>{t('detail.aheadNone')}</Note>
            )}
          </Panel>
        )}

        <Panel title={t('detail.money')}>
          <FlightMoney sum={sum} currency={airline.currency} label={t('detail.money')} />
          <Note>{t('flight.resultNote')}</Note>
        </Panel>

        {seats && (
          <Panel title={t('seatMarket.panel')}>
            <SeatMarketBar m={seats} world={world} />
            <a className="button" href={hrefFor('flows', { from: route.originId, to: route.destinationId })}>
              {t('flows.open')}
            </a>
            {airline.holidays?.places[route.destinationId] && (
              <p className="small">
                {t('holidays.onRoute', { name: airline.holidays.name, usd: money((holidayWorth(game, airline, route) * (game.fx[airline.currency] ?? 1)) / (game.fx.USD ?? 1)) })} <a href={hrefFor('holidays', { tab: 'places' })}>{t('holidays.open')}</a>
              </p>
            )}
            <a className="button" href={hrefFor('marketing', { tab: 'new', route: route.id, kind: st && st.seats > 0 && game.time - route.openedAt > 56 * MINUTES_PER_DAY ? 'sale' : 'launch' })}>
              {t('marketing.advertise')}
            </a>
          </Panel>
        )}

        {plain && (
          <Panel title={t('network.competition')}>
            {rivals.length === 0 ? (
              <Note>{t('network.noCompetition')}</Note>
            ) : (
              <>
                <RivalSales game={game} world={world} route={route} />
                <ul className="plain-list small">
                  {rivals.map((c) => (
                    <li key={c.airlineId}>
                      <a href={hrefFor('airlines', { id: c.airlineId })}>{airlineName(t, language, c.name)}</a> <span className="mono">{t('network.perWeek', { count: c.weekly })}</span> <NormalFlights normally={c.normally} />{' '}
                      <span className="muted">
                        {t(`airlines.model.${c.model}`)} · {t('network.fareLevel', { value: signedPercent(c.fareFactor) })}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Panel>
        )}

        <Panel title={t('flight.lastFlights')} className="panel--wide">
          <FlightTable game={game} world={world} airline={airline} flights={flights.slice(-LAST_FLIGHTS).reverse()} showDate />
          {flights.length > LAST_FLIGHTS && (
            <a className="button button--small" href={hrefFor('flights', { route: route.id })}>
              {t('detail.allFlights', { count: flights.length })}
            </a>
          )}
        </Panel>

        <Panel title={t('detail.story')} className="panel--wide">
          <p className="small">{t('detail.opened', { date: date(route.openedAt) })}</p>
          <DecisionList game={game} airline={airline} id={route.id} />
          {messages.length > 0 && (
            <>
              <span className="field__label">{t('detail.messages')}</span>
              <MessageLog messages={messages} world={gameWorld} limit={10} />
            </>
          )}
        </Panel>
      </div>
    </div>
  );
}
