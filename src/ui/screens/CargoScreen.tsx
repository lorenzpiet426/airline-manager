import { Fragment, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RATE_RANGE } from '../../data/cargo';
import { cargoChannel, cargoRateOf, cargoRivals, routeCargo, type CargoDir } from '../../engine/cargo';
import type { CommandError } from '../../engine/commands';
import { planFor } from '../../engine/operations';
import type { Airline, GameState, Route } from '../../engine/state';
import { conditionsOf } from '../../engine/worldEvents';
import type { EngineWorld } from '../../engine/world';
import { sendCommand } from '../../game/store';
import { formatMoney, formatNumber, moneyLocale } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { SearchBox, matches } from '../components/ShortList';
import { Tabs, useCut, useTab } from '../components/Tabs';
import { useEngineWorld } from '../game/useEngineWorld';
import { usePlayer } from '../game/usePlayer';
import { hrefFor } from '../navigation';
import { FreighterPanel } from '../cargo/FreighterRoutes';
import { CargoContractsPanels } from '../cargo/CargoContracts';

const TABS = ['belly', 'freighters', 'contracts'] as const;

const LEVELS = Array.from({ length: Math.round((RATE_RANGE[1] - RATE_RANGE[0]) / 0.05) + 1 }, (_, i) => Math.round((RATE_RANGE[0] + i * 0.05) * 100) / 100);

/** Freight in the holds of the passenger flights (Phase 11.5a): who sells the space, rates, what each route carries. */
export function CargoScreen() {
  const { t } = useTranslation();
  const { game, airline } = usePlayer();
  const world = useEngineWorld();
  const tab = useTab(TABS);
  if (!game || !airline || !world) {
    return (
      <div className="screen">
        <h1 className="screen__title">{t('cargo.title')}</h1>
        <Panel title={t('cargo.title')}>
          <p className="muted">{t('fleet.noGame')}</p>
          <a href={hrefFor('new')} className="button button--primary">
            {t('ops.newGame')}
          </a>
        </Panel>
      </div>
    );
  }
  return (
    <div className="screen">
      <h1 className="screen__title">{t('cargo.title')}</h1>
      <Tabs route="cargo" value={tab} options={TABS.map((v) => ({ value: v, label: t(`tabs.cargo.${v}`) }))} />
      <div className="grid">
        {tab === 'belly' && (
          <>
            <SalesPanel game={game} airline={airline} />
            <RoutesPanel game={game} world={world} airline={airline} />
          </>
        )}
        {tab === 'freighters' && <FreighterPanel game={game} world={world} airline={airline} />}
        {tab === 'contracts' && <CargoContractsPanels game={game} world={world} airline={airline} />}
      </div>
    </div>
  );
}

/** A rate per kg with cents (e.g. "€2.41/kg"). */
function perKgText(language: ReturnType<typeof useSettings>['language'], amount: number, currency: string): string {
  const x = new Intl.NumberFormat(moneyLocale(language), {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `${x}/kg`;
}

function useMoney(game: GameState, airline: Airline) {
  const { language } = useSettings();
  const k = (game.fx[airline.currency] ?? 1) / (game.fx.USD ?? 1);
  return {
    language,
    book: (amount: number) =>
      formatMoney(language, {
        amount: Math.round(amount),
        currency: airline.currency,
      }),
    usd: (usd: number) =>
      formatMoney(language, {
        amount: Math.round(usd * k),
        currency: airline.currency,
      }),
    perKg: (usd: number) => perKgText(language, usd * k, airline.currency),
  };
}

function SalesPanel({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const { language, book } = useMoney(game, airline);
  const [error, setError] = useState<CommandError | null>(null);
  const channel = cargoChannel(game, airline);
  const week = game.finance[airline.id]?.history.at(-1);
  const stats = Object.values(week?.routes ?? {});
  const tonnes = stats.reduce((s, r) => s + (r.cargoT ?? 0), 0);
  const cap = stats.reduce((s, r) => s + (r.cargoCap ?? 0), 0);
  const revenue = week?.lines.cargo ?? 0;
  const level = airline.cargo?.rate ?? 1;
  const setLevel = async (rate: number) => {
    const r = await sendCommand({
      type: 'SetCargoRate',
      airlineId: airline.id,
      payload: { rate },
    });
    setError(r.ok ? null : r.error);
  };
  return (
    <Panel title={t('cargo.salesTitle')} code="CGO" className="panel--wide">
      <p className="small muted">{t('cargo.intro')}</p>
      <dl className="facts">
        <dt>{t('cargo.soldBy')}</dt>
        <dd>
          {t(`cargo.channel.${channel.kind}`, { name: channel.name })} ·{' '}
          {t('cargo.commission', {
            value: formatNumber(language, Math.round(channel.commission * 100)),
          })}{' '}
          ·{' '}
          {t('cargo.reach', {
            value: formatNumber(language, Math.round(channel.reach * 100)),
          })}
        </dd>
        <dt>{t('cargo.lastWeek')}</dt>
        <dd>
          {week
            ? t('cargo.weekLine', {
                tonnes: formatNumber(language, Math.round(tonnes)),
                load: formatNumber(language, cap ? Math.round((tonnes / cap) * 100) : 0),
                revenue: book(revenue),
                share: formatNumber(language, week.lines.revenue ? Math.round((revenue / week.lines.revenue) * 1000) / 10 : 0),
              })
            : t('cargo.noWeek')}
        </dd>
      </dl>
      <p className="small muted">{t(`cargo.channelNote.${channel.kind}`)}</p>
      <label className="field">
        <span className="field__label">{t('cargo.rateAll')}</span>
        <select className="input" value={level} onChange={(e) => void setLevel(Number(e.target.value))}>
          {LEVELS.map((x) => (
            <option key={x} value={x}>
              {formatNumber(language, Math.round(x * 100))} %
            </option>
          ))}
        </select>
      </label>
      <p className="small muted">{t('cargo.rateNote')}</p>
      {error && <p className="text--warning small">{t(`errors.${error}`)}</p>}
      <a className="button" href={hrefFor('management', { dept: 'cargo' })}>
        {t('cargo.toManagement')}
      </a>
    </Panel>
  );
}

interface Row {
  route: Route;
  name: string;
  tonnes: number;
  cap: number;
  revenue: number;
  dirs: [CargoDir, CargoDir] | null;
}

function RoutesPanel({ game, world, airline }: { game: GameState; world: EngineWorld; airline: Airline }) {
  const { t } = useTranslation();
  const { language, book, perKg } = useMoney(game, airline);
  const [open, setOpen] = useState<string | null>(null);
  const day = Math.floor(game.time / 1440);
  const rows: Row[] = useMemo(() => {
    const week = game.finance[airline.id]?.history.at(-1);
    const cond = conditionsOf(game, world);
    const code = (id: string) => world.airportById.get(id)?.iata ?? id;
    return Object.values(game.routes)
      .filter((r) => r.airlineId === airline.id && !r.charter && !r.freight)
      .map((r) => {
        const s = week?.routes[r.id];
        const plan = planFor(game, world, r, game.time, true);
        return {
          route: r,
          name: `${code(r.originId)}–${code(r.destinationId)}`,
          tonnes: s?.cargoT ?? 0,
          cap: s?.cargoCap ?? 0,
          revenue: s?.cargoRevenue ?? 0,
          dirs: plan?.flights ? routeCargo(game, world, airline, r, plan.flights, cond) : null,
        };
      })
      .filter((x) => x.cap > 0.5 || (x.dirs && x.dirs[0].capacity + x.dirs[1].capacity > 0.5))
      .sort((x, y) => y.revenue - x.revenue || y.cap - x.cap);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, world, airline, day]);
  const [search, setSearch] = useState('');
  const cut = useCut(search ? rows.filter((x) => matches(search, x.name)) : rows, 15);
  const setRate = async (routeId: string, rate: number | null) => {
    await sendCommand({
      type: 'SetCargoRate',
      airlineId: airline.id,
      payload: { routeId, rate },
    });
  };
  return (
    <Panel title={t('cargo.routesTitle')} code="RTE" className="panel--wide">
      <p className="small muted">{t('cargo.routesIntro')}</p>
      {rows.length > 15 && <SearchBox value={search} onChange={setSearch} placeholder={t('tabs.searchCode')} />}
      {rows.length ? (
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th>{t('cargo.route')}</th>
                <th className="num">{t('cargo.tonnes')}</th>
                <th className="num">{t('cargo.load')}</th>
                <th className="num">{t('cargo.revenue')}</th>
                <th className="num">{t('cargo.yield')}</th>
                <th>{t('cargo.rate')}</th>
              </tr>
            </thead>
            <tbody>
              {cut.head.map((x) => {
                const own = airline.cargo?.routes?.[x.route.id];
                return (
                  <Fragment key={x.route.id}>
                    <tr>
                      <td>
                        <button type="button" className="link-button mono" onClick={() => setOpen(open === x.route.id ? null : x.route.id)}>
                          {x.name}
                        </button>
                      </td>
                      <td className="num mono">{formatNumber(language, Math.round(x.tonnes * 10) / 10)}</td>
                      <td className="num mono">{x.cap ? `${formatNumber(language, Math.round((x.tonnes / x.cap) * 100))} %` : '–'}</td>
                      <td className="num mono">{book(x.revenue)}</td>
                      <td className="num mono">{x.tonnes > 0.05 ? perKgText(language, x.revenue / (x.tonnes * 1000), airline.currency) : '–'}</td>
                      <td>
                        <select
                          className="input"
                          value={own ?? ''}
                          aria-label={t('cargo.rateFor', { route: x.name })}
                          onChange={(e) => void setRate(x.route.id, e.target.value === '' ? null : Number(e.target.value))}
                        >
                          <option value="">
                            {t('cargo.rateDefault', {
                              value: formatNumber(
                                language,
                                Math.round(
                                  cargoRateOf(
                                    {
                                      ...airline,
                                      cargo: { rate: airline.cargo?.rate },
                                    },
                                    x.route.id,
                                  ) * 100,
                                ),
                              ),
                            })}
                          </option>
                          {LEVELS.map((l) => (
                            <option key={l} value={l}>
                              {formatNumber(language, Math.round(l * 100))} %
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                    {open === x.route.id && x.dirs && (
                      <tr>
                        <td colSpan={6}>
                          <RouteDetail game={game} world={world} route={x.route} dirs={x.dirs} perKg={perKg} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
          {cut.button}
        </div>
      ) : (
        <p className="muted">{t('cargo.noRoutes')}</p>
      )}
    </Panel>
  );
}

function RouteDetail({
  game,
  world,
  route,
  dirs,
  perKg,
}: {
  game: GameState;
  world: EngineWorld;
  route: Route;
  dirs: [CargoDir, CargoDir];
  perKg: (usd: number) => string;
}) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const ends = [world.airportById.get(route.originId)!, world.airportById.get(route.destinationId)!] as const;
  const n = (x: number) => formatNumber(language, Math.round(x));
  return (
    <div className="cargo-detail small">
      {dirs.map((d, i) => {
        const [a, b] = i === 0 ? [ends[0], ends[1]] : [ends[1], ends[0]];
        const rivals = cargoRivals(game, world, a, b).sort((x, y) => y.tonnes - x.tonnes);
        return (
          <div key={i}>
            <p>
              <strong className="mono">
                {a.iata ?? a.id} → {b.iata ?? b.id}
              </strong>{' '}
              ·{' '}
              {t('cargo.dirLine', {
                market: n(d.market),
                capacity: n(d.capacity),
                tonnes: n(d.tonnes),
                rate: perKg(d.rateUsd),
              })}
            </p>
            <p className="muted">
              {rivals.length
                ? `${t('cargo.rivals')} ${rivals
                    .slice(0, 8)
                    .map((r) => `${r.name} (${t(`cargo.kind.${r.kind}`)}, ${n(r.tonnes)} t)`)
                    .join(' · ')}`
                : t('cargo.noRivals')}
            </p>
          </div>
        );
      })}
    </div>
  );
}
