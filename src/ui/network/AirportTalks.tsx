// Talks with airports (2026-12-27): growth deals (a yearly rebate for bringing more passengers), and better terms for the
// offers for new routes. One wish a round, a bigger promise, and an airport nearby as an argument.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GROWTH, TALKS, type TalkAsk } from '../../data/incentives';
import { alternativeTo, earnedShare, growthAirports, growthDeals, growthProblem, morePledge, talkGuess, targetPax, type AirportTalk, type GrowthDeal } from '../../engine/airportTalks';
import type { IncentiveOffer } from '../../engine/incentives';
import { headsOf } from '../../engine/managers';
import { convert, money } from '../../engine/money';
import type { Command, CommandError } from '../../engine/commands';
import type { Airline, GameState } from '../../engine/state';
import { toDate } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { sendCommand } from '../../game/store';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { hrefFor } from '../navigation';

const YEAR = 365 * 1440;
type Send = (c: Command) => Promise<boolean>;

function useText(game: GameState, airline: Airline, world: EngineWorld) {
  const { t } = useTranslation();
  const { language } = useSettings();
  return {
    t,
    language,
    usd: (v: number) => formatMoney(language, convert(money(v, 'USD'), airline.currency, game.fx)),
    date: (at: number) => formatGameDate(language, toDate(at), false),
    /** Passengers a year: forecasts, so rounded. */
    num: (v: number) => formatNumber(language, v >= 10_000 ? Math.round(v / 1000) * 1000 : Math.round(v)),
    pct: (v: number, digits = 1) => `${formatNumber(language, v * 100, digits)} %`,
    name: (id: string) => {
      const a = world.airportById.get(id);
      return a ? `${a.city ?? a.name} (${a.iata ?? a.id})` : id;
    },
    code: (id: string) => world.airportById.get(id)?.iata ?? id,
  };
}

export function useSend(): [Send, CommandError | null] {
  const [error, setError] = useState<CommandError | null>(null);
  return [
    async (command) => {
      const r = await sendCommand(command);
      setError(r.ok ? null : r.error);
      return r.ok;
    },
    error,
  ];
}

/** One round of talks: what to ask for, what to promise, what to say. */
export function TalkBox({ game, world, airline, offer, deal, send }: { game: GameState; world: EngineWorld; airline: Airline; offer?: IncentiveOffer; deal?: GrowthDeal; send: Send }) {
  const { t, language, pct, date, name } = useText(game, airline, world);
  const [ask, setAsk] = useState<TalkAsk>('off');
  const [more, setMore] = useState(false);
  const [press, setPress] = useState(false);
  const x = (offer ?? deal)!;
  const talk: AirportTalk | undefined = x.talk;
  const rounds = TALKS.rounds[offer ? 'route' : 'growth'];
  const round = talk?.round ?? 0;
  const head = headsOf(game, airline).network;
  if (talk?.dueAt !== undefined) return <p className="notice small">{t(x.byHead && head ? 'talks.headWaits' : 'talks.waiting', { date: date(talk.dueAt), name: head?.name })}</p>;
  const last = talk?.log.at(-1);
  const show = (kind: TalkAsk, v: number) => (kind === 'off' ? pct(v, offer ? 0 : 1) : kind === 'marketing' ? formatMoney(language, money(v, 'USD')) : offer ? formatNumber(language, v) : pct(v));
  const answer = last && (
    <p className={`small${last.reply === 'bluff' ? ' text--warning' : last.reply === 'atLimit' || last.reply === 'legal' ? ' text--caution' : ''}`}>
      <q>{t(`talks.reply.${last.reply}`)}</q>
      {last.from !== last.to && (
        <span className="text--normal">
          {' '}
          {t(`talks.what.${offer ? 'route' : 'growth'}.${last.ask}`)}: {show(last.ask, last.from)} → {show(last.ask, last.to)}
        </span>
      )}
    </p>
  );
  if (talk?.mood === 'final' || round >= rounds)
    return (
      <>
        {answer}
        <p className="small muted">{t(offer ? 'talks.finalRoute' : 'talks.finalGrowth')}</p>
      </>
    );
  const alt = alternativeTo(world, x.airportId);
  const next = deal ? morePledge(deal) : null;
  const guess = talk && head ? talkGuess(game, airline, x.id, talk.room, talk.round) : null;
  const asks: TalkAsk[] = offer ? ['off', 'marketing', 'easier'] : ['off', 'easier'];
  return (
    <div className="talk">
      {answer}
      {guess && head && (
        <p className="small">
          {t(deal ? 'talks.guessGrowth' : 'talks.guessRoute', { name: head.name, low: formatNumber(language, guess.low * 100, deal ? 1 : 0), high: formatNumber(language, guess.high * 100, deal ? 1 : 0) })}
        </p>
      )}
      <fieldset className="deal__ask">
        <legend className="small">{t('talks.round', { round: round + 1, rounds })}</legend>
        {asks.map((a) => (
          <label key={a} className="small">
            <input type="radio" name={`talk-${x.id}`} checked={ask === a} onChange={() => setAsk(a)} /> {t(`talks.ask.${offer ? 'route' : 'growth'}.${a}`)}
          </label>
        ))}
        {!talk?.promised && (offer || next) && (
          <label className="small deal__press">
            <input type="checkbox" checked={more} onChange={(e) => setMore(e.target.checked)} />{' '}
            {offer ? t('talks.moreFlights', { count: TALKS.moreFlights, min: offer.minWeekly + TALKS.moreFlights }) : next!.years !== deal!.years ? t('talks.moreYears', { count: next!.years }) : t('talks.moreGrowth', { pct: pct(next!.growth, 0) })}
          </label>
        )}
        {!talk?.pressed && (
          <label className="small deal__press">
            <input type="checkbox" checked={press} onChange={(e) => setPress(e.target.checked)} /> {alt ? t('talks.press', { airport: name(alt.id) }) : t('talks.pressAny')}
            <span className={alt ? 'text--normal' : 'text--caution'}> {t(alt ? 'talks.pressTrue' : 'talks.pressBluff')}</span>
          </label>
        )}
        <button
          type="button"
          className="button button--small"
          onClick={() => void send({ type: 'TalkToAirport', airlineId: airline.id, payload: { id: x.id, ask, ...(more && !talk?.promised ? { more: true } : {}), ...(press && !talk?.pressed ? { press: true } : {}) } })}
        >
          {t('talks.send', { days: TALKS.answerDays })}
        </button>
      </fieldset>
    </div>
  );
}

/** Growth deals: running ones, talks, and asking an airport for one. */
export function GrowthPanel({ game, world, airline }: { game: GameState; world: EngineWorld; airline: Airline }) {
  const { t, usd, date, num, pct, name, code } = useText(game, airline, world);
  const [send, error] = useSend();
  const deals = growthDeals(airline);
  const active = deals.filter((d) => d.status === 'active');
  const talks = deals.filter((d) => d.status === 'asked' || d.status === 'offered');
  const past = deals.filter((d) => !active.includes(d) && !talks.includes(d)).slice(-6).reverse();
  return (
    <Panel title={t('talks.title')}>
      <p className="muted small">{t('talks.intro')}</p>
      {active.map((d) => {
        const target = targetPax(d);
        const from = d.start! + d.settled.length * YEAR;
        const gone = Math.max(0.02, (game.time - from) / YEAR);
        // On this course: the year so far, stretched to a whole one.
        const course = gone > 0.1 ? d.yearPax / gone : d.basePax;
        const share = earnedShare(d, course, target);
        return (
          <section key={d.id} className="deal__offer">
            <header className="deal__head">
              <strong>{name(d.airportId)}</strong>
              <span className="chip chip--normal">{t('talks.yearOf', { year: d.settled.length + 1, years: d.years })}</span>
            </header>
            <p className="small">{t('talks.activeTerms', { off: pct(d.off), growth: pct(d.growth, 0), target: num(target), date: date(from + YEAR) })}</p>
            <div className="hn__track" role="img" aria-label={t('talks.course', { pax: num(course), target: num(target) })}>
              <span className={`hn__bar hn__bar--${share >= 1 ? 'ok' : 'caution'}`} style={{ width: `${Math.min(100, (90 * course) / target)}%` }} />
              <span className="hn__need" style={{ left: '90%' }} />
            </div>
            <p className="small">
              {t(gone > 0.1 ? 'talks.course' : 'talks.early', { pax: num(course), target: num(target) })}{' '}
              {gone > 0.1 && <span className={share >= 1 ? 'text--normal' : 'text--caution'}>{t(share >= 1 ? 'talks.allEarned' : share > 0 ? 'talks.partEarned' : 'talks.noneEarned', { pct: pct(share, 0), amount: usd(((d.yearUsd / gone) || d.baseUsd) * d.off * share) })}</span>}
            </p>
            {d.settled.length > 0 && (
              <ul className="plain-list small muted">
                {d.settled.map((s, i) => (
                  <li key={i}>{t('talks.settled', { year: i + 1, pax: num(s.pax), target: num(s.target), amount: usd(s.usd) })}</li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
      {talks.map((d) => (
        <section key={d.id} className="deal__offer">
          <header className="deal__head">
            <strong>{name(d.airportId)}</strong>
            <span className="chip">{t(d.status === 'asked' ? 'talks.asked' : 'talks.offer')}</span>
          </header>
          {d.status === 'asked' ? (
            <p className="small">{t('talks.askedText', { growth: pct(d.growth, 0), count: d.years, date: date(d.answerAt) })}</p>
          ) : (
            <>
              <p>{t('talks.offerText', { off: pct(d.off), growth: pct(d.growth, 0), count: d.years })}</p>
              <p className="small muted">{t('talks.offerWorth', { amount: usd(d.baseUsd * (1 + d.growth) * d.off), pax: num(d.basePax), target: num(targetPax(d, 1)), date: date(d.validUntil ?? game.time) })}</p>
              <details className="deal__why">
                <summary className="small">{t('talks.why', { airport: code(d.airportId) })}</summary>
                <ul className="plain-list small">
                  {d.reasons.map((r) => (
                    <li key={r.key}>
                      <span className={r.v > 0 ? 'text--normal' : 'text--caution'}>{r.v > 0 ? '+' : '−'}</span> {t(`talks.reason.${r.key}`)}
                    </li>
                  ))}
                </ul>
              </details>
              <TalkBox key={d.talk?.round} game={game} world={world} airline={airline} deal={d} send={send} />
            </>
          )}
          <div className="toolbar-row deal__buttons">
            <button type="button" className="button button--small" onClick={() => void send({ type: 'EndTalk', airlineId: airline.id, payload: { id: d.id } })}>
              {t(d.status === 'asked' ? 'talks.withdraw' : 'talks.decline')}
            </button>
            {d.status === 'offered' && (
              <button type="button" className="button button--small button--primary" disabled={d.talk?.dueAt !== undefined} onClick={() => void send({ type: 'SignGrowth', airlineId: airline.id, payload: { id: d.id } })}>
                {t('talks.sign')}
              </button>
            )}
          </div>
        </section>
      ))}
      <AskGrowth game={game} world={world} airline={airline} send={send} />
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
      {past.length > 0 && (
        <details className="deal__past">
          <summary className="small">{t('talks.past', { count: past.length })}</summary>
          <ul className="plain-list small">
            {past.map((d) => (
              <li key={d.id}>
                {name(d.airportId)}: {t(`talks.status.${d.status}`)}
                {d.status === 'refused' && ` (${t(`talks.refused.${d.why ?? 'full'}`)})`}
                {d.settled.length > 0 && ` · ${t('talks.paidInAll', { amount: usd(d.settled.reduce((n, s) => n + s.usd, 0)) })}`}
              </li>
            ))}
          </ul>
        </details>
      )}
    </Panel>
  );
}

function AskGrowth({ game, world, airline, send }: { game: GameState; world: EngineWorld; airline: Airline; send: Send }) {
  const { t, usd, num, name } = useText(game, airline, world);
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState('');
  const [growth, setGrowth] = useState<number>(0.08);
  const [years, setYears] = useState<number>(3);
  const [byHead, setByHead] = useState(false);
  const head = headsOf(game, airline).network;
  if (!open)
    return (
      <button type="button" className="button" onClick={() => setOpen(true)}>
        {t('talks.start')}
      </button>
    );
  const list = growthAirports(game, world, airline);
  if (!list.length) return <p className="small muted">{t('talks.nowhere', { count: GROWTH.minPax, pax: num(GROWTH.minPax) })}</p>;
  const now = list.find((x) => x.airportId === picked) ?? list[0]!;
  const problem = growthProblem(game, world, airline, now.airportId, { growth, years });
  return (
    <div className="deal__start">
      <label className="field">
        <span className="field__label">{t('talks.airport')}</span>
        <select className="input" value={now.airportId} onChange={(e) => setPicked(e.target.value)}>
          {list.slice(0, 40).map((x) => (
            <option key={x.airportId} value={x.airportId}>
              {name(x.airportId)} · {num(x.pax)}
            </option>
          ))}
        </select>
      </label>
      <p className="small muted">{t('talks.today', { pax: num(now.pax), amount: usd(now.usd), one: usd(now.usd / 100) })}</p>
      <span className="field__label">{t('talks.promise')}</span>
      <Segmented<string> label={t('talks.promise')} value={String(growth)} options={GROWTH.steps.map((g) => ({ value: String(g), label: `+${Math.round(g * 100)} %` }))} onChange={(v) => setGrowth(Number(v))} />
      <p className="small muted">{t('talks.promiseHint', { target: num(now.pax * (1 + growth) ** years), count: years })}</p>
      <span className="field__label">{t('talks.years')}</span>
      <Segmented<string> label={t('talks.years')} value={String(years)} options={GROWTH.years.map((y) => ({ value: String(y), label: String(y) }))} onChange={(v) => setYears(Number(v))} />
      <div className="deal__who">
        <label className="small">
          <input type="radio" name="growth-who" checked={!byHead || !head} onChange={() => setByHead(false)} /> {t('talks.you')}
        </label>
        {head ? (
          <label className="small">
            <input type="radio" name="growth-who" checked={byHead} onChange={() => setByHead(true)} /> {t('talks.head', { name: head.name, stars: '★'.repeat(head.skill) })}
          </label>
        ) : (
          <p className="small muted">
            {t('talks.noHead')} <a href={hrefFor('management', { dept: 'network' })}>{t('deals.hire')}</a>
          </p>
        )}
      </div>
      {problem && <p className="small text--caution">{t(`errors.${problem}`)}</p>}
      <div className="toolbar-row deal__buttons">
        <button type="button" className="button" onClick={() => setOpen(false)}>
          {t('common.cancel')}
        </button>
        <button
          type="button"
          className="button button--primary"
          disabled={!!problem}
          onClick={() => void send({ type: 'AskGrowth', airlineId: airline.id, payload: { airportId: now.airportId, growth, years, ...(byHead && head ? { byHead: true } : {}) } }).then((ok) => ok && setOpen(false))}
        >
          {t('talks.askNow')}
        </button>
      </div>
    </div>
  );
}
