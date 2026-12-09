import { Fragment, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getAircraftType, isFreighter } from '../../data/aircraft';
import type { Airport } from '../../data/types';
import { stationOf, stationsOf } from '../../engine/bases';
import { freighterRouteOutlook, type FreightDir } from '../../engine/cargo';
import { applyCommand, draftRoute, validateRoute, type Command, type CommandError } from '../../engine/commands';
import { pairsOfRoute, validateSpecs, type FlightSpec } from '../../engine/schedule';
import type { Airline, GameState, Route } from '../../engine/state';
import type { EngineWorld } from '../../engine/world';
import { sendCommand } from '../../game/store';
import { formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { useGameWorld } from '../game/useEngineWorld';
import { AirportSearch } from '../map/AirportSearch';
import { hrefFor } from '../navigation';
import { nextSpec, TimetableEditor } from '../network/TimetableEditor';
import { SlotShortfallNote } from '../screens/NetworkScreen';

const code = (world: EngineWorld, id: string) => world.airportById.get(id)?.iata ?? id;
const stopsName = (world: EngineWorld, r: Pick<Route, 'originId' | 'destinationId' | 'freight'>) =>
  [r.originId, ...(r.freight?.viaId ? [r.freight.viaId] : []), r.destinationId].map((id) => code(world, id)).join('–');

/**
 * Own freighters (Phase 11.5b): freighter routes from the hub or a base, out and back or with one stop on the way; the
 * freight of every market along the route and freight changing aircraft at the station; a planner with a forecast.
 */
export function FreighterPanel({ game, world, airline }: { game: GameState; world: EngineWorld; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const [open, setOpen] = useState<string | null>(null);
  const [planning, setPlanning] = useState(false);
  const [closing, setClosing] = useState<string | null>(null);
  const k = (game.fx[airline.currency] ?? 1) / (game.fx.USD ?? 1);
  const usd = (x: number) => formatMoney(language, { amount: Math.round(x * k), currency: airline.currency });
  const book = (x: number) => formatMoney(language, { amount: Math.round(x), currency: airline.currency });
  const n = (x: number) => formatNumber(language, Math.round(x));
  const freighters = Object.values(game.aircraft).filter((a) => a.airlineId === airline.id && isFreighter(getAircraftType(a.typeId)));
  const day = Math.floor(game.time / 1440);
  const rows = useMemo(() => {
    const week = game.finance[airline.id]?.history.at(-1);
    return Object.values(game.routes)
      .filter((r) => r.airlineId === airline.id && r.freight)
      .map((r) => ({ route: r, stats: week?.routes[r.id], outlook: freighterRouteOutlook(game, world, airline, r) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, world, airline, day]);

  return (
    <Panel title={t('cargo.freighters.title')} code="FRT" className="panel--wide">
      <p className="small muted">{t('cargo.freighters.intro')}</p>
      {!freighters.length && (
        <p className="notice">
          {t('cargo.freighters.none')}{' '}
          <a href={hrefFor('fleet', { tab: 'market' })}>{t('cargo.freighters.toFleet')}</a>
        </p>
      )}
      {rows.length > 0 && (
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th>{t('cargo.route')}</th>
                <th className="num">{t('cargo.freighters.flights')}</th>
                <th className="num">{t('cargo.tonnes')}</th>
                <th className="num">{t('cargo.load')}</th>
                <th className="num">{t('cargo.revenue')}</th>
                <th className="num">{t('cargo.freighters.flightResult')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ route, stats, outlook }) => {
                const pairs = pairsOfRoute(game, route.id);
                const weekly = pairs.reduce((s, p) => s + popcount(p.days), 0) || route.frequency;
                return (
                  <Fragment key={route.id}>
                    <tr>
                      <td>
                        <button type="button" className="link-button mono" style={{ whiteSpace: 'nowrap' }} onClick={() => setOpen(open === route.id ? null : route.id)}>
                          {airline.iata} {route.flightNumber} · {stopsName(world, route)}
                        </button>
                      </td>
                      <td className="num mono">{n(weekly)}</td>
                      <td className="num mono">{stats?.cargoT ? n(stats.cargoT) : '–'}</td>
                      <td className="num mono">{stats?.cargoCap ? `${n(((stats.cargoT ?? 0) / stats.cargoCap) * 100)} %` : '–'}</td>
                      <td className="num mono">{stats ? book(stats.revenue) : '–'}</td>
                      <td className={`num mono ${stats && stats.revenue - stats.directCosts < 0 ? 'neg' : ''}`}>{stats ? book(stats.revenue - stats.directCosts) : '–'}</td>
                    </tr>
                    {open === route.id && (
                      <tr>
                        <td colSpan={6}>
                          {outlook?.dirs ? <FreightDetail world={world} route={route} dirs={outlook.dirs} usd={usd} /> : <p className="muted small">{t('cargo.freighters.noFlights')}</p>}
                          {outlook && (
                            <p className="small">
                              {t('cargo.freighters.outlook', { revenue: usd(outlook.revenueUsd), costs: usd(outlook.costsUsd), result: usd(outlook.resultUsd) })}
                            </p>
                          )}
                          {closing === route.id ? (
                            <div className="confirm">
                              <p className="small">{t('cargo.freighters.askClose')}</p>
                              <div className="confirm__actions">
                                <button type="button" className="button" onClick={() => setClosing(null)}>
                                  {t('common.cancel')}
                                </button>
                                <button
                                  type="button"
                                  className="button button--danger"
                                  onClick={async () => {
                                    await sendCommand({ type: 'CloseRoute', airlineId: airline.id, payload: { routeId: route.id } });
                                    setClosing(null);
                                  }}
                                >
                                  {t('cargo.freighters.close')}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button type="button" className="button button--small" onClick={() => setClosing(route.id)}>
                              {t('cargo.freighters.close')}
                            </button>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {freighters.length > 0 &&
        (planning ? (
          <FreighterPlanner game={game} world={world} airline={airline} onDone={() => setPlanning(false)} usd={usd} />
        ) : (
          <button type="button" className="button button--primary" onClick={() => setPlanning(true)}>
            {t('cargo.freighters.plan')}
          </button>
        ))}
    </Panel>
  );
}

const popcount = (x: number) => {
  let c = 0;
  for (let v = x; v; v &= v - 1) c++;
  return c;
};

/** Per direction: what each leg carries and every market on the route (freight changing aircraft marked). */
function FreightDetail({ world, route, dirs, usd }: { world: EngineWorld; route: Route; dirs: [FreightDir, FreightDir]; usd: (x: number) => string }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const n = (x: number) => formatNumber(language, Math.round(x));
  const ap = (a: Airport) => a.iata ?? a.id;
  return (
    <div className="cargo-detail small">
      {dirs.map((d, i) => (
        <div key={i}>
          <p>
            <strong className="mono">{i === 0 ? stopsName(world, route) : stopsName(world, { originId: route.destinationId, destinationId: route.originId, freight: route.freight })}</strong> ·{' '}
            {t('cargo.freighters.dirLine', { capacity: n(d.capacity), legs: d.legs.map((l) => `${ap(l.from)}–${ap(l.to)} ${n(l.tonnes)} t`).join(', '), revenue: usd(d.revenueUsd) })}
          </p>
          <p className="muted">
            {d.segments
              .filter((s) => s.tonnes >= 0.5)
              .sort((a, b) => b.tonnes - a.tonnes)
              .slice(0, 10)
              .map((s) => `${ap(s.from)} → ${ap(s.to)}${s.connecting ? ` (${t('cargo.freighters.connecting')})` : ''}: ${n(s.tonnes)} t`)
              .join(' · ')}
          </p>
        </div>
      ))}
    </div>
  );
}

function FreighterPlanner({ game, world, airline, onDone, usd }: { game: GameState; world: EngineWorld; airline: Airline; onDone: () => void; usd: (x: number) => string }) {
  const { t } = useTranslation();

  const mapWorld = useGameWorld();
  const stations = stationsOf(airline);
  const [originId, setOriginId] = useState(airline.hubId);
  const [destinationId, setDestinationId] = useState<string | null>(null);
  const [viaId, setViaId] = useState<string | null>(null);
  const [specs, setSpecs] = useState<FlightSpec[]>([]);
  const [frequency, setFrequency] = useState(3);
  const [error, setError] = useState<CommandError | null>(null);
  const [busy, setBusy] = useState(false);
  const [requested, setRequested] = useState(false);
  const detailed = game.options.scheduling === 'detailed';
  const fleet = Object.values(game.aircraft).filter((a) => a.airlineId === airline.id && isFreighter(getAircraftType(a.typeId)) && stationOf(airline, a) === originId && !a.conversion);
  const [aircraftId, setAircraftId] = useState(fleet[0]?.id ?? '');
  const from = world.airportById.get(originId);
  const to = destinationId ? world.airportById.get(destinationId) : undefined;
  const via = viaId ? world.airportById.get(viaId) : undefined;
  const freight = viaId ? { viaId } : {};
  const draft = useMemo(() => (from && to ? { ...draftRoute(airline.id, from, to, { ...freight, via }), id: 'draft' } : null), [from, to, via, airline.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const settings = detailed
    ? { originId, aircraftId: specs[0]?.aircraftId ?? '', frequency: 0, fareFactor: 1, flights: specs, freight }
    : { originId, aircraftId, frequency, fareFactor: 1, freight };
  const problem = destinationId ? validateRoute(game, world, airline.id, destinationId, settings) : null;
  const specProblem = detailed && draft && specs.length ? validateSpecs(game, world, draft, specs) : null;

  const pickDestination = (id: string) => {
    setDestinationId(id);
    const dest = world.airportById.get(id);
    if (detailed && !specs.length && from && dest)
      setSpecs([{ ...nextSpec(game, world, draftRoute(airline.id, from, dest, {}), [], fleet.map((a) => a.id)), groundMin: 120 }]);
  };

  const forecast = useMemo(() => {
    if (!draft || problem) return null;
    const sim = structuredClone(game);
    const command: Command = { type: 'OpenRoute', airlineId: airline.id, payload: { destinationId: draft.destinationId, ...settings } };
    const r = applyCommand(sim, world, command);
    if (!r.ok || !r.id) return { error: r.ok ? null : r.error, slots: r.ok ? undefined : r.slots };
    return { outlook: freighterRouteOutlook(sim, world, sim.airlines[airline.id]!, sim.routes[r.id]!) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, problem, JSON.stringify(settings), game.time]);

  const open = async () => {
    if (!destinationId) return;
    const r = await sendCommand({ type: 'OpenRoute', airlineId: airline.id, payload: { destinationId, ...settings } });
    if (r.ok) onDone();
    else setError(r.error);
  };

  const shown = problem ?? specProblem?.error ?? forecast?.error ?? error;
  const outlook = forecast?.outlook;
  return (
    <div className="planner">
      <h3>{t('cargo.freighters.plan')}</h3>
      {stations.length > 1 && (
        <label className="field">
          <span className="field__label">{t('bases.origin')}</span>
          <select className="input" value={originId} onChange={(e) => (setOriginId(e.target.value), setSpecs([]))}>
            {stations.map((s) => (
              <option key={s} value={s}>
                {code(world, s)}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="field">
        <span className="field__label">{t('cargo.freighters.destination')}</span>
        {to ? (
          <p>
            <strong className="mono">{to.iata ?? to.id}</strong> {to.city}{' '}
            <button type="button" className="button button--small" onClick={() => (setDestinationId(null), setSpecs([]))}>
              {t('cargo.freighters.change')}
            </button>
          </p>
        ) : (
          mapWorld && <AirportSearch world={mapWorld} onPick={(a) => pickDestination(a.id)} />
        )}
      </div>
      {to && (
        <div className="field">
          <span className="field__label">{t('cargo.freighters.stop')}</span>
          {via ? (
            <p>
              <strong className="mono">{via.iata ?? via.id}</strong> {via.city}{' '}
              <button type="button" className="button button--small" onClick={() => setViaId(null)}>
                {t('cargo.freighters.noStop')}
              </button>
            </p>
          ) : (
            <>
              <p className="small muted">{t('cargo.freighters.stopHint')}</p>
              {mapWorld && <AirportSearch world={mapWorld} onPick={(a) => setViaId(a.id)} />}
            </>
          )}
        </div>
      )}
      {draft &&
        (detailed ? (
          <TimetableEditor
            game={game}
            world={world}
            route={draft}
            specs={specs}
            numbers={new Map()}
            errorIndex={specProblem?.index ?? null}
            onChange={setSpecs}
            code={(id) => code(world, id)}
          />
        ) : (
          <div className="field-row">
            <label className="field">
              <span className="field__label">{t('network.aircraft')}</span>
              <select className="input" value={aircraftId} onChange={(e) => setAircraftId(e.target.value)}>
                {fleet.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.registration} · {getAircraftType(a.typeId).name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="field__label">{t('cargo.freighters.flights')}</span>
              <input type="number" className="input mono" min={1} max={14} value={frequency} onChange={(e) => setFrequency(Math.max(1, Math.min(14, Math.round(Number(e.target.value)))))} />
            </label>
          </div>
        ))}
      {shown && <p className="notice notice--error small">{t(`errors.${shown}`)}</p>}
      {forecast?.slots && (
        <SlotShortfallNote
          game={game}
          airline={airline}
          shortfall={forecast.slots}
          busy={busy}
          requested={requested}
          onBuy={async () => {
            setBusy(true);
            const r = await sendCommand({ type: 'BuySlots', airlineId: airline.id, payload: forecast.slots! });
            setBusy(false);
            if (!r.ok) setError(r.error);
          }}
          onRequest={async () => {
            await sendCommand({ type: 'RequestSlots', airlineId: airline.id, payload: forecast.slots! });
            setRequested(true);
          }}
        />
      )}
      {outlook?.dirs && draft && (
        <>
          <FreightDetail world={world} route={draft} dirs={outlook.dirs} usd={usd} />
          <p className="small">{t('cargo.freighters.outlook', { revenue: usd(outlook.revenueUsd), costs: usd(outlook.costsUsd), result: usd(outlook.resultUsd) })}</p>
          <p className="small muted">{t('cargo.freighters.outlookNote')}</p>
        </>
      )}
      <div className="button-row">
        <button type="button" className="button" onClick={onDone}>
          {t('common.cancel')}
        </button>
        <button type="button" className="button button--primary" disabled={!destinationId || !!problem || !!specProblem || !!forecast?.error || (detailed && !specs.length)} onClick={() => void open()}>
          {t('cargo.freighters.open')}
        </button>
      </div>
    </div>
  );
}
