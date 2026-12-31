// The credit card with the airline's name (2026-12-31): ask banks for offers, compare and bargain, then holders, income,
// perks and points sold in advance.
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CARD_PERKS, cappedFees, CARDS, type CardPerks } from '../../data/cards';
import { advanceMax, cardForecast, endCost, tenderProblem, thirdYearUsd, type CardDeal, type CardOffer } from '../../engine/cards';
import type { Command, CommandError } from '../../engine/commands';
import type { Airline, GameState } from '../../engine/state';
import { MINUTES_PER_DAY, toDate, type SimTime } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { conditionsOf } from '../../engine/worldEvents';
import { sendCommand } from '../../game/store';
import { formatGameDate, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { LineChart } from '../charts/LineChart';
import { Note } from '../components/Note';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { useEngineWorld } from '../game/useEngineWorld';
import { RichText } from '../help/Term';
import { useMoney } from '../management/ProposalCard';
import { hrefFor } from '../navigation';

interface Props {
  game: GameState;
  world: EngineWorld;
  airline: Airline;
}
type Run = (c: Command) => Promise<void>;

export function BankCard({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const world = useEngineWorld();
  const [error, setError] = useState<CommandError | null>(null);
  if (!world) return null;
  const run: Run = (c) => sendCommand(c).then((r) => setError(r.ok ? null : r.error));
  const card = airline.loyalty?.card;
  const p = { game, world, airline };
  return (
    <>
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
      {card?.deal && <Running {...p} deal={card.deal} run={run} />}
      <Tender {...p} run={run} />
    </>
  );
}

function useDates() {
  const { language } = useSettings();
  return (x: SimTime) => formatGameDate(language, toDate(x), false);
}

function Tender({ game, world, airline, run }: Props & { run: Run }) {
  const { t } = useTranslation();
  const { fmt } = useMoney(game, airline);
  const date = useDates();
  const card = airline.loyalty?.card;
  const tender = card?.tender;
  const country = world.airportById.get(airline.hubId)?.country ?? '';
  if (tender?.offers)
    return (
      <Panel title={t('card.offersTitle')}>
        <Note>{t('card.offersNote', { date: date(tender.until) })}</Note>
        <div className="options options--wide">
          {tender.offers.map((o) => (
            <Offer key={o.id} game={game} world={world} airline={airline} o={o} run={run} />
          ))}
        </div>
        <button type="button" className="button" onClick={() => void run({ type: 'DropCardOffers', airlineId: airline.id, payload: {} })}>
          {t('card.declineAll')}
        </button>
      </Panel>
    );
  if (tender) return <Panel title={t('card.offersTitle')}><p>{t('card.waiting', { date: date(tender.answerAt) })}</p></Panel>;
  if (card?.next) return <Panel title={t('card.nextTitle')}><p>{t('card.next', { bank: card.next.bank, date: date(card.next.startAt), years: card.next.years })}</p></Panel>;
  const problem = tenderProblem(game, world, airline);
  // A running deal: the next talks open a year before it ends.
  if (card?.deal && problem === 'cardRunning') return null;
  return (
    <Panel title={t(card?.deal ? 'card.renewTitle' : 'card.title')}>
      {!card?.deal && (
        <p>
          <RichText text={t('card.intro')} />
        </p>
      )}
      {cappedFees(country, toDate(game.time).getUTCFullYear()) && <Note>{t('card.capped')}</Note>}
      {problem ? (
        <p className="notice">{t(`errors.${problem}`)}</p>
      ) : (
        <>
          <p>{t('card.expect', { value: fmt(tidy(game, airline, thirdYearUsd(game, world, airline))) })}</p>
          <button type="button" className="button button--primary" onClick={() => void run({ type: 'AskBanks', airlineId: airline.id, payload: {} })}>
            {t('card.ask', { weeks: CARDS.answerDays / 7 })}
          </button>
        </>
      )}
      {problem === 'cardNoProgramme' && <a href={hrefFor('loyalty')}>{t('card.toProgramme')}</a>}
    </Panel>
  );
}

/** Rounded in the money of the books: nobody forecasts to the euro. */
function tidy(game: GameState, airline: Airline, usd: number): number {
  const k = (game.fx[airline.currency] ?? 1) / (game.fx.USD ?? 1);
  const step = Math.abs(usd * k) >= 10e6 ? 100_000 : Math.abs(usd * k) >= 100_000 ? 10_000 : 1_000;
  return (Math.round((usd * k) / step) * step) / k;
}

const useCents = () => {
  const { language } = useSettings();
  return (cents: number) => formatNumber(language, cents, 2);
};

function Offer({ game, world, airline, o, run }: Props & { o: CardOffer; run: Run }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { fmt, signed } = useMoney(game, airline);
  const cents = useCents();
  const f = useMemo(() => cardForecast(game, world, airline, o), [game, world, airline, o]);
  if (o.answer === 'gone')
    return (
      <article className="option">
        <h3>{o.bank}</h3>
        <p className="text--warning">{t('card.gone')}</p>
      </article>
    );
  return (
    <article className="option">
      <h3>{o.bank}</h3>
      <p className="small muted">{t(`card.style.${o.style}`)}</p>
      <dl className="facts facts--compact">
        <dt>{t('card.perPoint')}</dt>
        <dd className="mono">{t('card.cents', { value: cents(o.cents) })}</dd>
        <dt>{t('card.signing')}</dt>
        <dd className="mono">{fmt(o.signingUsd)}</dd>
        <dt>{t('card.guarantee')}</dt>
        <dd className="mono">{fmt(o.guaranteeUsd)}</dd>
        <dt>{t('card.years')}</dt>
        <dd className="mono">{o.years}</dd>
        <dt>{t('card.thirdYear')}</dt>
        <dd className="mono">{fmt(tidy(game, airline, f.payments[2] ?? 0))}</dd>
        <dt>{t('card.holdersThird')}</dt>
        <dd className="mono">{formatNumber(language, Math.round((f.holders[2] ?? 0) / 100) * 100)}</dd>
        <dt>{t('card.net')}</dt>
        <dd className={`mono ${f.yearUsd >= 0 ? 'text--normal' : 'text--warning'}`}>{signed(tidy(game, airline, f.yearUsd))}</dd>
      </dl>
      {o.answer && <p className={`small ${o.answer === 'yes' ? 'text--normal' : 'text--caution'}`}>{t(`card.answer.${o.answer}`)}</p>}
      <span className="field__label">{t('card.askFor')}</span>
      <div className="toolbar-row toolbar-row--start">
        {(['cents', 'signing', 'guarantee'] as const).map((what) => (
          <button key={what} type="button" className="button button--small" onClick={() => void run({ type: 'AskMore', airlineId: airline.id, payload: { offerId: o.id, what } })}>
            {t(`card.more.${what}`)}
          </button>
        ))}
      </div>
      <button type="button" className="button button--primary" onClick={() => void run({ type: 'SignCard', airlineId: airline.id, payload: { offerId: o.id } })}>
        {t('card.sign', { bank: o.bank })}
      </button>
    </article>
  );
}

function Running({ game, world, airline, deal, run }: Props & { deal: CardDeal; run: Run }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { fmt, signed } = useMoney(game, airline);
  const cents = useCents();
  const date = useDates();
  const card = airline.loyalty!.card!;
  const [ask, setAsk] = useState(false);
  const max = advanceMax(game, airline);
  const [part, setPart] = useState(100);
  const n = (v: number) => formatNumber(language, Math.round(v));
  const w = card.weeks.at(-1);
  const year = card.weeks.slice(-52);
  const sum = year.reduce((a, x) => a + x.usd - x.perksUsd, 0);
  const amount = tidy(game, airline, (max * part) / 100);
  const weeksIn = Math.floor((game.time - deal.startAt) / (7 * MINUTES_PER_DAY));
  return (
    <>
      <Panel title={t('card.running', { bank: deal.bank })}>
        <dl className="facts facts--compact">
          {w ? (
            <>
              <dt>{t('card.holders')}</dt>
              <dd className="mono">{n(w.holders)}</dd>
              <dt>{t('card.lastWeek')}</dt>
              <dd className="mono text--normal">{signed(tidy(game, airline, w.usd - w.perksUsd))}</dd>
              <dt>{t('card.lastYear')}</dt>
              <dd className="mono text--normal">{signed(tidy(game, airline, sum))}</dd>
            </>
          ) : (
            <>
              <dt>{t('card.holders')}</dt>
              <dd>{t('card.starting')}</dd>
            </>
          )}
          <dt>{t('card.perPoint')}</dt>
          <dd className="mono">{t('card.cents', { value: cents(deal.cents) })}</dd>
          <dt>{t('card.guarantee')}</dt>
          <dd className="mono">{fmt(deal.guaranteeUsd)}</dd>
          <dt>{t('card.until')}</dt>
          <dd>{date(deal.until)}</dd>
          {(airline.loyalty?.ease ?? 1) < 0.9 && (
            <>
              <dt>{t('card.ease')}</dt>
              <dd className="text--caution">{t('card.easeLow', { share: n((airline.loyalty?.ease ?? 1) * 100) })}</dd>
            </>
          )}
        </dl>
        {year.length > 2 && <span className="field__label">{t('card.chart')}</span>}
        {year.length > 2 && <LineChart label={t('card.chart')} format={n} points={year.map((x) => ({ at: x.at, value: x.holders, label: date(x.at) }))} min={0} />}
        {weeksIn < 104 && <Note>{t('card.growing')}</Note>}
      </Panel>
      <Panel title={t('card.perksTitle')}>
        <Segmented<CardPerks> label={t('card.perksTitle')} value={card.perks} options={CARD_PERKS.map((x) => ({ value: x, label: t(`card.perks.${x}`) }))} onChange={(perks) => void run({ type: 'SetCardPerks', airlineId: airline.id, payload: { perks } })} />
        <Note>{t(`card.perksNote.${card.perks}`, { value: fmt(CARDS.perks[card.perks].usd * (conditionsOf(game, world).levels?.prices ?? 1)) })}</Note>
      </Panel>
      <Panel title={t('card.advanceTitle')}>
        <Note>{t('card.advanceNote', { fee: Math.round(CARDS.advanceFee * 100) })}</Note>
        {card.advanceUsd > 0 && <p>{t('card.advanceOpen', { value: fmt(tidy(game, airline, card.advanceUsd)) })}</p>}
        {max >= 100_000 ? (
          <>
            <label className="field">
              <span className="field__label">{t('card.advanceHow', { value: fmt(amount) })}</span>
              <input type="range" min={10} max={100} step={10} value={part} onChange={(e) => setPart(Number(e.target.value))} />
            </label>
            <button type="button" className="button" onClick={() => void run({ type: 'SellPointsAhead', airlineId: airline.id, payload: { usd: Math.min(max, amount) } })}>
              {t('card.advance', { value: fmt(amount) })}
            </button>
          </>
        ) : (
          <p className="muted">{t('card.advanceNone')}</p>
        )}
      </Panel>
      <Panel>
        {ask ? (
          <div className="toolbar-row">
            <span className="small">{t('card.endAsk', { bank: deal.bank, cost: fmt(tidy(game, airline, endCost(card, game.time))) })}</span>
            <button type="button" className="button button--danger" onClick={() => void run({ type: 'EndCard', airlineId: airline.id, payload: {} })}>
              {t('card.end')}
            </button>
            <button type="button" className="button" onClick={() => setAsk(false)}>
              {t('card.keep')}
            </button>
          </div>
        ) : (
          <button type="button" className="button" onClick={() => setAsk(true)}>
            {t('card.end')}
          </button>
        )}
      </Panel>
    </>
  );
}
