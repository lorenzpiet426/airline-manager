// Aircraft leased out to other airlines (2027-01-01, engine/leaseOut.ts): choose an aircraft and see what a year would
// bring, compare the airlines' offers, and follow the leases that run.
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getAircraftType } from '../../data/aircraft';
import { LEASE_OUT, LEASE_YEARS, RENT_LEVELS, type LeaseYears, type RentLevel } from '../../data/leaseOut';
import type { Command, CommandError } from '../../engine/commands';
import { aircraftMarketValueUsd, ageOf } from '../../engine/fleet';
import {
  handoverUsd, leaseOutProblem, leaseYear, lessees, offerChance, saleWithLeaseUsd, usualRentUsd, type LeaseAd, type LeasedOut as Lease, type LesseeOffer,
} from '../../engine/leaseOut';
import { finances } from '../../engine/rivalFailures';
import { pairsOfAircraft } from '../../engine/schedule';
import type { Aircraft, Airline, GameState } from '../../engine/state';
import { toDate, type SimTime } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { sendCommand } from '../../game/store';
import { countryName, formatGameDate } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Note } from '../components/Note';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { useEngineWorld } from '../game/useEngineWorld';
import { RichText } from '../help/Term';
import { useMoney } from '../management/ProposalCard';
import { hrefFor, useRouteParam } from '../navigation';

interface Props {
  game: GameState;
  world: EngineWorld;
  airline: Airline;
  run: (c: Command) => Promise<void>;
}

function useTools(game: GameState, airline: Airline) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { fmt, signed } = useMoney(game, airline);
  // Nobody plans to the euro.
  const k = (game.fx[airline.currency] ?? 1) / (game.fx.USD ?? 1);
  const tidy = (usd: number) => {
    const v = usd * k;
    const step = Math.abs(v) >= 10e6 ? 100_000 : Math.abs(v) >= 1e6 ? 10_000 : 1_000;
    return (Math.round(v / step) * step) / k;
  };
  return {
    t,
    fmt: (usd: number) => fmt(tidy(usd)),
    signed: (usd: number) => signed(tidy(usd)),
    date: (at: SimTime) => formatGameDate(language, toDate(at), false),
    country: (code: string) => countryName(language, code, code),
    name: (a: Aircraft) => `${a.registration} · ${getAircraftType(a.typeId).name}`,
  };
}
type Tools = ReturnType<typeof useTools>;

export function LeasedOutTab({ game, airline }: { game: GameState; airline: Airline }) {
  const tools = useTools(game, airline);
  const { t, fmt } = tools;
  const world = useEngineWorld();
  const [error, setError] = useState<CommandError | null>(null);
  if (!world) return null;
  const p: Props = { game, world, airline, run: (c) => sendCommand(c).then((r) => setError(r.ok ? null : r.error)) };
  const out = airline.leasedOut ?? [];
  const ads = airline.leaseAds ?? [];
  return (
    <>
      {error && <p className="notice notice--error" role="alert">{t(`errors.${error}`)}</p>}
      {out.length > 0 && (
        <Panel title={t('leaseOut.running')}>
          <p>{t('leaseOut.total', { count: out.length, rent: fmt(out.reduce((n, l) => n + (l.recoverAt === undefined ? l.rentUsd : 0), 0)) })}</p>
          <div className="leases">
            {out.map((l) => (
              <LeaseRow key={l.id} {...p} l={l} tools={tools} />
            ))}
          </div>
        </Panel>
      )}
      {ads.map((ad) => {
        const a = game.aircraft[ad.aircraftId];
        return a && <Ad key={ad.aircraftId} {...p} ad={ad} a={a} tools={tools} />;
      })}
      <Chooser key={airline.id} {...p} tools={tools} />
    </>
  );
}

/** How the other airline's finances look (known from the end of 2026). */
function Health({ game, world, id, t }: { game: GameState; world: EngineWorld; id: string; t: Tools['t'] }) {
  const r = world.realAirlines?.byId.get(id);
  const h = game.ai.airlines[id]?.court ? 'court' : r && finances(game, r);
  if (!h) return null;
  return <span className={`chip ${h === 'solid' ? 'chip--normal' : h === 'strained' ? 'chip--caution' : 'chip--warning'}`}>{t(`leaseOut.health.${h}`)}</span>;
}

function LeaseRow({ game, world, airline, run, l, tools }: Props & { l: Lease; tools: Tools }) {
  const { t, fmt, date, name, country } = tools;
  const [selling, setSelling] = useState(false);
  const back = l.recoverAt !== undefined;
  const done = Math.max(0, Math.min(1, (game.time - l.startAt) / (l.endAt - l.startAt)));
  return (
    <article className="lease">
      <div className="lease__head">
        <strong>{name(l.aircraft)}</strong>
        <span>
          {l.name} <span className="muted">({country(l.country)})</span> {!back && <Health game={game} world={world} id={l.lessee} t={t} />}
        </span>
        <span className="lease__rent">{back ? t('leaseOut.noRent') : t('leaseOut.perMonth', { rent: fmt(l.rentUsd) })}</span>
      </div>
      <div className={`lease__track ${back ? 'lease__track--back' : ''}`} aria-hidden="true">
        <span style={{ width: `${done * 100}%` }} />
      </div>
      <p className="small muted">
        {back ? t('leaseOut.fetching', { date: date(l.recoverAt!) }) : game.time < l.startAt ? t('leaseOut.starts', { date: date(l.startAt), end: date(l.endAt) }) : t('leaseOut.until', { date: date(l.endAt) })}
      </p>
      {l.ask && (
        <div className="confirm">
          <p>
            {t(`leaseOut.ask.${l.ask.kind}`, { name: l.name, rent: fmt(l.ask.rentUsd), before: fmt(l.rentUsd), years: l.ask.years ?? 0, date: date(l.ask.until) })}
          </p>
          <div className="toolbar-row toolbar-row--start">
            <button type="button" className="button button--primary" onClick={() => void run({ type: 'AnswerLessee', airlineId: airline.id, payload: { id: l.id, yes: true } })}>
              {t(`leaseOut.yes.${l.ask.kind}`)}
            </button>
            <button type="button" className="button" onClick={() => void run({ type: 'AnswerLessee', airlineId: airline.id, payload: { id: l.id, yes: false } })}>
              {t('leaseOut.takeBack')}
            </button>
          </div>
        </div>
      )}
      {!back && l.ask?.kind !== 'cut' && (selling ? (
        <div className="confirm">
          <p className="small">{t('leaseOut.sellAsk', { price: fmt(saleWithLeaseUsd(game, airline, l)) })}</p>
          <div className="confirm__actions">
            <button type="button" className="button" onClick={() => setSelling(false)}>{t('common.cancel')}</button>
            <button type="button" className="button button--danger" onClick={() => void run({ type: 'SellLeased', airlineId: airline.id, payload: { id: l.id } })}>{t('fleet.action.sell')}</button>
          </div>
        </div>
      ) : (
        <button type="button" className="button button--small lease__sell" onClick={() => setSelling(true)}>{t('leaseOut.sell')}</button>
      ))}
    </article>
  );
}

function Ad({ game, world, airline, run, ad, a, tools }: Props & { ad: LeaseAd; a: Aircraft; tools: Tools }) {
  const { t, name } = tools;
  const weeks = useMemo(() => Math.max(1, Math.round(1 / Math.max(0.005, offerChance(game, world, airline, a, ad.rent)))), [game, world, airline, a, ad.rent]);
  const routes = new Set(pairsOfAircraft(game, a.id).map((p) => p.routeId)).size;
  // Pledged, on a contract … since it was offered: no airline can take it now (2027-01-01).
  const problem = leaseOutProblem(game, airline, a, ad.years) ?? (lessees(game, world, a).length ? null : 'leaseOutNobody');
  return (
    <Panel title={t('leaseOut.onOffer', { name: name(a) })}>
      {ad.offers.length ? (
        <>
          <p>{routes ? t('leaseOut.leavesRoutes', { count: routes }) : t('leaseOut.leaves')}</p>
          <div className="options options--wide">
            {ad.offers.map((o) => (
              <OfferCard key={o.id} game={game} world={world} airline={airline} run={run} a={a} o={o} tools={tools} />
            ))}
          </div>
        </>
      ) : (
        !problem && <p>{t('leaseOut.waiting', { count: weeks })}</p>
      )}
      {problem && <p className="notice">{t('leaseOut.stuck')} {t(`errors.${problem}`)}</p>}
      <div className="toolbar-row toolbar-row--start">
        <button type="button" className="button button--small" onClick={() => void run({ type: 'StopLeaseOffer', airlineId: airline.id, payload: { aircraftId: a.id } })}>
          {t('leaseOut.stop')}
        </button>
      </div>
    </Panel>
  );
}

function OfferCard({ game, world, airline, run, a, o, tools }: Props & { a: Aircraft; o: LesseeOffer; tools: Tools }) {
  const { t, fmt, signed, date, country } = tools;
  if (o.answer === 'gone')
    return (
      <article className="option">
        <h3>{o.name}</h3>
        <p className="text--warning">{t('leaseOut.gone')}</p>
      </article>
    );
  const y = leaseYear(game, a, o.rentUsd, o.years);
  const ask = (what: 'rent' | 'deposit') => void run({ type: 'AskLessee', airlineId: airline.id, payload: { aircraftId: a.id, offerId: o.id, what } });
  return (
    <article className="option">
      <h3>{o.name}</h3>
      <p className="small muted">
        {country(o.country)} <Health game={game} world={world} id={o.lessee} t={t} />
      </p>
      <dl className="facts facts--compact">
        <dt>{t('leaseOut.rent')}</dt>
        <dd className="mono">{fmt(o.rentUsd)}</dd>
        <dt>{t('leaseOut.years')}</dt>
        <dd className="mono">{o.years}</dd>
        <dt>{t('leaseOut.deposit')}</dt>
        <dd className="mono">{t('leaseOut.months', { count: o.deposit })}</dd>
        <dt>{t('leaseOut.net')}</dt>
        <dd className={`mono ${y.net >= 0 ? 'text--normal' : 'text--warning'}`}>{signed(y.net)}</dd>
      </dl>
      {o.answer && <p className={`small ${o.answer === 'yes' ? 'text--normal' : 'text--caution'}`}>{t(`leaseOut.answer.${o.answer}`)}</p>}
      <p className="small muted">{t('leaseOut.holds', { date: date(o.until) })}</p>
      <span className="field__label">{t('card.askFor')}</span>
      <div className="toolbar-row toolbar-row--start">
        {(['rent', 'deposit'] as const).map((what) => (
          <button key={what} type="button" className="button button--small" onClick={() => ask(what)}>
            {t(`leaseOut.more.${what}`)}
          </button>
        ))}
      </div>
      <button type="button" className="button button--primary" onClick={() => void run({ type: 'SignLeaseOut', airlineId: airline.id, payload: { aircraftId: a.id, offerId: o.id } })}>
        {t('leaseOut.sign')}
      </button>
    </article>
  );
}

/** Choose an aircraft, what you ask for, and see what a year would bring. */
function Chooser({ game, world, airline, run, tools }: Props & { tools: Tools }) {
  const { t, fmt, signed, name } = tools;
  const wanted = useRouteParam('aircraft');
  const fleet = Object.values(game.aircraft)
    .filter((a) => a.airlineId === airline.id && !leaseOutProblem(game, airline, a) && !airline.leaseAds?.some((x) => x.aircraftId === a.id))
    .sort((a, b) => Number(!!pairsOfAircraft(game, a.id).length) - Number(!!pairsOfAircraft(game, b.id).length) || a.builtYear - b.builtYear);
  const [picked, setPicked] = useState<string | null>(null);
  const [rent, setRent] = useState<RentLevel>('usual');
  const [term, setTerm] = useState<LeaseYears>(5);
  const a = fleet.find((x) => x.id === (picked ?? wanted)) ?? fleet[0];
  const years = a && ageOf(a, game.time) + term > LEASE_OUT.maxAge ? 3 : term;
  const customers = useMemo(() => (a ? lessees(game, world, a).length : 0), [game, world, a]);
  const weeks = useMemo(() => (a ? Math.max(1, Math.round(1 / Math.max(0.005, offerChance(game, world, airline, a, rent)))) : 0), [game, world, airline, a, rent]);
  const intro = (
    <p>
      <RichText text={t('leaseOut.intro')} />
    </p>
  );
  if (!a)
    return (
      <Panel title={t('leaseOut.title')}>
        {intro}
        <p className="muted">{t('leaseOut.none')}</p>
      </Panel>
    );
  const usd = usualRentUsd(game, a) * LEASE_OUT.level[rent].rent;
  const y = leaseYear(game, a, usd, years);
  const idle = !pairsOfAircraft(game, a.id).length;
  return (
    <Panel title={t('leaseOut.title')}>
      {intro}
      <div className="field-row">
        <label className="field">
          <span className="field__label">{t('leaseOut.aircraft')}</span>
          <select className="input" value={a.id} onChange={(e) => setPicked(e.target.value)}>
            {fleet.map((x) => (
              <option key={x.id} value={x.id}>
                {name(x)} ({x.builtYear}){pairsOfAircraft(game, x.id).length ? '' : ` · ${t('leaseOut.idle')}`}
              </option>
            ))}
          </select>
        </label>
        <div className="field">
          <span className="field__label">{t('leaseOut.askRent')}</span>
          <Segmented<RentLevel> label={t('leaseOut.askRent')} value={rent} options={RENT_LEVELS.map((r) => ({ value: r, label: t(`leaseOut.level.${r}`) }))} onChange={setRent} />
        </div>
        <div className="field">
          <span className="field__label">{t('leaseOut.years')}</span>
          <Segmented<string> label={t('leaseOut.years')} value={String(years)} options={LEASE_YEARS.filter((n) => n === 3 || ageOf(a, game.time) + n <= LEASE_OUT.maxAge).map((n) => ({ value: String(n), label: t('fleet.years', { count: n }) }))} onChange={(v) => setTerm(Number(v) as LeaseYears)} />
        </div>
      </div>
      {customers === 0 ? (
        <p className="notice">{t('errors.leaseOutNobody')}</p>
      ) : (
        <>
          <p>
            {t('leaseOut.customers', { count: customers })} {t('leaseOut.waiting', { count: weeks })}
          </p>
          <span className="field__label">{t('leaseOut.aYear')}</span>
          <dl className="facts facts--compact">
            <dt>{t('leaseOut.rentYear', { rent: fmt(usd) })}</dt>
            <dd className="mono">{signed(y.rent)}</dd>
            <dt>{t('leaseOut.costs')}</dt>
            <dd className="mono">{signed(-y.costs)}</dd>
            <dt>{t('leaseOut.valueLoss')}</dt>
            <dd className="mono">{signed(-y.valueLoss)}</dd>
            <dt>{t('leaseOut.interest')}</dt>
            <dd className="mono">{signed(-y.interest)}</dd>
            <dt>
              <strong>{t('leaseOut.net')}</strong>
            </dt>
            <dd className={`mono ${y.net >= 0 ? 'text--normal' : 'text--warning'}`}>{signed(y.net)}</dd>
          </dl>
          <p className="small">{t(idle ? 'leaseOut.compareIdle' : 'leaseOut.compareFlying', { standing: fmt(y.valueLoss + y.interest), price: fmt(aircraftMarketValueUsd(a, game.time) * 0.97) })}</p>
          <Note>{t('leaseOut.note', { cost: fmt(handoverUsd(game, a)), days: LEASE_OUT.handoverDays })}</Note>
          <div className="toolbar-row toolbar-row--start">
            <button type="button" className="button button--primary" onClick={() => void run({ type: 'OfferLease', airlineId: airline.id, payload: { aircraftId: a.id, rent, years } })}>
              {t('leaseOut.offer')}
            </button>
            <a href={hrefFor('plane', { id: a.id })} className="button">{t('leaseOut.look')}</a>
          </div>
        </>
      )}
    </Panel>
  );
}
