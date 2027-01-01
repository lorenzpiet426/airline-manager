import { Fragment } from 'react';
import { ClimatePanel } from '../finance/Climate';
import { TaxPanel } from '../finance/Tax';
import { BalanceAndRating, CashTrouble, Loans } from '../finance/BalanceAndLoans';
import { HedgingPanel } from '../finance/Hedging';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { Tabs, useCut, useTab } from '../components/Tabs';
import { usePlayer } from '../game/usePlayer';
import { ResultChart, type ChartPeriod } from '../components/ResultChart';
import { lfClass } from './NetworkScreen';
import { HaveNeed, Waterfall } from '../charts/Bars';
import { GROUP_ORDER, cashWeeks, groupCost } from '../charts/money';
import { Sparkline } from '../game/Dashboard';
import { useGameWorld } from '../game/useEngineWorld';
import { sumPeriods, type PnlPeriod } from '../../engine/finance';
import { pnlCosts, type Airline, type AirlineFinance, type GameState, type PnlLines, type PnlWeek, type RouteStats } from '../../engine/state';
import { MINUTES_PER_DAY, simTime, toDate } from '../../engine/time';
import { formatGameDate, formatMoney, formatNumber, localeFor } from '../../i18n/format';
import { useSettings, type Language } from '../../settings/settings';
import { hrefFor } from '../navigation';
import { Note } from '../components/Note';

const COST_LINES: (keyof PnlLines)[] = ['fuel', 'crew', 'maintenance', 'airport', 'handling', 'service', 'navigation', 'climate', 'manufacturer', 'distribution', 'lease', 'depreciation', 'disposals', 'disruption', 'loyalty', 'marketing', 'holidayCosts', 'overhead', 'interest', 'hedging', 'investments'];

const TABS = ['result', 'cash', 'loans', 'hedging', 'climate'] as const;

type Granularity = 'week' | 'month' | 'quarter' | 'year';

interface Period extends ChartPeriod {
  data: PnlPeriod;
}

/** All periods of the chosen length, oldest first; the running one is marked as partial. */
function buildPeriods(fin: AirlineFinance, granularity: Granularity, language: Language, soFar: string): Period[] {
  const locale = localeFor(language);
  const monthName = (start: number, style: 'short' | 'long') =>
    new Intl.DateTimeFormat(locale, { timeZone: 'UTC', month: style, ...(style === 'long' ? { year: 'numeric' } : {}) }).format(toDate(start));
  const mark = (label: string, partial: boolean) => (partial ? `${label} (${soFar})` : label);

  if (granularity === 'week') {
    return [...fin.history, fin.week].map((w, i, all) => {
      const partial = i === all.length - 1;
      const from = formatGameDate(language, toDate(w.start), false);
      const to = formatGameDate(language, toDate(w.start + 6 * MINUTES_PER_DAY), false);
      return { key: String(w.start), label: mark(`${from} – ${to}`, partial), short: from.replace(/\s\d{4}$/, ''), partial, data: w };
    });
  }
  const months = [...fin.months, fin.month];
  if (granularity === 'month') {
    return months.map((m, i) => {
      const partial = i === months.length - 1;
      return { key: String(m.start), label: mark(monthName(m.start, 'long'), partial), short: monthName(m.start, 'short'), partial, data: m };
    });
  }
  // Quarters and years are added up from months.
  const groups = new Map<string, { start: number; label: string; short: string; items: PnlPeriod[]; partial: boolean }>();
  months.forEach((m, i) => {
    const d = toDate(m.start);
    const year = d.getUTCFullYear();
    const q = Math.floor(d.getUTCMonth() / 3);
    const key = granularity === 'quarter' ? `${year}-Q${q + 1}` : String(year);
    const start = granularity === 'quarter' ? simTime(year, q * 3 + 1, 1) : simTime(year, 1, 1);
    const label = granularity === 'quarter' ? `Q${q + 1} ${year}` : String(year);
    const short = granularity === 'quarter' ? `Q${q + 1}` : String(year);
    const group = groups.get(key) ?? { start, label, short, items: [], partial: false };
    group.items.push(m);
    group.partial ||= i === months.length - 1;
    groups.set(key, group);
  });
  return [...groups.entries()].map(([key, g]) => ({
    key,
    label: mark(g.label, g.partial),
    short: g.short,
    partial: g.partial,
    data: sumPeriods(g.start, g.items),
  }));
}

const resultOf = (p: PnlPeriod) => p.lines.revenue - pnlCosts(p.lines);

export function FinanceScreen() {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { game, airline } = usePlayer();
  const world = useGameWorld();
  const tab = useTab(TABS);
  const [granularity, setGranularity] = useState<Granularity>('month');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const fin = game && airline ? game.finance[airline.id] : undefined;
  const periods = useMemo(
    () => (fin ? buildPeriods(fin, granularity, language, t('finance.soFar')) : []),
    [fin, granularity, language, t],
  );

  if (!game || !airline || !fin) {
    return (
      <div className="screen">
        <h1 className="screen__title">{t('finance.title')}</h1>
        <Panel title={t('finance.title')}>
          <p className="muted">{t('fleet.noGame')}</p>
          <a href={hrefFor('new')} className="button button--primary">
            {t('ops.newGame')}
          </a>
        </Panel>
      </div>
    );
  }

  // Default: the last completed period (or the running one if none is complete yet).
  const selectedIndex = Math.max(
    0,
    selectedKey !== null && periods.some((p) => p.key === selectedKey)
      ? periods.findIndex((p) => p.key === selectedKey)
      : periods.length - (periods.length > 1 ? 2 : 1),
  );
  const selected = periods[selectedIndex];
  const previous = periods[selectedIndex - 1];
  const m = (amount: number) => formatMoney(language, { amount, currency: airline.currency }, false);
  /** The headline figures and charts, e.g. "€144.5m": exact amounts didn't fit on a phone. */
  const short = (amount: number) => formatMoney(language, { amount, currency: airline.currency });
  const mShort = (amount: number) => formatMoney(language, { amount, currency: airline.currency });

  return (
    <div className="screen">
      <h1 className="screen__title">{t('finance.title')}</h1>

      <Tabs route="finance" value={tab} options={TABS.map((v) => ({ value: v, label: t(`tabs.finance.${v}`) }))} />
      <CashTrouble game={game} airline={airline} />

      {tab === 'cash' && (
        <>
      <div className="grid">
        <Panel title={t('finance.cash')} code={airline.currency}>
          <span className={`bignum mono ${airline.cash.amount < 0 ? 'text--warning' : 'text--normal'}`}>
            {formatMoney(language, airline.cash, false)}
          </span>
          <CashRunway cash={airline.cash.amount} history={fin.history} />
          <Note>{t('finance.cashNote')}</Note>
        </Panel>
        <CashMovements game={game} airline={airline} />
      </div>
      <BalanceAndRating game={game} airline={airline} />
        </>
      )}

      {tab === 'result' && (
        <>
      <Segmented
        label={t('finance.period')}
        value={granularity}
        options={(['week', 'month', 'quarter', 'year'] as const).map((value) => ({ value, label: t(`finance.granularity.${value}`) }))}
        onChange={(g) => {
          setGranularity(g);
          setSelectedKey(null);
        }}
      />

      <Panel title={t('finance.history')}>
        <ResultChart
          periods={periods.map((p) => ({ key: p.key, label: p.label, short: p.short, partial: p.partial, value: resultOf(p.data) }))}
          selectedKey={selected?.key ?? null}
          onSelect={setSelectedKey}
          format={mShort}
          ariaLabel={t('finance.history')}
          soFar={t('finance.soFar')}
        />
        <Note>
          {t('finance.chartHint')} <a href={hrefFor('report')}>{t('report.title')} →</a>
        </Note>
      </Panel>

      {selected && periodDetail({ period: selected, previous, currency: airline.currency, iata: airline.iata, m })}

      <CostTrends periods={periods} currency={airline.currency} />
        </>
      )}

      {tab === 'loans' && <Loans game={game} airline={airline} />}
      {tab === 'hedging' && <HedgingPanel game={game} airline={airline} />}
      {tab === 'climate' && (
        <>
          <ClimatePanel game={game} airline={airline} />
          <TaxPanel game={game} airline={airline} />
        </>
      )}
    </div>
  );

  function periodDetail({
    period,
    previous,
    currency,
    iata,
    m,
  }: {
    period: Period;
    previous: Period | undefined;
    currency: string;
    iata: string;
    m: (n: number) => string;
  }) {
    const lines = period.data.lines;
    const result = resultOf(period.data);
    const routes = Object.values(period.data.routes);
    const pax = routes.reduce((s, r) => s + r.pax, 0);
    const seats = routes.reduce((s, r) => s + r.seats, 0);
    const change = previous ? result - resultOf(previous.data) : null;

    const kpis: { label: string; value: string; className?: string }[] = [
      { label: t('finance.line.revenue'), value: short(lines.revenue) },
      { label: t('finance.result'), value: short(result), className: result >= 0 ? 'text--normal' : 'text--warning' },
      {
        label: t('finance.margin'),
        value: lines.revenue > 0 ? `${formatNumber(language, (result / lines.revenue) * 100, 1)} %` : '—',
      },
      { label: t('network.passengers'), value: formatNumber(language, Math.round(pax)) },
      { label: t('network.lfShort'), value: seats > 0 ? `${formatNumber(language, (pax / seats) * 100)} %` : '—', className: seats > 0 ? lfClass(pax / seats) : '' },
    ];

    return (
      <>
        <Panel title={period.label} code={period.partial ? t('finance.soFar') : currency}>
          <div className="kpis">
            {kpis.map((k) => (
              <div key={k.label} className="kpi">
                <span className="kpi__label">{k.label}</span>
                <span className={`kpi__value mono ${k.className ?? ''}`}>{k.value}</span>
              </div>
            ))}
          </div>
          {change !== null && previous && (
            <Note>
              {t('finance.vsPrevious', { change: `${change >= 0 ? '+' : '−'}${m(Math.abs(change))}`, period: previous.label })}
            </Note>
          )}
        </Panel>

        <Panel title={t('charts.whereMoney')} className="panel--wide">
          <Note>{t('charts.whereMoneyIntro')}</Note>
          <Waterfall
            label={t('charts.whereMoney')}
            totalLabel={t('finance.result')}
            format={short}
            steps={[
              { key: 'revenue', label: t('finance.line.revenue'), value: lines.revenue },
              ...GROUP_ORDER.map((g) => ({ key: g, label: t(`charts.group.${g}`), value: -groupCost(lines, g) })).filter((x) => Math.round(x.value) !== 0),
            ]}
          />
        </Panel>

        <div className="grid">
          <Panel guide="pnl" title={t('finance.pnl')} code={period.partial ? t('finance.soFar') : ''}>
            <dl className="facts pnl">
              <dt>{t('finance.line.revenue')}</dt>
              <dd className="mono">{m(lines.revenue)}</dd>
              {lines.charter ? <FactLine label={t('finance.ofWhichCharter')} value={m(lines.charter)} /> : null}
              {lines.cargo ? <FactLine label={t('finance.ofWhichCargo')} value={m(lines.cargo)} /> : null}
              {lines.rentals ? <FactLine label={t('finance.ofWhichRentals')} value={m(lines.rentals)} /> : null}
              {lines.cards ? <FactLine label={t('finance.ofWhichCards')} value={m(lines.cards)} /> : null}
              {lines.holidays ? <FactLine label={t('finance.ofWhichHolidays')} value={m(lines.holidays)} /> : null}
              {/* Only the lines there are (2026-12-25: a dozen "− €0"). */}
              {COST_LINES.filter((k) => Math.round(lines[k] ?? 0) !== 0).map((k) => (
                <Fragment key={k}>
                  {/* Negative costs are income (manufacturers' compensation, interest earned). */}
                  <FactLine label={t(`finance.line.${k}`)} value={(lines[k] ?? 0) < 0 ? `+ ${m(-(lines[k] ?? 0))}` : `− ${m(lines[k] ?? 0)}`} />
                  {k === 'airport' && lines.incentives ? <FactLine label={t('finance.ofWhichIncentives')} value={`+ ${m(lines.incentives)}`} /> : null}
                </Fragment>
              ))}
              <dt className="pnl__total">{t('finance.result')}</dt>
              <dd className={`mono pnl__total ${result >= 0 ? 'text--normal' : 'text--warning'}`}>{m(result)}</dd>
              {lines.tax ? (
                <>
                  <FactLine label={t('finance.line.tax')} value={`− ${m(lines.tax)}`} />
                  <dt className="pnl__total">{t('finance.afterTax')}</dt>
                  <dd className={`mono pnl__total ${result - lines.tax >= 0 ? 'text--normal' : 'text--warning'}`}>{m(result - lines.tax)}</dd>
                </>
              ) : null}
            </dl>
            <Note>{t('finance.pnlNote')}</Note>
          </Panel>

          <Panel title={t('finance.routes')} code={t('finance.direct')}>
            {routes.length === 0 ? (
              <p className="muted">{t('finance.noRoutes')}</p>
            ) : (
              <RouteResults key={period.key} rows={Object.entries(period.data.routes)} game={game!} iata={iata} code={(id) => world?.airportById.get(id)?.iata ?? ''} m={m} />
            )}
            <Note>{t('finance.directNote')}</Note>
          </Panel>
        </div>
      </>
    );
  }
}

/** Every route's result in the period, best first; of a long list the best and the weakest until asked for all. */
function RouteResults({ rows, game, iata, code, m }: { rows: [string, RouteStats][]; game: GameState; iata: string; code: (id: string) => string; m: (n: number) => string }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const sorted = [...rows].sort(([, a], [, b]) => b.revenue - b.directCosts - (a.revenue - a.directCosts));
  const { head, tail, hidden, button } = useCut(sorted, 8, 8);
  const row = ([id, s]: [string, RouteStats]) => {
    const route = game.routes[id];
    const lf = s.pax / Math.max(1, s.seats);
    const r = s.revenue - s.directCosts;
    return (
      <tr key={id}>
        <td className="mono">{route ? <a href={hrefFor('route', { id })}>{`${iata} ${route.flightNumber} ${code(route.destinationId)}`}</a> : t('finance.closedRoute')}</td>
        <td className="num mono">{formatNumber(language, Math.round(s.pax))}</td>
        <td className={`num mono ${lfClass(lf)}`}>{formatNumber(language, lf * 100)} %</td>
        <td className={`num mono ${r >= 0 ? 'text--normal' : 'text--warning'}`}>{m(r)}</td>
      </tr>
    );
  };
  return (
    <>
      <table className="table">
        <thead>
          <tr>
            <th>{t('finance.route')}</th>
            <th className="num">{t('network.passengers')}</th>
            <th className="num">{t('network.lfShort')}</th>
            <th className="num">{t('finance.result')}</th>
          </tr>
        </thead>
        <tbody>
          {head.map(row)}
          {hidden > 0 && (
            <tr>
              <td colSpan={4} className="muted small table-gap">
                {t('tabs.between', { count: hidden })}
              </td>
            </tr>
          )}
          {tail.map(row)}
        </tbody>
      </table>
      {button}
    </>
  );
}

function FactLine({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt>{label}</dt>
      <dd className="mono muted">{value}</dd>
    </>
  );
}

/** Ledger kinds worth listing (daily salaries are left out: they are in the results). */
const MOVEMENTS = new Set<string>([
  'capital', 'group', 'purchase', 'orderPayment', 'sale', 'leaseDeposit', 'depositBack', 'leaseReturnFee', 'leaseRent', 'refit', 'repaint', 'hangar', 'lounge', 'pier', 'gateDeal', 'facility', 'trainingCentre', 'rentedOut', 'airportWork', 'base',
  'inspection', 'check', 'repair', 'loan', 'repayment', 'saleLeaseback', 'slotPurchase', 'shares', 'dividend', 'investment', 'charter', 'collateral', 'alliance', 'business', 'airportRebate', 'incentivePayback', 'staffBonus',
]);

/** The last payments in and out of the airline's cash (2026-12-08): aircraft bought, deposits, capital moved … */
function CashMovements({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  // Rent from aircraft sub-leased for the winter was booked as 'charter' until 2026-12-28.
  const list = game.ledger.filter((l) => l.airlineId === airline.id && MOVEMENTS.has(l.kind) && !(l.kind === 'charter' && l.amount.amount > 0)).slice(-12).reverse();
  const what = (ref?: string) => (ref ? (game.aircraft[ref]?.registration ?? game.airlines[ref]?.name ?? '') : '');
  return (
    <Panel title={t('finance.movementsTitle')}>
      {list.length ? (
        <table className="table">
          <tbody>
            {list.map((l, i) => (
              <tr key={`${l.at}|${i}`}>
                <td className="small">{formatGameDate(language, toDate(l.at), false)}</td>
                <td className="small">
                  {t(`finance.movement.${l.kind}`)} {what(l.ref) && <span className="muted mono">{what(l.ref)}</span>}
                </td>
                <td className={`num mono ${l.amount.amount < 0 ? 'text--warning' : 'text--normal'}`}>{formatMoney(language, l.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <Note>{t('finance.noMovements')}</Note>
      )}
      <Note>{t('finance.movementsNote')}</Note>
    </Panel>
  );
}

/** How many weeks of costs the cash would pay for, against the usual cushion of 13 weeks (3 months). */
function CashRunway({ cash, history }: { cash: number; history: PnlWeek[] }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const weeks = cashWeeks(cash, history);
  if (weeks === null) return null;
  const shown = Math.max(0, weeks);
  return (
    <div className="cash-runway">
      <span className="field__label">{t('charts.runway')}</span>
      <HaveNeed have={Math.min(shown, 52)} need={13} text={t('charts.runwayValue', { weeks: formatNumber(language, Math.min(shown, 999)) })} label={t('charts.runway')} />
    </div>
  );
}

/** Each cost group over the periods shown (the last 13), as small trend lines. */
function CostTrends({ periods, currency }: { periods: Period[]; currency: string }) {
  const { t } = useTranslation();
  const last = periods.filter((p) => !p.partial).slice(-13);
  if (last.length < 2) return null;
  return (
    <Panel title={t('charts.costTrends')} className="panel--wide">
      <Note>{t('charts.costTrendsIntro')}</Note>
      <div className="cost-trends">
        {GROUP_ORDER.map((g) => (
          <CostTile key={g} label={t(`charts.group.${g}`)} values={last.map((p) => groupCost(p.data.lines, g))} labels={last.map((p) => p.label)} revenue={last.map((p) => p.data.lines.revenue)} currency={currency} />
        ))}
      </div>
    </Panel>
  );
}

function CostTile({ label, values, labels, revenue, currency }: { label: string; values: number[]; labels: string[]; revenue: number[]; currency: string }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const [hover, setHover] = useState<number | null>(null);
  if (values.every((v) => Math.round(v) === 0)) return null;
  const i = hover ?? values.length - 1;
  const share = revenue[i]! > 0 ? values[i]! / revenue[i]! : null;
  return (
    <div className="dept-figure">
      <span className="field__label">{label}</span>
      <span className="dept-figure__value mono">{formatMoney(language, { amount: Math.round(values[i]!), currency })}</span>
      <span className="small muted">
        {share !== null ? t('charts.ofRevenue', { pct: formatNumber(language, share * 100, 1) }) : ''} · {labels[i]}
      </span>
      <Sparkline values={values} hover={hover} onHover={setHover} />
    </div>
  );
}
