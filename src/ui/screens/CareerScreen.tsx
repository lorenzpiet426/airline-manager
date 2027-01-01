import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { jobFacts, OFFER, payFactor, RUNGS, STANDING, type Rung } from '../../data/jobs';
import { CEO_SALARY_EUR_MONTH, CEO_SHARES_EUR_YEAR } from '../../data/shares';
import { TAKEOVERS } from '../../data/takeovers';
import { careerRecord } from '../../engine/board';
import { interviewChance, jobOffers, ladder, standing, type LadderRow, type StandingPart } from '../../engine/jobs';
import { fleetNow } from '../../engine/rivalFleets';
import { playerWealth } from '../../engine/shares';
import type { Airline, GameState } from '../../engine/state';
import { startOfDay, toDate } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { sendCommand, startNextJob } from '../../game/store';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { DivergingBars } from '../charts/Bars';
import { Note } from '../components/Note';
import { Panel } from '../components/Panel';
import { ShortList, ShortRow } from '../components/ShortList';
import { TailFin } from '../components/TailFin';
import { useEngineWorld } from '../game/useEngineWorld';
import { useParentAirline } from '../game/usePlayer';
import { hrefFor } from '../navigation';

const PARTS: readonly StandingPart[] = ['years', 'margin', 'size', 'board', 'awards', 'dismissed'];
const MAX: Partial<Record<StandingPart, number>> = { years: STANDING.yearsMax, margin: STANDING.margin, size: STANDING.size, board: STANDING.board, awards: STANDING.awardMax };

/** Your career as CEO (2027-01-01): what other airlines think of you, who would hire you, and the jobs so far. */
export function CareerScreen() {
  const { t } = useTranslation();
  const { game, airline } = useParentAirline();
  const world = useEngineWorld();
  if (!game || !airline)
    return (
      <div className="screen">
        <h1 className="screen__title">{t('nav.career')}</h1>
        <Panel>
          <p className="muted">{t('fleet.noGame')}</p>
          <a href={hrefFor('new')} className="button button--primary">{t('ops.newGame')}</a>
        </Panel>
      </div>
    );
  return (
    <div className="screen">
      <h1 className="screen__title">{t('nav.career')}</h1>
      <div className="grid">
        {world ? <Ladder game={game} airline={airline} world={world} /> : <JobsSoFar game={game} airline={airline} />}
      </div>
    </div>
  );
}

function useAirlineFacts(game: GameState, world: EngineWorld) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const billions = (eur: number) => t('ladder.bn', { n: formatNumber(language, eur / 1e9, 1) });
  return (id: string) => {
    const real = world.realAirlines!.byId.get(id)!;
    const scenario = TAKEOVERS[id]!;
    const hub = world.airportById.get(scenario.hubId ?? real.hubs[0]!)!;
    const f = jobFacts(id);
    const job = scenario.job;
    const routes = world.realAirlines!.routesOf(id).filter((r) => r.a === hub.id || r.b === hub.id).length;
    const pay = payFactor(id) * (CEO_SALARY_EUR_MONTH * 12 + CEO_SHARES_EUR_YEAR);
    return {
      real, name: real.name.replace(/ (International Air Lines|Israel Airlines Ltd\.?)$/, ''), hub, fleet: fleetNow(game.ai, real), routes, revenue: billions(f.revenueEur), fy: f.fy,
      margin: f.margin === undefined ? '–' : `${formatNumber(language, f.margin * 100, 1)} %`,
      owner: job ? (job.owner === 'public' ? t('directors.owner.public') : job.stake ? t('ladder.ownerStake', { name: job.ownerName, share: formatNumber(language, job.stake * 100) }) : job.ownerName) : 'Lufthansa Group',
      pay: formatMoney(language, { amount: Math.round(pay / 1e4) * 1e4, currency: 'EUR' }),
    };
  };
}

function Ladder({ game, airline, world }: { game: GameState; airline: Airline; world: EngineWorld }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const facts = useAirlineFacts(game, world);
  const day = startOfDay(game.time);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const s = useMemo(() => standing(game), [day, game.career, game.dismissed, airline.board?.confidence]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rows = useMemo(() => ladder(game, world, s), [s, world, game.career]);
  const wanted = game.dismissed ? jobOffers(game, world) : [];
  const [sure, setSure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const date = (time: number) => formatGameDate(language, toDate(time), false);
  const quiet = game.options.sandbox || !!game.goal;
  const answer = (realId: string, yes: boolean) => void sendCommand({ type: 'AnswerJob', airlineId: airline.id, payload: { realId, yes } });
  const start = async (realId: string) => {
    setBusy(true);
    setError(null);
    const r = await startNextJob({ realId });
    setBusy(false);
    if (r.ok) window.location.hash = hrefFor('ops');
    else setError(r.error);
  };
  const talks = game.dismissed ? rows.filter((r) => wanted.includes(r.id)) : rows.filter((r) => r.offer);
  const sign = (r: LadderRow) => {
    const name = facts(r.id).name;
    return sure === r.id ? (
      <div className="ladder__sure">
        <p>{t(game.dismissed ? 'ladder.sureNoJob' : airline.realId ? 'ladder.sureReal' : 'ladder.sure', { name, old: airline.name })}</p>
        <div className="toolbar-row toolbar-row--start">
          <button type="button" className="button button--primary" disabled={busy} onClick={() => void start(r.id)}>{t(busy ? 'ladder.starting' : 'ladder.sign', { name })}</button>
          <button type="button" className="button" disabled={busy} onClick={() => setSure(null)}>{t('common.cancel')}</button>
        </div>
      </div>
    ) : (
      <div className="toolbar-row toolbar-row--start">
        <button type="button" className="button button--primary" onClick={() => setSure(r.id)}>{t('ladder.take')}</button>
        {!game.dismissed && <button type="button" className="button" onClick={() => answer(r.id, false)}>{t('ladder.decline')}</button>}
      </div>
    );
  };
  return (
    <>
      {game.dismissed && (
        <Panel className="panel--wide" title={t('ladder.noJob')}>
          <p>{t(talks.length ? 'ladder.noJobOffers' : 'ladder.noJobNone')}</p>
          <div className="toolbar-row toolbar-row--start">
            <a href={hrefFor('new', { career: '1' })} className={`button${talks.length ? '' : ' button--primary'}`}>{t('ladder.found')}</a>
          </div>
        </Panel>
      )}
      {talks.map((r) => {
        const f = facts(r.id);
        const o = r.offer;
        return (
          <Panel key={r.id} className="panel--wide" title={t(`ladder.talk.${game.dismissed ? 'offer' : o!.status}`, { name: f.name })}>
            <div className="ladder__talk">
              <TailFin primary={f.real.colors.primary} secondary={f.real.colors.secondary} code={f.real.iata ?? ''} size={72} />
              <div>
                <p>{t(`ladder.text.${game.dismissed ? 'noJob' : o!.status}`, { name: f.name, hub: f.hub.city, date: o ? date(o.until) : '', chance: o?.status === 'called' ? formatNumber(language, Math.round(interviewChance(r.rung, s) * 20) * 5) : '' })}</p>
                <FactList id={r.id} facts={facts} />
                {(game.dismissed || o!.status === 'offer') && sign(r)}
                {o?.status === 'called' && !game.dismissed && (
                  <div className="toolbar-row toolbar-row--start">
                    <button type="button" className="button button--primary" onClick={() => answer(r.id, true)}>{t('ladder.interview')}</button>
                    <button type="button" className="button" onClick={() => answer(r.id, false)}>{t('ladder.notInterested')}</button>
                  </div>
                )}
                {error && sure === r.id && <p className="form-error text--warning">{t(`errors.${error}`)}</p>}
              </div>
            </div>
          </Panel>
        );
      })}
      <Panel title={t('ladder.standing')}>
        <p>
          <span className="bignum mono">{formatNumber(language, s.points)}</span> <span className="muted small">/ 100</span>
        </p>
        <Note>{t('ladder.standingNote')}</Note>
        <DivergingBars
          label={t('ladder.standing')}
          rows={PARTS.filter((p) => s.parts[p] !== undefined).map((p) => ({
            key: p, label: t(`ladder.part.${p}`), // Share of what this part can give, so that a full bar means full points.
            value: s.parts[p]! / (MAX[p] ?? STANDING.margin),
            text: `${s.parts[p]! < 0 ? '−' : ''}${formatNumber(language, Math.abs(s.parts[p]!))}${MAX[p] ? ` / ${MAX[p]}` : ''}`,
          }))}
        />
        <dl className="facts facts--compact">
          <dt>{t('directors.years')}</dt>
          <dd>{formatNumber(language, s.years, 1)}</dd>
          <dt>{t('ladder.recentMargin')}</dt>
          <dd>{s.margin === null ? '–' : `${formatNumber(language, s.margin * 100, 1)} %`}</dd>
          <dt>{t('ladder.biggest')}</dt>
          <dd>{t('newGame.takeoverFleetValue', { count: s.aircraft })}</dd>
        </dl>
        {!game.dismissed && !quiet && (
          <label className="check">
            <input type="checkbox" checked={!game.career?.notLooking} onChange={(e) => void sendCommand({ type: 'SetLooking', airlineId: airline.id, payload: { looking: e.target.checked } })} />
            <span>{t('ladder.looking')}</span>
          </label>
        )}
        {quiet && <p className="small muted">{t('ladder.quiet')}</p>}
      </Panel>
      <JobsSoFar game={game} airline={airline} />
      <Panel title={t('ladder.title')} className="panel--wide">
        <Note>{t('ladder.note')}</Note>
        {([4, 3, 2, 1] as Rung[]).map((rung) => {
          const here = rows.filter((r) => r.rung === rung);
          if (!here.length) return null;
          const need = RUNGS[rung];
          const missing = here.find((r) => !r.current)?.missing ?? [];
          const ask = (key: 'standing' | 'aircraft' | 'years', n: number) => n > 0 && <li key={key} className={missing.includes(key) ? 'text--caution' : 'text--normal'}>{missing.includes(key) ? '○' : '✓'} {t(`ladder.need.${key}`, { count: n })}</li>;
          return (
            <section key={rung} className="ladder__rung">
              <h3>{t(`ladder.rung.${rung}`)}</h3>
              <ul className="ladder__needs small">{[ask('standing', need.standing), ask('years', need.years), ask('aircraft', need.aircraft)]}</ul>
              <ShortList
                items={here}
                empty=""
                head={[t('ladder.col.airline'), t('ladder.size'), t('ladder.col.revenue')]}
                row={(r) => {
                  const f = facts(r.id);
                  const chip = r.current ? ['normal', 'you'] : r.offer ? ['caution', r.offer.status] : r.vacant ? ['normal', 'vacant'] : r.former ? ['', 'former'] : null;
                  return (
                    <ShortRow
                      key={r.id}
                      title={<span className="ladder__name"><TailFin primary={f.real.colors.primary} secondary={f.real.colors.secondary} size={22} /> {f.name}</span>}
                      sub={f.hub.city}
                      chips={chip && <span className={`chip${chip[0] ? ` chip--${chip[0]}` : ''}`}>{t(`ladder.chip.${chip[1]}`)}</span>}
                      cells={[t('newGame.takeoverFleetValue', { count: f.fleet })]}
                      value={f.revenue}
                    >
                      <FactList id={r.id} facts={facts} />
                      {r.vacant && !r.offer && <p className="small">{t(r.missing.length ? 'ladder.vacantMissing' : game.career?.notLooking ? 'ladder.vacantQuiet' : 'ladder.vacantSoon')}</p>}
                      <a className="button button--small" href={hrefFor('airlines', { id: r.id })}>{t('ladder.more')}</a>
                    </ShortRow>
                  );
                }}
              />
            </section>
          );
        })}
        <p className="small muted">{t('ladder.vacancies', { weeks: Math.round(OFFER.decideDays / 7) })}</p>
      </Panel>
    </>
  );
}

function FactList({ id, facts }: { id: string; facts: ReturnType<typeof useAirlineFacts> }) {
  const { t } = useTranslation();
  const f = facts(id);
  return (
    <dl className="facts facts--compact">
      <dt>{t('newGame.takeoverHub')}</dt>
      <dd>{f.hub.city} ({f.hub.iata})</dd>
      <dt>{t('ladder.size')}</dt>
      <dd>{t('newGame.takeoverFleetValue', { count: f.fleet })}, {t('newGame.takeoverRoutesValue', { count: f.routes })}</dd>
      <dt>{t('ladder.figures', { year: f.fy })}</dt>
      <dd>{t('ladder.figuresValue', { revenue: f.revenue, margin: f.margin })}</dd>
      <dt>{t('directors.owners')}</dt>
      <dd>{f.owner}</dd>
      {f.real.alliance && (
        <>
          <dt>{t('airlines.alliance')}</dt>
          <dd>{f.real.alliance}</dd>
        </>
      )}
      <dt>{t('ladder.pay')}</dt>
      <dd>{t('ladder.payValue', { pay: f.pay })}</dd>
    </dl>
  );
}

function JobsSoFar({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const jobs = [...(game.career?.jobs ?? [])].reverse();
  const record = careerRecord(game.career);
  const pct = (v: number | null) => (v === null ? '–' : `${formatNumber(language, v * 100, 1)} %`);
  const date = (time: number) => formatGameDate(language, toDate(time), false);
  const medals = game.career?.medals ?? [];
  return (
    <Panel title={t('directors.career')}>
      <dl className="facts facts--compact">
        <dt>{t('directors.wealth')}</dt>
        <dd>
          {game.dismissed !== undefined
            ? formatMoney(language, { amount: Math.round(game.career?.wealthEur ?? 0), currency: 'EUR' })
            : formatMoney(language, { amount: Math.round(playerWealth(airline.equity)), currency: airline.currency })}
        </dd>
        {jobs.length > 0 && (
          <>
            <dt>{t('ladder.earlierYears')}</dt>
            <dd>{formatNumber(language, record.years, 1)}</dd>
          </>
        )}
      </dl>
      <ul className="plain-list small">
        {!game.dismissed && (
          <li>
            <strong>{airline.name}</strong> · {t('ladder.since', { date: date(airline.board?.since ?? airline.foundedAt) })}
          </li>
        )}
        {jobs.map((j) => (
          <li key={j.from}>
            <strong>{j.airline}</strong> · {date(j.from)} – {date(j.to)}
            {j.aircraft !== undefined && ` · ${t('newGame.takeoverFleetValue', { count: j.aircraft })}`} · {t('directors.marginShort', { value: pct(j.margin) })} · {t(`directors.reason.${j.reason}`)}
          </li>
        ))}
      </ul>
      {medals.length > 0 && (
        <>
          <h3 className="small">{t('goals.medals')}</h3>
          <ul className="plain-list small">
            {medals.map((m) => (
              <li key={`${m.scenario}-${m.at}`}>
                <strong>{t(`goals.name.${m.scenario}`)}</strong> · {m.airline} · {date(m.at)} · {t(`goals.medal.${m.medal}`)}
              </li>
            ))}
          </ul>
        </>
      )}
      <Note>{t('ladder.careerNote')}</Note>
    </Panel>
  );
}
