import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Command, CommandError } from '../../engine/commands';
import { headsOf } from '../../engine/managers';
import { pnlCosts, type Airline, type GameState, type Proposal } from '../../engine/state';
import { toDate } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { sendCommand, setActiveAirline } from '../../game/store';
import { formatGameDate, formatMoney } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { useGuideOn } from '../help/GuidePanel';
import { RichText } from '../help/Term';
import { ProposalCard, useMoney, useProposalText } from '../management/ProposalCard';
import { hrefFor } from '../navigation';
import { useActionText } from './OpsOverview';
import { lastWeek } from './opsSummary';
import { fineChecks, restWeeks, TODO_GROUPS, type TodoItem } from './todo';
import { bringBack, setAside, useTodo } from './todoStore';

/** What to do about a matter, for players with the guide on (the texts of the former weekly routine). */
const HINTS: Record<string, string> = { weekLoss: 'result', routesLosing: 'losing', routesFull: 'full', idle: 'idle', crewShort: 'crews', cashNegative: 'cash', cashRunway: 'cash' };

/** The one list on Ops: what needs the player now, most important first; proposals are decided right here. */
export function TodoPanel({ game, world, airline }: { game: GameState; world: EngineWorld | null; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { open, aside } = useTodo(game, world, airline);
  const hints = useGuideOn(game, airline);
  const actionText = useActionText();
  const [error, setError] = useState<CommandError | null>(null);
  const run = async (command: Command) => {
    const r = await sendCommand(command);
    setError(r.ok ? null : r.error);
  };
  const fine = fineChecks(game, world, airline);
  const last = game.finance[airline.id]?.history.at(-1);

  const later = (it: TodoItem) => (
    <button type="button" className="button button--small button--quiet" title={t(restWeeks(it) > 1 ? 'todo.laterHintWeeks' : 'todo.laterHint', { count: restWeeks(it) })} onClick={() => setAside(game, it)}>
      {t('todo.later')}
    </button>
  );

  const row = (it: TodoItem) => {
    if (it.proposal) return <ProposalRow key={it.id} p={it.proposal} game={game} airline={airline} run={run} later={later(it)} />;
    const hint = it.action && hints ? HINTS[it.action.key] : undefined;
    const text = it.action
      ? actionText(it.action, airline.currency)
      : it.review !== undefined
        ? t('todo.review', { date: formatGameDate(language, toDate(it.review), false) })
        : it.report
          ? t('todo.report', { period: t('report.quarter', { quarter: it.report.quarter, year: it.report.year }) })
          : t('todo.airline', { name: game.airlines[it.airlineId!]!.name, count: it.amount });
    return (
      <li key={it.id} className={`action-list__item todo__item action-list__item--${it.level}`}>
        <div className="action-list__text">
          {text}
          {hint && (
            <span className="todo__hint">
              <RichText text={t(`guide.routine.${hint}.hint`)} />
            </span>
          )}
        </div>
        <div className="todo__buttons">
          {it.airlineId ? (
            <button type="button" className="button button--small" onClick={() => setActiveAirline(it.airlineId!)}>
              {t('todo.switch')}
            </button>
          ) : (
            <a className="button button--small" href={it.action ? hrefFor(it.action.route, it.action.query) : hrefFor(it.report ? 'report' : 'week')}>
              {t('overview.open')}
            </a>
          )}
          {later(it)}
        </div>
      </li>
    );
  };

  return (
    <Panel title={t('todo.title', { count: open.length })} code="TODO" className="panel--wide todo" guide="todo">
      {open.length === 0 && <p className="text--normal">{t(game.options.timeMode === 'weekly' ? 'todo.emptyWeekly' : 'todo.empty')}</p>}
      {TODO_GROUPS.map((g) => {
        const items = open.filter((it) => it.group === g);
        if (!items.length) return null;
        return (
          <section key={g} className="todo__group">
            <h3 className="todo__heading">
              {t(`todo.group.${g}`)} <span className="mono">{items.length}</span>
            </h3>
            <ul className="action-list">{items.map(row)}</ul>
          </section>
        );
      })}
      {error && (
        <p className="notice notice--error" role="alert">
          {t(`errors.${error}`, { defaultValue: t('mgmt.notPossible') })}
        </p>
      )}
      <div className="todo__foot small muted">
        {fine.length > 0 && last && (
          <span>
            <span className="text--normal">✓</span> {t('todo.fine')} {fine.map((k) => t(`guide.routine.${k}.ok`, { value: formatMoney(language, { amount: Math.round(resultOf(game, airline)), currency: airline.currency }, false) })).join(' · ')}
          </span>
        )}
        <span className="todo__buttons">
          {aside.length > 0 && (
            <button type="button" className="button button--small button--quiet" onClick={() => bringBack(game, aside)}>
              {t('todo.aside', { count: aside.length })}
            </button>
          )}
          {last && (
            <a className="button button--small button--quiet" href={hrefFor('week')}>
              {t('week.title')}
            </a>
          )}
        </span>
      </div>
    </Panel>
  );
}

const resultOf = (game: GameState, airline: Airline): number => {
  const w = lastWeek(game, airline);
  return w ? w.lines.revenue - pnlCosts(w.lines) : 0;
};

/** A proposal in one line with its buttons; "Details" (or "Compare") opens the whole memo in place. */
function ProposalRow({ p, game, airline, run, later }: { p: Proposal; game: GameState; airline: Airline; run: (c: Command) => Promise<void>; later: React.ReactNode }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { fmt, signed } = useMoney(game, airline);
  const text = useProposalText();
  const [open, setOpen] = useState(false);
  const pick = p.options?.find((o) => !o.unavailable) ?? p.options?.[0];
  const many = (p.options?.length ?? 0) > 1;
  const forecast = pick ? pick.forecastUsd : p.forecastUsd;
  const who = headsOf(game, airline)[p.dept]?.name;
  const toggle = (
    <button type="button" className={`button button--small${pick && !open ? ' button--primary' : ''}`} aria-expanded={open} onClick={() => setOpen(!open)}>
      {open ? t('todo.close') : many ? t('todo.compare', { count: p.options!.length }) : t('todo.details')}
    </button>
  );
  return (
    <li className={`action-list__item todo__item todo__proposal action-list__item--info${open ? ' todo__item--open' : ''}`}>
      <div className="todo__line">
        <div className="action-list__text">
          <span className="todo__who">
            {t(`mgmt.dept.${p.dept}`)}
            {who ? ` · ${who}` : ''} · {t('todo.until', { date: formatGameDate(language, toDate(p.expiresAt), false) })}
          </span>
          {!open && <span className="todo__what">{pick ? text({ ...p, kind: pick.kind, params: pick.params }, fmt) : text(p, fmt)}</span>}
        </div>
        {!open && forecast !== null && (
          <span className={`mono small todo__forecast ${forecast >= 0 ? 'text--normal' : 'text--warning'}`}>{t('todo.perWeek', { value: signed(forecast) })}</span>
        )}
        <div className="todo__buttons">
          {!open && !pick && (
            <>
              <button type="button" className="button button--small button--primary" onClick={() => void run({ type: 'ApproveProposal', airlineId: airline.id, payload: { id: p.id } })}>
                {t('mgmt.approve')}
              </button>
              <button type="button" className="button button--small" onClick={() => void run({ type: 'DeclineProposal', airlineId: airline.id, payload: { id: p.id } })}>
                {t('mgmt.decline')}
              </button>
            </>
          )}
          {toggle}
          {!open && later}
        </div>
      </div>
      {open && (
        <div className="todo__memo">
          <ProposalCard p={p} game={game} airline={airline} run={run} />
        </div>
      )}
    </li>
  );
}
