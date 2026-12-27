import { useMemo, useState } from 'react';
import { setupOf } from '../../engine/businessModel';
import { layoutsOf } from '../../engine/layouts';
import { headsOf } from '../../engine/managers';
import { modelCabinStyle } from '../../engine/modelPlans';
import { hrefFor } from '../navigation';
import { arrivalText } from './arrivalText';
import { engineOptions } from '../../engine/groundings';
import { AIRLINE_LESSOR } from '../../engine/market';
import { useTranslation } from 'react-i18next';
import { AIRCRAFT_TYPES, getAircraftType, isFreighter, type AircraftCategory, type AircraftType } from '../../data/aircraft';
import { newPriceUsd, PAYMENT_PLAN } from '../../data/factory';
import { launchFactor, orderBlockIn } from '../../engine/programmes';
import { ProgrammeNote } from './ProgrammeFacts';
import { standardCabin, stylesFor, totalSeats, type CabinStyle } from '../../engine/cabins';
import type { CommandError } from '../../engine/commands';
import { deliverySlots } from '../../engine/fleet';
import { convert, money } from '../../engine/money';
import type { Airline, GameState, SaleOffer } from '../../engine/state';
import { MINUTES_PER_DAY, startOfDay, toDate, yearOf } from '../../engine/time';
import { sendCommand } from '../../game/store';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Segmented } from '../components/Segmented';
import { ShortList, ShortRow } from '../components/ShortList';
import { CabinBar } from './CabinBar';
import { Deals } from './Deals';
import { cabinText } from './cabinText';
import { MarketCycleNote } from './MarketCycle';
import { SaleCheckFact } from './Maintenance';

export type Filter = 'all' | AircraftCategory | 'freighter';
const FILTERS: Filter[] = ['all', 'turboprop', 'regional', 'narrowbody', 'widebody', 'freighter'];

/** Does a type pass the filter? Categories list passenger aircraft, "freighter" the freighters (Phase 11.5b). */
export const passesFilter = (type: AircraftType, filter: Filter): boolean =>
  filter === 'all' || (filter === 'freighter' ? isFreighter(type) : !isFreighter(type) && type.category === filter);

export function CategoryFilter({ value, onChange }: { value: Filter; onChange: (f: Filter) => void }) {
  const { t } = useTranslation();
  return <Segmented label={t('fleet.filter')} value={value} options={FILTERS.map((v) => ({ value: v, label: t(`fleet.category.${v}`) }))} onChange={onChange} />;
}

/** Used aircraft for sale: pay the full price now, the aircraft arrives after inspection and repaint. */
export function BuyUsed({ game, airline, hubRunwayM }: { game: GameState; airline: Airline; hubRunwayM?: number }) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<Filter>('all');
  const [asking, setAsking] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const offers = useMemo(
    () => game.market.sales.filter((o) => passesFilter(getAircraftType(o.typeId), filter)).sort((a, b) => a.priceUsd - b.priceUsd),
    [game.market.sales, filter],
  );
  const buy = async (offer: SaleOffer) => {
    const r = await sendCommand({ type: 'BuyAircraft', airlineId: airline.id, payload: { offerId: offer.id } });
    setAsking(null);
    setNotice(r.ok ? { ok: true, text: t('fleet.boughtNotice', { type: getAircraftType(offer.typeId).name }) } : { ok: false, text: t(`errors.${r.error}`) });
  };
  return (
    <>
      <p className="muted">{t('fleet.buyIntro')}</p>
      <MarketCycleNote game={game} />
      <CategoryFilter value={filter} onChange={setFilter} />
      {notice && <p className={`notice notice--${notice.ok ? 'ok' : 'error'}`}>{notice.text}</p>}
      <ShortList
        items={offers}
        empty={t('lists.none')}
        head={[t('lists.head.type'), t('fleet.cabin'), t('lists.head.age'), t('fleet.delivery'), t('lists.head.price')]}
        row={(offer) => (
          <SaleCard key={offer.id} offer={offer} game={game} airline={airline} hubRunwayM={hubRunwayM} asking={asking === offer.id} onAsk={() => (setAsking(offer.id), setNotice(null))} onCancel={() => setAsking(null)} onConfirm={() => void buy(offer)} />
        )}
      />
    </>
  );
}

function SaleCard({
  offer, game, airline, hubRunwayM, asking, onAsk, onCancel, onConfirm,
}: { offer: SaleOffer; game: GameState; airline: Airline; hubRunwayM?: number; asking: boolean; onAsk: () => void; onCancel: () => void; onConfirm: () => void }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const type = getAircraftType(offer.typeId);
  const price = convert(money(offer.priceUsd, 'USD'), airline.currency, game.fx);
  const cannotPay = airline.cash.amount < price.amount;
  const delivery = toDate(startOfDay(game.time) + offer.deliveryDays * MINUTES_PER_DAY);
  return (
    <ShortRow
      title={type.name}
      sub={type.manufacturer}
      cells={[
        <span className="mono small">{cabinText(offer.cabin) || t('fleet.category.freighter')}</span>,
        <span className="small">{yearOf(game.time) > offer.builtYear ? t('lists.years', { count: yearOf(game.time) - offer.builtYear }) : t('lists.brandNew')}</span>,
        <span className="small">{formatGameDate(language, delivery, false)}</span>,
      ]}
      value={formatMoney(language, price)}
    >
      <CabinBar type={type} cabin={offer.cabin} compact />
      <dl className="facts facts--compact">
        <dt>{t('lists.head.price')}</dt>
        <dd className="mono">
          {formatMoney(language, money(offer.priceUsd, 'USD'))}
          {airline.currency !== 'USD' && <span className="muted"> ≈ {formatMoney(language, price)}</span>}
        </dd>
        <dt>{t('fleet.built')}</dt>
        <dd className="mono">
          {offer.builtYear} ({t('fleet.age', { count: yearOf(game.time) - offer.builtYear })})
        </dd>
        {offer.cabin.length > 0 && (
          <>
            <dt>{t('fleet.cabin')}</dt>
            <dd className="mono">{cabinText(offer.cabin)}</dd>
            <dt>{t('fleet.cabinArrival')}</dt>
            <dd>{arrivalText(t, game, airline, offer.typeId)}</dd>
          </>
        )}
        <dt>{t('fleet.range')}</dt>
        <dd className="mono">{formatNumber(language, type.rangeKm)} km</dd>
        <dt>{t('fleet.takeoff')}</dt>
        <dd className={`mono ${hubRunwayM !== undefined && hubRunwayM < type.takeoffM ? 'text--caution' : ''}`}>{formatNumber(language, type.takeoffM)} m</dd>
        <dt>{t('fleet.delivery')}</dt>
        <dd className="mono">{formatGameDate(language, delivery, false)}</dd>
        <SaleCheckFact game={game} offer={offer} />
        <dt>{t('fleet.seller')}</dt>
        <dd>{offer.seller === AIRLINE_LESSOR ? t('fleet.airlineLessor') : offer.seller}</dd>
      </dl>
      {asking ? (
        <div className="confirm">
          <p className="small">{t('fleet.ask.buy', { price: formatMoney(language, price, false), date: formatGameDate(language, delivery, false) })}</p>
          <div className="confirm__actions">
            <button type="button" className="button" onClick={onCancel}>
              {t('common.cancel')}
            </button>
            <button type="button" className="button button--primary" onClick={onConfirm}>
              {t('fleet.action.buy')}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="button" disabled={cannotPay} onClick={onAsk}>
          {cannotPay ? t('errors.insufficientCash') : t('fleet.action.buy')}
        </button>
      )}
    </ShortRow>
  );
}

/** New aircraft from the manufacturers: delivery slots years ahead, a deposit now, payments before delivery. */
export function OrderNew({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<Filter>('all');
  const types = AIRCRAFT_TYPES.filter((type) => passesFilter(type, filter));
  const orderable = types.filter((type) => !orderBlockIn(game, type)).sort((a, b) => a.manufacturer.localeCompare(b.manufacturer) || a.listPriceUsdM - b.listPriceUsdM);
  const blocked = types.filter((type) => {
    const b = orderBlockIn(game, type);
    return b === 'sanctions' || b === 'chinaOnly';
  });
  // Types still being studied by their makers (2026-12-22): shown, but not on sale yet.
  const studied = types.filter((type) => orderBlockIn(game, type) === 'notLaunched');
  return (
    <>
      <Deals game={game} airline={airline} />
      <PurchaseOptions game={game} airline={airline} />
      <p className="muted">{t('fleet.orderIntro')}</p>
      <CategoryFilter value={filter} onChange={setFilter} />
      <ShortList
        items={orderable}
        empty={t('lists.none')}
        head={[t('lists.head.type'), t('fleet.cabin'), t('fleet.range'), t('fleet.firstDelivery'), t('lists.head.price')]}
        row={(type) => (
          <OrderCard key={type.id} type={type} game={game} airline={airline} />
        )}
      />
      {blocked.length > 0 && (
        <p className="muted small">
          {t('fleet.notOrderable')}{' '}
          {blocked.map((type) => `${type.name} (${t(`fleet.block.${orderBlockIn(game, type)}`)})`).join(' · ')}
        </p>
      )}
      {studied.length > 0 && (
        <p className="muted small">
          {t('fleet.inStudy')} {studied.map((type) => (type.name.startsWith(type.manufacturer) ? type.name : `${type.manufacturer} ${type.name}`)).join(' · ')}
        </p>
      )}
      <p className="muted small">{t('fleet.orderNote')}</p>
    </>
  );
}

/** Purchase options from fleet-plan orders: firm one up before its deadline, or it lapses with its fee. */
function PurchaseOptions({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const [error, setError] = useState<CommandError | null>(null);
  const list = [...(airline.purchaseOptions ?? [])].sort((a, b) => a.slotAt - b.slotAt);
  if (!list.length) return null;
  const date = (time: number) => formatGameDate(language, toDate(time), false);
  const usd = (v: number) => formatMoney(language, convert(money(v, 'USD'), airline.currency, game.fx), false);
  return (
    <section className="notice">
      <p>
        <strong>{t('fleet.options.title', { count: list.length })}</strong>
      </p>
      <p className="small muted">{t('fleet.options.intro')}</p>
      <ul className="plain-list">
        {list.map((o) => (
          <li key={o.id} className="toolbar-row">
            <span className="small">
              {t('fleet.options.line', { type: getAircraftType(o.typeId).name, delivery: date(o.slotAt), price: usd(o.priceUsd), deadline: date(o.deadline) })}
            </span>
            <button
              type="button"
              className="button button--small"
              onClick={async () => {
                const r = await sendCommand({ type: 'ExerciseOption', airlineId: airline.id, payload: { optionId: o.id } });
                setError(r.ok ? null : r.error);
              }}
            >
              {t('fleet.options.firm')}
            </button>
          </li>
        ))}
      </ul>
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
    </section>
  );
}

function OrderCard({ type, game, airline }: { type: AircraftType; game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const [count, setCount] = useState(1);
  const styles = stylesFor(type);
  // Typical new-aircraft layouts: wide-bodies with three classes, narrow-bodies with European business, small types all economy.
  const preferred: CabinStyle = type.category === 'widebody' ? 'threeLong' : type.category === 'narrowbody' ? 'twoShort' : 'single';
  // What the business model wants (the head of product's rule), and the airline's own standard cabins of the type.
  const suggested = type.payloadT === undefined ? modelCabinStyle(airline, type) : preferred;
  const own = layoutsOf(airline, type.id);
  const [choice, setChoice] = useState<string>(own[0]?.id ?? suggested);
  const layout = own.find((l) => l.id === choice);
  const style = (layout ? suggested : choice) as CabinStyle;
  const product = headsOf(game, airline).product;
  const [asking, setAsking] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  // Engines (2026-12-13): types with a choice; default the one the airline's aircraft of the type already have.
  const engines = engineOptions(type);
  const [engine, setEngine] = useState(
    () => Object.values(game.aircraft).find((a) => a.airlineId === airline.id && a.typeId === type.id && a.engine)?.engine ?? engines[0] ?? '',
  );
  const price = Math.round(newPriceUsd(type, count, yearOf(game.time)) * launchFactor(game, type.id));
  const slots = deliverySlots(game, airline.id, type.id, count);
  const local = (usd: number) => formatMoney(language, convert(money(usd, 'USD'), airline.currency, game.fx), false);
  const date = (time: number) => formatGameDate(language, toDate(time), false);
  const deposit = PAYMENT_PLAN.find((p) => p.monthsBefore === 'signing')!.share;
  const atDelivery = PAYMENT_PLAN.find((p) => p.monthsBefore === 'delivery')!.share;
  const cabin = layout?.cabin ?? standardCabin(type, style);
  const dueNow = convert(money(price * deposit * count, 'USD'), airline.currency, game.fx).amount;

  const order = async () => {
    const r = await sendCommand({ type: 'OrderAircraft', airlineId: airline.id, payload: { typeId: type.id, count, cabin: style, ...(layout ? { layoutId: layout.id } : type.payloadT === undefined && !own.length ? { fit: { name: `${type.name} ${t(`cabin.styleShort.${style}`)}`.slice(0, 30), cabin } } : {}), ...(engines.length > 1 ? { engine } : {}) } });
    setAsking(false);
    setResult(r.ok ? { ok: true, text: t('fleet.orderedNotice', { count, type: type.name }) } : { ok: false, text: t(`errors.${r.error as CommandError}`) });
  };

  return (
    <ShortRow
      title={type.name}
      sub={type.manufacturer}
      cells={[
        <span className="mono small">{type.payloadT === undefined ? t('lists.seats', { count: totalSeats(cabin) }) : t('fleet.category.freighter')}</span>,
        <span className="small">{formatNumber(language, type.rangeKm)} km</span>,
        <span className="small">{date(slots[0]!)}</span>,
      ]}
      value={formatMoney(language, convert(money(price, 'USD'), airline.currency, game.fx))}
    >
      <CabinBar type={type} cabin={cabin} compact />
      <ProgrammeNote game={game} typeId={type.id} />
      <dl className="facts facts--compact">
        <dt>{t('lists.head.price')}</dt>
        <dd className="mono">
          {formatMoney(language, money(price, 'USD'))} {t('fleet.perAircraft')}
        </dd>
        <dt>{t('fleet.firstDelivery')}</dt>
        <dd className="mono">
          {date(slots[0]!)}
          {count > 1 && ` – ${date(slots.at(-1)!)}`}
        </dd>
        <dt>{t('fleet.range')}</dt>
        <dd className="mono">{formatNumber(language, type.rangeKm)} km</dd>
        <dt>{t('fleet.listPrice')}</dt>
        <dd className="mono">{formatMoney(language, money(type.listPriceUsdM * 1e6, 'USD'))}</dd>
      </dl>
      <div className="field-row">
        <div className="field">
          <span className="field__label">{t('fleet.count')}</span>
          <div className="stepper">
            <button type="button" className="button" aria-label="−" onClick={() => setCount((c) => Math.max(1, c - 1))}>
              −
            </button>
            <span className="stepper__value mono">{count}</span>
            <button type="button" className="button" aria-label="+" onClick={() => setCount((c) => Math.min(20, c + 1))}>
              +
            </button>
          </div>
        </div>
        {type.payloadT === undefined && <label className="field">
          <span className="field__label">{t('fleet.orderCabin', { seats: totalSeats(cabin) })}</span>
          <select className="input" value={choice} onChange={(e) => setChoice(e.target.value)}>
            {own.map((l) => (
              <option key={l.id} value={l.id}>
                {t('fleet.cabinStandard', { name: l.name })}
              </option>
            ))}
            {styles.map((s) => (
              <option key={s} value={s}>
                {t(`cabin.style.${s}`)}
                {s === suggested && !own.length ? ` · ${t('fleet.cabinSuggested')}` : ''}
              </option>
            ))}
          </select>
        </label>}
        {engines.length > 1 && (
          <label className="field">
            <span className="field__label">{t('grounding.engines')}</span>
            <select className="input" value={engine} onChange={(e) => setEngine(e.target.value)}>
              {engines.map((e) => (
                <option key={e} value={e}>
                  {e}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {type.payloadT === undefined && (
        <p className="muted small">
          {t(own.length ? 'fleet.cabinHintStandard' : product ? 'fleet.cabinHintHead' : 'fleet.cabinHintNoHead', { name: product?.name, model: t(`business.model.${setupOf(airline).model}`), style: t(`cabin.style.${suggested}`) })}{' '}
          <a href={hrefFor('product', { tab: 'cabins' })}>{t('fleet.cabinDesign')}</a>
        </p>
      )}
      {engines.length > 1 && <p className="muted small">{t('grounding.engineHint')}</p>}
      <p className="muted small">
        {t('fleet.paymentPlan', {
          now: local(price * deposit * count),
          before: local(price * (1 - deposit - atDelivery) * count),
          delivery: local(price * atDelivery * count),
        })}
      </p>
      {result && <p className={`notice notice--${result.ok ? 'ok' : 'error'} small`}>{result.text}</p>}
      {asking ? (
        <div className="confirm">
          <p className="small">{t('fleet.ask.order', { count, type: type.name, total: local(price * count), now: local(price * deposit * count), first: date(slots[0]!) })}</p>
          <div className="confirm__actions">
            <button type="button" className="button" onClick={() => setAsking(false)}>
              {t('common.cancel')}
            </button>
            <button type="button" className="button button--primary" onClick={() => void order()}>
              {t('fleet.action.order')}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="button" disabled={airline.cash.amount < dueNow} onClick={() => (setAsking(true), setResult(null))}>
          {airline.cash.amount < dueNow ? t('errors.insufficientCash') : t('fleet.action.order')}
        </button>
      )}
    </ShortRow>
  );
}
