// Used-aircraft auctions (2026-12-30): sales coming up (follow, inspect, bid), the room on the day, and how sales ended.
// Aircraft are traded in US dollars, so bids are in dollars; the airline's own currency stands beside them.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getAircraftType } from '../../data/aircraft';
import { AUCTIONS } from '../../data/auctions';
import {
  adviceUsd, conditionOf, fitsFleet, inspected, inspectionUsd, isLive, lotMarketUsd, lotsOf, minBidUsd, roundUsd, stepUsd, type RoomAction,
} from '../../engine/auctions';
import type { Command, CommandError } from '../../engine/commands';
import { currentLivery } from '../../engine/livery';
import { headsOf } from '../../engine/managers';
import { convert, money } from '../../engine/money';
import type { Airline, AuctionLot, GameState } from '../../engine/state';
import { MINUTES_PER_DAY, toDate, yearOf, type SimTime } from '../../engine/time';
import { sendCommand, setSpeed, useSpeed } from '../../game/store';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { AircraftSide } from '../livery/AircraftSide';
import { Panel } from '../components/Panel';
import { ShortList, ShortRow } from '../components/ShortList';
import { hrefFor } from '../navigation';
import { cabinText } from './cabinText';

const DAY = MINUTES_PER_DAY;

function useAuctionText(game: GameState, airline: Airline) {
  const { language } = useSettings();
  const { t } = useTranslation();
  const dollars = (v: number) => formatMoney(language, money(v, 'USD'));
  const local = (v: number) => formatMoney(language, convert(money(v, 'USD'), airline.currency, game.fx));
  return {
    t,
    language,
    dollars,
    /** Dollars with the airline's own money beside them. */
    both: (v: number) => (airline.currency === 'USD' ? dollars(v) : `${dollars(v)} ≈ ${local(v)}`),
    date: (at: SimTime) => formatGameDate(language, toDate(at), false),
    name: (l: { typeId: string; count: number }) => (l.count > 1 ? `${l.count} × ` : '') + getAircraftType(l.typeId).name,
  };
}
type Text = ReturnType<typeof useAuctionText>;
type Send = (c: Command) => Promise<boolean>;

export function Auctions({ game, airline }: { game: GameState; airline: Airline }) {
  const x = useAuctionText(game, airline);
  const { t } = x;
  const [error, setError] = useState<CommandError | null>(null);
  const send: Send = async (command) => {
    const r = await sendCommand(command);
    setError(r.ok ? null : r.error);
    return r.ok;
  };
  const lots = lotsOf(game);
  const live = lots.filter((l) => isLive(l, game.time));
  const own = lots.filter((l) => l.own?.airlineId === airline.id);
  const coming = lots.filter((l) => !isLive(l, game.time) && !l.own).sort((a, b) => a.closesAt - b.closesAt);
  const results = [...(game.market.auctionResults ?? [])].reverse();
  const [latest] = results;
  // The room just closed: say how it ended, right where the buttons were.
  const fresh = latest?.kind === 'open' && latest.yourUsd !== undefined && latest.at === game.time ? latest : undefined;
  return (
    <>
      <p className="muted">{t('auction.intro')}</p>
      {error && <p className="notice notice--error" role="alert">{t(`errors.${error}`)}</p>}
      {fresh && (
        <p className={`notice notice--${fresh.won ? 'ok' : 'error'}`} role="status">
          {t(fresh.won ? 'auction.youWon' : 'auction.youLost', { name: x.name(fresh), usd: x.both(fresh.usd), winner: fresh.winner ?? '' })}{' '}
          {fresh.won && <a href={hrefFor('fleet', { show: 'coming' })}>{t('nav.myFleet')} →</a>}
        </p>
      )}
      {live.map((l) => (
        <Room key={l.id} game={game} airline={airline} lot={l} x={x} send={send} />
      ))}
      <Panel title={t('auction.coming')}>
        <ShortList
          items={coming}
          empty={t('auction.none')}
          head={[t('lists.head.type'), t('auction.seller'), t('lists.head.age'), t('auction.ends'), t('auction.from')]}
          row={(l) => <LotRow key={l.id} game={game} airline={airline} lot={l} x={x} send={send} />}
        />
      </Panel>
      {own.length > 0 && (
        <Panel title={t('auction.yours')}>
          <ul className="auction__own">
            {own.map((l) => (
              <li key={l.id}>
                <span>{t('auction.yourSale', { name: x.name(l), registration: game.aircraft[l.own!.aircraftId]?.registration ?? '', usd: x.both(l.floorUsd), date: x.date(l.closesAt) })}</span>
                <button type="button" className="button button--small" onClick={() => void send({ type: 'WithdrawSale', airlineId: airline.id, payload: { lotId: l.id } })}>
                  {t('auction.withdraw')}
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {results.length > 0 && (
        <Panel title={t('auction.results')}>
          <ul className="auction__results">
            {results.map((r) => (
              <li key={`${r.lotId}|${r.at}`}>
                <span className="mono small muted">{x.date(r.at)}</span>{' '}
                <b>{x.name(r)}</b> <span className="muted">({r.builtYear}, {r.seller})</span>:{' '}
                {r.winner === null ? t('auction.result.none') : t(r.won ? 'auction.result.won' : r.why === 'own' ? 'auction.result.sold' : 'auction.result.other', { winner: r.winner, usd: x.dollars(r.usd) })}
                {r.won && r.nextUsd ? ` ${t('auction.result.next', { usd: x.dollars(r.nextUsd) })}` : ''}
                {!r.won && r.yourUsd ? ` ${t('auction.result.yours', { usd: x.dollars(r.yourUsd) })}` : ''}
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}

/** What is known about the condition: the report, or a warning and the inspection. */
function Condition({ game, airline, lot, x, send }: { game: GameState; airline: Airline; lot: AuctionLot; x: Text; send: Send }) {
  const { t } = x;
  if (inspected(lot, game.time)) {
    const c = conditionOf(game, lot);
    return (
      <div className={`auction__state auction__state--${c.repairUsd ? 'bad' : 'good'}`}>
        <b>{t('auction.report')}</b>
        {c.findings.length ? (
          <ul>
            {c.findings.map((f) => (
              <li key={f.key}>
                {t(`auction.finding.${f.key}`)}: <span className="mono">{x.dollars(f.usd)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p>{t(c.fresh ? 'auction.fresh' : 'auction.clean')}</p>
        )}
        {c.repairUsd > 0 && <p className="small">{t('auction.repairNote', { days: c.extraDays })}</p>}
      </div>
    );
  }
  if (lot.inspectAt !== undefined) return <p className="auction__state">{t('auction.inspecting', { date: x.date(lot.inspectAt) })}</p>;
  const late = game.time + AUCTIONS.inspectDays * DAY > lot.closesAt;
  return (
    <div className="auction__state">
      <p>{t('auction.unknown')}</p>
      {late ? (
        <p className="small muted">{t('errors.auctionTooLate')}</p>
      ) : (
        <button type="button" className="button button--small" onClick={() => void send({ type: 'InspectLot', airlineId: airline.id, payload: { lotId: lot.id } })}>
          {t('auction.inspect', { usd: x.dollars(inspectionUsd(game, lot)), days: AUCTIONS.inspectDays })}
        </button>
      )}
    </div>
  );
}

function LotFacts({ game, airline, lot, x }: { game: GameState; airline: Airline; lot: AuctionLot; x: Text }) {
  const { t, language } = x;
  const type = getAircraftType(lot.typeId);
  const advice = adviceUsd(game, airline, lot);
  const market = lotMarketUsd(game, lot);
  return (
    <dl className="facts facts--compact">
      <dt>{t('auction.why')}</dt>
      <dd>{t(`auction.reason.${lot.why}`, { seller: lot.seller })}</dd>
      <dt>{t('fleet.built')}</dt>
      <dd className="mono">
        {lot.builtYear} ({t('fleet.age', { count: yearOf(game.time) - lot.builtYear })})
      </dd>
      <dt>{t('fleet.cabin')}</dt>
      <dd className="mono">{cabinText(lot.cabin)}</dd>
      <dt>{t('fleet.range')}</dt>
      <dd className="mono">{formatNumber(language, type.rangeKm)} km</dd>
      <dt>{t(lot.kind === 'open' ? 'auction.firstOffer' : 'auction.minimum')}</dt>
      <dd className="mono">{x.both(lot.floorUsd)}</dd>
      <dt>{t('auction.market')}</dt>
      <dd className="mono">{x.both(roundUsd(market))}</dd>
      {advice !== null && (
        <>
          <dt>{t('auction.advice', { name: headsOf(game, airline).fleet!.name })}</dt>
          <dd className="mono">{x.both(advice)}</dd>
        </>
      )}
    </dl>
  );
}

function LotRow({ game, airline, lot, x, send }: { game: GameState; airline: Airline; lot: AuctionLot; x: Text; send: Send }) {
  const { t } = x;
  const bid = lot.bid?.airlineId === airline.id ? lot.bid : undefined;
  const chips = (
    <>
      {bid && <span className="chip">{t('auction.chip.bid', { usd: x.dollars(bid.usd) })}</span>}
      {!bid && lot.watch && <span className="chip">{t('auction.chip.follow')}</span>}
      {fitsFleet(game, airline, lot.typeId) && <span className="chip chip--normal">{t('auction.chip.fits')}</span>}
    </>
  );
  return (
    <ShortRow
      title={x.name(lot)}
      sub={t(`auction.kind.${lot.kind}`)}
      chips={chips}
      cells={[
        <span className="small">{lot.seller}</span>,
        <span className="small">{t('lists.years', { count: Math.max(0, yearOf(game.time) - lot.builtYear) })}</span>,
        <span className="small">{x.date(lot.closesAt)}</span>,
      ]}
      value={x.dollars(lot.floorUsd)}
    >
      <div className="auction__lot">
        <AircraftSide livery={currentLivery(airline)} typeId={lot.typeId} className="deal__pic" title={getAircraftType(lot.typeId).name} />
        <p className="small muted">{t(`auction.how.${lot.kind}`, { date: x.date(lot.closesAt) })}</p>
        <div className="auction__cols">
          <LotFacts game={game} airline={airline} lot={lot} x={x} />
          <Condition game={game} airline={airline} lot={lot} x={x} send={send} />
        </div>
        <BidForm key={`${lot.id}|${bid?.usd ?? 0}`} game={game} airline={airline} lot={lot} x={x} send={send} />
      </div>
    </ShortRow>
  );
}

/** A secret bid, or the limit up to which somebody bids for you in the room. In millions of dollars. */
function BidForm({ game, airline, lot, x, send }: { game: GameState; airline: Airline; lot: AuctionLot; x: Text; send: Send }) {
  const { t, language } = x;
  const bid = lot.bid?.airlineId === airline.id ? lot.bid : undefined;
  const least = minBidUsd(lot);
  const advice = adviceUsd(game, airline, lot);
  const [text, setText] = useState(String((bid?.usd ?? advice ?? least) / 1e6));
  const usd = Math.round(Number(text.replace(',', '.')) * 1e6);
  const head = headsOf(game, airline).fleet;
  const open = lot.kind === 'open';
  const set = (v: number) => setText(String(v / 1e6));
  return (
    <div className="auction__bid">
      <label className="field">
        <span className="field__label">{t(open ? 'auction.limit' : 'auction.secret')}</span>
        <span className="auction__input">
          <input className="input mono" inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} />
          <span className="muted">{t('auction.millions')}</span>
        </span>
      </label>
      <div className="button-row">
        <button type="button" className="button button--small" onClick={() => set(least)}>
          {t('auction.lowest', { usd: x.dollars(least) })}
        </button>
        {advice !== null && (
          <button type="button" className="button button--small" onClick={() => set(advice)}>
            {t('auction.asAdvised', { usd: x.dollars(advice) })}
          </button>
        )}
      </div>
      <p className="small muted">
        {open ? t(head ? 'auction.limitBy' : 'auction.limitAgent', { name: head?.name ?? '' }) : t('auction.secretNote')} {t('auction.deposit', { pct: formatNumber(language, AUCTIONS.deposit * 100, 0) })}
        {!inspected(lot, game.time) ? ` ${t('auction.blind')}` : ''}
      </p>
      <div className="button-row">
        <button type="button" className="button button--primary" disabled={!Number.isFinite(usd) || usd < least || usd === bid?.usd} onClick={() => void send({ type: 'BidLot', airlineId: airline.id, payload: { lotId: lot.id, usd } })}>
          {t(bid ? 'auction.change' : open ? 'auction.setLimit' : 'auction.send')}
        </button>
        {bid && (
          <button type="button" className="button" onClick={() => void send({ type: 'BidLot', airlineId: airline.id, payload: { lotId: lot.id, usd: 0 } })}>
            {t('auction.takeBack')}
          </button>
        )}
        {!bid && (
          <button type="button" className="button" aria-pressed={!!lot.watch} onClick={() => void send({ type: 'WatchLot', airlineId: airline.id, payload: { lotId: lot.id, on: !lot.watch } })}>
            {t(lot.watch ? 'auction.unfollow' : open ? 'auction.followRoom' : 'auction.follow')}
          </button>
        )}
      </div>
    </div>
  );
}

/** The room: the highest bid, who is still in, and your turn. */
function Room({ game, airline, lot, x, send }: { game: GameState; airline: Airline; lot: AuctionLot; x: Text; send: Send }) {
  const { t } = x;
  const speed = useSpeed();
  const [busy, setBusy] = useState(false);
  // The clock waits while you are in the room.
  const running = game.options.timeMode === 'realtime' && speed !== 0;
  useEffect(() => {
    if (running) void setSpeed(0);
  }, [running]);
  const room = lot.room;
  if (!room) return null;
  const step = stepUsd(lot);
  const cash = convert(airline.cash, 'USD', game.fx).amount;
  const act = async (action: RoomAction) => {
    setBusy(true);
    await send({ type: 'RoomTurn', airlineId: airline.id, payload: { lotId: lot.id, action } });
    setBusy(false);
  };
  const next = room.priceUsd + step;
  const jump = room.priceUsd + AUCTIONS.jumpSteps * step;
  const advice = adviceUsd(game, airline, { ...lot, room: undefined });
  const others = room.bidders.filter((b) => !b.out).length;
  const joined = room.log.some((l) => l.who === null);
  return (
    <Panel title={t('auction.room', { name: x.name(lot), seller: lot.seller })}>
      <div className="auction__room">
        <div className="auction__cols">
          <div>
            <AircraftSide livery={currentLivery(airline)} typeId={lot.typeId} className="deal__pic" title={getAircraftType(lot.typeId).name} />
            <p className="auction__price" aria-live="polite">
              <span className="muted small">{t('auction.highest')}</span>
              <strong className="mono">{x.dollars(room.priceUsd)}</strong>
              <span className={room.leader === null ? 'auction__mine' : ''}>{room.leader ?? t('auction.you')}</span>
            </p>
            {advice !== null && (
              <p className={`small ${next > advice ? 'text--caution' : 'muted'}`}>{t(next > advice ? 'auction.overAdvice' : 'auction.underAdvice', { usd: x.dollars(advice), name: headsOf(game, airline).fleet!.name })}</p>
            )}
            <div className="button-row">
              <button type="button" className="button button--primary" disabled={busy || cash < next} onClick={() => void act('bid')}>
                {t('auction.bid', { usd: x.dollars(next) })}
              </button>
              <button type="button" className="button" disabled={busy || cash < jump} title={t('auction.jumpHint')} onClick={() => void act('jump')}>
                {t('auction.jump', { usd: x.dollars(jump) })}
              </button>
              <button type="button" className="button" disabled={busy} title={t('auction.waitHint')} onClick={() => void act('watch')}>
                {t('auction.wait')}
              </button>
              <button type="button" className="button" disabled={busy} onClick={() => void act('leave')}>
                {t(joined ? 'auction.stop' : 'auction.leave')}
              </button>
            </div>
            <p className="small muted">{t('auction.roomNote')}</p>
            <p className="small muted">{t('auction.stillIn', { count: others })}</p>
            <ul className="auction__bidders">
              {room.bidders.map((b) => (
                <li key={b.name} className={b.out ? 'auction__out' : ''}>
                  {b.name} <span className="muted small">{t(b.out ? 'auction.gone' : `auction.bidder.${b.kind}`)}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <LotFacts game={game} airline={airline} lot={{ ...lot, room: undefined }} x={x} />
            <Condition game={game} airline={airline} lot={lot} x={x} send={send} />
            <ol className="auction__log" aria-label={t('auction.log')}>
              {[...room.log].reverse().slice(0, 8).map((l, i) => (
                <li key={room.log.length - i} className={l.who === null ? 'auction__mine' : l.out ? 'auction__out' : ''}>
                  {l.out ? t('auction.leaves', { who: l.who }) : (
                    <>
                      {l.who ?? t('auction.you')} <span className="mono">{x.dollars(l.usd)}</span>
                    </>
                  )}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </Panel>
  );
}
