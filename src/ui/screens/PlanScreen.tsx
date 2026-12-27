// The business plan (2026-12-27): where you want the airline to be in one to three years, how it goes against that, what
// holds it back, and what the plan would need before you decide.
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BUSINESS_PLAN, PLAN_GOALS, type Ambition, type PlanGoalKind } from '../../data/businessPlan';
import { demand, expectedAt, measurePlan, planNeeds, planView, suggestTarget, type Blocker, type PlanStatus } from '../../engine/businessPlan';
import type { CommandError } from '../../engine/commands';
import { convert, money } from '../../engine/money';
import type { Airline, BusinessPlan, GameState, PlanGoal } from '../../engine/state';
import { MINUTES_PER_DAY, toDate } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { sendCommand } from '../../game/store';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { useEngineWorld } from '../game/useEngineWorld';
import { usePlayer } from '../game/usePlayer';
import { hrefFor } from '../navigation';

const TONE: Record<PlanStatus, string> = { reached: 'chip--normal', ahead: 'chip--normal', onTrack: 'chip--planned', behind: 'chip--caution' };

function useValue() {
  const { language } = useSettings();
  return (kind: PlanGoalKind, v: number | null) => (v === null ? '—' : kind === 'margin' || kind === 'hubShare' ? `${formatNumber(language, v, 1)} %` : formatNumber(language, v));
}

export function PlanScreen() {
  const { t } = useTranslation();
  const { game, airline } = usePlayer();
  const world = useEngineWorld();
  const [editing, setEditing] = useState(false);
  if (!game || !airline || !world) {
    return (
      <div className="screen">
        <Panel title={t('plan.title')}>
          <p className="muted">{t('fleet.noGame')}</p>
        </Panel>
      </div>
    );
  }
  const now = airline.strategy?.now;
  return (
    <div className="screen">
      {now && !editing && <Running game={game} world={world} airline={airline} onChange={() => setEditing(true)} />}
      {(!now || editing) && <Form key={airline.id} game={game} world={world} airline={airline} {...(now ? { onClose: () => setEditing(false) } : {})} />}
      <Past airline={airline} />
    </div>
  );
}

// ─── The running plan ────────────────────────────────────────────────────────

function Running({ game, world, airline, onChange }: { game: GameState; world: EngineWorld; airline: Airline; onChange: () => void }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const value = useValue();
  const [asking, setAsking] = useState(false);
  const day = Math.floor(game.time / MINUTES_PER_DAY);
  // Measured once a game day (the hub share looks at every destination).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const view = useMemo(() => planView(game, world, airline), [day, airline.id, airline.strategy, game.routes, game.aircraft, world]);
  if (!view) return null;
  const { plan } = view;
  const date = (at: number) => formatGameDate(language, toDate(at), false);
  const gone = Math.min(1, (game.time - plan.startedAt) / (plan.until - plan.startedAt));
  const free = game.time - plan.startedAt <= BUSINESS_PLAN.freeChangeDays * MINUTES_PER_DAY || view.goals.every((g) => g.status === 'reached');
  return (
    <Panel title={t('plan.title')} code="PLAN" className="plan">
      <p>
        {t('plan.until', { from: date(plan.startedAt), until: date(plan.until) })} <span className="muted">{t('plan.timeGone', { percent: formatNumber(language, gone * 100) })}</span>
      </p>
      {view.goals.map((g) => (
        <section key={g.goal.kind} className="plan__goal">
          <div className="plan__head">
            <h3>{t(`plan.goal.${g.goal.kind}.name`)}</h3>
            <span className={`chip ${TONE[g.status]}`}>{t(`plan.status.${g.status}`)}</span>
          </div>
          <p className="plan__figures">
            <span className="bignum mono">{value(g.goal.kind, g.value)}</span> <span className="muted">{t('plan.ofTarget', { target: value(g.goal.kind, g.goal.target) })}</span>
          </p>
          <GoalTrack plan={plan} goal={g.goal} value={g.value} expected={g.expected} />
          <p className="small muted">{t('plan.expected', { expected: value(g.goal.kind, Math.round(g.expected * 10) / 10), from: value(g.goal.kind, g.goal.from) })}</p>
          {g.blockers.length > 0 && (
            <ul className="plain-list plan__blockers">
              {g.blockers.map((b) => (
                <BlockerLine key={b.key + String(b.params.dept ?? '')} b={b} money={(usd) => formatMoney(language, convert(money(Math.abs(usd), 'USD'), airline.currency, game.fx))} />
              ))}
            </ul>
          )}
          {g.status !== 'reached' && !g.blockers.some((b) => !b.good) && <p className="small">{t('plan.nothingBlocks')}</p>}
        </section>
      ))}
      <p className="small muted">{t('plan.managersNote')}</p>
      <div className="plan__buttons">
        <button type="button" className="button button--small" onClick={onChange}>
          {t('plan.change')}
        </button>
        {asking ? (
          <>
            <span className="small">{t(free ? 'plan.dropFree' : 'plan.dropAsk')}</span>
            <button type="button" className="button button--small button--danger" onClick={() => void sendCommand({ type: 'DropPlan', airlineId: airline.id, payload: {} })}>
              {t('plan.dropYes')}
            </button>
            <button type="button" className="button button--small" onClick={() => setAsking(false)}>
              {t('plan.keep')}
            </button>
          </>
        ) : (
          <button type="button" className="button button--small" onClick={() => setAsking(true)}>
            {t('plan.drop')}
          </button>
        )}
      </div>
    </Panel>
  );
}

function BlockerLine({ b, money: inBook }: { b: Blocker; money: (usd: number) => string }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const usd = b.params.usd === undefined ? null : Number(b.params.usd);
  const params = { ...b.params, ...(b.params.at !== undefined ? { date: formatGameDate(language, toDate(Number(b.params.at)), false) } : {}), ...(usd !== null ? { result: t(usd < 0 ? 'plan.wouldLose' : 'plan.wouldEarn', { amount: inBook(usd) }) } : {}), ...(b.params.count !== undefined ? { count: Number(b.params.count) } : {}), ...(b.params.dept ? { dept: t(`mgmt.dept.${b.params.dept}`) } : {}) };
  return (
    <li className="small">
      <span className={b.good ? 'text--normal' : 'text--caution'}>{b.good ? '✓' : '!'}</span> {t(`plan.blocker.${b.key}`, params)}{' '}
      <a href={hrefFor(b.link, b.query)}>{t('plan.look')}</a>
    </li>
  );
}

/** The figure month by month against the straight line to the target. */
function GoalTrack({ plan, goal, value, expected }: { plan: BusinessPlan; goal: PlanGoal; value: number | null; expected: number }) {
  const { t } = useTranslation();
  const fmt = useValue();
  const W = 600;
  const H = 90;
  const last = plan.checks.at(-1)!.at;
  const points = plan.checks.flatMap((c) => (c.values[goal.kind] === undefined ? [] : [{ at: c.at, v: c.values[goal.kind]! }]));
  const all = [goal.from, goal.target, ...points.map((p) => p.v), ...(value !== null ? [value] : [])];
  const [lo, hi] = [Math.min(...all), Math.max(...all)];
  const pad = (hi - lo || 1) * 0.08;
  const x = (at: number) => Math.min(1, (at - plan.startedAt) / (plan.until - plan.startedAt)) * W;
  const y = (v: number) => H - ((v - lo + pad) / (hi - lo + 2 * pad)) * H;
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.at).toFixed(1)} ${y(p.v).toFixed(1)}`).join(' ');
  return (
    <svg className="plan__track" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={t('plan.trackLabel', { value: fmt(goal.kind, value), expected: fmt(goal.kind, Math.round(expected * 10) / 10) })}>
      <line x1={0} x2={W} y1={y(goal.target)} y2={y(goal.target)} className="plan__target" />
      <line x1={0} y1={y(goal.from)} x2={W} y2={y(goal.target)} className="plan__line" />
      <path d={path} className="plan__value" />
      {points.length > 0 && <circle cx={Math.max(4, x(last))} cy={y(points.at(-1)!.v)} r={4} className="plan__dot" />}
    </svg>
  );
}

// ─── Setting a plan ──────────────────────────────────────────────────────────

const PRESETS: { key: string; goals: PlanGoalKind[]; ambition: Ambition; years: number }[] = [
  { key: 'grow', goals: ['fleet', 'destinations'], ambition: 'normal', years: 2 },
  { key: 'longHaul', goals: ['longHaul', 'destinations'], ambition: 'normal', years: 3 },
  { key: 'home', goals: ['hubShare', 'margin'], ambition: 'normal', years: 2 },
  { key: 'earn', goals: ['margin'], ambition: 'normal', years: 1 },
];

function Form({ game, world, airline, onClose }: { game: GameState; world: EngineWorld; airline: Airline; onClose?: () => void }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const value = useValue();
  // Today's figures, measured when the form opens.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const today = useMemo(() => Object.fromEntries(PLAN_GOALS.map((k) => [k, measurePlan(game, world, airline, k)])) as Record<PlanGoalKind, number | null>, [airline.id]);
  const running = airline.strategy?.now;
  const [years, setYears] = useState(2);
  const [targets, setTargets] = useState<Partial<Record<PlanGoalKind, number>>>(() => Object.fromEntries((running?.goals ?? []).filter((g) => g.target > (today[g.kind] ?? 0)).map((g) => [g.kind, g.target])));
  const [error, setError] = useState<CommandError | null>(null);
  const chosen = PLAN_GOALS.filter((k) => targets[k] !== undefined);
  const base = (k: PlanGoalKind) => today[k] ?? 0;
  const pick = (k: PlanGoalKind) =>
    setTargets((old) => {
      const next = { ...old };
      if (next[k] !== undefined) delete next[k];
      else if (Object.keys(next).length < BUSINESS_PLAN.maxGoals) next[k] = suggestTarget(k, base(k), years, 'normal');
      return next;
    });
  const preset = (p: (typeof PRESETS)[number]) => {
    setYears(p.years);
    setTargets(Object.fromEntries(p.goals.map((k) => [k, suggestTarget(k, base(k), p.years, p.ambition)])));
  };
  const needs = planNeeds(game, world, airline, chosen.map((k) => ({ kind: k, from: base(k), target: targets[k]! })));
  const send = async () => {
    const r = await sendCommand({ type: 'SetPlan', airlineId: airline.id, payload: { goals: chosen.map((k) => ({ kind: k, target: targets[k]! })), years } });
    setError(r.ok ? null : r.error);
    if (r.ok) onClose?.();
  };
  return (
    <Panel title={t(running ? 'plan.changeTitle' : 'plan.newTitle')} code="PLAN" className="plan">
      <p>{t('plan.intro')}</p>
      <div className="plan__buttons">
        {PRESETS.map((p) => (
          <button key={p.key} type="button" className="button button--small" onClick={() => preset(p)}>
            {t(`plan.preset.${p.key}`)}
          </button>
        ))}
      </div>
      <Segmented label={t('plan.years')} value={String(years)} options={BUSINESS_PLAN.years.map((y) => ({ value: String(y), label: t('plan.yearsOption', { count: y }) }))} onChange={(v) => setYears(Number(v))} />
      <p className="small muted">{t('plan.pick', { count: BUSINESS_PLAN.maxGoals })}</p>
      <ul className="plain-list plan__choices">
        {PLAN_GOALS.map((k) => {
          const on = targets[k] !== undefined;
          const step = k === 'hubShare' || k === 'margin' ? 1 : Math.max(1, Math.round(base(k) * 0.02));
          const level = on ? demand(k, base(k), targets[k]!, years) : 0;
          return (
            <li key={k} className={`plan__choice${on ? ' plan__choice--on' : ''}`}>
              <label className="plan__check">
                <input type="checkbox" checked={on} disabled={!on && chosen.length >= BUSINESS_PLAN.maxGoals} onChange={() => pick(k)} />
                <span>
                  <strong>{t(`plan.goal.${k}.name`)}</strong>
                  <span className="small muted"> · {t(`plan.goal.${k}.what`)}</span>
                  <br />
                  <span className="small">{t('plan.today', { value: value(k, today[k]) })}</span>
                </span>
              </label>
              {on && (
                <div className="plan__set">
                  <span className="stepper">
                    <button type="button" className="button button--small" aria-label={t('plan.less')} disabled={targets[k]! - step <= base(k)} onClick={() => setTargets((o) => ({ ...o, [k]: o[k]! - step }))}>
                      −
                    </button>
                    <span className="stepper__value mono">{value(k, targets[k]!)}</span>
                    <button type="button" className="button button--small" aria-label={t('plan.more')} onClick={() => setTargets((o) => ({ ...o, [k]: o[k]! + step }))}>
                      +
                    </button>
                  </span>
                  <span className={`small ${level > 2 ? 'text--warning' : level > 1.5 ? 'text--caution' : 'muted'}`}>{t(`plan.demand.${level > 2 ? 'extreme' : level > 1.3 ? 'ambitious' : level > 0.75 ? 'normal' : 'careful'}`)}</span>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {needs.aircraft > 0 && (
        <p className="notice">
          {t('plan.needs', { count: needs.aircraft, pilots: formatNumber(language, needs.pilots) })}
          {needs.long > 0 && ` ${t('plan.needsLong')}`}
          {needs.rentUsd !== null && ` ${t('plan.needsRent', { rent: formatMoney(language, convert(money(needs.rentUsd, 'USD'), airline.currency, game.fx)) })}`}
          {needs.coming > 0 && ` ${t('plan.needsComing', { count: needs.coming })}`}
        </p>
      )}
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
      <div className="plan__buttons">
        <button type="button" className="button button--primary" disabled={!chosen.length} onClick={() => void send()}>
          {t(running ? 'plan.replace' : 'plan.start')}
        </button>
        {onClose && (
          <button type="button" className="button" onClick={onClose}>
            {t('plan.cancel')}
          </button>
        )}
      </div>
      <p className="small muted">{t('plan.boardNote')}</p>
    </Panel>
  );
}

function Past({ airline }: { airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const value = useValue();
  const past = [...(airline.strategy?.past ?? [])].reverse();
  if (!past.length) return null;
  return (
    <Panel title={t('plan.past')}>
      <ul className="plain-list">
        {past.map((p) => (
          <li key={p.startedAt}>
            <strong>
              {formatGameDate(language, toDate(p.startedAt), false)} – {formatGameDate(language, toDate(p.ended!.at), false)}
            </strong>{' '}
            <span className={`chip ${p.ended!.met === p.goals.length ? 'chip--normal' : 'chip--caution'}`}>{t(p.ended!.dropped ? 'plan.dropped' : 'plan.met', { met: p.ended!.met, count: p.goals.length })}</span>
            <span className="small">
              {' '}
              {p.goals.map((g) => `${t(`plan.goal.${g.kind}.name`)}: ${value(g.kind, g.from)} → ${value(g.kind, p.checks.at(-1)?.values[g.kind] ?? null)} (${value(g.kind, Math.round(expectedAt(p, g, p.until) * 10) / 10)})`).join(' · ')}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
