// Aircraft still in development (2026-12-22): where the maker's programme stands, when the type is expected, and what a
// launch customer pays. Only what the public knows is shown: announced delays, not the ones still to come.
import { useTranslation } from 'react-i18next';
import { LAUNCH_DISCOUNT, programmeOfType } from '../../data/programmes';
import { launchFactor, programmeView, type ProgrammeView } from '../../engine/programmes';
import type { GameState } from '../../engine/state';
import { addMonths, simTime, toDate, type SimTime } from '../../engine/time';
import { formatMonthYear } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Note } from '../components/Note';

const month = (ym: string): SimTime => {
  const [y, m] = ym.split('-').map(Number);
  return simTime(y!, m!, 1);
};

/** The programme view in a game, or the plan as published when no game is open. */
export function useProgramme(game: GameState | null | undefined, typeId: string): ProgrammeView | null {
  if (!programmeOfType.has(typeId)) return null;
  return programmeView(game?.seed ?? 0, typeId, game?.time ?? simTime(2026, 11, 1));
}

const chip = (stage: string) => (stage === 'cancelled' || stage === 'shelved' ? 'chip--warning' : stage === 'inService' ? 'chip--normal' : 'chip--planned');

/** One line on an order card: stage, expected entry into service, announced delay, launch-customer price. */
export function ProgrammeNote({ game, typeId }: { game: GameState; typeId: string }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const v = useProgramme(game, typeId);
  if (!v || v.stage === 'inService') return null;
  const off = Math.round((1 - launchFactor(game, typeId)) * 100);
  return (
    <div className="notice small">
      <p>
        <span className={`chip ${chip(v.stage)}`}>{t(`programme.stage.${v.stage}`)}</span>{' '}
        {t('programme.expected', { date: formatMonthYear(language, toDate(v.expectedEis)) })}
        {v.delayMonths > 0 && ` · ${t('programme.delayed', { count: v.delayMonths })}`}
        {off > 0 && ` · ${t('programme.launchCustomer', { pct: off })}`}
      </p>
      <p className="muted">{t('programme.risk')}</p>
    </div>
  );
}

/** The programme's stages for the aircraft encyclopedia. */
export function ProgrammePanelBody({ game, typeId }: { game: GameState | null | undefined; typeId: string }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const v = useProgramme(game, typeId);
  if (!v) return null;
  const p = v.programme;
  const tl = v.timeline;
  const now = game?.time ?? simTime(2026, 11, 1);
  // Stages not reached yet: the maker's plan as the public knows it (a slipped launch, announced delays).
  const known = (at: SimTime, planned: string) => (at <= now ? at : addMonths(month(planned) + v.knownShift, v.delayMonths));
  const stages: [string, SimTime, boolean][] = [
    ['launch', tl.launch <= now ? tl.launch : month(p.launch), tl.launch <= now],
    ['firstFlight', known(tl.firstFlight, p.firstFlight), tl.firstFlight <= now],
    ['certified', known(tl.certified, p.certified), tl.certified <= now],
    ['eis', tl.eis <= now ? tl.eis : v.expectedEis, tl.eis <= now],
  ];
  const ended = v.stage === 'cancelled' || v.stage === 'shelved';
  return (
    <>
      <p>
        <span className={`chip ${chip(v.stage)}`}>{t(`programme.stage.${v.stage}`)}</span>{' '}
        {p.workingName && <span className="muted small">{t('programme.workingName')}</span>}
      </p>
      <ul className="plain-list programme-stages">
        {stages.map(([k, at, done]) => (
          <li key={k} className={done ? 'programme-stages__done' : ''}>
            <span>{done ? '✓' : '○'}</span> {t(`programme.step.${k}`)}{' '}
            <span className="mono">{ended && !done ? '—' : `${done ? '' : t('programme.around')} ${formatMonthYear(language, toDate(at))}`}</span>
          </li>
        ))}
      </ul>
      {ended && tl.cancelledAt !== null && <p className="small">{t(`programme.ended.${v.stage}`, { date: formatMonthYear(language, toDate(tl.cancelledAt)) })}</p>}
      {v.delayMonths > 0 && !ended && <p className="small">{t('programme.delayed', { count: v.delayMonths })}</p>}
      <Note>
        {t('programme.explain', { first: Math.round(LAUNCH_DISCOUNT.beforeFirstFlight * 100), later: Math.round(LAUNCH_DISCOUNT.beforeService * 100) })}
      </Note>
    </>
  );
}
