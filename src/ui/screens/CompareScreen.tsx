// Two to four routes or aircraft side by side (2027-01-01): the same figures in one table, the best of each line marked.
import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { getAircraftType } from '../../data/aircraft';
import { aircraftHours } from '../../engine/commands';
import { WEEKLY_AVAILABLE_HOURS } from '../../engine/economics';
import { convert } from '../../engine/money';
import { inRefit, pairsOfRoute } from '../../engine/schedule';
import { loadOn, seatMarket, withLoad } from '../../engine/seatMarket';
import type { Aircraft, Airline, GameState, Route } from '../../engine/state';
import { toDate, yearOf } from '../../engine/time';
import { mixShares, routeCharacter } from '../../engine/travellerMix';
import type { EngineWorld } from '../../engine/world';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { COMPARE_MAX } from '../bulk/PickBar';
import { Panel } from '../components/Panel';
import { flightsOf, sumFlights, weeklyAircraftCost } from '../details/about';
import { cabinText } from '../fleet/cabinText';
import { isIdle, passesFleet } from '../fleet/fleetFilters';
import { StatusChip } from '../fleet/FleetList';
import { Sparkline } from '../game/Dashboard';
import { useEngineWorld } from '../game/useEngineWorld';
import { usePlayer } from '../game/usePlayer';
import { RichText } from '../help/Term';
import { hrefFor, useRouteParam } from '../navigation';
import { routeLoad, routeResult } from '../network/routeFilters';
import { signedPercent } from '../network/RouteList';
import { VerdictChip } from '../network/SeatMarketBar';
import { Note } from '../components/Note';

interface Line {
  key: string;
  label: string;
  /** What is shown per column. */
  cells: ReactNode[];
  /** The numbers behind it, for the bar and the mark. */
  values?: (number | null)[];
  /** Which is better: more or less (nothing = no better or worse). */
  best?: 'high' | 'low';
}

export function CompareScreen() {
  const { t } = useTranslation();
  const { game, airline } = usePlayer();
  const world = useEngineWorld();
  const planes = useRouteParam('planes');
  const routes = useRouteParam('routes');
  if (!game || !airline || !world) return null;
  return (
    <div className="screen">
      <h1 className="screen__title">{t('nav.compare')}</h1>
      {planes !== null ? <Planes game={game} world={world} airline={airline} ids={planes.split(',')} /> : <Routes game={game} world={world} airline={airline} ids={(routes ?? '').split(',')} />}
    </div>
  );
}

/** The chosen things as columns with a picker each; lines with the same unit get bars. */
function Table({ kind, ids, all, name, lines }: { kind: 'routes' | 'planes'; ids: string[]; all: { id: string; label: string }[]; name: (id: string) => ReactNode; lines: Line[] }) {
  const { t } = useTranslation();
  const go = (next: string[]) => (window.location.hash = hrefFor('compare', { [kind]: next.join(',') }));
  const free = all.filter((x) => !ids.includes(x.id));
  return (
    <Panel>
      {ids.length < COMPARE_MAX && free.length > 0 && (
        <label className="field field--inline">
          <span className="field__label">{t('compare.add')}</span>
          <select className="input" value="" onChange={(e) => e.target.value && go([...ids, e.target.value])}>
            <option value="">{t('compare.choose')}</option>
            {free.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
          </select>
        </label>
      )}
      {ids.length > 0 && (
        <table className="cmp" style={{ '--cols': ids.length } as React.CSSProperties}>
          <thead>
            <tr>
              <td />
              {ids.map((id) => (
                <th key={id} scope="col">
                  {name(id)}
                  <button type="button" className="pinned__drop cmp__drop" aria-label={t('compare.remove')} title={t('compare.remove')} onClick={() => go(ids.filter((x) => x !== id))}>×</button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lines.filter((l) => l.cells.some((c) => c !== null)).map((l) => {
              const known = (l.values ?? []).filter((v): v is number => v !== null);
              const max = Math.max(1e-9, ...known.map(Math.abs));
              const top = l.best && known.length > 1 && new Set(known).size > 1 ? (l.best === 'high' ? Math.max(...known) : Math.min(...known)) : null;
              return (
                <tr key={l.key}>
                  <th scope="row"><RichText text={l.label} /></th>
                  {ids.map((id, i) => {
                    const v = l.values?.[i] ?? null;
                    return (
                      <td key={id} className={v !== null && v === top ? 'cmp__best' : undefined}>
                        {l.cells[i] ?? <span className="muted">—</span>}
                        {v !== null && <span className={`cmp__bar${v < 0 ? ' cmp__bar--loss' : ''}`} style={{ width: `${(Math.abs(v) / max) * 100}%` }} aria-hidden="true" />}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {ids.length < 2 ? <p className="muted">{t('compare.howMany', { max: COMPARE_MAX })}</p> : <Note>{t(kind === 'routes' ? 'compare.routesNote' : 'compare.planesNote')}</Note>}
    </Panel>
  );
}

function Routes({ game, world, airline, ids: wanted }: { game: GameState; world: EngineWorld; airline: Airline; ids: string[] }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const plain = Object.values(game.routes).filter((r) => r.airlineId === airline.id && !r.charter && !r.freight);
  const routes = wanted.map((id) => plain.find((r) => r.id === id)).filter((r): r is Route => !!r).slice(0, COMPARE_MAX);
  const ids = routes.map((r) => r.id);
  const code = (id: string) => world.airportById.get(id)?.iata ?? id;
  const city = (id: string) => world.airportById.get(id)?.city ?? '';
  const num = (v: number, d = 0) => formatNumber(language, v, d);
  const money = (v: number) => formatMoney(language, { amount: Math.round(v), currency: airline.currency });
  const pct = (v: number | null) => (v === null ? null : `${num(v * 100)} %`);
  const history = game.finance[airline.id]?.history ?? [];
  const stats = routes.map((r) => history.at(-1)?.routes[r.id]);
  const markets = useMemo(
    () => routes.map((r) => { const [a, b] = [world.airportById.get(r.originId)!, world.airportById.get(r.destinationId)!]; return withLoad(seatMarket(game, world, airline.id, a, b), loadOn(game, world, airline, a, b)); }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ids.join(), Math.floor(game.time / 60), world],
  );
  const per = (f: (i: number) => number | null, show: (v: number) => ReactNode): Pick<Line, 'cells' | 'values'> => {
    const values = routes.map((_, i) => f(i));
    return { values, cells: values.map((v) => (v === null ? null : show(v))) };
  };
  const result = (i: number) => routeResult(stats[i]);
  const lines: Line[] = [
    { key: 'result', label: t('compare.result'), best: 'high', ...per(result, (v) => <span className={v >= 0 ? 'text--normal' : 'text--warning'}>{money(v)}</span>) },
    { key: 'margin', label: t('compare.margin'), best: 'high', ...per((i) => (stats[i]?.revenue ? result(i)! / stats[i]!.revenue : null), (v) => pct(v)) },
    { key: 'hour', label: t('compare.perHour'), best: 'high', ...per((i) => (stats[i]?.blockHours ? result(i)! / stats[i]!.blockHours! : null), money) },
    { key: 'trend', label: t('charts.trendResult'), cells: routes.map((r) => { const w = history.slice(-13).map((x) => routeResult(x.routes[r.id])); return w.filter((v) => v !== null).length > 2 ? <Sparkline values={w} hover={null} onHover={() => undefined} /> : null; }) },
    { key: 'load', label: `[[loadFactor|${t('lists.head.load')}]]`, best: 'high', ...per((i) => routeLoad(stats[i]), (v) => pct(v)) },
    { key: 'pax', label: t('network.lastWeekPax'), best: 'high', ...per((i) => stats[i]?.pax ?? null, (v) => num(v)) },
    { key: 'fare', label: t('compare.fare'), ...per((i) => { const m = stats[i]?.mix; const n = m ? m.pax.business + m.pax.leisure + m.pax.transfer : 0; return m && n ? (m.revenue.business + m.revenue.leisure + m.revenue.transfer) / n : null; }, money) },
    { key: 'level', label: t('network.fare'), cells: routes.map((r) => t('network.farePercent', { value: signedPercent(r.fareFactor) })) },
    { key: 'who', label: `[[travellerMix|${t('mix.title')}]]`, cells: stats.map((s) => { const m = mixShares(s?.mix); const c = routeCharacter(s?.mix); return m && c ? <>{t(`mix.character.${c}`)}<span className="block small muted">{t('compare.mix', { business: num(m.business * 100), leisure: num(m.leisure * 100), transfer: num(m.transfer * 100) })}</span></> : null; }) },
    { key: 'trips', label: t('lists.head.perWeek'), ...per((i) => routes[i]!.frequency, (v) => num(v)) },
    { key: 'type', label: t('network.aircraft'), cells: routes.map((r) => [...new Set(pairsOfRoute(game, r.id).map((p) => game.aircraft[p.aircraftId]).filter((a) => a).map((a) => getAircraftType(a!.typeId).name))].join(', ') || null) },
    { key: 'distance', label: t('compare.distance'), ...per((i) => routes[i]!.distanceKm, (v) => `${num(v)} km`) },
    { key: 'onTime', label: t('detail.onTime'), best: 'high', ...per((i) => (stats[i]?.opsFlights ? (stats[i]!.onTime ?? 0) / stats[i]!.opsFlights! : null), (v) => pct(v)) },
    { key: 'market', label: t('compare.travellers'), best: 'high', ...per((i) => markets[i]!.travellers + markets[i]!.connecting, (v) => num(Math.round(v / 10) * 10)) },
    { key: 'share', label: t('compare.share'), best: 'high', ...per((i) => { const m = markets[i]!; const own = m.suppliers.filter((x) => x.kind !== 'rival').reduce((n, x) => n + x.seats, 0); return m.seats ? own / m.seats : null; }, (v) => pct(v)) },
    { key: 'room', label: t('compare.room'), cells: markets.map((m) => <VerdictChip m={m} />) },
    { key: 'rivals', label: t('compare.rivals'), best: 'low', ...per((i) => markets[i]!.suppliers.filter((x) => x.kind === 'rival').length, (v) => num(v)) },
  ];
  const label = (r: Route) => `${code(r.originId)}–${code(r.destinationId)} ${city(r.destinationId)}`;
  return (
    <Table
      kind="routes"
      ids={ids}
      all={plain.map((r) => ({ id: r.id, label: label(r) })).sort((a, b) => a.label.localeCompare(b.label))}
      name={(id) => { const r = game.routes[id]!; return <><a className="mono" href={hrefFor('route', { id })}>{code(r.originId)}–{code(r.destinationId)}</a><span className="block small muted">{city(r.destinationId)}</span></>; }}
      lines={lines}
    />
  );
}

function Planes({ game, world, airline, ids: wanted }: { game: GameState; world: EngineWorld; airline: Airline; ids: string[] }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const mine = Object.values(game.aircraft).filter((a) => a.airlineId === airline.id);
  const fleet = wanted.map((id) => mine.find((a) => a.id === id)).filter((a): a is Aircraft => !!a).slice(0, COMPARE_MAX);
  const ids = fleet.map((a) => a.id);
  const num = (v: number, d = 0) => formatNumber(language, v, d);
  const money = (v: number) => formatMoney(language, { amount: Math.round(v), currency: airline.currency });
  const date = (time: number) => formatGameDate(language, toDate(time), false);
  const code = (id: string) => world.airportById.get(id)?.iata ?? id;
  const week = fleet.map((a) => sumFlights(flightsOf(game, { aircraft: a.id })));
  const cost = fleet.map((a) => (a.status === 'active' ? weeklyAircraftCost(game, airline, a) : 0));
  const per = (f: (i: number) => number | null, show: (v: number) => ReactNode): Pick<Line, 'cells' | 'values'> => {
    const values = fleet.map((_, i) => f(i));
    return { values, cells: values.map((v) => (v === null ? null : show(v))) };
  };
  const type = (i: number) => getAircraftType(fleet[i]!.typeId);
  const name = (a: Aircraft) => a.registration || t('network.waitingDelivery');
  const lines: Line[] = [
    { key: 'type', label: t('lists.head.type'), cells: fleet.map((a) => <a href={hrefFor('aircraft', { id: a.typeId })}>{getAircraftType(a.typeId).name}</a>) },
    { key: 'status', label: t('compare.status'), cells: fleet.map((a) => (a.status === 'active' ? passesFleet(game, a, 'out') || inRefit(a, game.time) || a.spare || isIdle(game, a) ? <span className="chip-row"><StatusChip game={game} aircraft={a} /></span> : t('compare.flying') : t('fleet.deliveryOn', { date: date(a.deliveryAt) }))) },
    { key: 'after', label: t('compare.after'), best: 'high', ...per((i) => (week[i]!.flown ? week[i]!.result - cost[i]! : null), (v) => <span className={v >= 0 ? 'text--normal' : 'text--warning'}>{money(v)}</span>) },
    { key: 'cost', label: t('compare.owning'), best: 'low', ...per((i) => cost[i] || null, money) },
    { key: 'hours', label: `[[utilisation|${t('lists.head.hours')}]]`, best: 'high', ...per((i) => aircraftHours(game, ids[i]!), (v) => <>{num(v)} h</>) },
    { key: 'free', label: t('compare.free'), ...per((i) => Math.max(0, WEEKLY_AVAILABLE_HOURS[type(i).category] - aircraftHours(game, ids[i]!)), (v) => `${num(v)} h`) },
    { key: 'load', label: `[[loadFactor|${t('lists.head.load')}]]`, best: 'high', ...per((i) => (week[i]!.seats ? week[i]!.pax / week[i]!.seats : null), (v) => `${num(v * 100)} %`) },
    { key: 'onTime', label: t('detail.onTime'), best: 'high', ...per((i) => (week[i]!.flown ? week[i]!.onTime / week[i]!.flown : null), (v) => `${num(v * 100)} %`) },
    { key: 'cancelled', label: t('compare.cancelled'), best: 'low', ...per((i) => week[i]!.cancelled, (v) => num(v)) },
    { key: 'routes', label: t('lists.head.flies'), cells: fleet.map((a) => [...new Set(flightsOf(game, { aircraft: a.id }).map((f) => game.routes[f.routeId]?.destinationId).filter((x) => x))].map((x) => code(x!)).slice(0, 8).join(' · ') || null) },
    { key: 'seats', label: t('compare.seats'), ...per((i) => (type(i).payloadT === undefined ? fleet[i]!.seats : null), (v) => num(v)) },
    { key: 'cabin', label: t('fleet.cabin'), cells: fleet.map((a) => (getAircraftType(a.typeId).payloadT === undefined ? cabinText(a.cabin) : null)) },
    { key: 'fuel', label: t('compare.fuel'), best: 'low', ...per((i) => (type(i).payloadT === undefined && fleet[i]!.seats ? type(i).fuelKgPerHour / fleet[i]!.seats : null), (v) => `${num(v, 1)} kg`) },
    { key: 'range', label: t('compare.range'), best: 'high', ...per((i) => type(i).rangeKm, (v) => `${num(v)} km`) },
    { key: 'age', label: t('lists.head.age'), best: 'low', ...per((i) => Math.max(0, yearOf(game.time) - fleet[i]!.builtYear), (v) => t('lists.years', { count: v })) },
    { key: 'lease', label: t('lists.head.lease'), cells: fleet.map((a) => (a.lease ? t('lists.leaseUntil', { date: date(a.lease.endAt) }) : t('lists.owned'))) },
    { key: 'rent', label: t('lists.head.rent'), best: 'low', ...per((i) => (fleet[i]!.lease ? convert(fleet[i]!.lease!.monthlyRent, airline.currency, game.fx).amount : null), money) },
  ];
  return (
    <Table
      kind="planes"
      ids={ids}
      all={mine.map((a) => ({ id: a.id, label: `${name(a)} · ${getAircraftType(a.typeId).name}` })).sort((a, b) => a.label.localeCompare(b.label))}
      name={(id) => <a className="mono" href={hrefFor('plane', { id })}>{name(game.aircraft[id]!)}</a>}
      lines={lines}
    />
  );
}
