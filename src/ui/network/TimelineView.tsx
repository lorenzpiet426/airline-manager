// The timetable as airlines' schedulers see it (2026-12-23): one line per aircraft, its round trips as bars on a time
// axis. Round trips can be dragged to another time or another aircraft; nothing changes until the draft is saved.
import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { getAircraftType, isFreighter } from '../../data/aircraft';
import { stationOf } from '../../engine/bases';
import { contractBusy } from '../../engine/charter';
import { crewPlan } from '../../engine/duty';
import { convert, money } from '../../engine/money';
import { betterTimes, checkDraft, type BetterTime } from '../../engine/networkPlanning';
import { CHANGE } from '../../data/seasonPlan';
import { priceLevelAt } from '../../engine/era';
import { changeCost, seasonCode, type Rebooked } from '../../engine/seasonPlan';
import { ODD_MIN, PLANNED_BUFFER_MIN } from '../../data/flightTimes';
import { timeNotes, tripMisfit } from '../../engine/flightTimes';
import { MAX_GROUND_MIN, pairBlocks, pairTimes, tripShape } from '../../engine/schedule';
import { iataSeasonAt } from '../../engine/seasons';
import type { Aircraft, Airline, GameState } from '../../engine/state';
import { hasDay } from '../../engine/timetable';
import { startOfDay, toDate, weekdayOf } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { sendCommand } from '../../game/store';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { FilterChips, matches, SearchBox, useKept } from '../components/ShortList';
import { hhmmText, weekdayNames } from '../game/timetableText';
import { hrefFor } from '../navigation';
import { changePair, collisions, packageOf, pairsWith, spareMinutes, toSpecs, type Draft, type DraftPair, type PairChange } from './timelineDraft';
import { CrewLine } from './TimetableEditor';

const DAY = 1440;
const WEEK = 7 * DAY;
/** The day view runs from 04:00 to 04:00, so evening flights and night returns stay in one piece. */
const DAY_FROM = 4 * 60;
const STEP = { day: 5, week: 15 } as const;

const size = (a: Aircraft) => getAircraftType(a.typeId).mtowKg;

type Zoom = 'day' | 'week';
type Season = 'summer' | 'winter';

/** `plan`: the lines of a season being planned: `game` is the game as it will be then, `real` the game now. */
export function TimelineView({ game, world, airline, code, plan }: { game: GameState; world: EngineWorld; airline: Airline; code: (id: string) => string; plan?: { start: number; onSale: boolean; real: GameState } }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const names = weekdayNames(language);
  const editable = game.options.scheduling === 'detailed';
  const [zoom, setZoom] = useKept<Zoom>('timeline.zoom', 'day');
  const [day, setDay] = useKept<number>('timeline.day', weekdayOf(game.time));
  const [keptSeason, setSeason] = useKept<Season>('timeline.season', iataSeasonAt(game.time).kind);
  const season = plan ? iataSeasonAt(plan.start).kind : keptSeason;
  const [type, setType] = useKept<string>('timeline.type', 'all');
  const [search, setSearch] = useKept<string>('timeline.search', '');
  const [draft, setDraft] = useState<Draft>({});
  const [past, setPast] = useState<Draft[]>([]);
  const [selected, setSelected] = useState<{ key: string; day: number } | null>(null);
  const [oneDay, setOneDay] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<boolean | number>(false);

  const pairs = useMemo(() => pairsWith(game, airline.id, draft), [game.flights, game.routes, airline.id, draft]); // eslint-disable-line react-hooks/exhaustive-deps
  const clash = useMemo(() => collisions(game, world, pairs), [game.aircraft, world, pairs]); // eslint-disable-line react-hooks/exhaustive-deps
  // A day split off is one change, though two round trips differ from the game.
  const changes = new Set(Object.values(draft).map((d) => d.flightNumber)).size;
  const seasonal = pairs.some((p) => game.routes[p.routeId]?.season);
  const shown = pairs.filter((p) => !game.routes[p.routeId]?.season || game.routes[p.routeId]!.season!.kind === season);

  // What the draft would do, worked out on a copy of the game (only when it changes, not on every clock tick).
  const check = useMemo(() => {
    if (!changes) return null;
    const copy = copyOf(game);
    const pkg = new Map([...packageOf(game, airline.id, draft)].map(([id, list]) => [id, toSpecs(list)]));
    return checkDraft(copy, world, copy.airlines[airline.id]!, pkg);
  }, [draft]); // eslint-disable-line react-hooks/exhaustive-deps

  // Passengers already booked on the flights the draft changes (2026-12-23), at once and announced ahead.
  const now = plan?.real ?? game;
  const announced = startOfDay(now.time) + CHANGE.announceDays * DAY;
  const booked = useMemo(() => {
    if (!changes || !editable) return null;
    const list = [...packageOf(game, airline.id, draft)].map(([routeId, l]) => ({ routeId, flights: toSpecs(l) }));
    const eur = (r: Rebooked) => Math.round(r.eur * priceLevelAt(now.time));
    const first = changeCost(now, world, airline.id, list, plan ? { season: plan.start } : {});
    return { now: { ...first, eur: eur(first) }, later: plan || first.pax < 1 ? null : eur(changeCost(now, world, airline.id, list, { at: announced })) };
  }, [draft]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Times that would earn more for one round trip, given the draft. */
  const findBetter = (pair: DraftPair): BetterTime[] => {
    const copy = copyOf(game);
    const lists = packageOf(game, airline.id, { ...draft, [pair.key]: pair });
    const index = lists.get(pair.routeId)!.findIndex((x) => x.key === pair.key);
    return betterTimes(copy, world, copy.airlines[airline.id]!, new Map([...lists].map(([id, list]) => [id, toSpecs(list)])), pair.routeId, index);
  };
  const odd = useMemo(
    () =>
      new Set(
        pairs
          .filter((p) => !game.routes[p.routeId]!.freight && game.aircraft[p.aircraftId])
          .filter((p) => Math.max(...tripMisfit(tripShape(world, game.aircraft[p.aircraftId]!.typeId, game.routes[p.routeId]!, game.time), p.dep, p.groundMin)) >= ODD_MIN)
          .filter((p) => timeNotes(tripShape(world, game.aircraft[p.aircraftId]!.typeId, game.routes[p.routeId]!, game.time), p.dep, p.groundMin).length > 0)
          .map((p) => p.key),
      ),
    [pairs, world], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const fleet = useMemo(
    () =>
      Object.values(game.aircraft)
        .filter((a) => a.airlineId === airline.id && (a.status === 'active' || pairs.some((p) => p.aircraftId === a.id)))
        .sort((a, b) => stationOf(airline, a).localeCompare(stationOf(airline, b)) || size(b) - size(a) || a.typeId.localeCompare(b.typeId) || a.registration.localeCompare(b.registration)),
    [game.aircraft, airline, pairs],
  );
  const types = [...new Set(fleet.map((a) => a.typeId))];
  const byAircraft = new Map<string, DraftPair[]>();
  for (const p of shown) (byAircraft.get(p.aircraftId) ?? byAircraft.set(p.aircraftId, []).get(p.aircraftId)!).push(p);
  const label = (p: DraftPair) => `${airline.iata} ${p.flightNumber}`;
  const text = (a: Aircraft) => `${a.registration} ${getAircraftType(a.typeId).name} ${(byAircraft.get(a.id) ?? []).map((p) => `${label(p)} ${p.flightNumber} ${code(game.routes[p.routeId]!.destinationId)}`).join(' ')}`;
  const rows = fleet.filter((a) => (type === 'all' || (type === 'free' ? !byAircraft.has(a.id) && !a.spare : type === 'odd' ? (byAircraft.get(a.id) ?? []).some((p) => odd.has(p.key)) : a.typeId === type)) && (!search || matches(search, text(a))));

  const apply = (pair: DraftPair, change: PairChange, onDay: number) => {
    const r = changePair(game, draft, pair, change, oneDay ? onDay : null);
    setPast([...past.slice(-30), draft]);
    setDraft(r.draft);
    // The buttons stay on the flight they are open for; dragging doesn't open them (they would cover the lines).
    if (selected) setSelected({ key: r.key, day: onDay });
    setError(null);
    setSaved(false);
  };
  const undo = () => {
    setDraft(past.at(-1) ?? {});
    setPast(past.slice(0, -1));
    setError(null);
  };
  const discard = () => {
    setDraft({});
    setPast([]);
    setError(null);
  };
  const save = async (at?: number) => {
    const routes = [...packageOf(game, airline.id, draft)].map(([routeId, list]) => ({ routeId, flights: toSpecs(list) }));
    const r = await sendCommand(
      plan
        ? { type: 'PlanSeason', airlineId: airline.id, payload: { routes, start: plan.start } }
        : { type: 'UpdateTimetable', airlineId: airline.id, payload: { routes, ...(at ? { effectiveAt: at, label: `${airline.iata} ${game.routes[routes[0]!.routeId]!.flightNumber}${routes.length > 1 ? ' …' : ''}` } : {}) } },
    );
    if (!r.ok) {
      setError(r.slots ? t('schedule.noSlots', { airport: code(r.slots.airportId) }) : t(`errors.${r.error}`));
      return;
    }
    discard();
    setSelected(null);
    setSaved(at ?? true);
  };

  // A split-off day without its own number yet is gone once saved; so may be an old selection.
  const chosen = selected && shown.find((p) => p.key === selected.key);
  const gain = check?.gain ?? null;
  const cash = (usd: number) => (usd >= 0 ? '+' : '−') + formatMoney(language, convert(money(Math.abs(usd), 'USD'), airline.currency, game.fx));
  const eurText = (eur: number) => formatMoney(language, convert(money(eur, 'EUR'), airline.currency, game.fx));
  const blocked = !check || check.problems.length > 0 || (!check.airports && (!plan || plan.onSale));
  const from = zoom === 'day' ? day * DAY + DAY_FROM : 0;
  const span = zoom === 'day' ? DAY : WEEK;
  const ticks = zoom === 'day' ? Array.from({ length: 12 }, (_, i) => ({ at: i / 12, text: String((4 + i * 2) % 24).padStart(2, '0') })) : names.map((n, i) => ({ at: i / 7, text: n }));

  return (
    <Panel title={plan ? t('seasonPlan.timeline', { season: seasonCode(plan.start) }) : t('schedule.title')} code="LINES" className="panel--wide schedule">
      <p className="small muted">{t(plan ? 'seasonPlan.timelineIntro' : editable ? 'schedule.intro' : 'schedule.introSimple')}</p>
      <div className="schedule__tools">
        <Segmented<Zoom> label={t('schedule.zoom')} value={zoom} options={(['day', 'week'] as const).map((value) => ({ value, label: t(`schedule.${value}`) }))} onChange={setZoom} />
        {zoom === 'day' && (
          <div className="chips-row" role="group" aria-label={t('timetable.days')}>
            {names.map((n, d) => (
              <button key={d} type="button" className="tt-day tt-day--wide" aria-pressed={day === d} onClick={() => setDay(d)}>
                {n}
              </button>
            ))}
          </div>
        )}
        {seasonal && !plan && <Segmented<Season> label={t('schedule.season')} value={season} options={(['summer', 'winter'] as const).map((value) => ({ value, label: t(`schedule.${value}`) }))} onChange={setSeason} />}
        <SearchBox value={search} onChange={setSearch} placeholder={t('schedule.search')} />
      </div>
      <FilterChips
        label={t('schedule.filter')}
        value={type}
        options={[
          { value: 'all', label: t('schedule.all'), count: fleet.length },
          { value: 'free', label: t('schedule.free'), count: fleet.filter((a) => !byAircraft.has(a.id) && !a.spare).length },
          { value: 'odd', label: t('schedule.odd'), count: fleet.filter((a) => (byAircraft.get(a.id) ?? []).some((p) => odd.has(p.key))).length },
          ...types.map((id) => ({ value: id, label: getAircraftType(id).name, count: fleet.filter((a) => a.typeId === id).length })),
        ]}
        onChange={setType}
      />

      {rows.length === 0 ? (
        <p className="muted">{t('schedule.none')}</p>
      ) : (
        <div className={`gantt${chosen ? ' gantt--open' : ''}`} role="group" aria-label={t('schedule.title')}>
          <div className={`gantt__inner gantt__inner--${zoom}`}>
            <div className="gantt__row gantt__row--head" aria-hidden="true">
              <span className="gantt__name" />
              <div className="gantt__hours">
                {ticks.map((x) => (
                  <span key={x.text} style={{ left: `${x.at * 100}%` }}>
                    {x.text}
                  </span>
                ))}
              </div>
            </div>
            {rows.map((a, i) => (
              <Row
                key={a.id}
                game={game}
                world={world}
                airline={airline}
                aircraft={a}
                pairs={byAircraft.get(a.id) ?? []}
                heading={i === 0 || rows[i - 1]!.typeId !== a.typeId || stationOf(airline, rows[i - 1]!) !== stationOf(airline, a) ? `${code(stationOf(airline, a))} · ${getAircraftType(a.typeId).name}` : null}
                from={from}
                span={span}
                step={STEP[zoom]}
                code={code}
                label={label}
                clash={clash}
                changed={draft}
                odd={odd}
                selected={chosen ? selected : null}
                editable={editable}
                onSelect={(key, d) => setSelected({ key, day: d })}
                onDrop={apply}
              />
            ))}
          </div>
        </div>
      )}

      <div className="schedule__dock">
      {chosen && selected && (
        <PairPanel
          key={chosen.key}
          game={game}
          world={world}
          airline={airline}
          pair={chosen}
          day={selected.day}
          name={label(chosen)}
          editable={editable && !game.routes[chosen.routeId]!.charter}
          oneDay={oneDay}
          setOneDay={setOneDay}
          code={code}
          dayName={names[selected.day]!}
          onChange={(change) => apply(chosen, change, selected.day)}
          onClose={() => setSelected(null)}
          spare={spareMinutes(game, world, pairs, chosen)}
          findBetter={() => findBetter(chosen)}
          cash={cash}
        />
      )}
      {(changes > 0 || error || saved) && (
        <div className={`schedule__draft${clash.size || check?.problems.length ? ' schedule__draft--bad' : ''}${changes ? '' : ' schedule__draft--done'}`} aria-live="polite">
          {changes > 0 && (
            <>
              <strong>{t('schedule.changes', { count: changes })}</strong>
              {gain !== null && (
                <span className={`mono ${gain >= 0 ? 'text--normal' : 'text--warning'}`}>{t('schedule.effect', { value: cash(gain) })}</span>
              )}
              <span className="schedule__buttons">
                <button type="button" className="button button--small" onClick={undo} disabled={!past.length}>
                  {t('schedule.undo')}
                </button>
                <button type="button" className="button button--small" onClick={discard}>
                  {t('schedule.discard')}
                </button>
                <button type="button" className="button button--small button--primary" onClick={() => void save()} disabled={blocked}>
                  {t(plan ? 'seasonPlan.save' : 'schedule.save')}
                </button>
                {booked?.later != null && (
                  <button type="button" className="button button--small" onClick={() => void save(announced)} disabled={blocked}>
                    {t('seasonPlan.announce', { date: formatGameDate(language, toDate(announced), false) })}
                  </button>
                )}
              </span>
              {check?.problems.map((p) => {
                const flight = packageOf(game, airline.id, draft).get(p.routeId)?.[p.index];
                return (
                  <p key={p.routeId} className="small text--warning">
                    {flight ? `${label(flight)} ` : ''}
                    {code(game.routes[p.routeId]!.originId)}–{code(game.routes[p.routeId]!.destinationId)}: {t(`errors.${p.error}`)}
                  </p>
                );
              })}
              {!!booked && booked.now.pax >= 1 && (
                <p className="small text--caution">
                  {t('seasonPlan.booked', { count: Math.round(booked.now.pax), refunded: formatNumber(language, Math.round(booked.now.refunded)), amount: eurText(booked.now.eur) })}
                  {booked.later !== null && booked.later < booked.now.eur * 0.95 && ` ${t('seasonPlan.announcedCost', { amount: eurText(booked.later) })}`}
                </p>
              )}
              {check && !check.problems.length && !check.airports && plan && !plan.onSale && <p className="small text--caution">{t('seasonPlan.slotsAsked')}</p>}
              {check && !check.problems.length && !check.airports && (!plan || plan.onSale) && (
                <p className="small text--warning">
                  {t('schedule.airports')} <a href={hrefFor('rules', { tab: 'slots' })}>{t('areas.network.cards.slots.title')}</a>
                </p>
              )}
              {!!check?.crewShort && <p className="small text--caution">{t('schedule.crew', { count: check.crewShort })}</p>}
            </>
          )}
          {error && <p className="small text--warning">{error}</p>}
          {saved && !changes && <p className="small text--normal">{plan ? t('seasonPlan.saved') : typeof saved === 'number' ? t('seasonPlan.announced', { date: formatGameDate(language, toDate(saved), false) }) : t('schedule.saved')}</p>}
        </div>
      )}
      </div>
      <p className="small muted">{t('schedule.legend')}</p>
    </Panel>
  );
}

/** The game without its long lists, to try changes on. */
function copyOf(game: GameState): GameState {
  const { bookings: _b, messages: _m, ledger: _l, ops: _o, ...rest } = game;
  void _b, _m, _l, _o;
  return structuredClone({ ...rest, messages: [], ledger: [] }) as GameState;
}

function Row({
  game, world, airline, aircraft, pairs, heading, from, span, step, code, label, clash, changed, odd, selected, editable, onSelect, onDrop,
}: {
  game: GameState; world: EngineWorld; airline: Airline; aircraft: Aircraft; pairs: DraftPair[]; heading: string | null; from: number; span: number; step: number;
  code: (id: string) => string; label: (p: DraftPair) => string; clash: Set<string>; changed: Draft; odd: Set<string>; selected: { key: string; day: number } | null; editable: boolean;
  onSelect: (key: string, day: number) => void; onDrop: (pair: DraftPair, change: PairChange, day: number) => void;
}) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const trips = pairs.flatMap((p) => {
    const route = game.routes[p.routeId]!;
    const { out, back } = pairBlocks(world, aircraft.typeId, route);
    const total = out + p.groundMin + back;
    return [0, 1, 2, 3, 4, 5, 6].flatMap((d) => {
      if (!hasDay(p.days, d)) return [];
      // The week is a circle: a Sunday night flight comes back in Monday's view.
      return [-WEEK, 0, WEEK].flatMap((s) => {
        const start = d * DAY + p.dep + s;
        return start < from + span && start + total > from ? [{ p, route, d, start, out, back, total }] : [];
      });
    });
  });
  const minutes = trips.filter((x) => x.start >= from && x.start < from + span).reduce((n, x) => n + x.out + x.back, 0);
  const contracts = contractBusy(game, world, aircraft.id).flatMap(([a, b]) => [-WEEK, 0, WEEK].map((s) => [a + s, b + s] as const)).filter(([a, b]) => a < from + span && b > from);
  return (
    <>
      {heading && <div className="gantt__group small">{heading}</div>}
      <div className="gantt__row" data-aircraft={aircraft.id}>
        <span className="gantt__name">
          <a className="mono" href={hrefFor('plane', { id: aircraft.id })}>
            {aircraft.registration}
          </a>
          <span className="small muted mono">{aircraft.spare ? t('schedule.spare') : `${formatNumber(language, minutes / 60, 1)} h`}</span>
        </span>
        <div className={`gantt__track gantt__track--${span === WEEK ? 'week' : 'day'}`}>
          {contracts.map(([a, b]) => (
            <span key={a} className="gantt__contract" title={t('schedule.contract')} style={{ left: `${((a - from) / span) * 100}%`, width: `${((b - a) / span) * 100}%` }} />
          ))}
          {trips.map((x) => (
            <Trip
              key={`${x.p.key}|${x.start}`}
              {...x}
              from={from}
              span={span}
              step={step}
              name={label(x.p)}
              origin={code(x.route.originId)}
              dest={code(x.route.destinationId)}
              bad={clash.has(x.p.key)}
              odd={odd.has(x.p.key)}
              changed={!!changed[x.p.key]}
              selected={selected?.key === x.p.key}
              fixed={!editable || !!x.route.charter}
              onSelect={() => onSelect(x.p.key, x.d)}
              onDrop={(change) => onDrop(x.p, change, x.d)}
              canTake={(id) => {
                const other = game.aircraft[id];
                return !!other && !other.spare && stationOf(airline, other) === x.route.originId && isFreighter(getAircraftType(other.typeId)) === !!x.route.freight;
              }}
            />
          ))}
        </div>
      </div>
    </>
  );
}

/** One round trip: flight out, time at the destination, flight back. Dragged with a mouse or pen; on a phone a tap selects it. */
function Trip({
  p, start, out, back, total, from, span, step, name, origin, dest, bad, odd, changed, selected, fixed, onSelect, onDrop, canTake,
}: {
  p: DraftPair; start: number; out: number; back: number; total: number; from: number; span: number; step: number; name: string; origin: string; dest: string;
  bad: boolean; odd: boolean; changed: boolean; selected: boolean; fixed: boolean; onSelect: () => void; onDrop: (change: PairChange) => void; canTake: (aircraftId: string) => boolean;
}) {
  const { t } = useTranslation();
  const tip = useRef<HTMLSpanElement>(null);
  const drag = useRef<{ x: number; y: number; width: number; moved: boolean } | null>(null);
  /** The click that ends a drag doesn't select. */
  const dragged = useRef(false);
  const share = (min: number) => `${(min / total) * 100}%`;

  /** Where the pointer has taken it: a new departure on the time grid, and the aircraft line under the pointer. */
  const target = (e: ReactPointerEvent) => {
    const d = drag.current!;
    const dep = Math.max(0, Math.min(DAY - 5, Math.round((p.dep + ((e.clientX - d.x) / d.width) * span) / step) * step));
    const line = document.elementsFromPoint(e.clientX, e.clientY).filter((el) => !e.currentTarget.contains(el)).map((el) => el.closest<HTMLElement>('[data-aircraft]')).find(Boolean);
    const id = line?.dataset.aircraft;
    return { dep: Math.abs(e.clientX - d.x) < 4 ? p.dep : dep, aircraftId: id && id !== p.aircraftId ? id : p.aircraftId, reg: line?.querySelector('a')?.textContent ?? '' };
  };
  const stop = (el: HTMLElement) => {
    drag.current = null;
    el.style.transform = '';
    el.classList.remove('gantt__trip--drag');
  };
  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={t('schedule.tripLabel', { flight: name, from: origin, to: dest, time: hhmmText(p.dep) })}
      title={`${name}/${p.flightNumber + 1} ${origin}–${dest}–${origin} ${hhmmText(p.dep)}`}
      className={`gantt__trip${bad ? ' gantt__trip--bad' : changed ? ' gantt__trip--changed' : ''}${odd ? ' gantt__trip--odd' : ''}${selected ? ' gantt__trip--selected' : ''}${fixed ? ' gantt__trip--fixed' : ''}`}
      style={{ left: `${((start - from) / span) * 100}%`, width: `${(total / span) * 100}%` }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        } else if (!fixed && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
          e.preventDefault();
          const dep = p.dep + (e.key === 'ArrowLeft' ? -5 : 5);
          if (dep >= 0 && dep < DAY) onDrop({ dep });
        }
      }}
      onPointerDown={(e) => {
        if (fixed || e.pointerType === 'touch' || e.button !== 0) return;
        const track = e.currentTarget.parentElement!;
        drag.current = { x: e.clientX, y: e.clientY, width: track.getBoundingClientRect().width, moved: false };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return;
        d.moved = true;
        e.currentTarget.classList.add('gantt__trip--drag');
        const to = target(e);
        e.currentTarget.style.transform = `translate(${((to.dep - p.dep) / span) * d.width}px, ${e.clientY - d.y}px)`;
        const ok = to.aircraftId === p.aircraftId || canTake(to.aircraftId);
        if (tip.current) tip.current.textContent = `${hhmmText(to.dep)} ${to.aircraftId === p.aircraftId ? '' : ok ? to.reg : `${to.reg} ✕`}`;
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        if (!d) return;
        const to = target(e);
        const moved = d.moved;
        dragged.current = moved;
        stop(e.currentTarget);
        if (!moved) return;
        const aircraftId = to.aircraftId === p.aircraftId || canTake(to.aircraftId) ? to.aircraftId : p.aircraftId;
        if (to.dep !== p.dep || aircraftId !== p.aircraftId) onDrop({ dep: to.dep, aircraftId });
      }}
      onPointerCancel={(e) => stop(e.currentTarget)}
      onClick={() => {
        if (!dragged.current) onSelect();
        dragged.current = false;
      }}
    >
      <span className="gantt__out" style={{ width: share(out) }}>
        {out / span > 0.03 ? dest : ''}
      </span>
      <span className="gantt__ground" style={{ width: share(p.groundMin) }} />
      <span className="gantt__back" style={{ width: share(back) }}>
        {back / span > 0.03 ? origin : ''}
      </span>
      <span className="gantt__tip mono" ref={tip} />
    </div>
  );
}

/** The chosen round trip: its times at both ends, and the same changes with buttons (phones, keyboards). */
function PairPanel({
  game, world, airline, pair, day, name, editable, oneDay, setOneDay, code, dayName, onChange, onClose, spare, findBetter, cash,
}: {
  game: GameState; world: EngineWorld; airline: Airline; pair: DraftPair; day: number; name: string; editable: boolean; oneDay: boolean; setOneDay: (v: boolean) => void;
  code: (id: string) => string; dayName: string; onChange: (change: PairChange) => void; onClose: () => void;
  spare: number | null; findBetter: () => BetterTime[]; cash: (usd: number) => string;
}) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const route = game.routes[pair.routeId]!;
  const aircraft = game.aircraft[pair.aircraftId]!;
  const [hub, dest] = [code(route.originId), code(route.destinationId)];
  const times = pairTimes(world, aircraft.typeId, route, pair, game.time);
  const notes = route.freight ? [] : timeNotes(tripShape(world, aircraft.typeId, route, game.time), pair.dep, pair.groundMin);
  // Suggestions belong to the times they were worked out for.
  const now = `${pair.dep}|${pair.groundMin}|${pair.days}|${pair.aircraftId}`;
  const [better, setBetter] = useState<{ for: string; list: BetterTime[] | null } | null>(null);
  const shownBetter = better?.for === now ? better : null;
  const search = () => {
    setBetter({ for: now, list: null });
    // Let the "looking" text appear before the sums start.
    setTimeout(() => setBetter({ for: now, list: findBetter() }), 30);
  };
  const narrow = weekdayNames(language, 'narrow');
  const several = pair.days !== 1 << day;
  const fleet = Object.values(game.aircraft)
    .filter((a) => a.airlineId === airline.id && !a.spare && a.status === 'active' && stationOf(airline, a) === route.originId && isFreighter(getAircraftType(a.typeId)) === !!route.freight)
    .concat(aircraft.status === 'active' && !aircraft.spare ? [] : [aircraft])
    .sort((a, b) => a.typeId.localeCompare(b.typeId) || a.registration.localeCompare(b.registration));
  const shift = (min: number) => {
    const dep = pair.dep + min;
    if (dep >= 0 && dep < DAY) onChange({ dep });
  };
  return (
    <section className="schedule__pair" aria-label={name}>
      <div className="schedule__pair-head">
        <strong className="mono">
          {name}/{pair.flightNumber + 1}
        </strong>{' '}
        <a href={hrefFor('route', { id: route.id })}>
          {hub}–{dest}
        </a>
        <span className="mono small schedule__times">
          {hub} {hhmmText(times.outDep)} → {dest} {hhmmText(times.outArr)} · {dest} {hhmmText(times.backDep)} → {hub} {hhmmText(times.backArr)}
        </span>
        <button type="button" className="button button--small button--quiet" onClick={onClose} aria-label={t('schedule.close')}>
          ✕
        </button>
      </div>
      {!editable ? (
        <p className="small muted">{t(route.charter ? 'schedule.charterFixed' : 'schedule.introSimple')}</p>
      ) : (
        <>
          <div className="schedule__fields">
            <span className="field">
              <span className="field__label">{t('timetable.departure', { airport: hub })}</span>
              <span className="schedule__shift">
                {[-60, -5].map((m) => (
                  <button key={m} type="button" className="button button--small" onClick={() => shift(m)} disabled={pair.dep + m < 0}>
                    −{-m}
                  </button>
                ))}
                <span className="mono schedule__time">{hhmmText(pair.dep)}</span>
                {[5, 60].map((m) => (
                  <button key={m} type="button" className="button button--small" onClick={() => shift(m)} disabled={pair.dep + m >= DAY}>
                    +{m}
                  </button>
                ))}
              </span>
            </span>
            <span className="field">
              <span className="field__label">{t('timetable.ground', { airport: dest })}</span>
              <span className="schedule__shift">
                <button type="button" className="button button--small" onClick={() => onChange({ groundMin: pair.groundMin - 5 })} disabled={pair.groundMin <= 20}>
                  −5
                </button>
                <span className="mono schedule__time">{pair.groundMin}</span>
                <button type="button" className="button button--small" onClick={() => onChange({ groundMin: pair.groundMin + 5 })} disabled={pair.groundMin >= MAX_GROUND_MIN}>
                  +5
                </button>
              </span>
            </span>
            <label className="field">
              <span className="field__label">{t('network.aircraft')}</span>
              <select className="input" value={pair.aircraftId} onChange={(e) => onChange({ aircraftId: e.target.value })}>
                {fleet.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.registration} · {getAircraftType(a.typeId).name}
                  </option>
                ))}
              </select>
            </label>
          {several && (
            <Segmented<'all' | 'one'>
              label={t('schedule.scope')}
              value={oneDay ? 'one' : 'all'}
              options={[
                { value: 'all', label: t('schedule.allDays') },
                { value: 'one', label: t('schedule.onlyDay', { day: dayName }) },
              ]}
              onChange={(v) => setOneDay(v === 'one')}
            />
          )}
          {!(oneDay && several) && (
            <div className="tt-days" role="group" aria-label={t('timetable.days')}>
              {narrow.map((n, d) => (
                <button key={d} type="button" className="tt-day" aria-pressed={hasDay(pair.days, d)} disabled={pair.days === 1 << d} onClick={() => onChange({ days: pair.days ^ (1 << d) })}>
                  {n}
                </button>
              ))}
            </div>
          )}
          </div>
          {notes.map((n) => (
            <p key={`${n.leg}${n.end}`} className="small text--caution">
              {t(n.end === 'arr' ? 'schedule.oddArrival' : 'schedule.oddDeparture', { airport: (n.leg === 0) === (n.end === 'arr') ? dest : hub, time: hhmmText(n.time) })}
            </p>
          ))}
          {!!game.flights[pair.id ?? '']?.off?.length && <p className="small text--caution">{t('special.restsOn', { dates: game.flights[pair.id!]!.off!.map((d) => formatGameDate(language, toDate(d), false)).join(', ') })}</p>}
          {spare !== null && spare < PLANNED_BUFFER_MIN && spare >= 0 && <p className="small text--caution">{t('schedule.tight', { count: spare })}</p>}
          {!route.freight && !(oneDay && several) && (
            <div className="schedule__better">
              <button type="button" className="button button--small" onClick={search} disabled={!!shownBetter && !shownBetter.list}>
                {t(shownBetter && !shownBetter.list ? 'schedule.looking' : 'schedule.better')}
              </button>
              {shownBetter?.list?.map((b) => (
                <button key={b.dep} type="button" className="button button--small schedule__option" onClick={() => onChange({ dep: b.dep, groundMin: b.groundMin })}>
                  <span className="mono">{hhmmText(b.dep)}</span> <span className="mono text--normal">{cash(b.gain)}</span>
                </button>
              ))}
              {shownBetter?.list?.length === 0 && <span className="small muted">{t('schedule.noBetter')}</span>}
              {!!shownBetter?.list?.length && <span className="small muted">{t('schedule.betterNote')}</span>}
            </div>
          )}
          <CrewLine plan={crewPlan(world, aircraft.typeId, route, pair, game.time)} dest={dest} />
        </>
      )}
    </section>
  );
}
