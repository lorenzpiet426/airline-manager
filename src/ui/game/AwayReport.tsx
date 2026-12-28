import { useTranslation } from 'react-i18next';
import { useGameWorld } from './useEngineWorld';
import { toDate } from '../../engine/time';
import { dismissAwayReport, stopPlaying, useAwayReport, useCatchingUp } from '../../game/store';
import type { AwayReport } from '../../worker/protocol';
import { hrefFor, type Route } from '../navigation';
import type { StopKind } from '../../engine/playOn';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { MessageLog } from './MessageLog';
import { getAircraftType } from '../../data/aircraft';
import { liveryOf } from '../../engine/livery';
import { AircraftSide } from '../livery/AircraftSide';
import { usePlayer } from './usePlayer';

/** Real clock: shown on every screen while the game simulates the time the app was closed. */
export function CatchUpBanner() {
  const { t } = useTranslation();
  const { language } = useSettings();
  const catchingUp = useCatchingUp();
  if (!catchingUp) return null;
  if (catchingUp.playing) {
    // Turn-based "play on" (2026-12-19).
    return (
      <p className="notice notice--planned catchup" role="status">
        {t('playOn.running', { to: formatGameDate(language, toDate(catchingUp.to), false) })}{' '}
        <button type="button" className="button button--small" onClick={stopPlaying}>
          {t('playOn.stop')}
        </button>
      </p>
    );
  }
  return (
    <p className="notice notice--planned catchup" role="status">
      {t('away.catchingUp', {
        from: formatGameDate(language, toDate(catchingUp.from), false),
        to: formatGameDate(language, toDate(catchingUp.to), false),
      })}
    </p>
  );
}

/** Real clock: "While you were away": time missed, cash change, results and the messages of that time. */
export function AwayReportPanel() {
  const { t } = useTranslation();
  const { language } = useSettings();
  const world = useGameWorld();
  const report = useAwayReport();
  if (!report) return null;
  const hours = (report.to - report.from) / 60;
  const cashChange = report.cashAfter.amount - report.cashBefore.amount;
  const money = (amount: number) => formatMoney(language, { amount, currency: report.cashAfter.currency });
  return (
    <Panel title={t(report.played ? 'playOn.title' : 'away.title')} code={report.played ? 'PLAY' : 'AWAY'} className="panel--wide">
      {report.played && <PlayedReasons played={report.played} messages={report.messages} />}
      <p className="lead">
        {report.played
          ? t('playOn.days', { count: Math.round(hours / 24) })
          : hours < 48
            ? t('away.hours', { count: Math.round(hours) })
            : t('away.days', { count: Math.round(hours / 24) })}{' '}
        <span className="muted mono small">
          {formatGameDate(language, toDate(report.from), true)} → {formatGameDate(language, toDate(report.to), true)}
        </span>
      </p>
      <dl className="facts">
        <dt>{t('away.flights')}</dt>
        <dd className="mono">{formatNumber(language, report.flights)}</dd>
        <dt>{t('away.pax')}</dt>
        <dd className="mono">{formatNumber(language, Math.round(report.pax))}</dd>
        <dt>{t('away.revenue')}</dt>
        <dd className="mono">{money(report.revenue)}</dd>
        <dt>{t('away.result')}</dt>
        <dd className={`mono ${report.result >= 0 ? 'text--normal' : 'text--warning'}`}>{money(report.result)}</dd>
        <dt>{t('away.cash')}</dt>
        <dd className={`mono ${cashChange >= 0 ? 'text--normal' : 'text--warning'}`}>
          {money(report.cashBefore.amount)} → {money(report.cashAfter.amount)}
        </dd>
      </dl>
      {report.played ? (
        // The same messages are in the log below: here only on request (2026-12-28).
        <details>
          <summary className="small">{t('playOn.messages')}</summary>
          <MessageLog messages={[...report.messages].reverse()} world={world} limit={40} grouped />
        </details>
      ) : report.messages.length > 0 && <MessageLog messages={[...report.messages].reverse()} world={world} limit={40} grouped />}
      {!report.played && <p className="muted small">{t('away.note')}</p>}
      <button type="button" className="button button--primary" onClick={dismissAwayReport}>
        {t('away.close')}
      </button>
    </Panel>
  );
}

/** An aircraft that has just joined the fleet, in the livery it wears. */
function Arrived({ registrations }: { registrations: string[] }) {
  const { t } = useTranslation();
  const { game, airline } = usePlayer();
  const aircraft = game && airline ? Object.values(game.aircraft).filter((a) => a.airlineId === airline.id && registrations.includes(a.registration)).slice(0, 3) : [];
  if (!aircraft.length || !airline) return null;
  return (
    <div className="arrived">
      {aircraft.map((a) => (
        <a key={a.id} className="arrived__plane" href={hrefFor('plane', { id: a.id })}>
          <AircraftSide livery={liveryOf(airline, a)} typeId={a.typeId} className="fleet-side" />
          <span>{t('playOn.arrived', { type: getAircraftType(a.typeId).name, registration: a.registration })}</span>
        </a>
      ))}
    </div>
  );
}

/** Where each reason is dealt with. */
const REASON_LINK: Partial<Record<StopKind, { route: Route; query?: Record<string, string> }>> = {
  proposal: { route: 'management' },
  board: { route: 'board' },
  union: { route: 'crews' },
  fleet: { route: 'fleet' },
  deadline: { route: 'charter' },
  meeting: { route: 'management', query: { show: 'meeting' } },
  report: { route: 'report' },
};

/** Why "play on" stopped: each reason the player chose, or the weeks ran out, or the player pressed Stop. */
function PlayedReasons({ played, messages }: { played: NonNullable<AwayReport['played']>; messages: AwayReport['messages'] }) {
  const { t } = useTranslation();
  const world = useGameWorld();
  const ids = new Set(played.stops.flatMap((r) => r.messages ?? []));
  const causes = messages.filter((m) => ids.has(m.id));
  return (
    <div>
      {played.stops.length > 0 ? (
        <>
          <p className="lead">{t('playOn.stoppedFor')}</p>
          <ul className="action-list">
            {played.stops.map((r) => (
              <li key={r.kind} className={`action-list__item action-list__item--${r.kind === 'warning' ? 'warning' : 'caution'}`}>
                <span className={`dot dot--${r.kind === 'warning' ? 'warning' : 'caution'}`} aria-hidden="true" />
                <span className="action-list__text">{t(`playOn.reason.${r.kind === 'fleet' && !r.messages?.length ? 'lease' : r.kind}`, { count: r.count })}</span>
                {REASON_LINK[r.kind] && (
                  <a className="button button--small" href={hrefFor(REASON_LINK[r.kind]!.route, REASON_LINK[r.kind]!.query)}>
                    {t('overview.open')}
                  </a>
                )}
              </li>
            ))}
          </ul>
          <Arrived registrations={causes.filter((m) => m.kind === 'delivered').map((m) => String(m.params.registration))} />
          {causes.length > 0 && <MessageLog messages={[...causes].reverse()} world={world} limit={10} />}
        </>
      ) : (
        <p className="lead">{t(played.stopped ? 'playOn.youStopped' : 'playOn.ranOut')}</p>
      )}
      <p className="small">
        <a href={hrefFor('settings')}>{t('playOn.change')}</a>
      </p>
    </div>
  );
}
