import { useTranslation } from 'react-i18next';
import type { Airline, GameState } from '../../engine/state';
import type { EngineWorld } from '../../engine/world';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { toDate } from '../../engine/time';
import { useSettings } from '../../settings/settings';
import { cashWeeks } from '../charts/money';
import { Panel } from '../components/Panel';
import { hrefFor } from '../navigation';
import { actionItems, fleetSummary, moneySummary, networkSummary, operationSummary, type ActionItem } from './opsSummary';

const pct = (language: string, v: number | null) => (v === null ? '—' : `${formatNumber(language as never, v * 100, 0)} %`);

/** An action item in words. */
export function useActionText() {
  const { t } = useTranslation();
  const { language } = useSettings();
  return (it: ActionItem, currency: string) =>
    t(`overview.action.${it.key}`, {
      ...it.params,
      ...(it.params.group ? { group: t(`overview.group.${it.params.group}`) } : {}),
      ...(it.params.dept ? { deptName: t(`mgmt.dept.${it.params.dept}`) } : {}),
      ...(it.params.at !== undefined ? { date: formatGameDate(language, toDate(Number(it.params.at)), false) } : {}),
      ...(it.params.kind ? { kind: t(`weather.kind.${it.params.kind}`) } : {}),
      ...(it.params.loss ? { loss: formatMoney(language, { amount: Number(it.params.loss), currency }, false) } : {}),
    });
}

/** What waits for the player in one area (the whole list is TodoPanel on Ops), with a button to the screen where it's done. */
export function ActionPanel({
  game,
  world,
  airline,
  only,
  emptyText,
}: {
  game: GameState;
  world: EngineWorld | null;
  airline: Airline;
  /** Show only some of them (an area's overview shows the ones that belong to it). */
  only?: (item: ActionItem) => boolean;
  emptyText?: string;
}) {
  const { t } = useTranslation();
  const text = useActionText();
  const items = actionItems(game, world, airline).filter((it) => !only || only(it));
  return (
    <Panel title={t('overview.actionsTitle', { count: items.length })} code="TODO" className="panel--wide">
      {items.length === 0 ? (
        <p className="text--normal">{emptyText ?? t('overview.allClear')}</p>
      ) : (
        <ul className="action-list">
          {items.map((it, i) => (
            <li key={`${it.key}${i}`} className={`action-list__item action-list__item--${it.level}`}>
              <span className={`dot dot--${it.level === 'warning' ? 'warning' : it.level === 'caution' ? 'caution' : 'info'}`} aria-hidden="true" />
              <span className="action-list__text">{text(it, airline.currency)}</span>
              <a className="button button--small" href={hrefFor(it.route, it.query)}>
                {t('overview.open')}
              </a>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** The six numbers at the top of the start screen, each with what it means and a link to where it comes from. */
export function KeyNumbers({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const m = moneySummary(game, airline);
  const o = operationSummary(game, airline);
  const f = fleetSummary(game, airline);
  const money = (v: number | null) => (v === null ? '—' : formatMoney(language, { amount: Math.round(v), currency: airline.currency }));
  const weeks = cashWeeks(airline.cash.amount, game.finance[airline.id]?.history ?? []);
  const change = (now: number | null, before: number | null, show: (v: number) => string) =>
    now === null || before === null ? '' : show(Math.abs(now - before)) === show(0) ? t('home.same') : `${now >= before ? '▲' : '▼'} ${show(Math.abs(now - before))}`;
  const points = (v: number) => t('home.points', { value: formatNumber(language, v * 100, 0) });
  const board = airline.board?.confidence;
  const cells: { label: string; value: string; note: string; cls?: string; href: string }[] = [
    { label: t('overview.cash'), value: money(m.cash.amount), note: weeks === null ? '' : weeks > 104 ? t('home.cashYears') : t('home.cashWeeks', { count: Math.max(0, Math.round(weeks)) }), cls: m.cash.amount < 0 ? 'text--warning' : '', href: hrefFor('finance', { tab: 'cash' }) },
    { label: t('overview.weekResult'), value: money(m.result), note: change(m.result, m.previous, money), cls: m.result === null ? '' : m.result >= 0 ? 'text--normal' : 'text--warning', href: hrefFor(m.result === null ? 'finance' : 'week') },
    { label: t('overview.load'), value: pct(language, m.load), note: change(m.load, m.previousLoad, points), href: hrefFor('network') },
    { label: t(o.week ? 'overview.onTimeWeek' : 'overview.onTime'), value: pct(language, o.onTime), note: o.cancelled ? t('home.cancelled', { count: o.cancelled }) : '', href: hrefFor('ops', { tab: 'today' }) },
    { label: t('home.aircraft'), value: formatNumber(language, f.active), note: f.idle ? t('overview.idleCount', { count: f.idle }) : f.waiting ? t('overview.waitingCrews', { count: f.waiting }) : f.arriving ? t('home.arriving', { count: f.arriving }) : '', href: hrefFor('fleet') },
    { label: t('home.board'), value: board === undefined ? '—' : formatNumber(language, board), note: board === undefined ? '' : t('home.of100'), cls: board === undefined || board >= 50 ? '' : board < 40 ? 'text--warning' : 'text--caution', href: hrefFor('board') },
  ];
  return (
    <div className="key-numbers panel--wide">
      {cells.map((c) => (
        <a key={c.label} className="key-numbers__cell" href={c.href}>
          <span className="key-numbers__label">{c.label}</span>
          <span className={`key-numbers__value mono ${c.cls ?? ''}`}>{c.value}</span>
          <span className="key-numbers__note">{c.note || ' '}</span>
        </a>
      ))}
    </div>
  );
}

/** The four tiles: money, today's operation, network, fleet and people. */
export function OverviewTiles({ game, world, airline }: { game: GameState; world: EngineWorld | null; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const m = moneySummary(game, airline);
  const o = operationSummary(game, airline);
  const n = networkSummary(game, world, airline);
  const f = fleetSummary(game, airline);
  const money = (v: number | null, signed = false) =>
    v === null ? '—' : `${signed && v > 0 ? '+' : ''}${formatMoney(language, { amount: Math.round(v), currency: airline.currency }, false)}`;
  const num = (v: number) => formatNumber(language, v);
  const tone = (v: number | null) => (v === null ? '' : v >= 0 ? 'text--normal' : 'text--warning');
  return (
    <>
      <Panel title={t('overview.moneyTitle')} code="$">
        <dl className="facts facts--compact">
          <dt>{t('overview.cash')}</dt>
          <dd className={`mono ${m.cash.amount < 0 ? 'text--warning' : ''}`}>{money(m.cash.amount)}</dd>
          <dt>{t('overview.weekResult')}</dt>
          <dd className={`mono ${tone(m.result)}`}>
            {money(m.result, true)}
            {m.margin !== null && <span className="muted small"> · {pct(language, m.margin)}</span>}
          </dd>
          <dt>{t('overview.weekBefore')}</dt>
          <dd className={`mono ${tone(m.previous)}`}>{money(m.previous, true)}</dd>
          {airline.equity && (
            <>
              <dt>{t('overview.sharePrice')}</dt>
              <dd className="mono">{formatNumber(language, airline.equity.price, 2)} {airline.currency}</dd>
            </>
          )}
          {airline.board && (
            <>
              <dt>{t('overview.board')}</dt>
              <dd className={`mono ${airline.board.confidence < 40 ? 'text--warning' : airline.board.confidence < 50 ? 'text--caution' : ''}`}>{Math.round(airline.board.confidence)} / 100</dd>
            </>
          )}
        </dl>
        <a className="button button--small" href={hrefFor('finance')}>
          {t('overview.toFinance')}
        </a>
      </Panel>

      <Panel title={t(o.week ? 'overview.opsTitleWeek' : 'overview.opsTitle')} code="OPS">
        <dl className="facts facts--compact">
          <dt>{t(o.week ? 'overview.flightsWeek' : 'overview.flightsToday')}</dt>
          <dd className="mono">{num(o.flights)}</dd>
          <dt>{t('overview.delayed')}</dt>
          <dd className={`mono ${o.delayed ? 'text--caution' : ''}`}>{num(o.delayed)}</dd>
          <dt>{t('overview.cancelled')}</dt>
          <dd className={`mono ${o.cancelled ? 'text--warning' : ''}`}>{num(o.cancelled)}</dd>
          <dt>{t(o.week ? 'overview.onTimeWeek' : 'overview.onTimeYesterday')}</dt>
          <dd className="mono">{pct(language, o.onTime)}</dd>
          <dt>{t('overview.grounded')}</dt>
          <dd className={`mono ${o.grounded ? 'text--caution' : ''}`}>{num(o.grounded)}</dd>
        </dl>
        <p className="small muted">{t(o.week ? 'overview.opsNoteWeek' : 'overview.opsNote')}</p>
      </Panel>

      <Panel title={t('overview.networkTitle')} code="NET">
        <dl className="facts facts--compact">
          <dt>{t('overview.routes')}</dt>
          <dd className="mono">{num(n.routes)}</dd>
          {n.best && (
            <>
              <dt>{t('overview.best')}</dt>
              <dd className="mono">
                {n.best.name} <span className={tone(n.best.value)}>{money(n.best.value, true)}</span>
              </dd>
              <dt>{t('overview.worst')}</dt>
              <dd className="mono">
                {n.worst!.name} <span className={tone(n.worst!.value)}>{money(n.worst!.value, true)}</span>
              </dd>
              <dt>{t('overview.fullest')}</dt>
              <dd className="mono">
                {n.fullest!.name} {pct(language, n.fullest!.value)}
              </dd>
              <dt>{t('overview.emptiest')}</dt>
              <dd className="mono">
                {n.emptiest!.name} {pct(language, n.emptiest!.value)}
              </dd>
            </>
          )}
        </dl>
        <p className="small muted">{t('overview.networkNote')}</p>
        <a className="button button--small" href={hrefFor('network')}>
          {t('overview.toNetwork')}
        </a>
      </Panel>

      <Panel title={t('overview.fleetTitle')} code="FLT">
        <dl className="facts facts--compact">
          <dt>{t('overview.aircraft')}</dt>
          <dd className="mono">
            {num(f.active)}
            {f.idle > 0 && <span className="text--caution small"> · {t('overview.idleCount', { count: f.idle })}</span>}
            {f.waiting > 0 && <span className="muted small"> · {t('overview.waitingCrews', { count: f.waiting })}</span>}
          </dd>
          <dt>{t('overview.arriving')}</dt>
          <dd className="mono">
            {num(f.arriving)}
            {f.ordered > 0 && <span className="muted small"> · {t('overview.laterCount', { count: f.ordered })}</span>}
          </dd>
          <dt>{t('overview.crews')}</dt>
          <dd className="mono">
            {t('overview.crewCount', { pilots: num(f.pilots), cabin: num(f.cabin) })}
          </dd>
          <dt>{t('overview.training')}</dt>
          <dd className="mono">{num(f.training)}</dd>
        </dl>
        <div className="toolbar-row">
          <a className="button button--small" href={hrefFor('fleet')}>
            {t('overview.toFleet')}
          </a>
          <a className="button button--small" href={hrefFor('crews')}>
            {t('overview.toCrews')}
          </a>
        </div>
      </Panel>
    </>
  );
}
