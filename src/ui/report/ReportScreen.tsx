// Quarterly and annual reports (2026-12-23): the figures against the same quarter last year, what changed the result,
// and what every head of department says about their own figures.
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { convert, money } from '../../engine/money';
import { figuresOf, finishedQuarters, parsePeriod, periodKey, reportView, type ReportPeriod, type ReportView } from '../../engine/quarterReport';
import { groupIds, groupMonths } from '../../engine/group';
import { pnlCosts, type Airline, type GameState, type Proposal, type QuarterNote } from '../../engine/state';
import { toDate } from '../../engine/time';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { DivergingBars, Waterfall } from '../charts/Bars';
import { GROUP_ORDER, groupCost } from '../charts/money';
import { Panel } from '../components/Panel';
import { ResultChart } from '../components/ResultChart';
import { usePlayer } from '../game/usePlayer';
import { OutlookPanel, RivalsPanel } from './Outlook';
import { useEngineWorld } from '../game/useEngineWorld';
import { RichText } from '../help/Term';
import { useProposalText } from '../management/ProposalCard';
import { hrefFor, useRouteParam } from '../navigation';
import { Causes } from '../week/WeekReview';
import { markWeekSeen, reportSeenKey } from '../week/weekSeen';

export function usePeriodName() {
  const { t } = useTranslation();
  return (p: ReportPeriod) => (p.quarter ? t('report.quarter', { quarter: p.quarter, year: p.year }) : t('report.year', { year: p.year }));
}

export function ReportScreen() {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { game, airline } = usePlayer();
  const name = usePeriodName();
  const asked = parsePeriod(useRouteParam('p'));
  const months = game && airline ? groupMonths(game, airline) : [];
  const quarters = game ? finishedQuarters(game, months) : [];
  const inWork = airline?.reports?.filter((r) => !r.ready) ?? [];
  const preparing = (p: ReportPeriod) => inWork.find((r) => r.year === p.year && (r.quarter === p.quarter || (!p.quarter && r.quarter === 4)));
  const ready = quarters.filter((q) => !preparing(q));
  const period = asked ?? ready.at(-1) ?? quarters.at(-1) ?? null;
  const newest = airline?.reports?.filter((r) => r.ready).at(-1);
  const key = game && airline ? reportSeenKey(game.seed, airline.id) : null;
  const isNewest = !!newest && period?.year === newest.year && (period.quarter === newest.quarter || (period.quarter === 0 && newest.quarter === 4));
  useEffect(() => {
    if (key && newest && isNewest) markWeekSeen(key, newest.closedAt);
  }, [key, newest?.closedAt, isNewest]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!game || !airline) return <p className="muted">{t('week.noGame')}</p>;
  if (!period) {
    return (
      <div className="screen">
        <h1 className="screen__title">{t('report.title')}</h1>
        <Panel title={t('report.title')} code="Q">
          <p className="muted">{t('report.none')}</p>
        </Panel>
      </div>
    );
  }
  const date = (v: number) => formatGameDate(language, toDate(v), false);
  const work = preparing(period);
  const view = work ? null : reportView(game, airline, period);
  const years = [...new Set(quarters.filter((q) => q.quarter === 4).map((q) => q.year))].filter((y) => !preparing({ year: y, quarter: 0 }));
  const at = ready.findIndex((q) => periodKey(q) === periodKey(period));
  const link = (p: ReportPeriod) => hrefFor('report', { p: periodKey(p) });
  const all = ready.map((q) => ({ q, f: figuresOf(months, q)! }));
  return (
    <div className="screen report">
      <div className="screen__head">
        <h1 className="screen__title">{t('report.title')}</h1>
        <a className="button button--small" href={hrefFor('finance')}>
          ← {t('nav.finance')}
        </a>
      </div>
      <Panel title={t('report.pick')} code="Q" className="panel--wide">
        {inWork.map((r) => (
          <p key={periodKey(r)} className="small">
            {t(r.quarter === 4 ? 'report.preparingYear' : 'report.preparing', { period: name(r), date: date(r.readyAt) })}
          </p>
        ))}
        {all.length > 0 && (
          <ResultChart
            periods={all.map(({ q, f }) => ({ key: periodKey(q), label: name(q), short: q.quarter === 1 ? `’${String(q.year).slice(2)}` : `Q${q.quarter}`, partial: !f.complete, value: f.data.lines.revenue - pnlCosts(f.data.lines) }))}
            selectedKey={periodKey(period)}
            onSelect={(k) => {
              window.location.hash = hrefFor('report', { p: k });
            }}
            format={(v) => formatMoney(language, { amount: v, currency: airline.currency })}
            ariaLabel={t('report.pick')}
            soFar={t('report.partShort')}
          />
        )}
        <div className="row-actions">
          {at > 0 && (
            <a className="button button--small" href={link(ready[at - 1]!)}>
              ◀ {name(ready[at - 1]!)}
            </a>
          )}
          {at >= 0 && at < ready.length - 1 && (
            <a className="button button--small" href={link(ready[at + 1]!)}>
              {name(ready[at + 1]!)} ▶
            </a>
          )}
          {years.slice(-6).map((y) => (
            <a key={y} className={`button button--small${period.quarter === 0 && period.year === y ? ' button--primary' : ''}`} href={link({ year: y, quarter: 0 })}>
              {t('report.year', { year: y })}
            </a>
          ))}
        </div>
      </Panel>
      <OutlookPanel game={game} airline={airline} />
      {view ? <ReportBody game={game} airline={airline} v={view} /> : !work && <p className="muted">{t('report.missing', { period: name(period) })}</p>}
    </div>
  );
}

function ReportBody({ game, airline, v }: { game: GameState; airline: Airline; v: ReportView }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const name = usePeriodName();
  const world = useEngineWorld();
  const proposalText = useProposalText();
  const fmt = (amount: number) => formatMoney(language, { amount: Math.round(amount), currency: airline.currency });
  const signed = (amount: number) => (amount >= 0 ? '+' : '−') + '\u2060' + fmt(Math.abs(amount));
  const usd = (n: number) => formatMoney(language, convert(money(n, 'USD'), airline.currency, game.fx), false);
  const usdSigned = (n: number) => (n >= 0 ? '+' : '−') + '\u2060' + usd(Math.abs(n));
  const code = (id: string) => world?.airportById.get(id)?.iata ?? id;
  const routeName = (id: string) => {
    const r = game.routes[id];
    return r ? `${code(r.originId)}–${code(r.destinationId)}` : id;
  };
  const k = v.kpis;
  const delta = v.baseKpis ? k.result - v.baseKpis.result : null;
  const base = v.basePeriod ? name(v.basePeriod) : '';
  const head = delta === null || !v.baseKpis ? 'headFirst' : Math.abs(delta) < Math.abs(k.revenue) * 0.005 ? 'headSame' : delta > 0 ? 'headBetter' : 'headWorse';
  const lines = v.figures.data.lines;
  const group = groupIds(game, airline.id).length > 1 && !airline.parentId;
  return (
    <>
      <Panel title={v.period.quarter ? t('report.quarterly') : t('report.annual')} code={name(v.period)} className="panel--wide">
        <p className="week__dateline mono small muted">
          {airline.name} · {v.report?.by ? t('report.by', { name: v.report.by }) : v.report ? t('report.byOutside') : t('report.fromAccounts')}
          {group && ` · ${t('report.group')}`}
        </p>
        <h2 className={`week__headline ${k.result >= 0 ? 'text--normal' : 'text--warning'}`}>{t(`report.${head}`, { result: signed(k.result), change: signed(delta ?? 0), base })}</h2>
        {!v.figures.complete && <p className="small text--caution">{t('report.part', { count: v.figures.months })}</p>}
        {v.baseKind === 'before' && <p className="small muted">{t('report.versusBefore')}</p>}
        {v.period.quarter > 0 && v.report?.price && (
          <p className={v.report.price.move >= 0 ? 'text--normal' : 'text--caution'}>
            {t('report.priceMove', { move: `${v.report.price.move >= 0 ? '+' : '−'}${formatNumber(language, Math.abs(v.report.price.move) * 100, 1)} %` })}
          </p>
        )}
        <KeyTable v={v} currency={airline.currency} />
      </Panel>

      <Panel title={t('report.notesTitle')} code="MGMT" className="panel--wide">
        {v.notes.length === 0 ? (
          <p className="muted">
            {t(v.report ? 'report.notesNone' : 'report.notesOld')} {v.report && <a href={hrefFor('management')}>{t('nav.management')}</a>}
          </p>
        ) : (
          <>
            <ul className="report__notes">
              {v.notes.map((n) => (
                <li key={n.dept} className={`report__note report__note--${n.tone}`}>
                  <p className="report__who">
                    <a href={hrefFor('management', { dept: n.dept })}>{t(`mgmt.dept.${n.dept}`)}</a>{' '}
                    <span className="small muted">
                      {n.name} {'★'.repeat(n.skill)}
                    </span>{' '}
                    <span className={`chip chip--${n.tone === 'good' ? 'normal' : n.tone === 'bad' ? 'caution' : 'info'}`}>{t(`report.tone.${n.tone}`)}</span>
                  </p>
                  <NoteText n={n} currency={airline.currency} routeName={routeName} />
                </li>
              ))}
            </ul>
            <p className="small muted">{t('report.notesHint')}</p>
          </>
        )}
      </Panel>

      <div className="grid">
        <Panel title={t('week.whyTitle')} code="WHY">
          {v.causes.length === 0 ? <p className="muted">{t('report.whyNone')}</p> : <Causes causes={v.causes.slice(0, 7)} signed={signed} fmt={fmt} />}
        </Panel>
        <Panel title={t('charts.whereMoney')} code="FLOW">
          <Waterfall
            label={t('charts.whereMoney')}
            totalLabel={t('finance.result')}
            format={fmt}
            steps={[
              { key: 'revenue', label: t('finance.line.revenue'), value: lines.revenue },
              ...GROUP_ORDER.map((g) => ({ key: g, label: t(`charts.group.${g}`), value: -groupCost(lines, g) })).filter((x) => Math.round(x.value) !== 0),
            ]}
          />
        </Panel>
        <Panel title={t('report.routesTitle')} code="RTE">
          {v.best.length + v.worst.length === 0 ? (
            <p className="muted">{t('report.routesNone')}</p>
          ) : (
            <DivergingBars label={t('report.routesTitle')} rows={[...v.best, ...v.worst].map((r) => ({ key: r.routeId, label: routeName(r.routeId), href: hrefFor('route', { id: r.routeId }), value: r.result, text: signed(r.result) }))} />
          )}
          <p className="small muted">{t('report.routesNote')}</p>
        </Panel>
        {v.report && !airline.parentId && (
          <RivalsPanel airline={airline} rivals={v.rivals} you={{ revenue: k.revenue, margin: k.margin, growth: v.baseKind === 'lastYear' && v.baseKpis && v.baseKpis.revenue > 0 ? k.revenue / v.baseKpis.revenue - 1 : null }} />
        )}
        <Panel title={t('report.decisionsTitle')} code="DEC">
          {v.decisions.length === 0 ? (
            <p className="muted">{t('report.decisionsNone')}</p>
          ) : (
            <ul className="week__list">
              {v.decisions.map((d) => (
                <li key={d.id} className="week__decision">
                  <span className="chip">{t(d.by === 'player' ? 'week.byYou' : 'week.byManager')}</span> <span>{proposalText(d as unknown as Proposal, usd)}</span>
                  <div className={`small ${d.actualUsd === null ? 'muted' : d.actualUsd >= 0 ? 'text--normal' : 'text--warning'}`}>
                    {d.actualUsd !== null && d.forecastUsd !== null
                      ? t('week.turnedOut', { forecast: usdSigned(d.forecastUsd), actual: usdSigned(d.actualUsd) })
                      : t('report.expected', { forecast: usdSigned(d.forecastUsd ?? d.actualUsd ?? 0) })}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}

/** What a head says, in one to three sentences. */
export function NoteText({ n, currency, routeName }: { n: QuarterNote; currency: string; routeName: (id: string) => string }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const cash = (v: unknown, small = false) => formatMoney(language, { amount: Number(v), currency }, !small);
  const show = (p: Record<string, string | number>) => {
    const out: Record<string, string | number> = {};
    for (const [key, v] of Object.entries(p)) {
      // `count` chooses the plural, so it stays a number (the text was missing otherwise).
      out[key] = typeof v !== 'number' || key === 'count' ? v : ['result', 'revenue', 'amount'].includes(key) ? cash(v) : ['fare', 'fareBefore', 'per'].includes(key) ? cash(v, true) : formatNumber(language, v, 1);
    }
    if (p.kind) out.kind = t(`report.causeName.${p.kind}`);
    if (p.delay) out.delay = t(`board.cause.${p.delay}`);
    return out;
  };
  return (
    <p className="report__text">
      {t(`report.note.${n.dept}.${n.key}`, show(n.params))}
      {n.cause && ` ${t(`report.note.${n.dept}.cause.${n.cause.key}`, show(n.cause.params))}`}
      {n.next && ` ${t(`report.note.${n.dept}.next.${n.next.key}`, { ...show(n.next.params), route: n.next.routeId ? routeName(n.next.routeId) : '' })}`}
    </p>
  );
}

/** The key figures next to those of the period they are compared with. */
function KeyTable({ v, currency }: { v: ReportView; currency: string }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const name = usePeriodName();
  const cash = (n: number) => formatMoney(language, { amount: Math.round(n), currency });
  const num = (n: number) => formatNumber(language, Math.round(n));
  const pct = (n: number) => `${formatNumber(language, n * 100, 1)} %`;
  const cents = (n: number) => formatNumber(language, n * 100, 2);
  const [k, b, f, g] = [v.kpis, v.baseKpis, v.report?.facts, v.baseReport?.facts];
  type Row = { key: string; now: number | null | undefined; old: number | null | undefined; show: (n: number) => string; good: 'up' | 'down' | null; points?: boolean; money?: boolean };
  const rows: Row[] = [
    { key: 'revenue', now: k.revenue, old: b?.revenue, show: cash, good: 'up' },
    { key: 'result', now: k.result, old: b?.result, show: cash, good: 'up', money: true },
    { key: 'margin', now: k.margin, old: b?.margin, show: pct, good: 'up', points: true },
    { key: 'pax', now: k.pax, old: b?.pax, show: num, good: 'up' },
    { key: 'loadFactor', now: k.loadFactor, old: b?.loadFactor, show: pct, good: 'up', points: true },
    { key: 'onTime', now: k.onTime, old: b?.onTime, show: pct, good: 'up', points: true },
    { key: 'rask', now: k.rask, old: b?.rask, show: cents, good: 'up' },
    { key: 'cask', now: k.cask, old: b?.cask, show: cents, good: 'down' },
    { key: 'cash', now: f?.cash, old: g?.cash, show: cash, good: 'up', money: true },
    { key: 'debt', now: f?.debt, old: g?.debt, show: cash, good: 'down' },
    { key: 'aircraft', now: f?.aircraft, old: g?.aircraft, show: num, good: null },
    { key: 'staff', now: f?.staff, old: g?.staff, show: num, good: null },
  ];
  const diff = (r: Row): string => {
    const d = r.now! - r.old!;
    const sign = d >= 0 ? '+' : '−';
    if (r.points) return `${sign}${formatNumber(language, Math.abs(d) * 100, 1)} ${t('report.points')}`;
    if (r.money || !r.old) return `${sign}${r.show(Math.abs(d))}`;
    return `${sign}${formatNumber(language, Math.abs(d / r.old) * 100, 1)} %`;
  };
  return (
    <div className="table-scroll">
      <table className="table">
        <thead>
          <tr>
            <th>{t('report.figure')}</th>
            <th className="num">{name(v.period)}</th>
            {v.basePeriod && <th className="num">{name(v.basePeriod)}</th>}
            {v.basePeriod && <th className="num">{t('report.change')}</th>}
          </tr>
        </thead>
        <tbody>
          {rows
            .filter((r) => r.now !== null && r.now !== undefined)
            .map((r) => {
              const both = r.old !== null && r.old !== undefined;
              const d = both ? r.now! - r.old! : 0;
              return (
                <tr key={r.key}>
                  <td>
                    <RichText text={t(`report.row.${r.key}`)} />
                  </td>
                  <td className="num mono">{r.show(r.now!)}</td>
                  {v.basePeriod && <td className="num mono muted">{both ? r.show(r.old!) : '–'}</td>}
                  {v.basePeriod && <td className={`num mono ${!both || !r.good || d === 0 ? '' : d > 0 === (r.good === 'up') ? 'text--normal' : 'text--warning'}`}>{both ? diff(r) : '–'}</td>}
                </tr>
              );
            })}
        </tbody>
      </table>
    </div>
  );
}
