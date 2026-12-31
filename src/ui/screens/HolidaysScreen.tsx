// The airline's own holiday company (2026-12-31): found it, see what it earns, choose destinations, hotels and prices, and
// guarantee hotel beds for a season.
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HOLIDAYS, HOTEL_LEVELS, type HotelLevel } from '../../data/holidays';
import type { Command, CommandError } from '../../engine/commands';
import { bedPrice, bedSeasons, bedsOutlook, bestBeds, closeCost, holidayPlaces, levelAt, officeUsdYear, setupUsd, type BedSeason, type HolidayCompany, type PlaceOutlook, type Terms } from '../../engine/holidays';
import type { Airline, GameState } from '../../engine/state';
import { MINUTES_PER_DAY, toDate, type SimTime } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { holidayOutlook, sendCommand } from '../../game/store';
import { formatGameDate, formatNumber, localeFor } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { LineChart } from '../charts/LineChart';
import { Note } from '../components/Note';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { ShortList, ShortRow } from '../components/ShortList';
import { Tabs, useTab } from '../components/Tabs';
import { useEngineWorld } from '../game/useEngineWorld';
import { usePlayer } from '../game/usePlayer';
import { RichText } from '../help/Term';
import { useMoney } from '../management/ProposalCard';
import { hrefFor } from '../navigation';

const TABS = ['overview', 'places', 'beds'] as const;
/** As known as such a company is after about three years. */
const KNOWN = 0.6;

interface Props {
  game: GameState;
  world: EngineWorld;
  airline: Airline;
}

export function HolidaysScreen() {
  const { t } = useTranslation();
  const { game, airline } = usePlayer();
  const world = useEngineWorld();
  const tab = useTab(TABS);
  if (!game || !airline)
    return (
      <div className="screen">
        <Panel title={t('holidays.title')}>
          <p className="muted">{t('fleet.noGame')}</p>
          <a href={hrefFor('new')} className="button button--primary">
            {t('ops.newGame')}
          </a>
        </Panel>
      </div>
    );
  if (!world) return null;
  const h = airline.holidays;
  const p = { game, world, airline };
  return (
    <div className="screen">
      <h1 className="screen__title">{h?.name ?? t('holidays.title')}</h1>
      {h ? (
        <>
          <Tabs route="holidays" value={tab} options={TABS.map((x) => ({ value: x, label: t(`holidays.tab.${x}`) }))} />
          {tab === 'places' ? <Places key={airline.id} {...p} h={h} /> : tab === 'beds' ? <Beds key={airline.id} {...p} h={h} /> : <Overview key={airline.id} {...p} h={h} />}
        </>
      ) : (
        <Found key={airline.id} {...p} />
      )}
    </div>
  );
}

/** The year ahead by destination, worked out in the background; the last answer stays while a new one is on its way. */
function useOutlook(game: GameState, airline: Airline, terms: Partial<Terms>): PlaceOutlook[] | null {
  const [rows, setRows] = useState<PlaceOutlook[] | null>(null);
  const h = airline.holidays;
  const key = JSON.stringify([Math.floor(game.time / (7 * MINUTES_PER_DAY)), Object.keys(game.routes).length, h?.price, h?.level, h?.levels, h?.off, terms]);
  useEffect(() => {
    let live = true;
    const id = setTimeout(() => void holidayOutlook(airline.id, terms).then((x) => live && setRows(x)), 80);
    return () => {
      live = false;
      clearTimeout(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, airline.id]);
  return rows;
}

const sum = <T,>(list: readonly T[], f: (x: T) => number) => list.reduce((n, x) => n + f(x), 0);
/** Nobody forecasts a year to the euro: rounded in the money of the books. */
const tidyIn = (game: GameState, airline: Airline) => {
  const k = (game.fx[airline.currency] ?? 1) / (game.fx.USD ?? 1);
  return (usd: number, step = 10_000) => (Math.round((usd * k) / step) * step) / k;
};

function Found({ game, world, airline }: Props) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { fmt, signed } = useMoney(game, airline);
  const about = tidyIn(game, airline);
  const [name, setName] = useState(t('holidays.defaultName', { name: airline.name }).slice(0, 40));
  const [error, setError] = useState<CommandError | null>(null);
  const any = holidayPlaces(game, airline).size > 0;
  const now = useOutlook(game, airline, { trust: HOLIDAYS.trustStart + 0.08 });
  const [later, setLater] = useState<PlaceOutlook[] | null>(null);
  useEffect(() => {
    if (now) void holidayOutlook(airline.id, { trust: KNOWN }).then(setLater);
  }, [now, airline.id]);
  const office = officeUsdYear(game, world);
  const cost = setupUsd(game, world);
  const n = (v: number) => formatNumber(language, Math.round(v / 100) * 100);
  const year = (rows: PlaceOutlook[]) => {
    const good = rows.filter((r) => r.profitUsd > 0);
    return { customers: sum(good, (r) => r.customers), profit: sum(good, (r) => r.profitUsd) - office, tickets: sum(good, (r) => r.ticketsUsd) };
  };
  // Ten weeks until it opens, and people book months ahead: about two thirds of a year, and the set-up to pay.
  const part = 1 - (HOLIDAYS.setupWeeks * 7 + HOLIDAYS.firstBookings / 2) / 365;
  const first = now && year(now);
  const a = first && { customers: first.customers * part, profit: (first.profit + office) * part - office - cost, tickets: first.tickets * part };
  const b = later && year(later);
  const all = b ? b.profit + b.tickets * 0.6 : 0;
  return (
    <>
      <Panel>
        <p>{t('holidays.intro')}</p>
        <Note>{t('holidays.steps', { weeks: HOLIDAYS.setupWeeks })}</Note>
        {!any ? (
          <p className="notice">{t('holidays.none')}</p>
        ) : (
          <>
            <label className="field holidays-name">
              <span className="field__label">{t('holidays.name')}</span>
              <input className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
            </label>
            {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
            <button type="button" className="button button--primary" onClick={() => void sendCommand({ type: 'FoundHolidays', airlineId: airline.id, payload: { name } }).then((r) => setError(r.ok ? null : r.error))}>
              {t('holidays.found', { cost: fmt(cost) })}
            </button>
          </>
        )}
      </Panel>
      {any && (
        <Panel title={t('holidays.forecast')}>
          {!a || !b ? (
            <p className="muted">{t('holidays.working')}</p>
          ) : (
            <>
              <table className="table">
                <thead>
                  <tr>
                    <th />
                    <th className="num">{t('holidays.firstYear')}</th>
                    <th className="num">{t('holidays.later')}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>{t('holidays.customers')}</td>
                    <td className="num mono">{n(a.customers)}</td>
                    <td className="num mono">{n(b.customers)}</td>
                  </tr>
                  <tr>
                    <td>{t('holidays.profit')}</td>
                    <td className={`num mono ${a.profit < 0 ? 'text--warning' : 'text--normal'}`}>{signed(about(a.profit))}</td>
                    <td className={`num mono ${b.profit < 0 ? 'text--warning' : 'text--normal'}`}>{signed(about(b.profit))}</td>
                  </tr>
                  <tr>
                    <td>{t('holidays.tickets')}</td>
                    <td className="num mono">{fmt(about(a.tickets))}</td>
                    <td className="num mono">{fmt(about(b.tickets))}</td>
                  </tr>
                </tbody>
              </table>
              <p>{t(`holidays.verdict.${all * 3 >= cost ? 'good' : all > 0 ? 'slow' : 'bad'}`)}</p>
              <h3 className="field__label">{t('holidays.best')}</h3>
              <ul className="plain-list small">
                {later.slice(0, 5).map((r) => (
                  <li key={r.airportId}>{t('holidays.bestLine', { city: world.airportById.get(r.airportId)?.city ?? r.airportId, customers: n(r.customers) })}</li>
                ))}
              </ul>
              <Note>{t('holidays.forecastNote')}</Note>
            </>
          )}
        </Panel>
      )}
    </>
  );
}

function Overview({ game, airline, h }: Props & { h: HolidayCompany }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { fmt, signed } = useMoney(game, airline);
  const [ask, setAsk] = useState(false);
  const n = (v: number) => formatNumber(language, Math.round(v));
  const year = h.weeks.slice(-52);
  const last = h.weeks.at(-1);
  const customers = sum(year, (w) => w.customers);
  const revenue = sum(year, (w) => w.revenue);
  const profit = revenue - sum(year, (w) => w.costs);
  const empty = sum(year, (w) => w.empty);
  const pax = sum((game.finance[airline.id]?.history ?? []).slice(-year.length || undefined), (w) => sum(Object.values(w.routes), (r) => r.pax));
  const cost = closeCost(game, h);
  const date = (x: SimTime) => formatGameDate(language, toDate(x), false);
  const tone = (v: number) => (v < 0 ? 'text--warning' : 'text--normal');
  return (
    <>
      <Panel>
        {game.time < h.openAt && <p className="notice">{t('holidays.opens', { date: date(h.openAt) })}</p>}
        <dl className="facts facts--compact">
          {last && (
            <>
              <dt>{t('holidays.lastWeek')}</dt>
              <dd className="mono">
                <span className={tone(last.revenue - last.costs)}>{signed(last.revenue - last.costs)}</span> <span className="muted">· {n(last.customers)} {t('holidays.customers')}</span>
              </dd>
              <dt>{t('holidays.year')}</dt>
              <dd className="mono">
                <span className={tone(profit)}>{signed(profit)}</span> <span className="muted">· {n(customers)} {t('holidays.customers')}</span>
              </dd>
            </>
          )}
          {revenue > 0 && (
            <>
              <dt>{t('holidays.margin')}</dt>
              <dd className="mono">{formatNumber(language, (profit / revenue) * 100, 1)} %</dd>
            </>
          )}
          {pax > 0 && customers > 0 && (
            <>
              <dt>{t('holidays.share')}</dt>
              <dd className="mono">{formatNumber(language, ((2 * customers) / pax) * 100, 1)} %</dd>
            </>
          )}
          {empty > 0 && (
            <>
              <dt>{t('holidays.empty')}</dt>
              <dd className="mono">{fmt(empty)}</dd>
            </>
          )}
          <dt>{t('holidays.trust')}</dt>
          <dd className="mono">{n(h.trust * 100)} / 100</dd>
        </dl>
        <Note>{t('holidays.trustNote')}</Note>
      </Panel>
      <Panel title={t('holidays.chart')}>
        {year.length < 2 ? (
          <p className="muted">{t('holidays.noWeeks')}</p>
        ) : (
          <LineChart label={t('holidays.chart')} format={signed} guides={[{ value: 0, tone: 'quiet' }]} points={year.map((w) => ({ at: w.at, value: w.revenue - w.costs, label: date(w.at) }))} />
        )}
      </Panel>
      <Panel>
        {ask ? (
          <div className="toolbar-row">
            <span className="small">{t(cost > 0 ? 'holidays.closeAsk' : 'holidays.closeAskFree', { name: h.name, cost: fmt(cost) })}</span>
            <button type="button" className="button button--danger" onClick={() => void sendCommand({ type: 'CloseHolidays', airlineId: airline.id, payload: {} })}>
              {t('holidays.close')}
            </button>
            <button type="button" className="button" onClick={() => setAsk(false)}>
              {t('holidays.cancel')}
            </button>
          </div>
        ) : (
          <button type="button" className="button" onClick={() => setAsk(true)}>
            {t('holidays.close')}
          </button>
        )}
      </Panel>
    </>
  );
}

const setTo = (airline: Airline, payload: Extract<Command, { type: 'SetHolidays' }>['payload']) => sendCommand({ type: 'SetHolidays', airlineId: airline.id, payload });

function Places({ game, world, airline, h }: Props & { h: HolidayCompany }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { fmt, signed } = useMoney(game, airline);
  const about = tidyIn(game, airline);
  const [price, setPrice] = useState(h.price);
  const rows = useOutlook(game, airline, { price });
  const on = rows?.filter((r) => r.on) ?? [];
  const n = (v: number) => formatNumber(language, Math.round(v));
  const pct = (v: number) => `${v > 1 ? '+' : v < 1 ? '−' : '±'}${Math.abs(Math.round((v - 1) * 100))} %`;
  const levels = HOTEL_LEVELS.map((l) => ({ value: l, label: t(`holidays.level.${l}`) }));
  const profit = sum(on, (r) => r.profitUsd) - officeUsdYear(game, world);
  return (
    <>
      <Panel>
        <div className="field">
          <span className="field__label">{t('holidays.hotels')}</span>
          <Segmented<HotelLevel> label={t('holidays.hotels')} value={h.level} options={levels} onChange={(level) => void setTo(airline, { level })} />
          <Note>{t('holidays.hotelsNote', { up: Math.round((HOLIDAYS.level.upscale - 1) * 100), down: Math.round((1 - HOLIDAYS.level.simple) * 100) })}</Note>
        </div>
        <label className="field">
          <span className="field__label">
            {t('holidays.price')}: <span className="mono">{price === 1 ? t('holidays.usual') : pct(price)}</span>
          </span>
          <input type="range" min={HOLIDAYS.price[0]} max={HOLIDAYS.price[1]} step={0.01} value={price} onChange={(e) => setPrice(Number(e.target.value))} onPointerUp={() => void setTo(airline, { price })} onKeyUp={() => void setTo(airline, { price })} onBlur={() => price !== h.price && void setTo(airline, { price })} />
          <Note>{t('holidays.priceNote')}</Note>
        </label>
        {rows && (
          <p>
            <strong>{t('holidays.yearNow')}:</strong> {t('holidays.settingsNote', { customers: n(sum(on, (r) => r.customers)), profit: signed(about(profit)) })}
          </p>
        )}
      </Panel>
      <Panel title={t('holidays.tab.places')}>
        {!rows ? (
          <p className="muted">{t('holidays.working')}</p>
        ) : (
          <ShortList
            id="holidays.places"
            items={rows}
            empty={t('holidays.emptyList')}
            head={[t('holidays.head.place'), t('holidays.head.package'), t('holidays.head.customers'), t('holidays.head.result')]}
            row={(r) => {
              const place = h.places[r.airportId];
              return (
                <ShortRow
                  key={r.airportId}
                  title={world.airportById.get(r.airportId)?.iata ?? r.airportId}
                  sub={`${world.airportById.get(r.airportId)?.city ?? ''} · ${t(`holidays.kind.${r.kind}`)}`}
                  chips={r.on ? null : <span className="chip">{t('holidays.notSold')}</span>}
                  cells={[`${fmt(r.priceUsd)} · ${t('holidays.nights', { count: r.nights })}`, t('holidays.cell.customers', { value: n(r.customers) })]}
                  value={signed(about(r.profitUsd, 1000))}
                  tone={r.on ? (r.profitUsd < 0 ? 'text--warning' : 'text--normal') : 'muted'}
                >
                  {place && place.customers > 0 && <p>{t('holidays.flown', { customers: n(place.customers), result: signed(place.revenue - place.costs) })}</p>}
                  {r.ticketsUsd > 0 && <p className="small muted">{t('holidays.extraTickets', { value: fmt(about(r.ticketsUsd)) })}</p>}
                  <label className="field">
                    <span className="field__label">{t('holidays.hotels')}</span>
                    <select className="input" value={h.levels[r.airportId] ?? ''} onChange={(e) => void setTo(airline, { place: { airportId: r.airportId, level: (e.target.value || null) as HotelLevel | null } })}>
                      <option value="">{t('holidays.asCompany', { level: t(`holidays.level.${h.level}`) })}</option>
                      {levels.map((l) => (
                        <option key={l.value} value={l.value}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="check">
                    <input type="checkbox" checked={r.on} onChange={(e) => void setTo(airline, { place: { airportId: r.airportId, on: e.target.checked } })} /> {t('holidays.sell')}
                  </label>
                </ShortRow>
              );
            }}
          />
        )}
      </Panel>
    </>
  );
}

function Beds({ game, world, airline, h }: Props & { h: HolidayCompany }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { fmt, signed } = useMoney(game, airline);
  const about = tidyIn(game, airline);
  const seasons = bedSeasons(game.time);
  // The next one first: the running season is mostly over.
  const [start, setStart] = useState((seasons.find((s) => s.start > game.time) ?? seasons[0])?.start ?? 0);
  const season = seasons.find((s) => s.start === start) ?? seasons[0];
  const rows = useOutlook(game, airline, {});
  const [error, setError] = useState<CommandError | null>(null);
  const [busy, setBusy] = useState(false);
  const have = (id: string) => sum(h.beds.filter((b) => b.airportId === id && season && b.until === season.end), (b) => b.beds);
  const list = useMemo(() => {
    if (!rows || !season) return [];
    return rows
      .filter((r) => r.on && r.customers > 0)
      .map((r) => {
        const o = bedsOutlook(game, world, h, r, season, 0);
        const need = Math.max(0, ...o.need.map((x) => x.beds));
        const has = have(r.airportId);
        const best = bestBeds(game, world, h, r, season);
        const more = Math.max(0, Math.round(best.beds / 10) * 10 - has);
        const base = bedsOutlook(game, world, h, r, season, has).worthUsd;
        const gain = bedsOutlook(game, world, h, r, season, has + more).worthUsd - base;
        return { r, need, has, more, gain };
      })
      .filter((x) => x.need >= 3 || x.has > 0)
      .sort((x, y) => y.gain - x.gain || y.has - x.has);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, season?.start, h.beds, h.price, h.level, h.levels, world]);
  if (!season) return null;
  const nights = Math.max(0, (season.end - Math.max(season.start, game.time)) / MINUTES_PER_DAY);
  const cost = (id: string, beds: number) => beds * bedPrice(game, world, h, id, season.discount) * nights;
  const ideas = list.filter((x) => x.more > 0 && x.gain > 0);
  const sign = async (items: { airportId: string; beds: number }[]) => {
    setBusy(true);
    setError(null);
    for (const x of items) {
      const r = await sendCommand({ type: 'SignBeds', airlineId: airline.id, payload: { ...x, season: season.start } });
      if (!r.ok) {
        setError(r.error);
        break;
      }
    }
    setBusy(false);
  };
  const off = Math.round(season.discount * 100);
  const n = (v: number) => formatNumber(language, Math.round(v));
  const label = (s: BedSeason) => t(`holidays.season.${s.kind}`, { year: s.kind === 'summer' ? toDate(s.start).getUTCFullYear() : `${toDate(s.start).getUTCFullYear()}/${String(toDate(s.end).getUTCFullYear()).slice(2)}` });
  return (
    <Panel>
      <p className="muted">
        <RichText text={t('holidays.bedsIntro')} />
      </p>
      {seasons.length > 1 && <Segmented label={t('holidays.seasonLabel')} value={String(season.start)} options={seasons.map((s) => ({ value: String(s.start), label: label(s) }))} onChange={(v) => setStart(Number(v))} />}
      <p>{season.until > game.time && season.start > game.time ? t('holidays.discount', { off, date: formatGameDate(language, toDate(season.until), false) }) : t('holidays.running', { off })}</p>
      {!rows ? (
        <p className="muted">{t('holidays.working')}</p>
      ) : (
        <>
          {ideas.length > 0 ? (
            <div className="toolbar-row">
              <button type="button" className="button button--primary" disabled={busy} onClick={() => void sign(ideas.map((x) => ({ airportId: x.r.airportId, beds: x.more })))}>
                {t('holidays.signAll', { count: ideas.length })}
              </button>
              <span className="small muted">{t('holidays.signAllCost', { beds: n(sum(ideas, (x) => x.more)), total: fmt(about(sum(ideas, (x) => cost(x.r.airportId, x.more)))), worth: fmt(about(sum(ideas, (x) => x.gain))) })}</span>
            </div>
          ) : (
            list.length > 0 && <p className="text--normal">{t('holidays.allDone')}</p>
          )}
          {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
          <ShortList
            id="holidays.beds"
            items={list}
            empty={t('holidays.emptyList')}
            head={[t('holidays.headBeds.place'), t('holidays.headBeds.need'), t('holidays.headBeds.have'), t('holidays.headBeds.worth')]}
            row={(x) => (
              <ShortRow
                key={x.r.airportId}
                title={world.airportById.get(x.r.airportId)?.iata ?? x.r.airportId}
                sub={`${world.airportById.get(x.r.airportId)?.city ?? ''} · ${t(`holidays.level.${levelAt(h, x.r.airportId)}`)}`}
                cells={[t('holidays.cell.need', { value: n(x.need) }), t('holidays.cell.have', { value: n(x.has) })]}
                value={x.gain > 0 ? signed(about(x.gain, 1000)) : '—'}
                tone={x.gain > 0 ? 'text--normal' : 'muted'}
              >
                <BedPicker game={game} world={world} airline={airline} h={h} season={season} r={x.r} has={x.has} suggested={x.more} cost={cost} busy={busy} onSign={(beds) => void sign([{ airportId: x.r.airportId, beds }])} />
              </ShortRow>
            )}
          />
        </>
      )}
    </Panel>
  );
}

function BedPicker({ game, world, airline, h, season, r, has, suggested, cost, busy, onSign }: Props & { h: HolidayCompany; season: BedSeason; r: PlaceOutlook; has: number; suggested: number; cost: (id: string, beds: number) => number; busy: boolean; onSign: (beds: number) => void }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { fmt, signed } = useMoney(game, airline);
  const about = tidyIn(game, airline);
  const [picked, setPicked] = useState<number | null>(null);
  const beds = picked ?? suggested;
  const base = bedsOutlook(game, world, h, r, season, has);
  const need = base.need;
  const most = Math.max(10, ...need.map((x) => x.beds), has + beds);
  const max = Math.max(20, Math.ceil(most / 10) * 12 - has);
  const gain = bedsOutlook(game, world, h, r, season, has + beds).worthUsd - base.worthUsd;
  const month = new Intl.DateTimeFormat(localeFor(language), { month: 'short', timeZone: 'UTC' });
  return (
    <>
      <span className="field__label">{t('holidays.needMonths')}</span>
      <div className="bed-months" role="img" aria-label={need.map((x) => `${month.format(new Date(Date.UTC(2026, x.month, 15)))} ${Math.round(x.beds)}`).join(', ')}>
        {need.map((x) => (
          <div key={x.month} className="bed-months__one">
            <span className="mono">{Math.round(x.beds)}</span>
            <span className="bed-months__plot">
              <span className="bed-months__need" style={{ height: `${(x.beds / most) * 100}%` }} />
              <span className="bed-months__have" style={{ bottom: `${((has + beds) / most) * 100}%` }} />
            </span>
            <span className="muted">{month.format(new Date(Date.UTC(2026, x.month, 15)))}</span>
          </div>
        ))}
      </div>
      <label className="field">
        <span className="field__label">{t('holidays.guaranteeMore', { count: beds })}</span>
        <input type="range" min={0} max={max} step={10} value={Math.min(max, beds)} onChange={(e) => setPicked(Number(e.target.value))} />
      </label>
      <p className="small">
        {t('holidays.recommended', { count: suggested })} · {t('holidays.bedNight', { value: fmt(bedPrice(game, world, h, r.airportId, season.discount)), total: fmt(about(cost(r.airportId, beds), 1000)) })}
      </p>
      {beds > 0 && (
        <>
          <p className={gain >= 0 ? 'text--normal' : 'text--warning'}>{t('holidays.worth', { value: signed(about(gain, 1000)) })}</p>
          <button type="button" className="button button--primary" disabled={busy} onClick={() => (onSign(beds), setPicked(0))}>
            {t('holidays.sign', { count: beds })}
          </button>
          <p className="small muted">{t('holidays.cantBack')}</p>
        </>
      )}
    </>
  );
}
