// Week in review (2026-12-13): a newspaper-style page about the last game week — the result and why it changed, what
// to look at, decisions taken or turning out, rivals' moves and world events. Opens after each week (Settings).
import { Waterfall } from '../charts/Bars';
import { GROUP_ORDER, groupCost } from '../charts/money';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { convert, money } from '../../engine/money';
import type { Airline, Decision, GameState } from '../../engine/state';
import { toDate } from '../../engine/time';
import { weekReview, type ReviewCause, type ReviewRoute } from '../../engine/weekReview';
import type { EngineWorld } from '../../engine/world';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { TravellerMixBar } from '../components/TravellerMixBar';
import { mixShares } from '../../engine/travellerMix';
import { RichText } from '../help/Term';
import { MessageLog } from '../game/MessageLog';
import { actionItems } from '../game/opsSummary';
import { useEngineWorld, useGameWorld } from '../game/useEngineWorld';
import { usePlayer } from '../game/usePlayer';
import { hrefFor, useRouteParam, type Route } from '../navigation';
import { useProposalText } from '../screens/ManagementScreen';
import { markWeekSeen, useWeekSeen, weekKey } from './weekSeen';

const routeCode = (world: EngineWorld | null, game: GameState, routeId: string) => {
  const r = game.routes[routeId];
  if (!r) return routeId;
  const code = (id: string) => world?.airportById.get(id)?.iata ?? id;
  return `${code(r.originId)}–${code(r.destinationId)}`;
};

const ROUTE_LINK: Record<ReviewRoute['signal'], Route> = { losing: 'network', empty: 'network', full: 'fares', late: 'flights', businessLost: 'network' };

export function WeekReviewScreen() {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { game, airline } = usePlayer();
  const world = useEngineWorld();
  const mapWorld = useGameWorld();
  const param = useRouteParam('i');
  const review = game && airline ? weekReview(game, airline.id, param === null ? undefined : Number(param)) : null;
  const key = game && airline ? weekKey(game.seed, airline.id) : null;
  const latest = review !== null && review.index === review.weeks - 1;
  useEffect(() => {
    if (key && review && latest) markWeekSeen(key, review.start);
  }, [key, review?.start, latest]); // eslint-disable-line react-hooks/exhaustive-deps
  const proposalText = useProposalText();
  if (!game || !airline) return <p className="muted">{t('week.noGame')}</p>;
  if (!review) return <Panel title={t('week.title')} code="WEEK"><p className="muted">{t('week.none')}</p></Panel>;

  const fmt = (amount: number) => formatMoney(language, { amount: Math.round(amount), currency: airline.currency });
  const signed = (amount: number) => (amount >= 0 ? '+' : '−') + '\u2060' + fmt(Math.abs(amount));
  const usd = (v: number) => formatMoney(language, convert(money(v, 'USD'), airline.currency, game.fx), false);
  const usdSigned = (v: number) => (v >= 0 ? '+' : '−') + '\u2060' + usd(Math.abs(v));
  const date = (v: number) => formatGameDate(language, toDate(v), false);
  const change = review.previous ? review.result - review.previous.result : null;
  const headline = change === null ? t('week.headFirst', { result: signed(review.result) }) : t(Math.abs(change) < Math.max(1000, Math.abs(review.revenue) * 0.01) ? 'week.headSame' : change > 0 ? 'week.headBetter' : 'week.headWorse', { result: signed(review.result), change: signed(change ?? 0) });

  return (
    <div className="screen week">
      <Panel title={t('week.title')} code="WEEK" className="panel--wide">
        <p className="week__dateline mono small muted">{t('week.dateline', { from: date(review.start), to: date(review.start + 6 * 1440), airline: airline.name })}</p>
        <h2 className={`week__headline ${review.result >= 0 ? 'text--normal' : 'text--warning'}`}>{headline}</h2>
        <p className="week__facts">
          {t('week.facts', {
            revenue: fmt(review.revenue),
            pax: formatNumber(language, Math.round(review.pax)),
            lf: review.loadFactor === null ? '–' : `${Math.round(review.loadFactor * 100)} %`,
            onTime: review.onTime === null ? '–' : `${Math.round(review.onTime * 100)} %`,
          })}
        </p>
        {review.mix && (
          <div className="week__mix">
            <span className="field__label">
              <RichText text={`[[travellerMix|${t('mix.weekTitle')}]]`} />
            </span>
            <TravellerMixBar mix={review.mix} money={fmt} hint={false} />
            {(() => {
              const now = mixShares(review.mix);
              const before = mixShares(review.prevMix);
              if (!now || !before) return null;
              const pc = (v: number) => formatNumber(language, Math.round(v * 100));
              return <p className="small muted">{t('mix.weekChange', { business: pc(now.business), prevBusiness: pc(before.business), leisure: pc(now.leisure), transfer: pc(now.transfer) })}</p>;
            })()}
          </div>
        )}
        <div className="row-actions">
          <a className={`button button--small${review.index === 0 ? ' button--disabled' : ''}`} href={review.index === 0 ? undefined : hrefFor('week', { i: String(review.index - 1) })} aria-disabled={review.index === 0}>
            ◀ {t('week.earlier')}
          </a>
          {!latest && (
            <a className="button button--small" href={hrefFor('week', { i: String(review.index + 1) })}>
              {t('week.later')} ▶
            </a>
          )}
          <a className="button button--small button--primary" href={hrefFor('ops')}>
            {t('week.back')}
          </a>
        </div>
      </Panel>

      {(() => {
        const week = game.finance[airline.id]?.history[review.index];
        if (!week) return null;
        return (
          <Panel title={t('charts.whereMoneyWeek')} code="FLOW">
            <Waterfall
              label={t('charts.whereMoneyWeek')}
              totalLabel={t('finance.result')}
              format={fmt}
              steps={[
                { key: 'revenue', label: t('finance.line.revenue'), value: week.lines.revenue },
                ...GROUP_ORDER.map((g) => ({ key: g, label: t(`charts.group.${g}`), value: -groupCost(week.lines, g) })).filter((x) => Math.round(x.value) !== 0),
              ]}
            />
          </Panel>
        );
      })()}

      <Panel title={t('week.whyTitle')} code="WHY">
        {review.causes.length === 0 ? <p className="muted">{t('week.whyNone')}</p> : <Causes causes={review.causes.slice(0, 6)} signed={signed} fmt={fmt} />}
      </Panel>

      <Panel title={t('week.lookTitle')} code="LOOK">
        <LookAt game={game} world={world} airline={airline} routes={review.routes} latest={latest} fmt={signed} />
      </Panel>

      <Panel title={t('week.decisionsTitle')} code="DEC">
        {review.decided.length === 0 && review.revealed.length === 0 ? (
          <p className="muted">{t('week.decisionsNone')}</p>
        ) : (
          <ul className="week__list">
            {review.revealed.map((d) => (
              <DecisionLine key={`r${d.id}`} d={d} text={proposalText(d, usd)}>
                <span className={(d.actualUsd ?? 0) >= 0 ? 'text--normal' : 'text--warning'}>
                  {t('week.turnedOut', { forecast: usdSigned(d.forecastUsd ?? 0), actual: usdSigned(d.actualUsd ?? 0) })}
                </span>
              </DecisionLine>
            ))}
            {review.decided.map((d) => (
              <DecisionLine key={`d${d.id}`} d={d} text={proposalText(d, usd)}>
                <span className="muted">{d.forecastUsd === null ? t('week.decidedNoForecast') : t('week.decided', { forecast: usdSigned(d.forecastUsd), at: date(d.revealAt) })}</span>
              </DecisionLine>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title={t('week.rivalsTitle')} code="NEWS" className="panel--wide">
        {review.rivals.length === 0 && review.world.length === 0 ? (
          <p className="muted">{t('week.rivalsNone')}</p>
        ) : (
          <MessageLog messages={[...review.rivals, ...review.world].sort((a, b) => a.at - b.at)} world={mapWorld} limit={12} />
        )}
      </Panel>
    </div>
  );
}

function Causes({ causes, signed, fmt }: { causes: ReviewCause[]; signed: (n: number) => string; fmt: (n: number) => string }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const max = Math.max(...causes.map((c) => Math.abs(c.amount)), 1);
  return (
    <ul className="week__list">
      {causes.map((c) => {
        const p = c.params;
        const values: Record<string, string | number> = { ...p };
        if (p.change !== undefined) values.change = (p.change >= 0 ? '+' : '−') + formatNumber(language, Math.abs(p.change), c.kind === 'fuelPrice' ? 1 : 0);
        if (p.pax !== undefined) values.pax = formatNumber(language, p.pax);
        if (c.kind === 'fuelPrice' && p.price !== undefined) values.price = formatNumber(language, p.price, 2);
        if (p.fare !== undefined) values.fare = fmt(p.fare);
        if (p.before !== undefined) values.before = fmt(p.before);
        if (p.flights !== undefined) values.flights = formatNumber(language, p.flights);
        const key = `week.cause.${c.kind}.${c.amount >= 0 ? 'up' : 'down'}`;
        return (
          <li key={c.kind} className="week__cause">
            <span className="week__cause-text">{t(key, values)}</span>
            <span className={`mono ${c.amount >= 0 ? 'text--normal' : 'text--warning'}`}>{signed(c.amount)}</span>
            <span className="week__bar" aria-hidden="true">
              <span className={c.amount >= 0 ? 'week__bar--up' : 'week__bar--down'} style={{ width: `${Math.max(3, (Math.abs(c.amount) / max) * 100)}%` }} />
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function LookAt({ game, world, airline, routes, latest, fmt }: { game: GameState; world: EngineWorld | null; airline: Airline; routes: ReviewRoute[]; latest: boolean; fmt: (n: number) => string }) {
  const { t } = useTranslation();
  // The things that need you now (only for the last week) first, then the week's routes; three at most.
  const now = latest ? actionItems(game, world, airline).filter((it) => it.level !== 'info' && it.key !== 'routesLosing') : [];
  const lines = [
    ...now.map((it) => ({ key: `a${it.key}`, text: t(`overview.action.${it.key}`, { ...it.params, ...(it.params.group ? { group: t(`overview.group.${it.params.group}`) } : {}), ...(it.params.kind ? { kind: t(`weather.kind.${it.params.kind}`) } : {}) }), href: hrefFor(it.route, it.query), level: it.level })),
    ...routes.map((r) => ({
      key: `r${r.routeId}${r.signal}`,
      text: t(`week.route.${r.signal}`, { ...r.params, route: routeCode(world, game, r.routeId), lf: r.params.lf ?? 0, onTime: r.params.onTime ?? 0, result: fmt(r.params.result ?? 0) }),
      href: r.signal === 'late' ? hrefFor('flights', { route: r.routeId }) : hrefFor(ROUTE_LINK[r.signal]),
      level: r.signal === 'losing' ? 'caution' : 'info',
    })),
  ].slice(0, 3);
  if (!lines.length) return <p className="text--normal">{t('week.lookNone')}</p>;
  return (
    <ul className="action-list">
      {lines.map((l) => (
        <li key={l.key} className={`action-list__item action-list__item--${l.level}`}>
          <span className={`dot dot--${l.level === 'warning' ? 'warning' : l.level === 'caution' ? 'caution' : 'info'}`} aria-hidden="true" />
          <span className="action-list__text">{l.text}</span>
          <a className="button button--small" href={l.href}>
            {t('overview.open')}
          </a>
        </li>
      ))}
    </ul>
  );
}

function DecisionLine({ d, text, children }: { d: Decision; text: string; children: React.ReactNode }) {
  const { t } = useTranslation();
  return (
    <li className="week__decision">
      <span className="chip">{t(d.by === 'player' ? 'week.byYou' : 'week.byManager')}</span> <span>{text}</span>
      <div className="small">{children}</div>
    </li>
  );
}

/** Shown on every screen while a finished week's review hasn't been opened (real-time and real-clock games). */
export function WeekReviewBanner({ route }: { route: Route }) {
  const { t } = useTranslation();
  const settings = useSettings();
  const { game, airline } = usePlayer();
  const key = game && airline ? weekKey(game.seed, airline.id) : null;
  const seen = useWeekSeen(key);
  const last = game && airline ? game.finance[airline.id]?.history.at(-1) : undefined;
  if (!settings.weekReview || !game || !airline || !last || route === 'week' || route === 'new') return null;
  if (seen !== null && seen >= last.start) return null;
  return (
    <p className="notice notice--planned catchup week-banner" role="status">
      <span>{t('week.banner', { date: formatGameDate(settings.language, toDate(last.start), false) })}</span>{' '}
      <a className="button button--small button--primary" href={hrefFor('week')}>
        {t('week.open')}
      </a>{' '}
      <button type="button" className="button button--small" onClick={() => key && markWeekSeen(key, last.start)}>
        {t('week.dismiss')}
      </button>
    </p>
  );
}
