// The product (2026-12-22): everything passengers see and buy, in one place — what was spread over Cabins &
// maintenance, Hub & bases and the route cards. Like real airlines' product or customer-experience departments, it sits
// with the commercial side; cabins and maintenance only meet when an aircraft goes in for a refit.
import { DivergingBars } from '../charts/Bars';
import { Fragment, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getAircraftType, isFreighter } from '../../data/aircraft';
import { BANDS } from '../../data/onboard';
import { GROUND_EXTRAS, groundModes } from '../../data/ground';
import { SALE_EXTRAS, saleModes } from '../../data/onboardSales';
import { stationsOf } from '../../engine/bases';
import { layoutStatus } from '../../engine/layouts';
import { extraAvailable, onboardOf, typicalExtra, typicalGround, typicalKit, typicalMeal } from '../../engine/onboard';
import { brandDrags } from '../../engine/product';
import type { Airline, CabinClass, GameState } from '../../engine/state';
import { formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { LayoutsTab } from '../fleet/Layouts';
import { OnboardService } from '../fleet/Onboard';
import { ReputationPanel } from '../game/ReputationPanel';
import { useEngineWorld } from '../game/useEngineWorld';
import { usePlayer } from '../game/usePlayer';
import { hrefFor, useRouteParam } from '../navigation';
import { LoungePanel } from '../network/HubView';
import { RouteService } from '../network/RouteService';

type Tab = 'overview' | 'cabins' | 'onboard' | 'ground' | 'routes';
const TABS: readonly Tab[] = ['overview', 'cabins', 'onboard', 'ground', 'routes'];

export function ProductScreen() {
  const { t } = useTranslation();
  const { game, airline } = usePlayer();
  const wanted = useRouteParam('tab');
  const [tab, setTab] = useState<Tab>('overview');
  useEffect(() => {
    if (wanted && (TABS as readonly string[]).includes(wanted)) setTab(wanted as Tab);
  }, [wanted]);

  if (!game || !airline) {
    return (
      <div className="screen">
        <h1 className="screen__title">{t('nav.product')}</h1>
        <Panel title={t('nav.product')}>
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
      <h1 className="screen__title">{t('nav.product')}</h1>
      <Segmented<Tab> label={t('nav.product')} value={tab} options={TABS.map((v) => ({ value: v, label: t(`product.tab.${v}`) }))} onChange={setTab} />
      {tab === 'overview' ? (
        <Overview game={game} airline={airline} onTab={setTab} />
      ) : tab === 'cabins' ? (
        <LayoutsTab game={game} airline={airline} />
      ) : tab === 'onboard' ? (
        <OnboardService game={game} airline={airline} parts={['meals', 'sales', 'fleet']} />
      ) : tab === 'ground' ? (
        <Ground game={game} airline={airline} />
      ) : (
        <ByRoute game={game} airline={airline} />
      )}
    </div>
  );
}

/** How many of the airline's settings differ from what its kind usually offers, per tab. */
function changes(game: GameState, airline: Airline): { onboard: number; ground: number; aircraft: number; routes: number } {
  const ctx = onboardOf(game, airline).onboard;
  const out = { onboard: 0, ground: 0, aircraft: 0, routes: 0 };
  if (!ctx) return out;
  const classes = new Set<CabinClass>();
  for (const a of Object.values(game.aircraft)) {
    if (a.airlineId !== airline.id) continue;
    for (const s of a.cabin) if (s.seats > 0) classes.add(s.cls);
    if (a.onboard) out.aircraft++;
  }
  for (const cls of classes) {
    for (const band of BANDS) if (ctx.meal(cls, band) !== typicalMeal(ctx.kind, ctx.cateringPaid, cls, band)) out.onboard++;
    if ((cls === 'J' || cls === 'F') && ctx.kit(cls) !== typicalKit(ctx.kind, cls)) out.onboard++;
    for (const e of SALE_EXTRAS) if (extraAvailable(e, ctx.year) && saleModes(e, cls, ctx.seatsPaid).length && ctx.extra(cls, e) !== typicalExtra(ctx.year, cls, e)) out.onboard++;
    for (const e of GROUND_EXTRAS) if (groundModes(e, cls).length && ctx.ground(cls, e) !== typicalGround(ctx.kind, ctx.seatsPaid, cls, e)) out.ground++;
  }
  out.routes = Object.values(game.routes).filter((r) => r.airlineId === airline.id && r.service).length;
  return out;
}

function Overview({ game, airline, onTab }: { game: GameState; airline: Airline; onTab: (t: Tab) => void }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const rep = game.reputation[airline.id];
  const parts = [...brandDrags(game, airline)].sort((x, y) => y.points - x.points);
  const last = game.finance[airline.id]?.history.at(-1);
  const money = (n: number) => formatMoney(language, { amount: Math.round(n), currency: airline.currency });
  const c = changes(game, airline);
  const fleet = Object.values(game.aircraft).filter((a) => a.airlineId === airline.id && a.registration && !isFreighter(getAircraftType(a.typeId)));
  const nonStandard = fleet.filter((a) => layoutStatus(airline, a) !== 'standard').length;
  const lounges = airline.lounges?.length ?? 0;
  const head = airline.mgmt?.heads.product;
  const waiting = airline.mgmt?.proposals.filter((p) => p.dept === 'product' && !p.held).length ?? 0;
  const rows: [string, string, Tab][] = [
    [t('product.row.cabins'), t('product.row.cabinsValue', { layouts: airline.layouts?.length ?? 0, other: nonStandard }), 'cabins'],
    [t('product.row.onboard'), c.onboard ? t('product.row.changes', { count: c.onboard }) : t('product.row.usual'), 'onboard'],
    [t('product.row.aircraft'), c.aircraft ? t('product.row.aircraftValue', { count: c.aircraft }) : t('product.row.usual'), 'onboard'],
    [t('product.row.ground'), c.ground ? t('product.row.changes', { count: c.ground }) : t('product.row.usual'), 'ground'],
    [t('product.row.lounges'), lounges ? formatNumber(language, lounges) : t('product.row.none'), 'ground'],
    [t('product.row.routes'), c.routes ? formatNumber(language, c.routes) : t('product.row.none'), 'routes'],
  ];
  return (
    <>
      <Panel title={t('product.overviewTitle')} code="PROD" className="panel--wide">
        <p className="small muted">{t('product.intro')}</p>
        <dl className="facts facts--compact">
          {rows.map(([label, value, to]) => (
            <Fragment key={label}>
              <dt>{label}</dt>
              <dd>
                {value}{' '}
                <button type="button" className="button button--small" onClick={() => onTab(to)}>
                  {t(`product.tab.${to}`)} →
                </button>
              </dd>
            </Fragment>
          ))}
          <dt>{t('product.extrasWeek')}</dt>
          <dd className="mono">{last ? money(last.lines.ancillary ?? 0) : '—'}</dd>
          <dt>{t('product.serviceWeek')}</dt>
          <dd className="mono">{last ? money(last.lines.service ?? 0) : '—'}</dd>
          <dt>{t('product.head')}</dt>
          <dd>
            {head ? t('product.headValue', { name: head.name, stars: head.skill }) : t('product.noHead')}{' '}
            <a href={hrefFor('management')}>{waiting ? t('product.waiting', { count: waiting }) : t('nav.management')} →</a>
          </dd>
        </dl>
      </Panel>
      {rep && (
        <Panel title={t('product.brandTitle')} code="REP" className="panel--wide">
          <ReputationPanel rep={rep} />
          {parts.some((d) => d.points !== 0) && (
            <>
              <p className="small muted">{t('charts.brandParts')}</p>
              <DivergingBars
                label={t('charts.brandParts')}
                rows={parts.map((d) => ({ key: d.part, label: t(`mgmt.brandPart.${d.part}`), value: d.points, text: `${d.points > 0 ? '+' : d.points < 0 ? '−' : ''}${formatNumber(language, Math.abs(d.points), 1)}` }))}
              />
            </>
          )}
        </Panel>
      )}
    </>
  );
}

function Ground({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const world = useEngineWorld();
  return (
    <>
      <OnboardService game={game} airline={airline} parts={['ground']} />
      <p className="small muted">{t('product.loungesIntro')}</p>
      {world && stationsOf(airline).map((id) => <LoungePanel key={id} game={game} world={world} airline={airline} airportId={id} />)}
    </>
  );
}

/** Every passenger route with last week's passengers; a route's own meals and kits open below it. */
function ByRoute({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const world = useEngineWorld();
  const [open, setOpen] = useState<string | null>(null);
  const [onlyOwn, setOnlyOwn] = useState(false);
  const last = game.finance[airline.id]?.history.at(-1);
  const code = (id: string) => world?.airportById.get(id)?.iata ?? id;
  const routes = Object.values(game.routes)
    .filter((r) => r.airlineId === airline.id && !r.charter && !r.freight && (!onlyOwn || r.service))
    .sort((a, b) => (last?.routes[b.id]?.pax ?? 0) - (last?.routes[a.id]?.pax ?? 0));
  return (
    <Panel title={t('product.routesTitle')} code="RTE" className="panel--wide">
      <p className="small muted">{t('product.routesIntro')}</p>
      <label className="field field--inline">
        <input type="checkbox" checked={onlyOwn} onChange={(e) => setOnlyOwn(e.target.checked)} /> {t('product.onlyOwn')}
      </label>
      {routes.length === 0 ? (
        <p className="small muted">{t('product.noRoutes')}</p>
      ) : (
        <ul className="plain-list product-routes">
          {routes.map((r) => (
            <li key={r.id}>
              <div className="toolbar-row">
                <strong className="mono">
                  {code(r.originId ?? airline.hubId)}–{code(r.destinationId)}
                </strong>
                <span className="small muted">
                  {formatNumber(language, Math.round(r.distanceKm))} km · {t('product.paxWeek', { pax: formatNumber(language, last?.routes[r.id]?.pax ?? 0) })}
                </span>
                {r.service && <span className="chip chip--planned">{t('routeService.chip')}</span>}
                <button type="button" className="button button--small" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>
                  {t('routeService.button')}
                </button>
              </div>
              {open === r.id && <RouteService game={game} airline={airline} route={r} />}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
