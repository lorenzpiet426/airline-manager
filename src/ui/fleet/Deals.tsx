// Aircraft deals (2026-12-27): invite makers to compete, compare their offers side by side, answer each with one wish a
// round, sign one or walk away.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AIRCRAFT_TYPES, getAircraftType, isFreighter, type AircraftType } from '../../data/aircraft';
import { DEAL_ASKS, DEALS, type DealAsk } from '../../data/deals';
import { modelCabinStyle } from '../../engine/modelPlans';
import { bestOffer, dealProblem, offerCost, rivalAhead, rivalTypes, roomGuess, termsOf, type DealAsks, type DealItem, type DealRequest } from '../../engine/deals';
import { layoutsOf } from '../../engine/layouts';
import { headsOf } from '../../engine/managers';
import { currentLivery } from '../../engine/livery';
import { standardCabin, totalSeats } from '../../engine/cabins';
import type { Command, CommandError } from '../../engine/commands';
import { convert, money } from '../../engine/money';
import { orderBlockIn } from '../../engine/programmes';
import type { Airline, DealOffer, GameState, OrderCampaign } from '../../engine/state';
import { MINUTES_PER_DAY, toDate, type SimTime } from '../../engine/time';
import { sendCommand } from '../../game/store';
import { formatGameDate, formatMoney, formatMonthYear, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { AircraftSide } from '../livery/AircraftSide';
import { Panel } from '../components/Panel';
import { hrefFor } from '../navigation';
import { cabinText } from './cabinText';

const DAY = MINUTES_PER_DAY;
/** Type name with its maker ("Airbus A320neo", but "ATR 72-600"). */
const fullName = (t: AircraftType) => (t.name.startsWith(t.manufacturer) ? t.name : `${t.manufacturer} ${t.name}`);

function useDealText(game: GameState, airline: Airline) {
  const { language } = useSettings();
  const { t } = useTranslation();
  return {
    t,
    language,
    usd: (v: number, compact = true) => formatMoney(language, convert(money(v, 'USD'), airline.currency, game.fx), compact),
    dollars: (v: number) => formatMoney(language, money(v, 'USD')),
    pct: (v: number, digits = 1) => `${formatNumber(language, v * 100, digits)} %`,
    date: (at: SimTime) => formatGameDate(language, toDate(at), false),
    month: (at: SimTime) => formatMonthYear(language, toDate(at)),
  };
}

/** The whole panel: the running campaign, or the start of one. */
export function Deals({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const [error, setError] = useState<CommandError | null>(null);
  const send = async (command: Command) => {
    const r = await sendCommand(command);
    setError(r.ok ? null : r.error);
    return r.ok;
  };
  const c = airline.campaign;
  return (
    <Panel title={t('deals.title')}>
      {c ? <Campaign key={`${c.id}|${c.round}`} game={game} airline={airline} c={c} send={send} /> : <Start game={game} airline={airline} send={send} />}
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
      <PastDeals game={game} airline={airline} />
    </Panel>
  );
}

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="field">
      <span className="field__label">{label}</span>
      <div className="stepper">
        <button type="button" className="button" aria-label={`${label} −`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}>
          −
        </button>
        <span className="stepper__value mono">{value}</span>
        <button type="button" className="button" aria-label={`${label} +`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}>
          +
        </button>
      </div>
    </div>
  );
}

function Start({ game, airline, send }: { game: GameState; airline: Airline; send: (c: Command) => Promise<boolean> }) {
  const { t, language, month } = useDealText(game, airline);
  const [open, setOpen] = useState(false);
  const orderable = AIRCRAFT_TYPES.filter((x) => !orderBlockIn(game, x)).sort((a, b) => a.manufacturer.localeCompare(b.manufacturer) || a.listPriceUsdM - b.listPriceUsdM);
  // The type the airline flies most, if it can still be ordered; else the A320neo or the first one.
  const flown = Object.values(game.aircraft).filter((a) => a.airlineId === airline.id).map((a) => a.typeId);
  const usual = [...new Set(flown)].filter((id) => orderable.some((x) => x.id === id)).sort((a, b) => flown.filter((x) => x === b).length - flown.filter((x) => x === a).length)[0];
  const [typeId, setTypeId] = useState(() => usual ?? (orderable.find((x) => x.id === 'A20N') ?? orderable[0])?.id ?? '');
  /** Per other maker: its type, or '' = not invited. */
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [firm, setFirm] = useState(4);
  const [options, setOptions] = useState(2);
  const [byHead, setByHead] = useState(false);
  const head = headsOf(game, airline).fleet;
  if (!typeId) return null;
  if (!open)
    return (
      <>
        <p className="muted">{t('deals.intro')}</p>
        <button type="button" className="button button--primary" onClick={() => setOpen(true)}>
          {t('deals.start')}
        </button>
      </>
    );
  const type = getAircraftType(typeId);
  const rivals = rivalTypes(game, typeId);
  const makers = [...new Set(rivals.map((r) => r.manufacturer))];
  // Two rivals at most; more only if chosen instead.
  const chosen = makers.map((m, i) => ({ maker: m, types: rivals.filter((r) => r.manufacturer === m), id: picked[`${typeId}|${m}`] ?? (i < DEALS.maxMakers - 1 ? rivals.find((r) => r.manufacturer === m)!.id : '') }));
  const item = (id: string): DealItem => {
    const x = getAircraftType(id);
    const cabin = modelCabinStyle(airline, x);
    if (isFreighter(x)) return { typeId: id, cabin };
    const own = layoutsOf(airline, id)[0];
    const layout = own?.cabin ?? standardCabin(x, cabin);
    return { typeId: id, cabin, fit: { name: own?.name ?? `${x.name} ${t(`cabin.styleShort.${cabin}`)}`.slice(0, 30), cabin: layout } };
  };
  const request: DealRequest = { items: [typeId, ...chosen.map((x) => x.id).filter(Boolean)].map(item), firm, options, ...(byHead && head ? { byHead: true } : {}) };
  const problem = dealProblem(game, airline, request);
  return (
    <div className="deal__start">
      <div className="field-row">
        <label className="field">
          <span className="field__label">{t('deals.want')}</span>
          <select className="input" value={typeId} onChange={(e) => setTypeId(e.target.value)}>
            {orderable.map((x) => (
              <option key={x.id} value={x.id}>
                {fullName(x)}
              </option>
            ))}
          </select>
        </label>
        <Stepper label={t('deals.firm')} value={firm} min={DEALS.minFirm} max={DEALS.maxEach} onChange={setFirm} />
        <Stepper label={t('deals.options')} value={options} min={0} max={DEALS.maxEach} onChange={setOptions} />
      </div>
      <p className="muted small">{t('deals.optionsHint')}</p>
      {chosen.length ? (
        <>
          <h3 className="deal__sub">{t('deals.rivals')}</h3>
          <div className="field-row">
            {chosen.map((x) => (
              <label key={x.maker} className="field">
                <span className="field__label">{x.maker}</span>
                <select className="input" value={x.id} onChange={(e) => setPicked({ ...picked, [`${typeId}|${x.maker}`]: e.target.value })}>
                  <option value="">{t('deals.notInvited')}</option>
                  {x.types.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          {!chosen.some((x) => x.id) && <p className="small text--caution">{t('deals.alone')}</p>}
        </>
      ) : (
        <p className="small text--caution">{t('deals.noRival', { type: type.name })}</p>
      )}
      <h3 className="deal__sub">{t('deals.who')}</h3>
      <div className="deal__who">
        <label>
          <input type="radio" name="deal-who" checked={!byHead || !head} onChange={() => setByHead(false)} /> {t(head ? 'deals.you' : 'deals.youAlone', { name: head?.name })}
        </label>
        {head && (
          <label>
            <input type="radio" name="deal-who" checked={byHead} onChange={() => setByHead(true)} /> {t('deals.head', { name: head.name, stars: '★'.repeat(head.skill) })}
          </label>
        )}
      </div>
      {problem && <p className="small text--caution">{t(`errors.${problem}`)}</p>}
      <div className="toolbar-row deal__buttons">
        <button type="button" className="button" onClick={() => setOpen(false)}>
          {t('common.cancel')}
        </button>
        <button type="button" className="button button--primary" disabled={!!problem} onClick={() => void send({ type: 'StartCampaign', airlineId: airline.id, payload: request })}>
          {t('deals.invite', { count: request.items.length })}
        </button>
      </div>
      <p className="muted small">{t('deals.free', { days: formatNumber(language, DEALS.firstDays), date: month(game.time + DEALS.firstDays * DAY) })}</p>
    </div>
  );
}

function Campaign({ game, airline, c, send }: { game: GameState; airline: Airline; c: OrderCampaign; send: (c: Command) => Promise<boolean> }) {
  const { t, date } = useDealText(game, airline);
  const [asks, setAsks] = useState<DealAsks>(() => Object.fromEntries(c.offers.filter((o) => o.mood !== 'final').map((o) => [o.maker, { ask: 'price' as DealAsk }])));
  const [asking, setAsking] = useState<string | null>(null);
  const waiting = c.dueAt !== undefined;
  const over = c.round >= DEALS.rounds || (c.offers.length > 0 && c.offers.every((o) => o.mood === 'final'));
  const head = headsOf(game, airline).fleet;
  const best = c.offers.length > 1 ? bestOffer(game, airline, c) : undefined;
  const low = Math.min(...c.offers.map((o) => offerCost(game, airline, c, o).perSeatUsd));
  const cash = airline.cash.amount;
  return (
    <>
      <p>
        <strong>{t('deals.request', { count: c.firm, options: c.options })}</strong>{' '}
        {c.offers.length > 0 && <span className="chip">{over ? t('deals.over') : !c.round ? t('deals.firstOffers') : t('deals.round', { round: c.round, rounds: DEALS.rounds })}</span>}
        {c.byHead && head && <span className="chip chip--planned">{t('deals.byHead', { name: head.name })}</span>}
      </p>
      {waiting ? (
        <p className="notice small">
          {c.offers.length
            ? t(c.byHead ? 'deals.headTalks' : 'deals.waitAnswers', { date: date(c.dueAt!), name: head?.name })
            : t('deals.waitOffers', { date: date(c.dueAt!), types: c.items.map((i) => fullName(getAircraftType(i.typeId))).join(', ') })}
        </p>
      ) : (
        <p className="small muted">
          {t(over ? 'deals.nowSign' : 'deals.nowAsk', { date: date(c.expiresAt ?? game.time) })}
        </p>
      )}
      <div className="deal__offers">
        {c.offers.map((o) => (
          <Offer
            key={o.maker}
            game={game}
            airline={airline}
            c={c}
            o={o}
            best={o === best}
            low={low}
            ask={waiting || over || o.mood === 'final' ? null : (asks[o.maker] ?? { ask: 'price' })}
            onAsk={(a) => setAsks({ ...asks, [o.maker]: a })}
            action={
              waiting ? null : asking === o.maker ? (
                <div className="confirm">
                  <p className="small">{t('deals.askSign', { count: c.firm, options: c.options, type: fullName(getAircraftType(o.typeId)) })}</p>
                  <SignCost game={game} airline={airline} c={c} o={o} />
                  <div className="confirm__actions">
                    <button type="button" className="button" onClick={() => setAsking(null)}>
                      {t('common.cancel')}
                    </button>
                    <button type="button" className="button button--primary" onClick={() => void send({ type: 'SignOffer', airlineId: airline.id, payload: { maker: o.maker } })}>
                      {t('deals.sign')}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className={`button${over && (o === best || c.offers.length === 1) ? ' button--primary' : ''}`}
                  disabled={cash < convert(money(dueNow(game.time, c, o), 'USD'), airline.currency, game.fx).amount}
                  onClick={() => setAsking(o.maker)}
                >
                  {t('deals.signWith', { maker: o.maker })}
                </button>
              )
            }
          />
        ))}
      </div>
      <div className="toolbar-row deal__buttons">
        {asking === 'end' ? (
          <>
            <span className="small">{t(c.offers.length ? 'deals.askEnd' : 'deals.askEndEarly')}</span>
            <button type="button" className="button" onClick={() => setAsking(null)}>
              {t('common.cancel')}
            </button>
            <button type="button" className="button" onClick={() => void send({ type: 'EndCampaign', airlineId: airline.id, payload: {} })}>
              {t('deals.end')}
            </button>
          </>
        ) : (
          <button type="button" className="button" onClick={() => setAsking('end')}>
            {t('deals.end')}
          </button>
        )}
        {!waiting && !over && (
          <button type="button" className="button button--primary" onClick={() => void send({ type: 'Negotiate', airlineId: airline.id, payload: { asks: Object.fromEntries(Object.entries(asks).filter(([m]) => c.offers.some((o) => o.maker === m && o.mood !== 'final'))) } })}>
            {t(c.round + 1 >= DEALS.rounds ? 'deals.sendLast' : 'deals.send')}
          </button>
        )}
      </div>
      {!waiting && !over && <p className="muted small">{t('deals.roundHint', { days: DEALS.answerDays })}</p>}
    </>
  );
}

/** Deposits due on signing, and the option fees (USD). */
function dueNow(now: SimTime, c: OrderCampaign, o: DealOffer): number {
  const { priceUsd, slots, pdp } = termsOf(o);
  const steps = [24, 18, 12, 9, 6, 3];
  const early = slots.slice(0, c.firm).reduce((n, at) => n + steps.filter((m) => at - m * 30.44 * DAY <= now).length * (pdp / 6), 0);
  return priceUsd * 0.01 * (c.firm + c.options) + priceUsd * early;
}

function SignCost({ game, airline, c, o }: { game: GameState; airline: Airline; c: OrderCampaign; o: DealOffer }) {
  const { t, usd } = useDealText(game, airline);
  const { priceUsd, pdp } = termsOf(o);
  return <p className="small muted">{t('deals.signCost', { now: usd(dueNow(game.time, c, o)), before: usd(priceUsd * pdp * c.firm), delivery: usd(priceUsd * (0.99 - pdp) * c.firm) })}</p>;
}

function Offer({ game, airline, c, o, best, low, ask, onAsk, action }: {
  game: GameState;
  airline: Airline;
  c: OrderCampaign;
  o: DealOffer;
  best: boolean;
  /** Cost per seat of the cheapest offer. */
  low: number;
  ask: { ask: DealAsk; press?: boolean } | null;
  onAsk: (a: { ask: DealAsk; press?: boolean }) => void;
  action: React.ReactNode;
}) {
  const { t, language, usd, dollars, pct, month } = useDealText(game, airline);
  const type = getAircraftType(o.typeId);
  const terms = termsOf(o);
  const cost = offerCost(game, airline, c, o);
  const cabin = o.fit?.cabin ?? standardCabin(type, o.cabin);
  const last = o.log.at(-1);
  const fresh = last?.round === c.round ? last : undefined;
  const guess = roomGuess(game, airline, c, o);
  const head = headsOf(game, airline).fleet;
  const ahead = c.offers.length > 1 && rivalAhead(game, airline, c, o);
  const better = (on: boolean, text: string) => (on ? <span className="deal__better"> ▲ {text}</span> : null);
  const perSeat = isFreighter(type) ? 'deals.perTonne' : 'deals.perSeat';
  return (
    <section className={`deal__offer${best ? ' deal__offer--best' : ''}`}>
      <header className="deal__head">
        <div>
          <strong>{o.maker}</strong>
          <span className="muted"> {type.name.replace(`${o.maker} `, '')}</span>
        </div>
        <span>
          {best && <span className="chip chip--normal">{t('deals.best')}</span>} {o.mood === 'final' && <span className="chip chip--caution">{t('deals.final')}</span>}
        </span>
      </header>
      <AircraftSide livery={currentLivery(airline)} typeId={type.id} className="deal__pic" title={type.name} />
      {fresh && <p className={`deal__reply small${fresh.reply === 'bluff' ? ' text--warning' : fresh.reply === 'atLimit' || fresh.reply === 'noMore' ? ' text--caution' : ''}`}><q>{t(`deals.reply.${fresh.reply}`, { ask: t(`deals.ask.${fresh.ask}`) })}</q></p>}
      {o.slotsLost === c.round && c.round > 0 && <p className="small text--caution">{t('deals.slotsLost', { count: DEALS.slotLostMonths })}</p>}
      <dl className="facts facts--compact">
        <dt>{t('deals.price')}</dt>
        <dd className="mono">
          {dollars(terms.priceUsd)}
          {better(!!fresh?.off, pct(fresh?.off ?? 0))}
          <span className="muted small deal__note">{t('deals.offList', { pct: pct(1 - terms.priceUsd / (type.listPriceUsdM * 1e6), 0) })}</span>
        </dd>
        <dt>{t('deals.delivery')}</dt>
        <dd className="mono">
          {month(terms.slots[0]!)} – {month(terms.slots[c.firm - 1]!)}
          {better(!!fresh?.earlier, t('deals.months', { count: fresh?.earlier ?? 0 }))}
        </dd>
        <dt>{t('deals.before')}</dt>
        <dd className="mono">
          {pct(terms.pdp, 0)}
          {better(!!fresh?.pdp, pct(-(fresh?.pdp ?? 0), 0))}
        </dd>
        <dt>{t('deals.support')}</dt>
        <dd className="mono">
          {terms.creditUsd ? dollars(terms.creditUsd) : '—'}
          {better(!!fresh?.support, pct(fresh?.support ?? 0))}
        </dd>
        {!isFreighter(type) && (
          <>
            <dt>{t('fleet.cabin')}</dt>
            <dd className="mono">
              {cabinText(cabin)} · {t('lists.seats', { count: totalSeats(cabin) })}
            </dd>
          </>
        )}
      </dl>
      <div className="deal__cost">
        <p className="small">
          {t(perSeat)} <strong className="mono">{usd(cost.perSeatUsd, false)}</strong>
        </p>
        {c.offers.length > 1 && cost.perSeatUsd > low && <p className="small text--caution">{t('deals.dearer', { pct: pct(cost.perSeatUsd / low - 1) })}</p>}
        <p className="muted small">{t(cost.familyUsd ? 'deals.costOfNew' : 'deals.costOf', { fuel: usd(cost.fuelUsd), family: usd(cost.familyUsd * c.firm) })}</p>
      </div>
      <details className="deal__why">
        <summary className="small">{t('deals.why', { maker: o.maker })}</summary>
        <ul className="plain-list small">
          {o.reasons.map((r) => (
            <li key={r.key}>
              <span className={r.v > 0 ? 'text--normal' : 'text--caution'}>{r.v > 0 ? '+' : '−'}</span> {t(`deals.reason.${r.key}`, { maker: o.maker })}
            </li>
          ))}
        </ul>
      </details>
      {o.mood !== 'final' &&
        (guess && head ? (
          <p className="small deal__guess">
            {t(guess.high < 0.012 ? 'deals.guessLittle' : 'deals.guess', { name: head.name, low: formatNumber(language, guess.low * 100, 0), high: formatNumber(language, Math.max(1, guess.high * 100), 0) })}
          </p>
        ) : (
          <p className="small muted">
            {t('deals.noHead')} <a href={hrefFor('management', { dept: 'fleet' })}>{t('deals.hire')}</a>
          </p>
        ))}
      {ask && (
        <fieldset className="deal__ask">
          <legend className="small">{t('deals.askFor')}</legend>
          {DEAL_ASKS.map((a) => (
            <label key={a} className="small">
              <input type="radio" name={`ask-${o.maker}`} checked={ask.ask === a} onChange={() => onAsk({ ...ask, ask: a })} /> {t(`deals.ask.${a}`)}
              <span className="muted"> {t(`deals.askHint.${a}`)}</span>
            </label>
          ))}
          {c.offers.length > 1 && (
            <label className="small deal__press">
              <input type="checkbox" checked={!!ask.press} onChange={(e) => onAsk({ ask: ask.ask, ...(e.target.checked ? { press: true } : {}) })} /> {t('deals.press')}
              <span className={ahead ? 'text--normal' : 'text--caution'}> {t(ahead ? 'deals.pressTrue' : 'deals.pressBluff')}</span>
            </label>
          )}
        </fieldset>
      )}
      {action}
    </section>
  );
}

function PastDeals({ game, airline }: { game: GameState; airline: Airline }) {
  const { t, usd, dollars, date } = useDealText(game, airline);
  const list = [...(airline.campaigns ?? [])].reverse().slice(0, 5);
  if (!list.length) return null;
  return (
    <details className="deal__past">
      <summary className="small">{t('deals.past', { count: list.length })}</summary>
      <ul className="plain-list small">
        {list.map((p) => (
          <li key={p.endedAt}>
            {p.signed
              ? t('deals.pastSigned', { date: date(p.endedAt), count: p.firm, options: p.options, type: fullName(getAircraftType(p.signed.typeId)), price: dollars(p.signed.priceUsd), saved: usd(p.signed.savedUsd) })
              : t('deals.pastNone', { date: date(p.endedAt), types: p.types.map((x) => getAircraftType(x).name).join(', ') })}
          </li>
        ))}
      </ul>
    </details>
  );
}
