// Yearly goals and budgets of the heads of department (2026-12-23): the autumn budget to approve, how the running year
// is going, last year's results, and a head's goal on their department's page with a formal warning when far behind.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AMBITIONS, BUDGET, MONEY_GOALS, ruleOf, type Ambition, type GoalKind } from '../../data/budget';
import type { Department } from '../../data/managers';
import { currentGoal, farBehind, goalState, goalTarget, isWarned, openBudget, runningCosts } from '../../engine/budget';
import type { CommandError } from '../../engine/commands';
import { salaryUsdNow } from '../../engine/managers';
import type { Airline, Budget, BudgetGoal, GameState } from '../../engine/state';
import { MINUTES_PER_DAY, simTime, toDate } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { sendCommand } from '../../game/store';
import { formatGameDate, formatMoney, formatNumber, formatSmallMoney } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { hrefFor } from '../navigation';
import { useMoney } from './ProposalCard';

function useFigure(airline: Airline) {
  const { language } = useSettings();
  return (g: { dept: Department; kind?: GoalKind }, x: number) => {
    const kind = ruleOf(g).kind;
    if (kind === 'brand' || kind === 'safety') return formatNumber(language, x, 1);
    if (!MONEY_GOALS.has(kind)) return `${formatNumber(language, x * 100, 1)} %`;
    if (Math.abs(x) < 100) return formatSmallMoney(language, x, airline.currency, Math.abs(x) < 2 ? 3 : 2);
    return formatMoney(language, { amount: Math.round(x), currency: airline.currency });
  };
}

export type GoalTone = 'ahead' | 'onTrack' | 'behind' | 'far';
export const goalTone = (score: number): GoalTone => (score >= 1.1 ? 'ahead' : score >= 0.9 ? 'onTrack' : score >= BUDGET.bonusFrom ? 'behind' : 'far');
const TONE_CHIP: Record<GoalTone, string> = { ahead: 'chip--normal', onTrack: 'chip--normal', behind: 'chip--caution', far: 'chip--warning' };

export function GoalChip({ score }: { score: number }) {
  const { t } = useTranslation();
  const tone = goalTone(score);
  return <span className={`chip ${TONE_CHIP[tone]}`}>{t(`budget.tone.${tone}`)}</span>;
}

/** The chip on a department's card: where its goal stands this year. */
export function DeptGoalChip({ game, airline, dept }: { game: GameState; airline: Airline; dept: Department }) {
  const g = currentGoal(game, airline, dept);
  const s = g && goalState(game, airline, g.budget, g.goal);
  return s ? <GoalChip score={s.score} /> : null;
}

/** A goal's scale: the figure so far against the goal (the mark), better to the right. */
function ScoreBar({ score, label }: { score: number; label: string }) {
  const tone = goalTone(score);
  return (
    <span className="hn" role="img" aria-label={label}>
      <span className="hn__track">
        <span className={`hn__bar ${tone === 'far' ? 'hn__bar--short' : tone === 'behind' ? 'hn__bar--caution' : 'hn__bar--ok'}`} style={{ width: `${(Math.max(0.02, score) / BUDGET.scoreMax) * 100}%` }} />
        <span className="hn__need" style={{ left: `${100 / BUDGET.scoreMax}%` }} />
      </span>
    </span>
  );
}

/** The budget round in autumn, the running year and the year before. */
export function BudgetPanel({ game, world, airline }: { game: GameState; world: EngineWorld; airline: Airline }) {
  const { t } = useTranslation();
  const open = openBudget(airline);
  const list = (airline.mgmt?.budgets ?? []).filter((b) => b.approvedAt !== undefined);
  const year = toDate(game.time).getUTCFullYear();
  const running = list.find((b) => b.year === year);
  const last = list.filter((b) => b.settledAt !== undefined).at(-1);
  const next = list.find((b) => b.year > year);
  const months = game.finance[airline.id]?.months.length ?? 0;
  return (
    <Panel title={t('budget.title')} code="BDGT" className="panel--wide">
      <p className="small muted">{t('budget.intro')}</p>
      {open && <OpenBudget game={game} world={world} airline={airline} budget={open} />}
      {next && <p className="small text--normal">{t('budget.approved', { year: next.year })}</p>}
      {running && <RunningYear game={game} airline={airline} budget={running} />}
      {last && <LastYear airline={airline} budget={last} />}
      {!open && !running && !last && !next && <p className="small">{t(months < BUDGET.minMonths ? 'budget.tooNew' : 'budget.none')}</p>}
    </Panel>
  );
}

function OpenBudget({ game, world, airline, budget }: { game: GameState; world: EngineWorld; airline: Airline; budget: Budget }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { fmt } = useMoney(game, airline);
  const figure = useFigure(airline);
  const [error, setError] = useState<CommandError | null>(null);
  const send = async (c: Parameters<typeof sendCommand>[0]) => {
    const r = await sendCommand(c);
    setError(r.ok ? null : r.error);
  };
  const due = simTime(budget.year - 1, BUDGET.approved.month + 1, BUDGET.approved.day);
  return (
    <section>
      <h3>{t('budget.openTitle', { year: budget.year })}</h3>
      <p className="small">{t('budget.openIntro', { date: formatGameDate(language, toDate(due), false) })}</p>
      <PlanBars airline={airline} budget={budget} />
      <ul className="budget-goals">
        {budget.goals.map((g) => {
          const m = airline.mgmt!.heads[g.dept];
          const here = m?.id === g.managerId;
          const salary = m ? salaryUsdNow(world, airline, m, game.time) : 0;
          return (
            <li key={g.dept} className="notice">
              <p>
                <a href={hrefFor('management', { dept: g.dept })}>
                  <strong>{t(`mgmt.dept.${g.dept}`)}</strong>
                </a>{' '}
                <span className="small muted">{here ? g.name : t('budget.gone', { name: g.name })}</span>
              </p>
              <p className="small">
                {t(`budget.goal.${ruleOf(g).kind}`)}: <span className="mono">{figure(g, g.base)}</span> → <strong className="mono">{figure(g, goalTarget(g))}</strong>
              </p>
              {g.view && <p className="small muted">{t(`budget.view.${g.view}`)}</p>}
              <Segmented<Ambition>
                label={t('budget.ambition')}
                value={g.ambition}
                options={AMBITIONS.map((v) => ({ value: v, label: t(`budget.level.${v}`) }))}
                onChange={(ambition) => void send({ type: 'SetAmbition', airlineId: airline.id, payload: { dept: g.dept, ambition } })}
              />
              {here && <p className="small muted">{t('budget.bonusNote', { amount: fmt(salary * BUDGET.bonus[g.ambition]) })}</p>}
            </li>
          );
        })}
      </ul>
      <p className="small muted">{t('budget.ambitionNote')}</p>
      <button type="button" className="button button--primary" onClick={() => void send({ type: 'ApproveBudget', airlineId: airline.id, payload: {} })}>
        {t('budget.approve', { year: budget.year })}
      </button>
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
    </section>
  );
}

/** Finance's plan per quarter; for the running year next to what really happened. */
function PlanBars({ airline, budget, actual }: { airline: Airline; budget: Budget; actual?: ({ revenue: number; costs: number } | null)[] }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const compact = (x: number) => formatMoney(language, { amount: x, currency: airline.currency });
  return (
    <div className="table-scroll">
      <table className="table">
        <caption className="small muted" style={{ textAlign: 'left', padding: '8px 0' }}>{t('budget.planTitle')}</caption>
        <thead>
          <tr>
            <th>{t('budget.quarter')}</th>
            <th className="num">{t('budget.revenue')}</th>
            <th className="num">{t('budget.costs')}</th>
            <th className="num">{t('budget.result')}</th>
            {actual && <th className="num">{t('budget.really')}</th>}
          </tr>
        </thead>
        <tbody>
          {[0, 1, 2, 3].map((q) => {
            const result = budget.plan.revenue[q]! - budget.plan.costs[q]!;
            const a = actual?.[q];
            return (
              <tr key={q}>
                <td>Q{q + 1}</td>
                <td className="num mono">{compact(budget.plan.revenue[q]!)}</td>
                <td className="num mono">{compact(budget.plan.costs[q]!)}</td>
                <td className="num mono">{compact(result)}</td>
                {actual && <td className={`num mono ${a ? (a.revenue - a.costs >= result ? 'text--normal' : 'text--warning') : 'muted'}`}>{a ? compact(a.revenue - a.costs) : '—'}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function RunningYear({ game, airline, budget }: { game: GameState; airline: Airline; budget: Budget }) {
  const { t } = useTranslation();
  const figure = useFigure(airline);
  const months = (game.finance[airline.id]?.months ?? []).filter((m) => toDate(m.start).getUTCFullYear() === budget.year);
  // Quarters with all three months filed.
  const actual = [0, 1, 2, 3].map((q) => {
    const list = months.filter((m) => Math.floor(toDate(m.start).getUTCMonth() / 3) === q);
    return list.length === 3 ? { revenue: list.reduce((n, m) => n + m.lines.revenue, 0), costs: list.reduce((n, m) => n + runningCosts(m.lines), 0) } : null;
  });
  return (
    <section>
      <h3>{t('budget.runningTitle', { year: budget.year })}</h3>
      {months.length === 0 && <p className="small muted">{t('budget.firstMonth')}</p>}
      <div className="table-scroll">
        <table className="table">
          <thead>
            <tr>
              <th>{t('budget.dept')}</th>
              <th className="num">{t('budget.target')}</th>
              <th className="num">{t('budget.soFar')}</th>
            </tr>
          </thead>
          <tbody>
            {budget.goals.map((g) => {
              const s = goalState(game, airline, budget, g);
              return (
                <tr key={g.dept}>
                  <td>
                    <a href={hrefFor('management', { dept: g.dept })}>{t(`mgmt.dept.${g.dept}`)}</a>
                    <br />
                    <span className="small muted">{t(`budget.goal.${ruleOf(g).kind}`)}</span>
                    {s && (
                      <>
                        <br />
                        <GoalChip score={s.score} /> <ScoreBar score={s.score} label={t(`budget.tone.${goalTone(s.score)}`)} />
                      </>
                    )}
                  </td>
                  <td className="num mono">{figure(g, s?.target ?? goalTarget(g))}</td>
                  <td className="num mono">{s ? figure(g, s.actual) : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="small muted">{t('budget.fairNote')}</p>
      <PlanBars airline={airline} budget={budget} actual={actual} />
    </section>
  );
}

function LastYear({ airline, budget }: { airline: Airline; budget: Budget }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const judged = budget.goals.filter((g) => g.score !== undefined);
  return (
    <section>
      <h3>{t('budget.lastTitle', { year: budget.year })}</h3>
      <ul className="small budget-last">
        {judged.map((g) => (
          <li key={g.dept}>
            {t(`mgmt.dept.${g.dept}`)} ({g.name}): {t(`budget.outcome.${outcome(g)}`)}
            {g.bonus ? ` · ${t('budget.bonusPaid', { amount: formatMoney(language, { amount: Math.round(g.bonus), currency: airline.currency }) })}` : ''}
          </li>
        ))}
      </ul>
    </section>
  );
}

const outcome = (g: BudgetGoal) => (g.score! >= 1 ? 'met' : g.score! >= BUDGET.bonusFrom ? 'partly' : g.score! >= BUDGET.missed ? 'below' : 'missed');

/** A head's goal on their department's page, with what the CEO can do when it goes badly. */
export function DeptGoal({ game, airline, dept }: { game: GameState; airline: Airline; dept: Department }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const figure = useFigure(airline);
  const [error, setError] = useState<CommandError | null>(null);
  const head = airline.mgmt?.heads[dept];
  const now = currentGoal(game, airline, dept);
  const s = now ? goalState(game, airline, now.budget, now.goal) : null;
  const behind = farBehind(game, airline, dept);
  const warned = isWarned(head, game.time);
  const past = (airline.mgmt?.budgets ?? []).filter((b) => b.settledAt !== undefined).flatMap((b) => b.goals.filter((g) => g.dept === dept && g.score !== undefined).map((g) => ({ year: b.year, g })));
  if (!head || (!now && !past.length && !openBudget(airline))) return null;
  return (
    <Panel title={t('budget.deptTitle')} code="GOAL">
      {openBudget(airline) && (
        <p className="small">
          <a href={hrefFor('management', { tab: 'goals' })}>{t('budget.waiting', { year: openBudget(airline)!.year })}</a>
        </p>
      )}
      {now && (
        <>
          <p>
            {t(`budget.goal.${ruleOf(now.goal).kind}`)}: <strong className="mono">{figure(now.goal, s?.target ?? goalTarget(now.goal))}</strong> {s && <GoalChip score={s.score} />}
          </p>
          {s && (
            <>
              <ScoreBar score={s.score} label={t(`budget.tone.${goalTone(s.score)}`)} />
              <p className="small">{t('budget.deptSoFar', { actual: figure(now.goal, s.actual), before: figure(now.goal, s.before), count: s.months })}</p>
            </>
          )}
          <p className="small muted">{t('budget.fairNote')}</p>
        </>
      )}
      {past.map(({ year, g }) => (
        <p key={year} className="small">
          {year}: {g.name} · {t(`budget.outcome.${outcome(g)}`)}
        </p>
      ))}
      {warned && <p className="notice notice--error small">{t('budget.warned', { date: formatGameDate(language, toDate(head.warnedAt!), false), until: formatGameDate(language, toDate(head.warnedAt! + BUDGET.warning.graceDays * MINUTES_PER_DAY), false) })}</p>}
      {behind && !warned && (
        <>
          <p className="small">{t('budget.behindNote', { name: head.name })}</p>
          <button
            type="button"
            className="button button--small"
            onClick={() => void sendCommand({ type: 'WarnManager', airlineId: airline.id, payload: { dept } }).then((r) => setError(r.ok ? null : r.error))}
          >
            {t('budget.warn')}
          </button>
          <p className="small muted">{t('budget.warnNote')}</p>
        </>
      )}
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
    </Panel>
  );
}
