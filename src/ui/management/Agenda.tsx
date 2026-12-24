// The managers' decisions for the CEO (2026-12-24): what couldn't wait, each with the reason, then the agenda of the
// meeting department by department, then what is being prepared for the next meetings (which can be called early).
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DEPARTMENTS, type Department } from '../../data/managers';
import { isYoung, nextManagementMeeting, openNow, prepared } from '../../engine/agenda';
import type { Command, CommandError } from '../../engine/commands';
import { headsOf } from '../../engine/managers';
import type { Airline, GameState, Proposal } from '../../engine/state';
import { toDate } from '../../engine/time';
import { sendCommand } from '../../game/store';
import { formatGameDate } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { ProposalCard, useMoney, useProposalText } from './ProposalCard';
import { ProposalRow, UrgentChip } from './ProposalRow';

export function AgendaPanel({ game, airline, dept }: { game: GameState; airline: Airline; dept?: Department }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { fmt } = useMoney(game, airline);
  const text = useProposalText();
  const [error, setError] = useState<CommandError | null>(null);
  const run = async (command: Command) => {
    const r = await sendCommand(command);
    setError(r.ok ? null : r.error);
  };
  const date = (at: number) => formatGameDate(language, toDate(at), false);
  const mine = (p: Proposal) => !dept || p.dept === dept;
  const open = openNow(airline).filter(mine);
  const now = open.filter((p) => !p.meeting).sort((a, b) => b.at - a.at);
  const agenda = open.filter((p) => p.meeting);
  const later = prepared(airline).filter(mine);
  const next = nextManagementMeeting(game.time);
  const heads = headsOf(game, airline);
  const report = airline.mgmt?.meetings?.at(-1);
  const latest = agenda.length ? agenda.reduce((a, b) => (b.meeting!.at > a.meeting!.at ? b : a)).meeting! : null;
  const card = (p: Proposal) =>
    p.advice ? (
      <li key={p.id} className="notice">
        <UrgentChip p={p} />
        <ProposalCard p={p} game={game} airline={airline} run={run} />
      </li>
    ) : (
      <ProposalRow key={p.id} p={p} game={game} airline={airline} run={run} />
    );
  const line = (p: Proposal) => {
    const o = p.options?.[0];
    return text(o ? { ...p, kind: o.kind, params: o.params } : p, fmt);
  };
  return (
    <Panel title={t('agenda.title', { count: open.length })} code="AGENDA" guide="inbox" className="panel--wide">
      <p className="muted small">
        {t(isYoung(game, airline) ? 'agenda.introYoung' : 'agenda.intro')} {!isYoung(game, airline) && t(next.quarterly ? 'agenda.nextQuarterly' : 'agenda.nextMonthly', { date: date(next.at) })}
      </p>
      {open.length === 0 && <p className="text--normal">{t('agenda.empty')}</p>}
      {now.length > 0 && (
        <section>
          <h3 className="panel__subtitle">{t('agenda.now')}</h3>
          <ul className="action-list todo">{now.map(card)}</ul>
        </section>
      )}
      {latest && (
        <section>
          <h3 className="panel__subtitle">
            {t(`agenda.meeting.${latest.kind}`, { date: date(latest.at) })} · {t('agenda.left', { count: agenda.length })}
          </h3>
          {DEPARTMENTS.filter((d) => agenda.some((p) => p.dept === d)).map((d) => {
            const item = report && report.at >= latest.at ? report.items.find((i) => i.dept === d) : undefined;
            return (
              <div key={d} className="agenda__dept">
                {!dept && (
                  <h4 className="agenda__name">
                    {t(`mgmt.dept.${d}`)}
                    {heads[d] ? <span className="muted"> · {heads[d]!.name}</span> : null}
                    {item && (item.level === 'warning' || item.level === 'caution') ? <span className={`dot dot--${item.level}`} aria-hidden="true" /> : null}
                  </h4>
                )}
                <ul className="action-list todo">{agenda.filter((p) => p.dept === d).map(card)}</ul>
              </div>
            );
          })}
        </section>
      )}
      {later.length > 0 && (
        <details className="agenda__later">
          <summary>{t('agenda.prepared', { count: later.length })}</summary>
          <ul className="plain-list small">
            {later.map((p) => (
              <li key={p.id}>
                <span className="mono">{date(p.meeting!.at)}</span> <span className="muted">{t(`agenda.kind.${p.meeting!.kind}`)}</span> · <strong>{t(`mgmt.dept.${p.dept}`)}</strong>: {line(p)}
              </li>
            ))}
          </ul>
          <p className="small muted">{t('agenda.callNote')}</p>
          <button type="button" className="button button--small" onClick={() => void run({ type: 'CallMeeting', airlineId: airline.id, payload: {} })}>
            {t('agenda.call')}
          </button>
        </details>
      )}
      {error && (
        <p className="notice notice--error" role="alert">
          {t(`errors.${error}`, { defaultValue: t('mgmt.notPossible') })}
        </p>
      )}
    </Panel>
  );
}
