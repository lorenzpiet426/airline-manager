// A proposal in one line (to-do list on Ops, meeting agenda), with the reason when it couldn't wait for a meeting.
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Command } from '../../engine/commands';
import { helpsPlan } from '../../engine/planGoals';
import { headsOf } from '../../engine/managers';
import type { Airline, GameState, Proposal } from '../../engine/state';
import { toDate } from '../../engine/time';
import { formatGameDate } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { ProposalCard, useMoney, useProposalText } from './ProposalCard';

/** Why a matter came at once instead of waiting for a meeting. */
export function UrgentChip({ p }: { p: Proposal }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  if (!p.urgent) return null;
  return <span className="chip chip--caution">{t(`agenda.urgent.${p.urgent.reason}`, { date: p.urgent.at === undefined ? '' : formatGameDate(language, toDate(p.urgent.at), false) })}</span>;
}

/** A proposal in one line with its buttons; "Details" (or "Compare") opens the whole memo in place. */
export function ProposalRow({ p, game, airline, run, later }: { p: Proposal; game: GameState; airline: Airline; run: (c: Command) => Promise<void>; later?: ReactNode }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { fmt, signed } = useMoney(game, airline);
  const text = useProposalText();
  const [open, setOpen] = useState(false);
  const pick = p.options?.find((o) => !o.unavailable) ?? p.options?.[0];
  const many = (p.options?.length ?? 0) > 1;
  const forecast = pick ? pick.forecastUsd : p.forecastUsd;
  const who = headsOf(game, airline)[p.dept]?.name;
  const helps = helpsPlan(airline, p);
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
          <UrgentChip p={p} />
          {helps && <span className="chip chip--planned">{t('plan.helps', { goal: t(`plan.goal.${helps}.name`) })}</span>}
          {!open && <span className="todo__what">{p.kind === 'startupPlan' && p.options?.length ? t('startup.row', { count: p.options!.length }) : pick ? text({ ...p, kind: pick.kind, params: pick.params }, fmt) : text(p, fmt)}</span>}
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
          <ProposalCard p={p} game={game} airline={airline} run={run} bare />
        </div>
      )}
    </li>
  );
}
