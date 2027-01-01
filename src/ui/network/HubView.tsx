import { useEffect, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getAircraftType } from '../../data/aircraft';
import { HANGARS } from '../../data/maintenance';
import { apronOf, onGround, WEEK_MIN, type Stand } from '../../engine/apron';
import { stationOf } from '../../engine/bases';
import type { CommandError } from '../../engine/commands';
import { priceLevelAt } from '../../engine/era';
import { CONTACT_GATE_USD_YEAR, freeGates, gateCostUsdYear, isPierOpen, pierGates, gatesAt, gatesOf, hubGatesCached, loungeCrowding, REMOTE_STAND_USD_YEAR } from '../../engine/hub';
import { liveryOf } from '../../engine/livery';
import { convert, money } from '../../engine/money';
import type { Airline, GameState } from '../../engine/state';
import { toDate, weekdayOf } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { sendCommand } from '../../game/store';
import { formatGameDate, formatMoney, formatMonthYear, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { HOUR_PROFILE } from '../../data/slots';
import { unit } from '../../engine/hash';
import { topPaint } from '../airport/AircraftTop';
import { AirportPlans } from '../airport/AirportPlans';
import { Services } from '../airport/Services';
import { GateContract, OwnPier } from '../airport/Gates';
import { pierForecast } from '../../engine/gates';
import { terminalPlan, type PlanInput } from '../airport/plan';
import { realPlan, terminalFor } from '../airport/realPlan';
import { RealMap } from '../airport/RealMap';
import { useLayout } from '../airport/useLayout';
import { membershipOf, realAllianceOf } from '../../engine/alliances';
import { distanceKm } from '../../engine/geo';
import { samePick, TerminalMap, type Picked, type Standing, type Visitor } from '../airport/TerminalMap';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { weekdayNames } from '../game/timetableText';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { hrefFor } from '../navigation';
import { Note } from '../components/Note';
import { useWidth } from '../charts/useWidth';

const DAY = 1440;
const STEP = 5;
const hhmm = (minute: number) => {
  const m = ((Math.round(minute) % DAY) + DAY) % DAY;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
const H = 84;
/** Real layout or simple plan: kept while the app is open. */
let drawing: 'real' | 'simple' = 'real';

/** One of your airports (2026-12-29): the terminal from above with your aircraft, over the day; gates to rent or give back. */
export function HubView({ game, world, airline, airportId }: { game: GameState; world: EngineWorld; airline: Airline; airportId: string }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const wideScreen = useMediaQuery('(min-width: 900px)');
  const airport = world.airportById.get(airportId);
  const code = (id: string) => world.airportById.get(id)?.iata ?? id;
  const gates = gatesOf(airline, airportId) ?? { contact: 0, remote: 0 };
  const free = freeGates(game, world, airline.id, airportId);
  const total = airport ? gatesAt(airport, game) : { contact: 0, remote: 0 };
  const load = hubGatesCached(game, world, airline.id, airportId);
  const apron = useMemo(() => apronOf(game, world, airline.id, airportId), [game, world, airline.id, airportId]);
  const [day, setDay] = useState(() => (load.peak ? Math.floor(load.peakAt / DAY) : weekdayOf(game.time)));
  const [minute, setMinute] = useState(() => (load.peak ? load.peakAt % DAY : 12 * 60));
  const [playing, setPlaying] = useState(false);
  const id = useId();
  const [dayBox, W] = useWidth<HTMLDivElement>(720);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [error, setError] = useState<CommandError | null>(null);
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setMinute((m) => (m + 10) % DAY), 90);
    return () => clearInterval(timer);
  }, [playing]);

  // The airport's own building site, while it builds.
  const building = (game.airportWorks ?? []).filter((w) => w.airportId === airportId && w.status === 'building' && w.gates > 0);
  const sites = (airline.piers ?? []).filter((p) => p.airportId === airportId && !isPierOpen(p));
  const inPiers = pierGates(airline, airportId);
  const costs = gateCostUsdYear(airline, airportId, game.time);
  const own = Object.values(game.hangars).filter((h) => h.airlineId === airline.id && h.airportId === airportId);
  const lounge = airline.lounges?.find((l) => l.airportId === airportId);
  const layout = useLayout(airportId, game.time);
  const [look, setLook] = useState(drawing);
  // The airlines that really fly here, at their own gates: who stands where and when is made up from their flights a week.
  const residents = useMemo(() => {
    const weekly = new Map<string, { all: number; far: number }>();
    for (const r of world.realAirlines?.routesAt(airportId) ?? []) {
      if (r.airline === airline.realId) continue;
      const w = weekly.get(r.airline) ?? { all: 0, far: 0 };
      const n = ((r.weeklyAB ?? 5) + (r.weeklyBA ?? 5)) / 2;
      const [a, b] = [world.airportById.get(r.a), world.airportById.get(r.b)];
      w.all += n;
      if (a && b && distanceKm(a, b) > 4500) w.far += n;
      weekly.set(r.airline, w);
    }
    return [...weekly]
      .filter(([id]) => game.ai.airlines[id]?.status !== 'player' && game.ai.airlines[id]?.status !== 'bankrupt')
      .sort((a, b) => b[1].all - a[1].all)
      .slice(0, 40)
      .map(([id, w]) => ({ id, ...w, terminal: layout ? terminalFor(airportId, { realId: id, alliance: realAllianceOf(game, world, id), model: world.realAirlines?.byId.get(id)?.model }) : 0 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world, airportId, airline.realId, game.ai, layout]);
  const flightsHere = residents.reduce((n, r) => n + r.all, 0);
  // Long flights stand about twice as long and need the big gates.
  const longHaul = (terminal: number) => {
    const here = residents.filter((r) => r.terminal === terminal);
    const from = here.length ? here : residents;
    const all = from.reduce((n, r) => n + r.all, 0);
    return all ? Math.round(Math.min(0.9, (2 * from.reduce((n, r) => n + r.far, 0)) / all) * 20) / 20 : 0;
  };
  const longKey = layout ? [0, 1, 2, 3, 4, 5].map(longHaul).join() : '';
  const input: PlanInput = {
    width: wideScreen ? 900 : 400,
    contact: { mine: gates.contact, wide: apron.contact.wide, free: free.contact, other: Math.max(0, total.contact - gates.contact - free.contact) },
    own: apron.piers,
    sites: [...sites, ...building],
    remote: { mine: apron.remote.count, wide: apron.remote.wide, free: free.remote },
    parked: apron.parked,
    hangars: own.map((h) => ({ size: h.size, bays: HANGARS[h.size].bays })),
    loungeSeats: lounge?.seats ?? 0,
    cargoKt: airline.facilities?.find((f) => f.kind === 'cargo' && f.airportId === airportId && f.open)?.size ?? 0,
  };
  // (The simple plan also stands in while the real layout loads.)
  const simple = terminalPlan(input);
  const real = useMemo(
    () => (layout && look === 'real' ? realPlan(layout, input, { realId: airline.realId, alliance: membershipOf(game, world, airline)?.alliance, model: airline.business?.model }, longHaul) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [layout, look, JSON.stringify(input), airline.id, longKey],
  );
  const plan: { spots: { place: Stand['place']; no: number; owner: string; wide: boolean; ref?: string; gate?: string; terminal?: number }[] } = real ?? simple;

  const at = day * DAY + minute;
  const ground = onGround(apron, at);
  /** The next take-off and last landing of an aircraft here, seen from this minute. */
  const flights = useMemo(() => {
    const of = new Map<string, { at: number; pairId: string; out: boolean }[]>();
    for (const s of apron.stands)
      for (const k of s.keys) {
        const out = k.endsWith(':0');
        (of.get(s.aircraftId) ?? of.set(s.aircraftId, []).get(s.aircraftId)!).push({ at: (out ? s.to : s.from) % WEEK_MIN, pairId: k.slice(0, -2), out });
      }
    return of;
  }, [apron]);
  const around = (aircraftId: string, out: boolean) => {
    const wait = (x: number) => (((out ? x - at : at - x) % WEEK_MIN) + WEEK_MIN) % WEEK_MIN;
    const f = (flights.get(aircraftId) ?? []).filter((x) => x.out === out).sort((a, b) => wait(a.at) - wait(b.at))[0];
    const pair = f && game.flights[f.pairId];
    const route = pair && game.routes[pair.routeId];
    return route ? { at: f.at, dest: code(route.destinationId), no: `${airline.iata} ${pair.flightNumber + (out ? 0 : 1)}` } : null;
  };
  const standing = new Map<string, Standing>();
  for (const s of ground) {
    const a = game.aircraft[s.aircraftId];
    if (!a) continue;
    // (Now and then two visits share a number for some minutes: the second one is drawn on a gate that is empty then.)
    let no = s.no;
    if (standing.has(`${s.place}|${no}`)) no = plan.spots.find((x) => x.place === s.place && x.owner === 'mine' && !ground.some((g) => g.place === s.place && g.no === x.no) && !standing.has(`${s.place}|${x.no}`))?.no ?? no;
    standing.set(`${s.place}|${no}`, { stand: s, typeId: a.typeId, paint: topPaint(liveryOf(airline, a)), ...(s.place === 'contact' || s.place === 'remote' ? { next: around(a.id, true)?.dest ?? '' } : {}) });
  }
  const others = new Map<number, Visitor>();
  for (const s of plan.spots) {
    if (s.owner !== 'other' || !flightsHere) continue;
    // Each gate changes its aircraft about every 80 minutes, the big ones every 150.
    const stay = s.wide ? 150 : 80;
    const shift = unit(`gate|${airportId}|${s.no}`) * stay;
    const turn = Math.floor((at + shift) / stay);
    if (unit(`busy|${airportId}|${s.no}|${turn}`) > HOUR_PROFILE[Math.floor(minute / 60)]! * 0.8) continue;
    // Who uses this terminal (everybody, where the game doesn't know).
    const weight = (r: (typeof residents)[number]) => (s.wide ? r.far : r.all - r.far * 0.9);
    const users = residents.filter((r) => weight(r) > 0 && r.terminal === s.terminal);
    const from = users.length ? users : residents.filter((r) => weight(r) > 0);
    let left = unit(`who|${airportId}|${s.no}|${turn}`) * from.reduce((n, r) => n + weight(r), 0);
    const id = (from.find((r) => (left -= weight(r)) < 0) ?? from[0])?.id;
    const who = id && world.realAirlines!.byId.get(id);
    if (who) others.set(s.no, { name: who.name, typeId: s.wide ? 'B789' : 'A320', paint: { body: '#e3e7ed', tail: who.colors.primary, engine: '#9aa5b5' } });
  }
  const count = (place: Stand['place']) => ground.filter((s) => s.place === place).length;

  const level = priceLevelAt(game.time);
  const book = (usd: number) => formatMoney(language, convert(money(usd, 'USD'), airline.currency, game.fx));
  const days = weekdayNames(language);
  const rent = async (contact: number, remote: number) => {
    const r = await sendCommand({ type: 'RentGates', airlineId: airline.id, payload: { contact, remote, airportId } });
    setError(r.ok ? null : r.error);
    if (r.ok) setPicked(null);
  };
  const pick = (p: Picked) => {
    setError(null);
    setPlaying(false);
    setPicked(samePick(picked, p) ? null : p);
  };
  // Landings and take-offs of the week, and how many of them at the building.
  const movements = (places: Stand['place'][]) => apron.stands.reduce((n, s) => n + (places.includes(s.place) ? s.keys.length : 0), 0);
  const all = movements(['contact', 'remote']);
  const contactShare = all ? movements(['contact']) / all : null;
  const based = Object.values(game.aircraft).filter((a) => a.airlineId === airline.id && a.status === 'active' && stationOf(airline, a) === airportId).length;
  const departures = all / 2;
  const cells = DAY / STEP;
  const today = load.load.slice(day * cells, (day + 1) * cells);
  const max = Math.max(1, gates.contact + inPiers, ...load.load);
  const loadY = (n: number) => H - (n / max) * (H - 6);
  const gateY = loadY(gates.contact + inPiers);
  const shape = `M0,${H}${today.map((n, i) => `H${((i * W) / cells).toFixed(1)}V${loadY(n).toFixed(1)}`).join('')}H${W}V${H}Z`;

  const map = {
    standing,
    others,
    picked,
    onPick: pick,
    label: t('station.title', { city: airport?.city || airportId }),
    siteLabels: [...sites.map((p) => t('gates.site', { date: formatGameDate(language, toDate(pierForecast(p).opensAt), false) })), ...building.map((w) => t('works.site', { date: formatMonthYear(language, toDate(w.opensAt)) }))],
  };

  return (
    <>
      <div className="station__facts">
        {[
          [t('station.based'), formatNumber(language, based)],
          [t('station.departures'), formatNumber(language, Math.round(departures))],
          [t('station.gatesUsed'), `${load.peak} / ${gates.contact + inPiers + gates.remote}`],
          [t('station.atBuilding'), contactShare === null ? '—' : `${Math.round(contactShare * 100)} %`],
          [t('station.rentYear'), book(costs.rent + costs.piers)],
        ].map(([label, value]) => (
          <div key={label} className="station__fact">
            <span className="small muted">{label}</span>
            <strong className="mono">{value}</strong>
          </div>
        ))}
      </div>
      <Panel title={t('station.title', { city: airport?.city || airportId })} code={code(airportId)} className="panel--wide">
        <div className="toolbar-row">
          <Segmented label={t('station.day')} value={String(day)} options={days.map((d, i) => ({ value: String(i), label: d }))} onChange={(d) => setDay(Number(d))} />
        </div>
        <div className="station__time">
          <button type="button" className="button button--small" aria-pressed={playing} onClick={() => setPlaying(!playing)}>
            {playing ? t('station.stop') : t('station.play')}
          </button>
          <strong className="mono station__clock">{hhmm(minute)}</strong>
          <span className="small muted">{t('station.now', { gates: count('contact'), remote: count('remote'), parked: count('parked') + count('hangar') })}</span>
        </div>
        <div className="station__slider" ref={dayBox}>
          <svg width={W} height={H + 18} className="waves__chart" role="img" aria-label={t('hub.chartLabel')}>
            {/* The part above the dashed line (more aircraft than gates at the building) in amber. */}
            <clipPath id={`${id}in`}>
              <rect x={0} y={gateY} width={W} height={H - gateY} />
            </clipPath>
            <clipPath id={`${id}over`}>
              <rect x={0} y={0} width={W} height={gateY} />
            </clipPath>
            <path d={shape} clipPath={`url(#${id}in)`} className="hub__load" />
            <path d={shape} clipPath={`url(#${id}over)`} className="hub__load hub__load--over" />
            <line x1={0} x2={W} y1={H} y2={H} className="chart__grid" />
            <line x1={0} x2={W} y1={gateY} y2={gateY} className="hub__line" />
            <line x1={(minute / DAY) * W} x2={(minute / DAY) * W} y1={0} y2={H} className="station__hand" />
            {[0, 6, 12, 18].map((h) => (
              <text key={h} x={(h / 24) * W + 2} y={H + 14} className="waves__tick">
                {`${String(h).padStart(2, '0')}:00`}
              </text>
            ))}
          </svg>
          <input type="range" min={0} max={DAY - STEP} step={STEP} value={minute} aria-label={t('station.time')} aria-valuetext={hhmm(minute)} onChange={(e) => { setPlaying(false); setMinute(Number(e.target.value)); }} />
        </div>
        <Note>{t('station.chartNote')}</Note>
        {layout && (
          <Segmented
            label={t('station.look')}
            value={look}
            options={[
              { value: 'real', label: t('station.lookReal') },
              { value: 'simple', label: t('station.lookSimple') },
            ]}
            onChange={(l) => {
              setLook((drawing = l));
              setPicked(null);
            }}
          />
        )}
        {real && layout ? <RealMap key={airportId} layout={layout} plan={real} {...map} /> : <TerminalMap plan={simple} {...map} />}
        {real && <Note>{t('station.realNote')}</Note>}
        <Note>{t('station.tapNote', { free: free.contact, freeRemote: free.remote })}</Note>
        {picked && (
          <div className="station__picked" aria-live="polite">
            {pickedInfo()}
            {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
          </div>
        )}
        <details className="station__more">
          <summary>{t('station.several')}</summary>
          <GateForm key={`${gates.contact}|${gates.remote}`} gates={gates} free={free} onRent={rent} />
          <Note>{t('hub.rentValue', { contact: book(CONTACT_GATE_USD_YEAR * level), remote: book(REMOTE_STAND_USD_YEAR * level) })}</Note>
          <Note>{t('hub.gatesIntro')}</Note>
          {!picked && error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
        </details>
      </Panel>
      <GateContract game={game} world={world} airline={airline} airportId={airportId} />
      <AirportPlans game={game} world={world} airline={airline} airportId={airportId} />
      <Services game={game} world={world} airline={airline} airportId={airportId} />
      <OwnPier game={game} world={world} airline={airline} airportId={airportId} />
    </>
  );

  /** "Gate F12" at a real airport, "Gate 12" in the simple plan. */
  function spotName(place: Stand['place'], no: number): string {
    const s = plan.spots.find((x) => x.place === place && x.no === no);
    if (s?.ref?.startsWith('?')) return `${t(`station.place.${place}`)} ${s.gate ?? ''}`.trim();
    const number = s?.ref ?? (place === 'parked' ? '' : `${place === 'remote' ? 'R' : ''}${no + 1}`);
    return `${t(`station.place.${place}`)} ${number}${s?.gate ? ` (${t('station.gateOf', { gate: s.gate })})` : ''}`.trim();
  }

  /** What was tapped in the drawing, and what you can do with it. */
  function pickedInfo() {
    if (!picked) return null;
    if (picked.kind === 'lounge') {
      const crowd = lounge && lounge.readyAt <= game.time ? loungeCrowding(game, airline.id, lounge) : null;
      return (
        <>
          <strong>{t('hub.lounge')}</strong>
          <p className="small">
            {lounge && t('hub.loungeValue', { seats: lounge.seats, quality: t(`lounge.quality.${lounge.quality}`) })}
            {lounge && lounge.readyAt > game.time ? ` · ${t('lounge.closedUntil', { date: formatGameDate(language, toDate(lounge.readyAt), false) })}` : ''}
            {crowd ? ` · ${t('hub.visitors')}: ${t('hub.visitorsValue', { peak: formatNumber(language, Math.round(crowd.peak)), load: Math.round(crowd.load * 100) })}` : ''}
          </p>
          <a className="button button--small" href={hrefFor('product', { tab: 'lounges' })}>
            {t('station.toLounge')}
          </a>
        </>
      );
    }
    if (picked.kind === 'hangar') {
      const h = own[picked.index];
      const inside = ground.filter((s) => s.place === 'hangar').map((s) => game.aircraft[s.aircraftId]?.registration);
      return (
        <>
          <strong>{t('station.hangar')}</strong>
          <p className="small">
            {h && t(h.readyAt <= game.time ? 'maint.hangarReady' : 'maint.hangarBuilding', { size: t(`maint.size.${h.size}`), airport: code(h.airportId), date: formatGameDate(language, toDate(h.readyAt), false) })}
            {inside.length ? ` · ${t('station.inside', { list: inside.join(', ') })}` : ''}
          </p>
          <a className="button button--small" href={hrefFor('maintenance')}>
            {t('nav.maintenance')}
          </a>
        </>
      );
    }
    const { place, no } = picked;
    if (place === 'contact' && plan.spots.some((s) => s.place === place && s.no === no && s.owner === 'other'))
      return (
        <>
          <strong>{spotName(place, no)}</strong>
          <p className="small">{others.get(no) ? t('station.otherGate', { airline: others.get(no)!.name }) : t('station.otherEmpty')}</p>
        </>
      );
    const spot = plan.spots.find((s) => s.place === place && s.no === no);
    const mine = place !== 'parked' ? spot?.owner === 'mine' : true;
    const inPier = place === 'contact' && no >= gates.contact && mine;
    const name = spotName(place, no);
    if (!mine)
      return (
        <>
          <strong>{name}</strong>
          <p className="small">{t(place === 'contact' ? 'station.freeGate' : 'station.freeStand', { rent: book((place === 'contact' ? CONTACT_GATE_USD_YEAR : REMOTE_STAND_USD_YEAR) * level) })}</p>
          <button type="button" className="button button--small button--primary" onClick={() => void rent(gates.contact + (place === 'contact' ? 1 : 0), gates.remote + (place === 'remote' ? 1 : 0))}>
            {t(place === 'contact' ? 'station.rentGate' : 'station.rentStand')}
          </button>
        </>
      );
    const here = standing.get(`${place}|${no}`);
    const aircraft = here && game.aircraft[here.stand.aircraftId];
    const came = aircraft ? around(aircraft.id, false) : null;
    const goes = aircraft ? around(aircraft.id, true) : null;
    const uses = apron.stands.filter((s) => s.place === place && s.no === no);
    const hours = uses.reduce((n, s) => n + s.to - s.from, 0) / 60 / 7;
    const flightDay = (minuteOfWeek: number) => (Math.floor(minuteOfWeek / DAY) === day ? '' : `${days[Math.floor(minuteOfWeek / DAY) % 7]} `);
    return (
      <>
        <strong>{name}</strong>
        {aircraft && (
          <p className="small">
            <a className="mono" href={hrefFor('plane', { id: aircraft.id })}>
              {aircraft.registration}
            </a>{' '}
            · {getAircraftType(aircraft.typeId).name}
            {came && ` · ${t('station.came', { from: came.dest, no: came.no, time: `${flightDay(came.at)}${hhmm(came.at)}` })}`}
            {goes ? ` · ${t('station.goes', { to: goes.dest, no: goes.no, time: `${flightDay(goes.at)}${hhmm(goes.at)}` })}` : ` · ${t('station.noFlights')}`}
          </p>
        )}
        {place !== 'parked' && (
          <>
            <Note>{uses.length ? t('station.used', { visits: uses.length, hours: formatNumber(language, hours, 1) }) : t('station.unused')}</Note>
            {inPier && <Note>{t('gates.inPier')}</Note>}
            {!inPier && <button type="button" className="button button--small" onClick={() => void rent(gates.contact - (place === 'contact' ? 1 : 0), gates.remote - (place === 'remote' ? 1 : 0))}>
              {t(place === 'contact' ? 'station.giveGate' : 'station.giveStand')}
            </button>}
          </>
        )}
      </>
    );
  }
}

/** Several gates at once, as numbers. */
function GateForm({ gates, free, onRent }: { gates: { contact: number; remote: number }; free: { contact: number; remote: number }; onRent: (contact: number, remote: number) => void }) {
  const { t } = useTranslation();
  const [contact, setContact] = useState(gates.contact);
  const [remote, setRemote] = useState(gates.remote);
  return (
    <>
      <div className="field-row">
        <label className="field">
          <span className="field__label">{t('hub.contactGates')}</span>
          <input className="input mono" type="number" min={0} max={gates.contact + free.contact} value={contact} onChange={(e) => setContact(Math.max(0, Math.round(Number(e.target.value))))} />
        </label>
        <label className="field">
          <span className="field__label">{t('hub.remoteStands')}</span>
          <input className="input mono" type="number" min={0} max={gates.remote + free.remote} value={remote} onChange={(e) => setRemote(Math.max(0, Math.round(Number(e.target.value))))} />
        </label>
      </div>
      <button type="button" className="button button--primary" disabled={contact === gates.contact && remote === gates.remote} onClick={() => onRent(contact, remote)}>
        {t('hub.applyGates')}
      </button>
    </>
  );
}
