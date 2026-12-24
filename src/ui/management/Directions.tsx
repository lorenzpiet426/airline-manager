// Directions (2026-12-24): ask a head of department to lean one way, read the answer with its reasons, settle an
// objection, and see after a quarter whether it worked.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DIRECTIONS, MONEY_WATCH, WATCH, type Direction, type WatchKind } from '../../data/directions';
import type { Department } from '../../data/managers';
import type { Command, CommandError } from '../../engine/commands';
import { headsOf } from '../../engine/managers';
import type { Airline, DirectionAnswer, DirectionState, GameState } from '../../engine/state';
import { toDate } from '../../engine/time';
import { sendCommand } from '../../game/store';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';

const SHARES: ReadonlySet<WatchKind> = new Set(['routeMargin', 'transfer', 'load', 'onTime', 'disruption']);

function useWatch(airline: Airline) {
  const { language } = useSettings();
  return (kind: WatchKind, x: number) => {
    if (SHARES.has(kind)) return `${formatNumber(language, x * 100, 1)} %`;
    if (MONEY_WATCH.has(kind)) return Math.abs(x) < 100 ? `${formatNumber(language, x, 2)} ${airline.currency}` : formatMoney(language, { amount: Math.round(x), currency: airline.currency });
    return formatNumber(language, x, x < 100 ? 1 : 0);
  };
}

/** The name of a direction, e.g. "Fill the aircraft". */
export function useDirectionName() {
  const { t } = useTranslation();
  return (dept: Department, to: Direction | string) => t(`directions.${dept}.${to}.name`);
}

function Answer({ dept, a }: { dept: Department; a: DirectionAnswer }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const shown = (params: Record<string, number> = {}) => Object.fromEntries(Object.entries(params).map(([k, v]) => [k, Number.isInteger(v) ? v : formatNumber(language, v, 1)]));
  return (
    <div className="direction-answer">
      <p className="small">
        <strong>{a.name}</strong>: {t(`directions.stance.${a.stance}`)}
      </p>
      {a.reasons.length > 0 && (
        <ul className="small direction-reasons">
          {a.reasons.map((r) => (
            <li key={r.key}>
              <span className={`mono ${r.pro ? 'text--normal' : 'text--caution'}`} aria-hidden="true">
                {r.pro ? '+' : '−'}
              </span>{' '}
              {t(`directions.reason.${r.key}`, shown(r.params))}
            </li>
          ))}
        </ul>
      )}
      {a.suggest && <p className="small">{t('directions.suggest', { name: t(`directions.${dept}.${a.suggest}.name`) })}</p>}
    </div>
  );
}

export function DirectionPanel({ game, airline, dept }: { game: GameState; airline: Airline; dept: Department }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const watch = useWatch(airline);
  const [error, setError] = useState<CommandError | null>(null);
  const head = headsOf(game, airline)[dept];
  const mg = airline.mgmt!;
  const now = mg.directions?.[dept];
  const objection = mg.objections?.[dept];
  if (!head) return null;
  const run = (c: Command) => void sendCommand(c).then((r) => setError(r.ok ? null : r.error));
  const give = (to: Direction | null) => run({ type: 'GiveDirection', airlineId: airline.id, payload: { dept, to } });
  return (
    <Panel title={t('directions.title')} code="DIR">
      <p className="small muted">{t('directions.intro')}</p>
      {objection && (
        <div className="notice">
          <p className="small">{t('directions.asked', { name: t(`directions.${dept}.${objection.to}.name`) })}</p>
          <Answer dept={dept} a={objection.answer} />
          <div className="direction-buttons">
            {objection.answer.suggest && (
              <button type="button" className="button button--primary button--small" onClick={() => give(objection.answer.suggest!)}>
                {t('directions.takeAdvice', { name: t(`directions.${dept}.${objection.answer.suggest}.name`) })}
              </button>
            )}
            {(['halfway', 'insist', 'drop'] as const).map((how) => (
              <button key={how} type="button" className="button button--small" onClick={() => run({ type: 'SettleObjection', airlineId: airline.id, payload: { dept, how } })}>
                {t(`directions.${how}`)}
              </button>
            ))}
          </div>
          <p className="small muted">{t('directions.insistNote')}</p>
        </div>
      )}
      <ul className="direction-list">
        <li>
          <button type="button" className={`direction ${!now ? 'direction--on' : ''}`} aria-pressed={!now} onClick={() => now && give(null)}>
            <strong>{t('directions.none.name')}</strong>
            <span className="small muted">{t('directions.none.does')}</span>
          </button>
        </li>
        {DIRECTIONS[dept].map((to) => (
          <li key={to}>
            <button type="button" className={`direction ${now?.to === to ? 'direction--on' : ''}`} aria-pressed={now?.to === to} onClick={() => now?.to !== to && give(to)}>
              <strong>{t(`directions.${dept}.${to}.name`)}</strong>
              <span className="small muted">{t(`directions.${dept}.${to}.does`)}</span>
            </button>
          </li>
        ))}
      </ul>
      {now && (
        <>
          <p className="small">
            <span className={`chip ${now.status === 'agreed' ? 'chip--normal' : 'chip--caution'}`}>{t(`directions.status.${now.status}`)}</span> {t('directions.since', { date: formatGameDate(language, toDate(now.since), false) })}
          </p>
          <Answer dept={dept} a={now.answer} />
          <Report dept={dept} d={now} watch={watch} />
        </>
      )}
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
    </Panel>
  );
}

function Report({ dept, d, watch }: { dept: Department; d: DirectionState; watch: (kind: WatchKind, x: number) => string }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { kind } = WATCH[`${dept}|${d.to}`]!;
  const figure = t(`directions.watch.${kind}`);
  if (d.before === undefined) return null;
  if (!d.report) return <p className="small muted">{t('directions.watching', { figure, before: watch(kind, d.before) })}</p>;
  const r = d.report;
  const own = d.status === 'agreed' ? '' : r.verdict === 'helped' ? ` ${t('directions.cameRound')}` : r.verdict === 'hurt' ? ` ${t('directions.toldYou')}` : '';
  return (
    <p className={`small ${r.verdict === 'helped' ? 'text--normal' : r.verdict === 'hurt' ? 'text--caution' : ''}`}>
      {t('directions.report', { date: formatGameDate(language, toDate(r.at), false), figure, before: watch(kind, d.before), after: watch(kind, r.after) })}
      {r.seasonal && ` ${t('directions.seasonal', { expected: watch(kind, r.expected) })}`} {t(`directions.verdict.${r.verdict}`)}
      {own}
    </p>
  );
}

/** On the department's card: the direction in force, or an objection waiting. */
export function DirectionChip({ airline, dept }: { airline: Airline; dept: Department }) {
  const { t } = useTranslation();
  const o = airline.mgmt?.objections?.[dept];
  const d = airline.mgmt?.directions?.[dept];
  if (o) return <span className="chip chip--caution">{t('directions.objects')}</span>;
  return d ? <span className="chip">{t(`directions.${dept}.${d.to}.name`)}</span> : null;
}
