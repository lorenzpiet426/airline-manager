// What the airports you fly to are planning and building themselves, and your say in it (2026-12-29, engine/airportWorks.ts).
import { useEffect, useState } from 'react';
import { WORK_RULES } from '../../data/airportProjects';
import { approval, concerns, roomAt, sayAt, type Stance } from '../../engine/airportWorks';
import { payValueYear, workOutlook } from '../../engine/hubMgmt';
import type { AirportWork } from '../../engine/state';
import { toDate } from '../../engine/time';
import { formatMonthYear, formatNumber } from '../../i18n/format';
import { hrefFor } from '../navigation';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { useTools, type Props } from './Gates';
import { workLabel } from './workName';
import { Note } from '../components/Note';

type Tools = ReturnType<typeof useTools>;
const pct = (x: number) => `${Math.round(x * 100)} %`;

/** Plan, decision, building, opening: where it stands. */
function Steps({ w, tools }: { w: AirportWork; tools: Tools }) {
  const { t, language } = tools;
  const when = (at: number) => formatMonthYear(language, toDate(at));
  const done = w.status === 'planned' ? 0 : w.status === 'building' ? 1 : w.status === 'open' ? 3 : 1;
  const steps: [string, string][] = [
    [t(w.courts && w.status === 'planned' ? 'works.court' : 'works.decision'), w.decisionAt ? when(w.decisionAt) : t('works.done')],
    ...(w.status === 'refused' ? [] : [[t('works.building'), w.buildFrom && w.decisionAt ? when(w.buildFrom) : w.status === 'planned' ? '' : t('works.now')] as [string, string], [t('works.opening'), when(w.opensAt)] as [string, string]]),
  ];
  return (
    <ol className="works__steps">
      {steps.map(([label, at], i) => (
        <li key={label} className={i < done ? 'is-done' : i === done ? 'is-now' : ''}>
          <span className="small">{label}</span>
          <span className="small mono">{at}</span>
        </li>
      ))}
    </ol>
  );
}

function Work({ w, tools, ...p }: Props & { w: AirportWork; tools: Tools }) {
  const { t, language, book, run } = tools;
  const { game, world, airline } = p;
  const [share, setShare] = useState<number>(WORK_RULES.payShares[1]);
  const [paying, setPaying] = useState(false);
  useEffect(() => setPaying(false), [w.id, w.status]);
  const station = p.airportId === w.airportId;
  const o = workOutlook(game, world, airline, w);
  const said = w.says?.[airline.id];
  const stake = airline.workStakes?.find((s) => s.workId === w.id);
  const say = sayAt(game, world, airline, w.airportId);
  const code = world.airportById.get(w.airportId)?.iata ?? w.airportId;
  const stance = (x: Stance, sh?: number) => run({ type: 'AirportStance', airlineId: airline.id, payload: { workId: w.id, stance: x, ...(sh ? { share: sh } : {}) } });
  return (
    <div className="pier">
      <strong>
        {code} · {workLabel(t, w.kind, w.name)}
      </strong>
      <Steps w={w} tools={tools} />
      {w.status === 'refused' ? (
        <p className="small">{t('works.refused')}</p>
      ) : (
        <p className="small">
          {t('works.brings', { slots: w.slots ? t('works.slots', { pct: pct(w.slots) }) : '', gates: w.gates ? t('works.gates', { count: w.gates }) : '', rise: pct(w.rise), cost: book(w.usd) })}
        </p>
      )}
      {w.slip?.known && <p className="small text--caution">{t('works.late', { count: w.slip.months, percent: Math.round(w.slip.dearer * 100) })}</p>}
      {(w.status === 'planned' || w.status === 'building') && (
        <dl className="facts facts--compact">
          <dt>{t('works.charges')}</dt>
          <dd className="mono">{book(stake ? 0 : -o.charges)}</dd>
          {o.room > 0 && (
            <>
              <dt>{t('works.room')}</dt>
              <dd className="mono">{book(o.room)}</dd>
            </>
          )}
          {o.rivals > 0 && (
            <>
              <dt>{t('works.rivals')}</dt>
              <dd className="mono">{book(-o.rivals)}</dd>
            </>
          )}
          <dt>
            <strong>{t('works.net')}</strong>
          </dt>
          <dd className={`mono ${o.net + (stake ? o.charges : 0) >= 0 ? 'text--normal' : 'text--warning'}`}>
            <strong>{book(o.net + (stake ? o.charges : 0))}</strong>
          </dd>
        </dl>
      )}
      {w.status === 'planned' && (
        <p className="small">{t('works.odds', { odds: pct(approval(game, world, w)), weight: formatNumber(language, say.weight * 100, 0), share: formatNumber(language, say.share * 100, 0) })}</p>
      )}
      {stake ? (
        <p className="small">{t('works.stake', { share: pct(stake.share), usd: book(stake.usd), paid: book(stake.paidUsd) })}</p>
      ) : (
        w.status === 'planned' && (
          <>
            <div className="button-row">
              {(['support', 'oppose'] as const).map((s) => (
                <button key={s} type="button" className="button button--small" aria-pressed={said === s} onClick={() => stance(said === s ? 'none' : s)}>
                  {t(said === s ? `works.is.${s}` : `works.do.${s}`)}
                </button>
              ))}
              {station && (
                <button type="button" className="button button--small" aria-expanded={paying} onClick={() => setPaying(!paying)}>
                  {t('works.do.pay')}
                </button>
              )}
            </div>
            {paying && (
              <>
                <Segmented label={t('works.share')} value={String(share)} options={WORK_RULES.payShares.map((s) => ({ value: String(s), label: pct(s) }))} onChange={(s) => setShare(Number(s))} />
                <p className="small">{t('works.payText', { usd: book(w.usd * share), now: book(w.usd * share * WORK_RULES.payFirst), years: WORK_RULES.waiverYears, gates: Math.round(w.gates * Math.min(1, share * WORK_RULES.gatesKept)) })}</p>
                <p className="small">
                  {t('works.payNet')}{' '}
                  <strong style={{ whiteSpace: 'nowrap' }} className={`mono ${payValueYear(w, o, share) >= 0 ? 'text--normal' : 'text--warning'}`}>{book(payValueYear(w, o, share))}</strong>
                </p>
                <button type="button" className="button button--small button--primary" onClick={() => stance('pay', share)}>
                  {t('works.sign', { share: pct(share) })}
                </button>
              </>
            )}
          </>
        )
      )}
    </div>
  );
}

export function AirportPlans(p: Props) {
  const tools = useTools(p.game, p.airline);
  const { t, error, language } = tools;
  const [all, setAll] = useState(false);
  const works = p.game.airportWorks ?? [];
  const open = (w: AirportWork) => w.status === 'planned' || w.status === 'building';
  const recent = (w: AirportWork) => open(w) || p.game.time - (w.endedAt ?? 0) < 2 * 365 * 1440;
  const here = works.filter((w) => w.airportId === p.airportId && recent(w));
  const elsewhere = works.filter((w) => w.airportId !== p.airportId && open(w) && concerns(p.game, p.airline, w.airportId));
  const world = works.filter((w) => open(w) && !here.includes(w) && !elsewhere.includes(w)).sort((a, b) => a.opensAt - b.opensAt);
  const room = roomAt(p.game, p.airportId);
  return (
    <Panel title={t('works.title')} className="panel--wide">
      <Note>{t('works.intro')}</Note>
      {room && <p className="small">{t('works.since', { slots: pct(room.slots), gates: room.gates, rise: pct(room.charges) })}</p>}
      {!here.length && <p>{t('works.none')}</p>}
      {here.length > 0 && (
        <div className="services">
          {here.map((w) => (
            <Work key={w.id} {...p} w={w} tools={tools} />
          ))}
        </div>
      )}
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
      {elsewhere.length > 0 && (
        <details>
          <summary>{t('works.elsewhere', { count: elsewhere.length })}</summary>
          <div className="services">
            {elsewhere.map((w) => (
              <Work key={w.id} {...p} w={w} tools={tools} />
            ))}
          </div>
        </details>
      )}
      {world.length > 0 && (
        <details onToggle={(e) => setAll(e.currentTarget.open)}>
          <summary>{t('works.world', { count: world.length })}</summary>
          {all && (
            <ul className="plain-list">
              {world.map((w) => (
                <li key={w.id} className="small">
                  <a href={hrefFor('map', { airport: w.airportId })}>{p.world.airportById.get(w.airportId)?.city}</a>: {workLabel(t, w.kind, w.name)}, {t(w.status === 'planned' ? 'works.lineP' : 'works.lineB', { date: formatMonthYear(language, toDate(w.status === 'planned' ? w.decisionAt! : w.opensAt)) })}
                </li>
              ))}
            </ul>
          )}
        </details>
      )}
    </Panel>
  );
}
