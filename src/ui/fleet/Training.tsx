// The own training centre (2026-12-31, engine/training.ts): plan the building with its simulators and see what it would
// bring, then hours, customers and results; cadet classes and the pilot school.
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { pilotMarket, ratingFamily } from '../../data/crews';
import { BAYS, CADET_PAYS, CADETS, CLASS_SIZES, HOUR_PRICES, SCHOOL, SIMULATOR, type Bays, type CadetPay, type ClassSize, type HourPrice } from '../../data/training';
import { stationsOf } from '../../engine/bases';
import type { Command, CommandError } from '../../engine/commands';
import type { Airline, GameState } from '../../engine/state';
import { toDate, type SimTime } from '../../engine/time';
import {
  cadetsMost, cadetsNow, centreOutlook, centreRefusal, centreSale, classQuote, extendUsd, nextBays, rentedYearUsd, schoolSale, schoolUsd, schoolYear, simReadyAt, simSale, simulatorNeeds, simUsd,
  trainingNow, trainingYear, planOf, type FamilyYear, type TrainingBook, type TrainingPlan, type TrainingYear,
} from '../../engine/training';
import { cadetsWanted, simOutlook } from '../../engine/trainingReview';
import type { EngineWorld } from '../../engine/world';
import { sendCommand } from '../../game/store';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { LineChart } from '../charts/LineChart';
import { Note } from '../components/Note';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { useEngineWorld } from '../game/useEngineWorld';
import { RichText } from '../help/Term';
import { useMoney } from '../management/ProposalCard';
import { familyName } from './families';

interface Props {
  game: GameState;
  world: EngineWorld;
  airline: Airline;
}
type Run = (c: Command) => Promise<void>;

export function TrainingTab({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const world = useEngineWorld();
  const [error, setError] = useState<CommandError | null>(null);
  if (!world) return null;
  const run: Run = (c) => sendCommand(c).then((r) => setError(r.ok ? null : r.error));
  const p = { game, world, airline, run };
  const refusal = centreRefusal(game, airline);
  const book = airline.training;
  return (
    <>
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
      {book?.centre ? <Centre {...p} book={book} /> : refusal ? <Panel title={t('training.title')}><p>{t(`errors.${refusal}`)}</p></Panel> : <Planner {...p} />}
      <Cadets {...p} />
      {!refusal && <School {...p} />}
    </>
  );
}

function useTools(game: GameState, airline: Airline) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { fmt, signed } = useMoney(game, airline);
  // Nobody plans to the euro.
  const k = (game.fx[airline.currency] ?? 1) / (game.fx.USD ?? 1);
  const tidy = (usd: number) => {
    const v = usd * k;
    const step = Math.abs(v) >= 10e6 ? 100_000 : Math.abs(v) >= 100_000 ? 10_000 : 1_000;
    return (Math.round(v / step) * step) / k;
  };
  return {
    t,
    language,
    fmt: (usd: number) => fmt(tidy(usd)),
    signed: (usd: number) => signed(tidy(usd)),
    n: (v: number) => formatNumber(language, Math.round(v)),
    round: (v: number) => formatNumber(language, Math.round(v / 10) * 10),
    date: (at: SimTime) => formatGameDate(language, toDate(at), false),
    own: (amount: number) => formatMoney(language, { amount: Math.round(amount), currency: airline.currency }),
  };
}

/** A simulator on its legs, seen from the side. */
function Pod({ state }: { state: 'open' | 'coming' | 'empty' }) {
  return (
    <svg viewBox="0 0 96 64" className={`simpod simpod--${state}`} aria-hidden="true">
      {state === 'empty' ? (
        <rect x="8" y="10" width="80" height="46" rx="6" className="simpod__gap" />
      ) : (
        <>
          <path d="M30 40 20 57M42 40 50 57M56 40 46 57M68 40 78 57" className="simpod__legs" />
          <path d="M12 58h74" className="simpod__legs" />
          <path d="M17 13q0-5 6-6l26-3q24 0 32 14 3 6 3 13v6q0 4-4 4H21q-4 0-4-4z" className="simpod__body" />
          <path d="M55 5q19 2 26 14 3 6 3 12l-15-1q-9-1-11-8z" className="simpod__screen" />
          <rect x="24" y="17" width="11" height="23" rx="1.5" className="simpod__door" />
        </>
      )}
    </svg>
  );
}

function HourBar({ f, tools }: { f: FamilyYear; tools: ReturnType<typeof useTools> }) {
  const { t, round } = tools;
  const parts = [['own', f.own], ['group', f.group], ['others', f.others]] as const;
  return (
    <div className="hourbar">
      <div className="hourbar__head">
        <strong>{t('crew.familyName', { name: familyName(f.family) })}</strong>
        <span className="small muted">{t('training.usedShare', { share: Math.round(((f.own + f.group + f.others) / Math.max(1, f.capacity)) * 100), hours: round(f.capacity) })}</span>
      </div>
      <div className="hourbar__track" aria-hidden="true">
        {parts.map(([key, v]) => v > 0 && <span key={key} className={`hourbar__${key}`} style={{ width: `${(v / f.capacity) * 100}%` }} />)}
      </div>
      <div className="hourbar__legend small">
        {parts.map(([key, v]) => v > 0 && (
          <span key={key}>
            <i className={`hourbar__${key}`} /> {t(`training.hours.${key}`, { hours: round(v) })}
          </span>
        ))}
      </div>
      {f.cover < 0.995 && <p className="small text--caution">{t('training.notAll', { share: Math.round(f.cover * 100) })}</p>}
    </div>
  );
}

function Money({ y, courses, capital, tools }: { y: TrainingYear; courses: number; capital: number; tools: ReturnType<typeof useTools> }) {
  const { t, signed } = tools;
  const rows: [string, number][] = [
    [t('training.saved'), y.saved + courses],
    ...(y.group ? [[t('training.fromGroup'), y.group] as [string, number]] : []),
    [t('training.fromOthers'), y.others],
    [t('training.run'), -y.run],
    [t('training.capital'), -capital],
  ];
  const net = y.net + courses - capital;
  return (
    <dl className="facts facts--compact">
      {rows.map(([label, usd]) => (
        <div key={label} className="facts__pair">
          <dt>{label}</dt>
          <dd className="mono">{signed(usd)}</dd>
        </div>
      ))}
      <dt>
        <strong>{t('training.net')}</strong>
      </dt>
      <dd className={`mono ${net >= 0 ? 'text--normal' : 'text--warning'}`}>
        <strong>{signed(net)}</strong>
      </dd>
    </dl>
  );
}

function Planner({ game, world, airline, run }: Props & { run: Run }) {
  const tools = useTools(game, airline);
  const { t, fmt, date, n } = tools;
  const needs = simulatorNeeds(airline);
  const fleet = [...new Set(Object.values(game.aircraft).filter((a) => a.airlineId === airline.id).map((a) => ratingFamily(a.typeId)))];
  const families = [...new Set([...needs.map((x) => x.family), ...fleet])];
  const [bays, setBays] = useState<Bays>(2);
  const [airportId, setAirport] = useState(airline.hubId);
  const [used, setUsed] = useState<'new' | 'used'>('new');
  const [counts, setCounts] = useState<Record<string, number>>(() => (families[0] ? { [families[0]]: 1 } : {}));
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const stations = stationsOf(airline);
  const plan: TrainingPlan = useMemo(
    () => ({ airportId, bays, sims: Object.entries(counts).flatMap(([family, c]) => Array.from({ length: c }, () => ({ family, ...(used === 'used' ? { used: true } : {}) }))), others: true, hourPrice: 'usual' }),
    [airportId, bays, counts, used],
  );
  const o = useMemo(() => centreOutlook(game, world, airline, plan), [game, world, airline, plan]);
  const pilots = needs.reduce((a, x) => a + x.pilots, 0);
  const set = (family: string, by: number) => setCounts((c) => ({ ...c, [family]: Math.max(0, (c[family] ?? 0) + by) }));
  return (
    <Panel title={t('training.title')}>
      <p>
        <RichText text={t('training.intro')} />
      </p>
      <Note>{t('training.introMore', { pilots: n(pilots), rent: fmt(rentedYearUsd(airline, game.time)) })}</Note>
      {!families.length ? (
        <p className="muted">{t('training.noFleet')}</p>
      ) : (
        <>
          <div className="field-row">
            {stations.length > 1 && (
              <label className="field">
                <span className="field__label">{t('training.where')}</span>
                <select className="input" value={airportId} onChange={(e) => setAirport(e.target.value)}>
                  {stations.map((s) => (
                    <option key={s} value={s}>
                      {world.airportById.get(s)?.iata ?? s} · {world.airportById.get(s)?.city}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="field">
              <span className="field__label">{t('training.size')}</span>
              <Segmented label={t('training.size')} value={String(bays)} options={BAYS.map((b) => ({ value: String(b), label: t('training.bays', { count: b }) }))} onChange={(b) => setBays(Number(b) as Bays)} />
            </div>
            <div className="field">
              <span className="field__label">{t('training.simulators')}</span>
              <Segmented label={t('training.simulators')} value={used} options={(['new', 'used'] as const).map((x) => ({ value: x, label: t(x === 'new' ? 'training.new' : 'training.usedOne') }))} onChange={setUsed} />
            </div>
          </div>
          <div className="simpick">
            {families.map((f) => (
              <div key={f} className="simpick__row">
                <span>
                  <strong>{familyName(f)}</strong> <span className="small muted">{t('training.pilotsPrice', { count: needs.find((x) => x.family === f)?.pilots ?? 0, price: fmt(simUsd(f, used === 'used', game.time)) })}</span>
                </span>
                <span className="stepper">
                  <button type="button" className="button button--small" aria-label={t('training.less', { name: familyName(f) })} disabled={!counts[f]} onClick={() => set(f, -1)}>
                    −
                  </button>
                  <span className="mono">{counts[f] ?? 0}</span>
                  <button type="button" className="button button--small" aria-label={t('training.more', { name: familyName(f) })} disabled={total >= bays} onClick={() => set(f, 1)}>
                    +
                  </button>
                </span>
              </div>
            ))}
          </div>
          <Note>{t(used === 'used' ? 'training.usedNote' : 'training.newNote', { years: used === 'used' ? SIMULATOR.used.lifeYears : SIMULATOR.lifeYears })}</Note>
          {total > bays ? (
            <p className="text--caution">{t('errors.trainingFull')}</p>
          ) : (
            <>
              <span className="field__label">{t('training.yearTitle')}</span>
              {o.year.families.map((f) => (
                <HourBar key={f.family} f={f} tools={tools} />
              ))}
              <Money y={o.year} courses={o.courses} capital={o.quote.writeOffYear + o.quote.interestYear} tools={tools} />
              <p className="small">{t('training.price', { usd: fmt(o.quote.usd), now: fmt(o.quote.now), date: date(o.quote.readyAt) })}</p>
              <button type="button" className="button button--primary" onClick={() => void run({ type: 'BuildTraining', airlineId: airline.id, payload: { airportId, bays, sims: plan.sims } })}>
                {t('training.build')}
              </button>
            </>
          )}
        </>
      )}
    </Panel>
  );
}

function Centre({ game, world, airline, run, book }: Props & { run: Run; book: TrainingBook }) {
  const tools = useTools(game, airline);
  const { t, fmt, signed, date, n, own, round } = tools;
  const c = book.centre!;
  const now = useMemo(() => trainingNow(game, world, airline), [game, world, airline]);
  const grown = useMemo(() => {
    const p = planOf(airline);
    return p ? trainingYear(game, world, airline, p, 1) : null;
  }, [game, world, airline]);
  const [asking, setAsking] = useState<string | null>(null);
  const bays = nextBays(c.bays);
  const free = Math.max(0, c.bays - book.sims.length);
  const year = book.weeks.reduce((a, w) => a + w.usd, 0);
  const sold = book.weeks.reduce((a, w) => a + w.others, 0);
  return (
    <>
      <Panel title={t('training.at', { airport: world.airportById.get(c.airportId)?.iata ?? '' })}>
        {!c.open && <p>{t('training.building', { date: date(c.readyAt), due: fmt(c.dueUsd) })}</p>}
        <div className="simbays">
          {book.sims.map((s) => (
            <div key={s.id} className="simbay">
              <Pod state={s.open ? 'open' : 'coming'} />
              <strong>{familyName(s.family)}</strong>
              <span className="small muted">{s.open ? t(s.used ? 'training.isUsed' : 'training.isNew') : t('training.coming', { date: date(s.readyAt), due: fmt(s.dueUsd) })}</span>
              {asking === s.id ? (
                <button type="button" className="button button--small button--danger" onClick={() => void run({ type: 'SellSimulator', airlineId: airline.id, payload: { id: s.id } })}>
                  {t('training.sellFor', { value: own(simSale(s, game.time)) })}
                </button>
              ) : (
                <button type="button" className="button button--small" onClick={() => setAsking(s.id)}>
                  {t('training.sell')}
                </button>
              )}
            </div>
          ))}
          {Array.from({ length: free }, (_, i) => (
            <div key={i} className="simbay">
              <Pod state="empty" />
              <span className="small muted">{t('training.freeBay')}</span>
            </div>
          ))}
        </div>
        {now && (
          <>
            {now.families.map((f) => (
              <HourBar key={f.family} f={f} tools={tools} />
            ))}
            <dl className="facts facts--compact">
              <dt>{t('training.weekNow')}</dt>
              <dd className={`mono ${now.net >= 0 ? 'text--normal' : 'text--warning'}`}>{signed(now.net / 52)}</dd>
              {book.weeks.length >= 4 && (
                <>
                  <dt>{t('training.lastYear', { count: book.weeks.length })}</dt>
                  <dd className="mono">{signed(year)}</dd>
                  <dt>{t('training.soldYear')}</dt>
                  <dd className="mono">{round(sold)}</dd>
                </>
              )}
              {grown && grown.net > now.net * 1.05 && (
                <>
                  <dt>{t('training.weekLater')}</dt>
                  <dd className="mono">{signed(grown.net / 52)}</dd>
                </>
              )}
            </dl>
            <Note>{t('training.weekNote')}</Note>
            {book.weeks.length > 4 && (
              <>
                <span className="field__label">{t('training.chart')}</span>
                <LineChart label={t('training.chart')} format={n} min={0} points={book.weeks.map((w) => ({ at: w.at, value: w.others, label: date(w.at) }))} />
              </>
            )}
          </>
        )}
      </Panel>
      <Panel title={t('training.othersTitle')}>
        <Note>{t('training.othersNote')}</Note>
        <label className="check">
          <input type="checkbox" checked={book.others !== undefined} onChange={(e) => void run({ type: 'SetSimHours', airlineId: airline.id, payload: { others: e.target.checked } })} />
          <span>{t('training.sellHours')}</span>
        </label>
        {book.others !== undefined && (
          <Segmented<HourPrice> label={t('training.hourPrice')} value={book.hourPrice} options={HOUR_PRICES.map((x) => ({ value: x, label: t(`training.hourPrices.${x}`) }))} onChange={(price) => void run({ type: 'SetSimHours', airlineId: airline.id, payload: { price } })} />
        )}
      </Panel>
      <Panel title={t('training.growTitle')}>
        {book.sims.length < (c.next?.bays ?? c.bays) ? <Buy game={game} world={world} airline={airline} run={run} book={book} /> : <p>{t('training.full')}</p>}
        {c.next ? (
          <p className="small">{t('training.extending', { count: c.next.bays, date: date(c.next.readyAt) })}</p>
        ) : (
          c.open && bays && (
            <button type="button" className="button" onClick={() => void run({ type: 'ExtendTraining', airlineId: airline.id, payload: {} })}>
              {t('training.extend', { count: bays, usd: fmt(extendUsd(c.bays, bays, game.time)) })}
            </button>
          )
        )}
        {asking === 'centre' ? (
          <div className="toolbar-row toolbar-row--start">
            <button type="button" className="button button--danger" onClick={() => void run({ type: 'SellTraining', airlineId: airline.id, payload: {} })}>
              {t('training.sellAll', { value: own(centreSale(book, game.time)) })}
            </button>
            <button type="button" className="button" onClick={() => setAsking(null)}>
              {t('training.keep')}
            </button>
          </div>
        ) : (
          <button type="button" className="button" onClick={() => setAsking('centre')}>
            {t('training.sellCentre')}
          </button>
        )}
      </Panel>
    </>
  );
}

/** One more simulator for a free bay. */
function Buy({ game, world, airline, run, book }: Props & { run: Run; book: TrainingBook }) {
  const { t, fmt, signed, date } = useTools(game, airline);
  const c = book.centre!;
  const families = [...new Set([...simulatorNeeds(airline).map((x) => x.family), ...Object.values(game.aircraft).filter((a) => a.airlineId === airline.id).map((a) => ratingFamily(a.typeId))])];
  const [family, setFamily] = useState(families[0] ?? '');
  const [used, setUsed] = useState<'new' | 'used'>('new');
  const s = { family, ...(used === 'used' ? { used: true } : {}) };
  const o = useMemo(
    () => (family ? simOutlook(game, world, airline, { airportId: c.airportId, bays: c.bays, sims: book.sims, others: book.others !== undefined, hourPrice: book.hourPrice }, used === 'used' ? { family, used: true } : { family }) : null),
    [game, world, airline, book, c, family, used],
  );
  if (!o) return <p className="muted">{t('training.noFleet')}</p>;
  return (
    <>
      <div className="field-row">
        <label className="field">
          <span className="field__label">{t('crew.family')}</span>
          <select className="input" value={family} onChange={(e) => setFamily(e.target.value)}>
            {families.map((f) => (
              <option key={f} value={f}>
                {familyName(f)}
              </option>
            ))}
          </select>
        </label>
        <div className="field">
          <span className="field__label">{t('training.simulators')}</span>
          <Segmented label={t('training.simulators')} value={used} options={(['new', 'used'] as const).map((x) => ({ value: x, label: t(x === 'new' ? 'training.new' : 'training.usedOne') }))} onChange={setUsed} />
        </div>
      </div>
      <p className="small">{t('training.simPrice', { usd: fmt(o.usd), date: date(simReadyAt(airline, used === 'used', game.time)) })}</p>
      <p>
        {t('training.simNet')} <strong className={`mono ${o.net >= 0 ? 'text--normal' : 'text--warning'}`}>{signed(o.net)}</strong>
      </p>
      <button type="button" className="button button--primary" onClick={() => void run({ type: 'BuySimulator', airlineId: airline.id, payload: s })}>
        {t('training.buy', { name: familyName(family) })}
      </button>
    </>
  );
}

function Cadets({ game, world, airline, run }: Props & { run: Run }) {
  const { t, fmt, date, n } = useTools(game, airline);
  const families = [...new Set([...simulatorNeeds(airline).map((x) => x.family), ...Object.values(game.aircraft).filter((a) => a.airlineId === airline.id).map((a) => ratingFamily(a.typeId))])];
  const stations = stationsOf(airline);
  const want = cadetsWanted(game, airline);
  const [size, setSize] = useState<ClassSize>(12);
  const [pay, setPay] = useState<CadetPay>('half');
  const [family, setFamily] = useState(want?.family ?? families[0] ?? '');
  const [station, setStation] = useState(airline.hubId);
  const [asking, setAsking] = useState<string | null>(null);
  const q = classQuote(game, airline, size, pay);
  const market = pilotMarket(toDate(game.time).getUTCFullYear());
  const classes = airline.training?.classes ?? [];
  const bonded = (airline.training?.bonds ?? []).reduce((a, b) => a + (b.until > game.time ? b.count : 0), 0);
  const most = cadetsMost(airline);
  return (
    <Panel title={t('training.cadets')}>
      <Note>{t('training.cadetsIntro', { months: CADETS.months })}</Note>
      <p className="small">
        {t(`training.market.${market < 0.8 ? 'scarce' : market > 1.15 ? 'plenty' : 'normal'}`)} {want ? t('training.wanted', { count: want.count, name: familyName(want.family) }) : t('training.wantedNone')}
      </p>
      {classes.length > 0 && (
        <ul className="plain-list small">
          {classes.map((c) => (
            <li key={c.id} className="toolbar-row">
              <span>{t('training.class', { count: c.count, name: familyName(c.family), airport: world.airportById.get(c.station)?.iata ?? '', date: date(c.readyAt), month: fmt(c.monthUsd) })}</span>
              {asking === c.id ? (
                <button type="button" className="button button--small button--danger" onClick={() => void run({ type: 'StopClass', airlineId: airline.id, payload: { id: c.id } })}>
                  {t('training.stopFor', { cost: fmt(c.monthUsd * CADETS.stopMonths) })}
                </button>
              ) : (
                <button type="button" className="button button--small" onClick={() => setAsking(c.id)}>
                  {t('training.stop')}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {bonded > 0 && <p className="small">{t('training.bonded', { count: bonded })}</p>}
      {!families.length ? (
        <p className="muted">{t('training.noFleet')}</p>
      ) : (
        <>
          <div className="field-row">
            <div className="field">
              <span className="field__label">{t('training.classSize')}</span>
              <Segmented label={t('training.classSize')} value={String(size)} options={CLASS_SIZES.map((x) => ({ value: String(x), label: String(x) }))} onChange={(x) => setSize(Number(x) as ClassSize)} />
            </div>
            <div className="field">
              <span className="field__label">{t('training.whoPays')}</span>
              <Segmented<CadetPay> label={t('training.whoPays')} value={pay} options={CADET_PAYS.map((x) => ({ value: x, label: t(`training.pays.${x}`) }))} onChange={setPay} />
            </div>
            <label className="field">
              <span className="field__label">{t('training.flies')}</span>
              <select className="input" value={family} onChange={(e) => setFamily(e.target.value)}>
                {families.map((f) => (
                  <option key={f} value={f}>
                    {familyName(f)}
                  </option>
                ))}
              </select>
            </label>
            {stations.length > 1 && (
              <label className="field">
                <span className="field__label">{t('training.base')}</span>
                <select className="input" value={station} onChange={(e) => setStation(e.target.value)}>
                  {stations.map((s) => (
                    <option key={s} value={s}>
                      {world.airportById.get(s)?.iata ?? s}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <Note>{t(`training.payNote.${pay}`, { years: CADETS.bondYears[pay] })}</Note>
          <p className="small">{t('training.classCost', { count: q.count, pilots: q.pilots, total: fmt(q.total), month: fmt(q.month), date: date(q.readyAt) })}</p>
          {cadetsNow(airline) + size > most ? (
            <p className="text--caution small">{t('training.tooMany', { count: most, now: n(cadetsNow(airline)) })}</p>
          ) : (
            <button type="button" className="button button--primary" onClick={() => void run({ type: 'StartClass', airlineId: airline.id, payload: { station, family, size, pay } })}>
              {t('training.startClass')}
            </button>
          )}
        </>
      )}
    </Panel>
  );
}

function School({ game, airline, run }: Props & { run: Run }) {
  const { t, fmt, signed, date, n, own } = useTools(game, airline);
  const s = airline.training?.school;
  const [asking, setAsking] = useState(false);
  const y = schoolYear(game, airline, undefined, s ? undefined : 1);
  const usd = schoolUsd(game.time);
  const capital = s ? 0 : usd / SCHOOL.lifeYears + (usd / 2) * 0.05;
  return (
    <Panel title={t('training.school')}>
      <Note>{t('training.schoolIntro', { places: SCHOOL.placesYear })}</Note>
      {s && !s.open ? (
        <p>{t('training.schoolComing', { date: date(s.readyAt) })}</p>
      ) : (
        <dl className="facts facts--compact">
          <dt>{t('training.schoolCadets')}</dt>
          <dd className="mono">{n(y.cadets)}</dd>
          <dt>{t('training.schoolStudents')}</dt>
          <dd className="mono">{n(y.students)}</dd>
          {y.saved > 0 && (
            <>
              <dt>{t('training.schoolSaved')}</dt>
              <dd className="mono">{signed(y.saved)}</dd>
            </>
          )}
          <dt>{t('training.schoolEarned')}</dt>
          <dd className="mono">{signed(y.earned)}</dd>
          <dt>{t('training.schoolRun')}</dt>
          <dd className="mono">{signed(-y.run)}</dd>
          {!s && (
            <>
              <dt>{t('training.capital')}</dt>
              <dd className="mono">{signed(-capital)}</dd>
            </>
          )}
          <dt>
            <strong>{t('training.net')}</strong>
          </dt>
          <dd className={`mono ${y.net - capital >= 0 ? 'text--normal' : 'text--warning'}`}>
            <strong>{signed(y.net - capital)}</strong>
          </dd>
        </dl>
      )}
      {!s ? (
        <button type="button" className="button" onClick={() => void run({ type: 'OpenSchool', airlineId: airline.id, payload: {} })}>
          {t('training.schoolOpen', { usd: fmt(usd), months: SCHOOL.months })}
        </button>
      ) : asking ? (
        <div className="toolbar-row toolbar-row--start">
          <button type="button" className="button button--danger" onClick={() => void run({ type: 'CloseSchool', airlineId: airline.id, payload: {} })}>
            {t('training.schoolCloseFor', { value: own(schoolSale(s, game.time)) })}
          </button>
          <button type="button" className="button" onClick={() => setAsking(false)}>
            {t('training.keep')}
          </button>
        </div>
      ) : (
        <button type="button" className="button" onClick={() => setAsking(true)}>
          {t('training.schoolClose')}
        </button>
      )}
    </Panel>
  );
}
