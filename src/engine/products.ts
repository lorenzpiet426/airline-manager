// Named products (2026-12-26): what passengers buy, the way airlines think of it — "Europe Business", "Long-haul Economy".
// Every class has two standard products, one for flights up to 4,000 km ("near") and one for long flights; their settings
// are the airline's service settings (onboard.ts), so the head of product and older games work on the same ones. The
// player can add own products and fly them on chosen routes; what an own product doesn't set follows the standard.
// `journey` walks a passenger through one product, step by step: what is offered, what passengers expect from this kind of
// airline, what it costs a guest, and what the rival that shares most of the routes offers (typical for its kind: modelled).
import { getAircraftType } from '../data/aircraft';
import { cpiOf } from '../data/inflation';
import { drinkLevels, menuLevels, SERVICE_STYLES, type DiningPart } from '../data/dining';
import { groundModes, type GroundExtra, type GroundMode } from '../data/ground';
import { BANDS, KIT_COST_USD, KIT_LEVELS, MEAL_LEVELS, POINTS, bandOf, mealCostUsd, type Band, type IfeLevel, type MealLevel, type WifiLevel } from '../data/onboard';
import { saleModes, type SaleExtra, type SaleMode } from '../data/onboardSales';
import { expectedScore, haul as haulOf, seatKey, sectionScore } from './cabins';
import { setupOf } from './businessModel';
import { below, extraAvailable, extraValue, diningValue, groundValue, hardwareOf, hotMeal, hwPoints, onboardOf, typicalExtra, typicalGround, typicalHardware, typicalDrinks, typicalKit, typicalMeal, typicalStyle, withProducts, type OnboardContext, type ProductKind } from './onboard';
import { lookDelta } from './cabinLook';
import { careChange, crewWidePoints } from './crewService';
import { cabinHourUsd } from './crews';
import { groundContext, PARTNER_LOUNGE_EXPERIENCE } from './hub';
import { CARE_LEVELS, CARE_SEATS, carePoints } from '../data/crewService';
import { competitorsOn } from './economics';
import { pairsOfRoute } from './schedule';
import type { Airline, CabinClass, GameState, NamedProduct, Route, SeatProduct } from './state';
import type { EngineWorld } from './world';

export type Scope = 'near' | 'long';
export const CLASSES: readonly CabinClass[] = ['F', 'J', 'W', 'Y'];
export const stdId = (cls: CabinClass, scope: Scope): string => `${cls}|${scope}`;
const stdOf = (id: string): { cls: CabinClass; scope: Scope } | null => {
  const [cls, scope] = id.split('|');
  return (CLASSES as readonly string[]).includes(cls!) && (scope === 'near' || scope === 'long') ? { cls: cls as CabinClass, scope } : null;
};
const scopeOf = (r: Route): Scope => (bandOf(r.distanceKm) === 'long' ? 'long' : 'near');
export const MAX_OWN_PRODUCTS = 12;

export interface ProductView {
  id: string;
  cls: CabinClass;
  /** Standard products only. */
  scope?: Scope;
  own?: NamedProduct;
  /** Name the player gave it (standard products have a default name on the screens). */
  name?: string;
  routes: Route[];
  /** Passengers in this class on these routes last week. */
  pax: number;
}

/** The classes a route's aircraft have. */
function classesOf(state: GameState, r: Route): Set<CabinClass> {
  const out = new Set<CabinClass>();
  for (const p of pairsOfRoute(state, r.id)) for (const s of state.aircraft[p.aircraftId]?.cabin ?? []) if (s.seats > 0) out.add(s.cls);
  return out;
}

/** The product a route flies in a class. */
export function productOn(airline: Airline, r: Route, cls: CabinClass): string {
  const id = r.products?.[cls];
  return id && airline.productBook?.own?.some((p) => p.id === id && p.cls === cls) ? id : stdId(cls, scopeOf(r));
}

/** All products that fly, plus the airline's own ones waiting for routes. */
export function productsOf(state: GameState, airline: Airline): ProductView[] {
  const book = airline.productBook;
  const views = new Map<string, ProductView>();
  for (const own of book?.own ?? []) views.set(own.id, { id: own.id, cls: own.cls, own, name: own.name, routes: [], pax: 0 });
  const last = state.finance[airline.id]?.history.at(-1);
  for (const r of Object.values(state.routes)) {
    if (r.airlineId !== airline.id || r.charter || r.freight) continue;
    for (const cls of classesOf(state, r)) {
      const id = productOn(airline, r, cls);
      let v = views.get(id);
      if (!v) views.set(id, (v = { id, cls, scope: scopeOf(r), ...(book?.names?.[id] && { name: book.names[id] }), routes: [], pax: 0 }));
      v.routes.push(r);
      v.pax += last?.routes[r.id]?.classes?.[cls]?.pax ?? 0;
    }
  }
  const order = (v: ProductView) => CLASSES.indexOf(v.cls) * 10 + (v.own ? 5 : v.scope === 'long' ? 0 : 1);
  return [...views.values()].sort((a, b) => order(a) - order(b));
}

// ─── The passenger's journey ────────────────────────────────────────────────────

export type StepId = 'transfer' | 'bags' | 'security' | 'lounge' | 'boarding' | 'seat' | 'crew' | 'food' | 'screen' | 'sleep' | 'shopping';
/** What a choice changes. */
export type Part =
  | { part: 'meal'; band: Band }
  | DiningPart
  | { part: 'kit' }
  | { part: 'crew' }
  | { part: 'ground'; extra: GroundExtra }
  | { part: 'extra'; extra: SaleExtra };

export interface Choice {
  part: Part;
  now: string;
  typical: string;
  /** What the rival's kind of airline typically does. */
  rival?: string;
  options: { value: string; costUsd: number; revenueUsd: number; points: number }[];
  /** Fixed by the business model (economy catering sold on board). */
  locked?: boolean;
}

export interface Step {
  id: StepId;
  /** Points against what passengers expect (0 = as expected). */
  points: number;
  /** Cost and income a guest (US$ of today). */
  costUsd: number;
  revenueUsd: number;
  choices: Choice[];
}

export interface Journey {
  steps: Step[];
  /** 60 = as passengers expect from this kind of airline. */
  rating: number;
  costUsd: number;
  revenueUsd: number;
  /** The seat most of its passengers sit in, and how many different ones there are. */
  seat?: { product: SeatProduct; pitch: number; typeId: string; kinds: number; model?: string };
  hardware?: { wifi: WifiLevel; ife: IfeLevel; kinds: number };
  rival?: { id: string; name: string; kind: ProductKind; routes: number };
  /** Average length of its flights (0 short … 1 long haul) and their bands. */
  t: number;
  bands: Band[];
}

const kindOfModel = (model: string): ProductKind => (model === 'lowcost' ? 'lowcost' : model === 'charter' ? 'leisure' : model === 'regional' ? 'regional' : 'network');

/** The onboard context a product stands for: the airline's standard, or with the own product on top; or exactly what one
 * route offers (2027-01-01). */
function contextFor(base: OnboardContext, airline: Airline, v: ProductView, route?: Route): OnboardContext {
  if (route) return base.forRoute?.(route.originId, route.destinationId) ?? base;
  return v.own ? withProducts(base, airline, { products: { [v.cls]: v.own.id } }) : base;
}

/** Kinds of airline that sell a class (low-cost and leisure airlines sell economy only here: modelled). */
const sells = (cls: CabinClass, kind: ProductKind): boolean => cls === 'Y' || kind === 'network' || (cls === 'J' && kind === 'regional');

/** The airline that competes for most of a product's passengers. */
function closestRival(state: GameState, world: EngineWorld, v: ProductView, weight: (r: Route) => number): Journey['rival'] {
  const count = new Map<string, { name: string; model: string; n: number; pax: number }>();
  const partners = new Set(Object.values(state.airlines).filter((a) => a.controller === 'human').flatMap((a) => a.partners ?? []));
  for (const r of v.routes) {
    const a = world.airportById.get(r.originId);
    const b = world.airportById.get(r.destinationId);
    if (!a || !b) continue;
    for (const c of competitorsOn(world, a, b, undefined, state.ai) ?? []) {
      if (partners.has(c.airlineId) || !sells(v.cls, kindOfModel(c.model))) continue;
      const x = count.get(c.airlineId) ?? { name: c.name, model: c.model, n: 0, pax: 0 };
      count.set(c.airlineId, { ...x, n: x.n + 1, pax: x.pax + weight(r) * Math.min(1, c.weekly / 7) });
    }
  }
  const [id, best] = [...count].sort((x, y) => y[1].pax - x[1].pax)[0] ?? [];
  return id && best ? { id, name: best.name, kind: kindOfModel(best.model), routes: best.n } : undefined;
}

/** Walks a passenger through a product. */
export function journey(state: GameState, world: EngineWorld, airline: Airline, v: ProductView, withRival = true, route?: Route): Journey | null {
  const base = onboardOf(state, airline).onboard;
  if (!base) return null;
  const ctx = contextFor(base, airline, v, route);
  const { cls } = v;
  const premium = cls === 'J' || cls === 'F';
  const last = state.finance[airline.id]?.history.at(-1);
  const weight = (r: Route) => Math.max(1, last?.routes[r.id]?.classes?.[cls]?.pax ?? 0);
  const total = v.routes.reduce((n, r) => n + weight(r), 0);
  const t = total ? v.routes.reduce((n, r) => n + weight(r) * haulOf(r.distanceKm), 0) / total : v.scope === 'long' ? 1 : 0.1;
  const bands = BANDS.filter((b) => v.routes.some((r) => bandOf(r.distanceKm) === b));
  if (!bands.length) bands.push(...(v.scope === 'long' ? (['long'] as const) : v.scope === 'near' ? (['short', 'medium'] as const) : BANDS));
  const main = bands.includes('long') && t > 0.6 ? 'long' : bands[0]!;
  const lv = cpiOf(ctx.year) / cpiOf(2025);
  const rival = withRival ? closestRival(state, world, v, weight) : undefined;
  const rivalPaid = rival?.kind === 'lowcost';

  let look = 0;
  let trips = 0;
  // Seat, Wi-Fi and screens of the aircraft that fly it, by round trips.
  const seats = new Map<string, { n: number; product: SeatProduct; pitch: number; typeId: string; pts: number; model?: string }>();
  const hws = new Map<string, { n: number; wifi: WifiLevel; ife: IfeLevel; pts: number; paid: boolean }>();
  for (const r of v.routes)
    for (const p of pairsOfRoute(state, r.id)) {
      const a = state.aircraft[p.aircraftId];
      const s = a?.cabin.find((x) => x.cls === cls && x.seats > 0);
      if (!a || !s) continue;
      const h = haulOf(r.distanceKm);
      const add = <X extends { n: number; pts: number }>(m: Map<string, X>, key: string, fresh: X) => {
        const x = m.get(key) ?? m.set(key, fresh).get(key)!;
        x.n += 1;
        x.pts += fresh === x ? 0 : fresh.pts;
      };
      const type = getAircraftType(a.typeId);
      add(seats, `${seatKey(s)}|${s.product}|${s.pitch}`, { n: 0, product: s.product, pitch: s.pitch, typeId: a.typeId, ...(s.model ? { model: s.model } : {}), pts: sectionScore(s, h) - expectedScore(cls, h) });
      const l = lookDelta(a, ctx.kind, ctx.year);
      trips++;
      if (l) look += below(l.short + (l.long - l.short) * h);
      const hw = hardwareOf(a, ctx.kind, ctx.year);
      add(hws, `${hw.wifi}|${hw.ife}`, { n: 0, wifi: hw.wifi, ife: hw.ife, paid: hw.wifi === 'paid', pts: below(hwPoints(cls, h, hw) - hwPoints(cls, h, typicalHardware(ctx.kind, type, ctx.year))) });
    }
  const mean = (m: Map<string, { n: number; pts: number }>) => {
    const n = [...m.values()].reduce((k, x) => k + x.n, 0);
    return n ? [...m.values()].reduce((k, x) => k + x.pts, 0) / n : 0;
  };
  const most = <X extends { n: number }>(m: Map<string, X>): X | undefined => [...m.values()].sort((a, b) => b.n - a.n)[0];
  const seat = most(seats);
  const hw = most(hws);
  const paidWifi = !!hw?.paid;

  // ── The choices ──
  const ground = (extra: GroundExtra): Choice | null => {
    const modes = groundModes(extra, cls);
    if (!modes.length) return null;
    const typical = typicalGround(ctx.kind, ctx.seatsPaid, cls, extra);
    const usual = groundValue(extra, typical, cls, t);
    return {
      part: { part: 'ground', extra },
      now: ctx.ground(cls, extra, main),
      typical,
      ...(rival && { rival: typicalGround(rival.kind, rivalPaid, cls, extra) }),
      options: modes.map((m) => {
        const g = groundValue(extra, m, cls, t);
        return { value: m, costUsd: g.cost * lv, revenueUsd: g.revenue * lv, points: below(g.points - usual.points) };
      }),
    };
  };
  const sale = (extra: SaleExtra): Choice | null => {
    const modes = saleModes(extra, cls, ctx.seatsPaid);
    if (!modes.length || !extraAvailable(extra, ctx.year) || (extra === 'wifiPlans' && !paidWifi)) return null;
    const typical = typicalExtra(ctx.year, cls, extra);
    const usual = extraValue(extra, typical, cls, t, paidWifi);
    return {
      part: { part: 'extra', extra },
      now: ctx.extra(cls, extra, main),
      typical,
      ...(rival && { rival: typicalExtra(ctx.year, cls, extra) }),
      options: modes.map((m) => {
        const g = extraValue(extra, m, cls, t, paidWifi);
        return { value: m, costUsd: g.cost * lv, revenueUsd: g.revenue * lv, points: below(g.points - usual.points) };
      }),
    };
  };
  const haul = { short: 0.05, medium: 0.35, long: 1 } as Record<Band, number>;
  const meal = (band: Band): Choice => {
    const h = band === main ? t : haul[band];
    const typical = typicalMeal(ctx.kind, ctx.cateringPaid, cls, band);
    const at = (m: MealLevel) => MEAL_LEVELS.indexOf(m);
    return {
      part: { part: 'meal', band },
      now: ctx.meal(cls, band),
      typical,
      ...(rival && { rival: typicalMeal(rival.kind, rivalPaid, cls, band) }),
      locked: cls === 'Y' && ctx.cateringPaid,
      options: MEAL_LEVELS.filter((m) => cls === 'Y' || m !== 'bob').map((m) => ({
        value: m,
        costUsd: mealCostUsd(cls, m, h) * ctx.kitchen.price * lv,
        revenueUsd: 0,
        points: below((at(m) - at(typical)) * POINTS.meal(h, premium)) - (band === 'long' && !ctx.cateringPaid && at(m) < at('meal') && at(typical) >= at('meal') ? POINTS.noMealLong : 0),
      })),
    };
  };
  // Drinks, menu and how a long premium meal is served (2026-12-26).
  const mealIn = (band: Band) => ctx.meal(cls, band);
  const dining = (part: DiningPart, band: Band, values: readonly string[], now: string, typical: string, rivals: string | undefined, locked = false): Choice => {
    const h = band === main ? t : haul[band];
    const mealUsd = mealCostUsd(cls, mealIn(band), h);
    const style = premium && band === 'long' ? ctx.style(cls as 'J' | 'F') : null;
    const have = { drinks: ctx.drinks(cls, band), menu: ctx.menu(cls, band), style, meal: mealIn(band) };
    const at = (v: string) => diningValue({ ...have, [part.part]: v }, cls, h, mealUsd);
    // Only this part's own cost and income: against the cheapest way without it.
    const rest = diningValue({ ...have, ...(part.part === 'drinks' ? { drinks: 'sold' as const } : part.part === 'menu' ? { menu: 'standard' as const } : { style: 'courses' as const }) }, cls, h, mealUsd);
    return {
      part,
      now,
      typical,
      ...(rivals !== undefined && { rival: rivals }),
      ...(locked && { locked }),
      options: values.map((v) => {
        const x = at(v);
        const free = part.part === 'drinks' ? diningValue({ ...have, drinks: 'sold' }, cls, h, mealUsd).revenue : 0;
        return { value: v, costUsd: (x.cost - rest.cost) * ctx.kitchen.price * lv, revenueUsd: (x.revenue - rest.revenue + (part.part === 'drinks' ? free : 0)) * lv, points: below(x.points - at(typical).points) };
      }),
    };
  };
  const drinks = (band: Band): Choice =>
    dining({ part: 'drinks', band }, band, drinkLevels(cls), ctx.drinks(cls, band), typicalDrinks(ctx.kind, ctx.cateringPaid, cls, band), rival && typicalDrinks(rival.kind, rivalPaid, cls, band), cls === 'Y' && ctx.cateringPaid);
  const menu = (): Choice | null => (hotMeal(mealIn(main)) ? dining({ part: 'menu' }, main, menuLevels(cls), ctx.menu(cls, main), 'standard', rival && 'standard') : null);
  const style = (): Choice | null => {
    if (!premium || main !== 'long' || !hotMeal(mealIn('long'))) return null;
    const c = cls as 'J' | 'F';
    return dining({ part: 'style' }, 'long', SERVICE_STYLES, ctx.style(c), typicalStyle(ctx.year, c), rival && typicalStyle(ctx.year, c));
  };
  const kit = (): Choice | null => {
    if (!premium || !bands.includes('long')) return null;
    const typical = typicalKit(ctx.kind, cls as 'J' | 'F');
    return {
      part: { part: 'kit' },
      now: ctx.kit(cls as 'J' | 'F'),
      typical,
      ...(rival && { rival: typicalKit(rival.kind, cls as 'J' | 'F') }),
      options: KIT_LEVELS.map((k) => ({ value: k, costUsd: KIT_COST_USD[cls as 'J' | 'F'][k] * lv, revenueUsd: 0, points: below((KIT_LEVELS.indexOf(k) - KIT_LEVELS.indexOf(typical)) * POINTS.kit(t)) })),
    };
  };
  // How many cabin crew look after this class (2026-12-26): their hours on an average flight, shared by the guests.
  const km = total ? v.routes.reduce((n, r) => n + weight(r) * r.distanceKm, 0) / total : v.scope === 'long' ? 7000 : 1200;
  const crewHour = cabinHourUsd(world, airline) * (km / 800 + 0.6) * lv;
  // Where the law lets no fewer fly, there is nothing to save (and nothing guests would miss).
  let room = 0;
  let flights = 0;
  for (const r of v.routes)
    for (const p of pairsOfRoute(state, r.id)) {
      const a = state.aircraft[p.aircraftId];
      if (!a) continue;
      flights++;
      room += careChange(getAircraftType(a.typeId), a.cabin, (c) => (c === cls ? 'lean' : ctx.crew(c, bandOf(r.distanceKm)))).room;
    }
  room = flights ? room / flights : 1;
  const careOptions = CARE_LEVELS.filter((c) => c !== 'lean' || room > 0.1 || ctx.crew(cls, main) === 'lean');
  const care: Choice = {
    part: { part: 'crew' },
    now: ctx.crew(cls, main),
    typical: 'usual',
    ...(rival && { rival: 'usual' }),
    options: careOptions.map((c) => ({ value: c, costUsd: c === 'usual' ? 0 : ((c === 'more' ? 1 : -room) * crewHour) / CARE_SEATS[c][cls] / 0.8, revenueUsd: 0, points: below(carePoints(c, cls, t) * (c === 'lean' ? room : 1)) })),
  };
  const wide = crewWidePoints(ctx.crewWide, cls, t);
  const crewExtra = below(wide.training) + below(wide.mood) + below(wide.uniform) - (care.now === 'more' ? (1 - ctx.crewWide.staffed) * carePoints('more', cls, t) : 0);
  // Own and partners' lounges at both ends, by passengers (a contract lounge is what guests expect).
  let loungePts = 0;
  if (premium && total) {
    const g = groundContext(state, world, airline.id);
    const at = (id: string) => g?.lounges?.get(id)?.experience ?? (g?.partnerLounges?.has(id) ? PARTNER_LOUNGE_EXPERIENCE : 0);
    loungePts = v.routes.reduce((n, r) => n + (weight(r) * (at(r.originId) + at(r.destinationId))) / 2, 0) / total;
  }
  const step = (id: StepId, choices: (Choice | null)[], extraPoints = 0): Step | null => {
    const list = choices.filter((c): c is Choice => !!c);
    if (!list.length && !['bags', 'seat', 'screen', 'lounge'].includes(id)) return null;
    const cur = list.map((c) => ({ c, o: c.options.find((o) => o.value === c.now) }));
    // Meals of several flight lengths count once: on average.
    const share = (c: Choice) => (c.part.part === 'meal' || c.part.part === 'drinks' ? 1 / list.filter((x) => x.part.part === c.part.part).length : 1);
    const sum = (f: (o: Choice['options'][number]) => number) => cur.reduce((n, x) => n + (x.o ? f(x.o) * share(x.c) : 0), 0);
    return { id, points: sum((o) => o.points) + extraPoints, costUsd: sum((o) => o.costUsd), revenueUsd: sum((o) => o.revenueUsd), choices: list };
  };
  const steps = [
    step('transfer', [ground('chauffeur')]),
    step('bags', []),
    step('security', [ground('fastTrack')]),
    step('lounge', [ground('lounge')], loungePts),
    step('boarding', [ground('priority')]),
    step('seat', [sale('legroom'), sale('emptyMiddle')], mean(seats) + (trips ? look / trips : 0)),
    step('crew', [care], crewExtra),
    step('food', [...bands.map(meal), ...bands.map(drinks), menu(), style(), sale('preorder')], mealIn(main) === 'bob' ? 0 : premium ? ctx.kitchen.premium : ctx.kitchen.other),
    step('screen', [sale('wifiPlans')], mean(hws)),
    step('sleep', [kit()]),
    step('shopping', [sale('dutyFree')]),
  ].filter((s): s is Step => !!s);
  const sum = (f: (s: Step) => number) => steps.reduce((n, s) => n + f(s), 0);
  return {
    steps,
    rating: Math.min(100, Math.max(0, 60 + sum((s) => s.points))),
    costUsd: sum((s) => s.costUsd),
    revenueUsd: sum((s) => s.revenueUsd),
    ...(seat && { seat: { product: seat.product, pitch: seat.pitch, typeId: seat.typeId, kinds: seats.size, ...(seat.model ? { model: seat.model } : {}) } }),
    ...(hw && { hardware: { wifi: hw.wifi, ife: hw.ife, kinds: hws.size } }),
    ...(rival && { rival }),
    t,
    bands,
  };
}

// ─── Changing products ──────────────────────────────────────────────────────────

export type ProductError = 'productUnknown' | 'productName' | 'tooManyProducts' | 'invalid' | 'routeUnknown';

const valid = (cls: CabinClass, part: Part, value: string | null, seatsPaid: boolean): boolean => {
  if (value === null) return true;
  switch (part.part) {
    case 'meal':
      return BANDS.includes(part.band) && (MEAL_LEVELS as readonly string[]).includes(value) && (cls === 'Y' || value !== 'bob');
    case 'drinks':
      return BANDS.includes(part.band) && (drinkLevels(cls) as readonly string[]).includes(value);
    case 'menu':
      return (menuLevels(cls) as readonly string[]).includes(value);
    case 'style':
      return (cls === 'J' || cls === 'F') && (SERVICE_STYLES as readonly string[]).includes(value);
    case 'crew':
      return (CARE_LEVELS as readonly string[]).includes(value);
    case 'kit':
      return (cls === 'J' || cls === 'F') && (KIT_LEVELS as readonly string[]).includes(value);
    case 'ground':
      return (groundModes(part.extra, cls) as readonly string[]).includes(value);
    case 'extra':
      return (saleModes(part.extra, cls, seatsPaid) as readonly string[]).includes(value);
    default:
      return false;
  }
};

/** Sets (or, for null, clears) one part of a product. */
export function setProductPart(state: GameState, airlineId: string, p: { productId: string; part: Part; value: string | null }): ProductError | null {
  const airline = state.airlines[airlineId];
  const std = stdOf(p.productId);
  const own = airline?.productBook?.own?.find((x) => x.id === p.productId);
  if (!airline || (!std && !own)) return 'productUnknown';
  const cls = std?.cls ?? own!.cls;
  if (!valid(cls, p.part, p.value, setupOf(airline).levers.seats === 'paid')) return 'invalid';
  const put = (o: Record<string, unknown>, key: string) => {
    if (p.value === null) delete o[key];
    else o[key] = p.value;
  };
  if (own) {
    if (p.part.part === 'kit' || p.part.part === 'crew') put(own as unknown as Record<string, unknown>, p.part.part);
    else if (p.part.part === 'meal') put((own.meals ??= {}), p.part.band);
    else if (p.part.part === 'drinks') put((own.drinks ??= {}), p.part.band);
    else if (p.part.part === 'menu' || p.part.part === 'style') put(own as unknown as Record<string, unknown>, p.part.part);
    else if (p.part.part === 'ground') put((own.ground ??= {}), p.part.extra);
    else put((own.extras ??= {}), p.part.extra);
    return null;
  }
  const s = (airline.service ??= {});
  if (p.part.part === 'kit') put((s.kits ??= {}), cls);
  else if (p.part.part === 'meal') put(((s.meals ??= {})[cls] ??= {}), p.part.band);
  else if (p.part.part === 'drinks') put(((s.drinks ??= {})[cls] ??= {}), p.part.band);
  else if (p.part.part === 'menu') put(((s.menu ??= {})[cls] ??= {}), std!.scope);
  else if (p.part.part === 'style') put((s.style ??= {}), cls);
  else if (p.part.part === 'crew') put(((s.crew ??= {})[cls] ??= {}), std!.scope);
  else {
    // Ground and onboard extras: near and long flights can differ. The other scope keeps what it has.
    const key = p.part.part === 'ground' ? 'ground' : 'extras';
    const extra = p.part.extra;
    const ctx = onboardOf(state, airline).onboard!;
    const read = (band: Band) => (key === 'ground' ? ctx.ground(cls, extra as GroundExtra, band) : ctx.extra(cls, extra as SaleExtra, band)) as string;
    const near = std!.scope === 'near' ? p.value : read('short');
    const long = std!.scope === 'long' ? p.value : read('long');
    const typical = key === 'ground' ? typicalGround(ctx.kind, ctx.seatsPaid, cls, extra as GroundExtra) : typicalExtra(ctx.year, cls, extra as SaleExtra);
    const [n, l] = [near ?? typical, long ?? typical];
    const table = ((s[key] ??= {}) as Record<string, Record<string, string>>)[extra] ??= {};
    if (n === typical) delete table[cls];
    else table[cls] = n;
    const longTable = (((s.long ??= {})[key] ??= {}) as Record<string, Record<string, string>>)[extra] ??= {};
    if (l === n) delete longTable[cls];
    else longTable[cls] = l;
  }
  return null;
}

/** A new product, starting as a copy of another one; the routes named fly it from now on. */
export function createProduct(state: GameState, airlineId: string, p: { from: string; name: string; routeIds?: string[] }): ProductError | { id: string } {
  const airline = state.airlines[airlineId];
  const std = stdOf(p.from);
  const source = airline?.productBook?.own?.find((x) => x.id === p.from);
  if (!airline || (!std && !source)) return 'productUnknown';
  const name = p.name.trim();
  if (!name || name.length > 40) return 'productName';
  const book = (airline.productBook ??= {});
  if ((book.own?.length ?? 0) >= MAX_OWN_PRODUCTS) return 'tooManyProducts';
  const cls = std?.cls ?? source!.cls;
  const id = `PR${state.nextId++}`;
  const made: NamedProduct = source ? { ...(JSON.parse(JSON.stringify(source)) as NamedProduct), id, name } : { id, name, cls };
  // Copied from long-haul: its ground service and extras come along even if short flights have others.
  if (std?.scope === 'long') {
    for (const [extra, by] of Object.entries(airline.service?.long?.ground ?? {})) if (by?.[cls]) (made.ground ??= {})[extra as GroundExtra] = by[cls] as GroundMode;
    for (const [extra, by] of Object.entries(airline.service?.long?.extras ?? {})) if (by?.[cls]) (made.extras ??= {})[extra as SaleExtra] = by[cls] as SaleMode;
  }
  (book.own ??= []).push(made);
  if (p.routeIds?.length) assignProduct(state, airlineId, { productId: id, routeIds: p.routeIds });
  return { id };
}

export function renameProduct(state: GameState, airlineId: string, p: { productId: string; name: string }): ProductError | null {
  const airline = state.airlines[airlineId];
  const own = airline?.productBook?.own?.find((x) => x.id === p.productId);
  if (!airline || (!own && !stdOf(p.productId))) return 'productUnknown';
  const name = p.name.trim();
  if (name.length > 40 || (own && !name)) return 'productName';
  if (own) own.name = name;
  else {
    const names = ((airline.productBook ??= {}).names ??= {});
    if (name) names[p.productId] = name;
    else delete names[p.productId];
  }
  return null;
}

/** Its routes go back to the standard product. */
export function removeProduct(state: GameState, airlineId: string, productId: string): ProductError | null {
  const book = state.airlines[airlineId]?.productBook;
  if (!book?.own?.some((x) => x.id === productId)) return 'productUnknown';
  book.own = book.own.filter((x) => x.id !== productId);
  for (const r of Object.values(state.routes)) if (r.airlineId === airlineId) dropFrom(r, productId);
  return null;
}

function dropFrom(r: Route, productId: string): void {
  if (!r.products) return;
  for (const cls of CLASSES) if (r.products[cls] === productId) delete r.products[cls];
  if (!Object.keys(r.products).length) delete r.products;
}

/** Exactly these routes fly an own product (its other routes go back to the standard). */
export function assignProduct(state: GameState, airlineId: string, p: { productId: string; routeIds: string[] }): ProductError | null {
  const own = state.airlines[airlineId]?.productBook?.own?.find((x) => x.id === p.productId);
  if (!own) return 'productUnknown';
  const routes = p.routeIds.map((id) => state.routes[id]);
  if (routes.some((r) => !r || r.airlineId !== airlineId || r.freight || r.charter)) return 'routeUnknown';
  for (const r of Object.values(state.routes)) if (r.airlineId === airlineId) dropFrom(r, own.id);
  for (const r of routes) (r!.products ??= {})[own.cls] = own.id;
  return null;
}
