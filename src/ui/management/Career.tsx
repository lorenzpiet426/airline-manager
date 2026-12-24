// The people behind the departments (2026-12-24): personality, requests (raise, another airline's offer), what the CEO can
// do for a head (course, executive board, another department), their history, and former heads.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CHIEF_AREA } from '../../data/careers';
import { DEPARTMENTS, type Department } from '../../data/managers';
import { attitudeKnown, chiefProblem, passedOver, slighted, trainingUsd, traitsOf } from '../../engine/careers';
import type { Command, CommandError } from '../../engine/commands';
import { salaryUsdNow } from '../../engine/managers';
import type { Airline, CareerEvent, GameState, HeadRequest, Manager } from '../../engine/state';
import { MINUTES_PER_DAY, toDate, yearOf } from '../../engine/time';
import { strained } from '../../engine/teams';
import type { EngineWorld } from '../../engine/world';
import { sendCommand } from '../../game/store';
import { formatGameDate } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { useMoney } from './ProposalCard';
import { Panel } from '../components/Panel';
import { hrefFor } from '../navigation';

interface Props {
  game: GameState;
  world: EngineWorld;
  airline: Airline;
  /** US dollars in the book currency. */
  fmt: (usd: number) => string;
}

function useRun() {
  const [error, setError] = useState<CommandError | null>(null);
  return { error, run: (c: Command) => void sendCommand(c).then((r) => setError(r.ok ? null : r.error)) };
}

/** Personality chips: how they decide, and what they are like to work with once that is known. */
export function TraitChips({ m, time }: { m: Manager; time: number }) {
  const { t } = useTranslation();
  const { style, attitude } = traitsOf(m);
  return (
    <>
      <span className="chip" title={t(`career.style.${style ?? 'balanced'}.does`)}>{t(`career.style.${style ?? 'balanced'}.name`)}</span>
      {attitudeKnown(m, time) && <span className="chip" title={t(`career.attitude.${attitude ?? 'easygoing'}.does`)}>{t(`career.attitude.${attitude ?? 'easygoing'}.name`)}</span>}
    </>
  );
}

function Request({ r, m, world, airline, game, fmt, link }: Props & { r: HeadRequest; m: Manager; link?: boolean }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { error, run } = useRun();
  const pay = (salaryUsd: number) => fmt(salaryUsdNow(world, airline, { ...m, salaryUsd }, game.time));
  const pct = Math.round((r.payUsd / m.salaryUsd - 1) * 100);
  return (
    <div className="notice">
      <p className="small">
        {link ? <a href={hrefFor('management', { dept: r.dept })}><strong>{m.name}</strong></a> : <strong>{m.name}</strong>} ({t(`mgmt.dept.${r.dept}`)}):{' '}
        {t(r.kind === 'raise' ? 'career.asksRaise' : r.from ? 'career.hasOfferFrom' : 'career.hasOffer', { from: r.from, pay: pay(r.payUsd), now: pay(m.salaryUsd), pct })}
      </p>
      <div className="direction-buttons">
        {(['agree', 'half', 'refuse'] as const).map((how) => (
          <button key={how} type="button" className={`button button--small ${how === 'agree' ? 'button--primary' : ''}`} onClick={() => run({ type: 'AnswerHead', airlineId: airline.id, payload: { id: r.id, how } })}>
            {t(`career.answer.${r.kind}.${how}`, { pay: pay(how === 'half' ? (m.salaryUsd + r.payUsd) / 2 : r.payUsd) })}
          </button>
        ))}
      </div>
      <p className="small muted">{t(`career.answerNote.${r.kind}`, { date: formatGameDate(language, toDate(r.until), false) })}</p>
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
    </div>
  );
}

/** All heads waiting for an answer, on the Management overview. */
export function RequestsPanel(given: Omit<Props, 'fmt'>) {
  const { t } = useTranslation();
  const { fmt } = useMoney(given.game, given.airline);
  const props = { ...given, fmt };
  const mg = props.airline.mgmt!;
  const open = (mg.requests ?? []).filter((r) => mg.heads[r.dept]?.id === r.managerId);
  if (!open.length) return null;
  return (
    <Panel title={t('career.requests')} code="ASK" className="panel--wide">
      {open.map((r) => (
        <Request key={r.id} {...props} r={r} m={mg.heads[r.dept]!} link />
      ))}
    </Panel>
  );
}

function useEventText() {
  const { t } = useTranslation();
  return (e: CareerEvent) => {
    const p = e.params ?? {};
    const dept = (x: unknown) => (x ? t(`mgmt.dept.${x}`) : '');
    return t(`career.event.${e.what}${e.what === 'notice' && p.to ? 'To' : ''}`, { ...p, deptName: dept(p.dept), fromName: dept(p.from), toName: e.what === 'moved' ? dept(p.to) : p.to, chiefName: p.chief ? t(`career.chief.${p.chief}`) : '' });
  };
}

/** The person: personality, requests, notice, what can be done for them, and their history here. */
export function PersonPanel({ dept, ...props }: Props & { dept: Department }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { error, run } = useRun();
  const eventText = useEventText();
  const { game, airline, fmt } = props;
  const mg = airline.mgmt!;
  const m = mg.heads[dept];
  const [target, setTarget] = useState<Department | ''>('');
  const former = [...(mg.alumni ?? [])].reverse().filter((a) => a.dept === dept).slice(0, 4);
  const date = (at: number) => formatGameDate(language, toDate(at), false);
  if (!m && !former.length) return null;
  const known = !!m && attitudeKnown(m, game.time);
  const { style, attitude } = m ? traitsOf(m) : { style: null, attitude: null };
  const request = m && mg.requests?.find((r) => r.managerId === m.id);
  const problem = m && !m.chief ? chiefProblem(game, airline, m) : null;
  const sour = m && !m.chief && !problem ? passedOver(airline, m) : [];
  const empty = DEPARTMENTS.filter((d) => d !== dept && !mg.heads[d]);
  const trained = m?.trainedAt !== undefined && game.time - m.trainedAt < 365 * MINUTES_PER_DAY;
  return (
    <Panel title={t('career.title')} code="PERS">
      {m && (
        <>
          {request && <Request {...props} r={request} m={m} />}
          {m.notice && <p className="notice notice--error small">{t(m.notice.why === 'retired' ? 'career.retires' : m.notice.to ? 'career.leavesTo' : 'career.leaves', { name: m.name, date: date(m.notice.at), to: m.notice.to })}</p>}
          {slighted(m, game.time) && !m.notice && <p className="small text--caution">{t('career.sour', { name: m.name })}</p>}
          {m.acting && (
            <div className="notice">
              <p className="small">{t('team.actingText', { name: m.name })}</p>
              <div className="direction-buttons">
                <button type="button" className="button button--small button--primary" onClick={() => run({ type: 'ConfirmHead', airlineId: airline.id, payload: { dept } })}>
                  {t('team.confirm')}
                </button>
              </div>
            </div>
          )}
          <p className="small">
            <strong>{t(`career.style.${style ?? 'balanced'}.name`)}:</strong> {t(`career.style.${style ?? 'balanced'}.does`)}
          </p>
          <p className="small">
            {known ? (
              <>
                <strong>{t(`career.attitude.${attitude ?? 'easygoing'}.name`)}:</strong> {t(`career.attitude.${attitude ?? 'easygoing'}.does`)}
              </>
            ) : (
              <span className="muted">{t('career.unknown')}</span>
            )}
          </p>
          {m.chief && <p className="small text--normal">{t('career.isChief', { chief: t(`career.chief.${m.chief}`), area: DEPARTMENTS.filter((d) => d !== dept && CHIEF_AREA[d] === m.chief).map((d) => t(`mgmt.dept.${d}`)).join(', ') })}</p>}
          {!m.notice && !m.acting && (
            <>
              <div className="direction-buttons">
                <button type="button" className="button button--small" disabled={trained} onClick={() => run({ type: 'TrainHead', airlineId: airline.id, payload: { dept } })}>
                  {trained ? t('career.trained', { date: date(m.trainedAt!) }) : t('career.train', { cost: fmt(trainingUsd(game)) })}
                </button>
                {!m.chief && !problem && (
                  <button type="button" className="button button--small" onClick={() => run({ type: 'PromoteHead', airlineId: airline.id, payload: { dept } })}>
                    {t('career.promote', { chief: t(`career.chief.${CHIEF_AREA[dept]}`) })}
                  </button>
                )}
              </div>
              <p className="small muted">
                {t('career.trainNote')} {!m.chief && t(problem ? `career.promoteNot.${problem}` : 'career.promoteNote', { chief: t(`career.chief.${CHIEF_AREA[dept]}`) })}
                {sour.length > 0 && ` ${t('career.passedOver', { names: sour.map((x) => x.name).join(', ') })}`}
              </p>
              {empty.length > 0 && (
                <div className="direction-buttons">
                  <select className="input career-move" aria-label={t('career.move')} value={target} onChange={(e) => setTarget(e.target.value as Department)}>
                    <option value="">{t('career.moveTo')}</option>
                    {empty.map((d) => (
                      <option key={d} value={d}>
                        {t(`mgmt.dept.${d}`)}
                      </option>
                    ))}
                  </select>
                  <button type="button" className="button button--small" disabled={!target} onClick={() => target && run({ type: 'MoveHead', airlineId: airline.id, payload: { dept, to: target } })}>
                    {t('career.move')}
                  </button>
                  <span className="small muted">{t('career.moveNote')}</span>
                </div>
              )}
            </>
          )}
          {!!m.career?.length && (
            <ul className="small career-events">
              {[...m.career].reverse().slice(0, 8).map((e, i) => (
                <li key={i}>
                  <span className="mono muted">{date(e.at)}</span> {eventText(e)}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {former.length > 0 && (
        <>
          <p className="field__label">{t('career.former')}</p>
          <ul className="small career-events">
            {former.map((a) => (
              <li key={a.id}>
                <span className="mono muted">{a.hiredAt !== undefined ? `${yearOf(a.hiredAt)}–` : ''}{yearOf(a.leftAt)}</span> {a.name} <span className="mono text--caution">{'★'.repeat(a.skill)}</span> · {t(`career.why.${a.why}${a.to ? 'To' : ''}`, { to: a.to })}
              </li>
            ))}
          </ul>
        </>
      )}
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
    </Panel>
  );
}

/** On the department's card: a request waiting, notice given, or a seat on the executive board. */
export function CareerChip({ airline, m }: { airline: Airline; m: Manager }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  if (airline.mgmt!.requests?.some((r) => r.managerId === m.id)) return <span className="chip chip--caution">{t('career.asks')}</span>;
  if (m.notice) return <span className="chip chip--warning">{t('career.leavesOn', { date: formatGameDate(language, toDate(m.notice.at), false) })}</span>;
  if (m.acting) return <span className="chip chip--caution">{t('team.acting')}</span>;
  const team = airline.mgmt!.teams?.[m.dept];
  if (strained(team)) return <span className="chip chip--caution">{t('team.strained')}</span>;
  return m.chief ? <span className="chip chip--normal">{t(`career.chief.${m.chief}`)}</span> : null;
}
