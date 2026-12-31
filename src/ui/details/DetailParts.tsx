// Pieces shared by the pages of one route and one aircraft (2026-12-23).
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Command, CommandError } from '../../engine/commands';
import type { Airline, GameState } from '../../engine/state';
import { toDate } from '../../engine/time';
import { sendCommand } from '../../game/store';
import { formatGameDate, formatMoney } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Waterfall } from '../charts/Bars';
import { COST_GROUPS, GROUP_ORDER } from '../charts/money';
import { Panel } from '../components/Panel';
import { ProposalCard, useMoney, useProposalText } from '../management/ProposalCard';
import { hrefFor, type Route as ScreenRoute } from '../navigation';
import { decisionsAbout, proposalsAbout, type FlightSum } from './about';
import { stepsOf } from './listOrder';
import { Note } from '../components/Note';

/** Back to the list, and to the one before or after in the list as it was last sorted and filtered. */
export function DetailNav({ list, id, back, label }: { list: 'network' | 'fleet'; id: string; back: string; label: (id: string) => string }) {
  const { t } = useTranslation();
  const page: ScreenRoute = list === 'network' ? 'route' : 'plane';
  const { prev, next, at, count } = stepsOf(list, id);
  return (
    <nav className="detail-nav" aria-label={t('detail.nav')}>
      <a href={hrefFor(list)}>‹ {back}</a>
      {count > 1 && (
        <span className="detail-nav__steps">
          {prev ? <a href={hrefFor(page, { id: prev })} aria-label={t('detail.previous', { name: label(prev) })}>← {label(prev)}</a> : <span />}
          <span className="muted mono small">{at + 1} / {count}</span>
          {next ? <a href={hrefFor(page, { id: next })} aria-label={t('detail.next', { name: label(next) })}>{label(next)} →</a> : <span />}
        </span>
      )}
    </nav>
  );
}

/** One key number with an optional second line. */
export function Fact({ label, value, sub, tone = '' }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: string }) {
  return (
    <div className="dept-figure">
      <span className="field__label">{label}</span>
      <span className={`dept-figure__value mono ${tone}`}>{value}</span>
      {sub && <span className="small muted">{sub}</span>}
    </div>
  );
}

/** Proposals waiting that concern it, decided right here. */
export function WaitingPanel({ game, airline, id }: { game: GameState; airline: Airline; id: string }) {
  const { t } = useTranslation();
  const [error, setError] = useState<CommandError | null>(null);
  const run = async (command: Command) => {
    const r = await sendCommand(command);
    setError(r.ok ? null : r.error);
  };
  const waiting = proposalsAbout(airline, id);
  if (!waiting.length && !error) return null;
  return (
    <Panel title={t('detail.waiting', { count: waiting.length })} className="panel--wide">
      <ul className="plain-list">
        {waiting.map((p) => (
          <li key={p.id} className="notice">
            <ProposalCard p={p} game={game} airline={airline} run={run} />
          </li>
        ))}
      </ul>
      {error && <p className="notice notice--error">{t(`errors.${error}`, { defaultValue: t('mgmt.notPossible') })}</p>}
    </Panel>
  );
}

/** What was decided about it: when, by whom, the forecast and (weeks later) the real effect. */
export function DecisionList({ game, airline, id }: { game: GameState; airline: Airline; id: string }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { fmt, signed } = useMoney(game, airline);
  const text = useProposalText();
  const list = decisionsAbout(airline, id);
  if (!list.length) return null;
  return (
    <>
      <span className="field__label">{t('detail.decisions')}</span>
      <ul className="plain-list small detail-log">
        {list.map((d) => (
          <li key={`${d.id}${d.decidedAt}`}>
            <span className="mono muted">{formatGameDate(language, toDate(d.decidedAt), false)}</span> {text(d, fmt)}
            {d.forecastUsd !== null && (
              <span className="muted">
                {' '}
                · {t('mgmt.expected', { value: signed(d.forecastUsd) })}
                {d.actualUsd !== null && game.time >= d.revealAt && ` · ${t('mgmt.actual', { value: signed(d.actualUsd) })}`}
              </span>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

/** Revenue → each kind of cost → result, for flights added up; `extra` adds a last cost (the aircraft itself). */
export function FlightMoney({ sum, currency, extra, label }: { sum: FlightSum; currency: string; extra?: { label: string; value: number }; label: string }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  if (!sum.flown) return <Note>{t('detail.noFlights')}</Note>;
  const seen = new Set<string>();
  const steps = [{ key: 'revenue', label: t('detail.revenue'), value: sum.revenue }];
  for (const g of GROUP_ORDER) {
    let v = 0;
    for (const k of COST_GROUPS[g] as string[]) {
      v += sum.costs[k] ?? 0;
      seen.add(k);
    }
    // A flight carries no crew, lease or write-off costs: "aircraft" is only its maintenance here.
    if (v) steps.push({ key: g, label: g === 'aircraft' ? t('finance.line.maintenance') : t(`charts.group.${g}`), value: -v });
  }
  for (const [k, v] of Object.entries(sum.costs)) if (!seen.has(k) && v) steps.push({ key: k, label: t(`finance.line.${k}`, { defaultValue: k }), value: -v });
  if (extra?.value) steps.push({ key: 'extra', label: extra.label, value: -extra.value });
  return <div className="detail-money"><Waterfall steps={steps} totalLabel={t('detail.result')} format={(n) => formatMoney(language, { amount: Math.round(n), currency })} label={label} /></div>;
}
