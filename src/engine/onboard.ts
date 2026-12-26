// Onboard product (2026-12-13): Wi-Fi and entertainment fitted to each aircraft, meals and drinks set per class and
// flight length, amenity kits and bedding in business and first. Everything is measured against what is typical for the
// airline's business model at the time (what the calibrated costs and ratings already include): a better product costs
// more (fitting, fees, weight, catering) and earns rating points, which make passengers choose the airline more (business
// travellers and long flights most) and lift its reputation; a leaner one saves money and loses points. Paid Wi-Fi earns
// money. Rivals known for their service (Skytrax top 20) offer a little more than their kind.
import { aircraftTypeById, getAircraftType, type AircraftCategory, type AircraftType } from '../data/aircraft';
import {
  BANDS,
  FUEL_PER_KG_HOUR,
  IFE_LEVELS,
  WIFI_LEVELS,
  IFE,
  KIT_COST_USD,
  KIT_LEVELS,
  MEAL_LEVELS,
  ONBOARD_YEARS,
  POINTS,
  WIFI,
  WIFI_TECH_FROM,
  bandOf,
  leaderProduct,
  mealCostUsd,
  type Band,
  type IfeLevel,
  type KitLevel,
  type MealLevel,
  type WifiLevel,
  type WifiTech,
} from '../data/onboard';
import { DINING, drinkValue, DRINK_LEVELS, type DrinkLevel, type MenuLevel, type ServiceStyle } from '../data/dining';
import { kitchen } from './catering';
import { lookFeesPerDayUsd, lookFuelKgPerHour, type LookDelta } from './cabinLook';
import { SERVICE_LEADERS } from '../data/rankings';
import { GROUND, GROUND_EXTRAS, groundModes, type GroundExtra, type GroundMode } from '../data/ground';
import { SALE_EXTRAS, SALES_ON_BOARD, saleModes, type SaleExtra, type SaleMode } from '../data/onboardSales';
import { cpiOf } from '../data/inflation';
import { effectiveModel, setupOf } from './businessModel';
import { book, postMessage } from './core';
import { convert, money } from './money';
import { careChange, crewWide, crewWidePoints, type CrewWide } from './crewService';
import { carePoints, type CareLevel } from '../data/crewService';
import type { Aircraft, Airline, CabinClass, CabinLayout, GameState, Route, RouteService } from './state';
import { MINUTES_PER_DAY, toDate, type SimTime } from './time';
import { pairsOfAircraft } from './schedule';

const DAY = MINUTES_PER_DAY;

/** The model kinds that decide what is typical. */
export type ProductKind = 'network' | 'regional' | 'leisure' | 'lowcost';

export interface Hardware {
  wifi: WifiLevel;
  tech?: WifiTech;
  ife: IfeLevel;
}

/** An airline's service settings (absent = typical for its model). */
export interface ServiceSettings {
  meals?: Partial<Record<CabinClass, Partial<Record<Band, MealLevel>>>>;
  kits?: Partial<Record<'J' | 'F', KitLevel>>;
  /** Drinks like the meals, menus for near and long flights, how long-haul premium meals are served (2026-12-26). */
  drinks?: Partial<Record<CabinClass, Partial<Record<Band, DrinkLevel>>>>;
  menu?: Partial<Record<CabinClass, Partial<Record<'near' | 'long', MenuLevel>>>>;
  style?: Partial<Record<'J' | 'F', ServiceStyle>>;
  /** Cabin crew looking after a class (2026-12-26). */
  crew?: Partial<Record<CabinClass, Partial<Record<'near' | 'long', CareLevel>>>>;
  /** Ground and travel extras per class (2026-12-22). */
  ground?: Partial<Record<GroundExtra, Partial<Record<CabinClass, GroundMode>>>>;
  /** Paid extras on board per class (2026-12-22). */
  extras?: Partial<Record<SaleExtra, Partial<Record<CabinClass, SaleMode>>>>;
  /** Where long flights differ from the ground and onboard extras above (named products, 2026-12-26). */
  long?: Pick<ServiceSettings, 'ground' | 'extras'>;
}

/** For the route model: what the airline's flights offer compared with what is typical. */
export interface OnboardContext {
  kind: ProductKind;
  year: number;
  cateringPaid: boolean;
  meal: (cls: CabinClass, band: Band) => MealLevel;
  kit: (cls: 'J' | 'F') => KitLevel;
  /** Drinks, menu and service style (2026-12-26), and the kitchen's price and quality. */
  drinks: (cls: CabinClass, band: Band) => DrinkLevel;
  menu: (cls: CabinClass, band: Band) => MenuLevel;
  style: (cls: 'J' | 'F') => ServiceStyle;
  /** Cabin crew per class; training, mood and uniform of all of them (2026-12-26). */
  crew: (cls: CabinClass, band: Band) => CareLevel;
  crewWide: CrewWide;
  kitchen: { price: number; premium: number; other: number };
  /** Ground and travel extras per class (2026-12-22); `seatsPaid`: the airline sells seats with priority boarding. */
  ground: (cls: CabinClass, extra: GroundExtra, band?: Band) => GroundMode;
  seatsPaid: boolean;
  /** Paid extras on board per class (2026-12-22). */
  extra: (cls: CabinClass, extra: SaleExtra, band?: Band) => SaleMode;
  /** The product on one route: its own meals and kits where set (2026-12-22), else the airline's. */
  forRoute?: (a: string, b: string) => OnboardContext;
}

/** What the airline offers on long flights where it differs, else everywhere. */
const scoped = <K extends 'ground' | 'extras'>(s: ServiceSettings | undefined, key: K, band: Band | undefined): ServiceSettings[K][] => (band === 'long' ? [s?.long?.[key], s?.[key]] : [s?.[key]]);

const year = (t: SimTime) => toDate(t).getUTCFullYear();
const priceLevel = (y: number) => cpiOf(y) / cpiOf(2025);

export function productKind(airline: Airline): ProductKind {
  const setup = setupOf(airline);
  const m = effectiveModel(setup.levers, setup.model);
  return m === 'lowcost' || m === 'ultralowcost' ? 'lowcost' : m === 'leisure' ? 'leisure' : m === 'regional' ? 'regional' : 'network';
}

/** The newest Wi-Fi technology available in a year (null before 2010). */
export function wifiTechIn(y: number): WifiTech | null {
  return y >= WIFI_TECH_FROM.leo ? 'leo' : y >= WIFI_TECH_FROM.ka ? 'ka' : y >= WIFI_TECH_FROM.ku ? 'ku' : null;
}

/** What an aircraft of this kind of airline typically has in a year. */
export function typicalHardware(kind: ProductKind, type: AircraftType, y: number): Hardware {
  const tech = wifiTechIn(y);
  const wide = type.category === 'widebody';
  const narrow = type.category === 'narrowbody';
  const wifi: WifiLevel = kind === 'network' && tech && ((wide && y >= 2013) || (narrow && y >= 2017)) ? 'paid' : 'none';
  const ife: IfeLevel = wide ? (kind === 'lowcost' ? (y >= 2014 ? 'stream' : 'none') : y >= 1990 ? 'seatback' : 'none') : 'none';
  return { wifi, ...(wifi !== 'none' && tech ? { tech } : {}), ife };
}

/** What an aircraft has: fitted by the player, else typical for its airline. */
export function hardwareOf(a: Pick<Aircraft, 'typeId' | 'onboard'>, kind: ProductKind, y: number): Hardware {
  return a.onboard ?? typicalHardware(kind, getAircraftType(a.typeId), y);
}

/** Typical meals for a class and flight length. */
export function typicalMeal(kind: ProductKind, cateringPaid: boolean, cls: CabinClass, band: Band): MealLevel {
  if (cls === 'F') return 'premium';
  if (cls === 'J') return band === 'long' ? 'premium' : 'meal';
  if (cls === 'W') return band === 'short' ? 'snack' : 'meal';
  if (cateringPaid) return 'bob';
  if (kind === 'lowcost') return 'snack';
  return band === 'long' ? 'meal' : 'snack';
}
/** Typical drinks: sold where food is sold, soft drinks in economy on short flights, wine and beer free on long ones. */
export function typicalDrinks(kind: ProductKind, cateringPaid: boolean, cls: CabinClass, band: Band): DrinkLevel {
  if (cls === 'F') return 'fine';
  if (cls === 'J') return band === 'long' ? 'fine' : 'bar';
  if (cls === 'W') return 'bar';
  if (cateringPaid || kind === 'lowcost') return 'sold';
  return band === 'long' ? 'bar' : 'soft';
}
/** First class dines whenever it likes since about 2008, business in courses. */
export const typicalStyle = (y: number, cls: 'J' | 'F'): ServiceStyle => (cls === 'F' && y >= DINING.anytimeFrom ? 'anytime' : 'courses');
export const hotMeal = (m: MealLevel): boolean => m === 'meal' || m === 'premium';

/** Points, cost and income of the drinks, the menu and the service of one class (US$ 2025 a passenger). */
export function diningValue(o: { drinks: DrinkLevel; menu: MenuLevel; style: ServiceStyle | null; meal: MealLevel }, cls: CabinClass, t: number, mealUsd: number): { points: number; parts: readonly number[]; cost: number; revenue: number } {
  const premium = cls === 'J' || cls === 'F';
  const d = drinkValue(cls, o.drinks, t);
  const hot = hotMeal(o.meal);
  const m = hot ? DINING.menu[o.menu] : DINING.menu.standard;
  const s = o.style && hot ? DINING.style[o.style] : DINING.style.courses;
  const parts = [DRINK_LEVELS.indexOf(o.drinks) * DINING.drinkPoints(t, premium), m.points(t), s.points];
  return { points: parts.reduce((n, p) => n + p, 0), parts, cost: d.cost + mealUsd * m.costShare + s.cost, revenue: d.revenue };
}
export const typicalKit = (kind: ProductKind, cls: 'J' | 'F'): KitLevel => (cls === 'F' ? 'premium' : kind === 'network' ? 'standard' : 'none');

/** Typical ground extras (2026-12-22): network and regional airlines give business and first fast track and priority
 * boarding (premium economy priority too); airlines selling seats sell priority boarding with them; nobody includes a
 * chauffeur or sells lounge access as standard. */
export function typicalGround(kind: ProductKind, seatsPaid: boolean, cls: CabinClass, extra: GroundExtra): GroundMode {
  const premium = cls === 'J' || cls === 'F';
  const full = kind === 'network' || kind === 'regional';
  if (extra === 'fastTrack') return full && premium ? 'included' : 'none';
  if (extra === 'priority') return full && (premium || cls === 'W') ? 'included' : seatsPaid && (cls === 'Y' || cls === 'W') ? 'sold' : premium ? 'included' : 'none';
  return 'none';
}

/** Typical paid extras on board (2026-12-22): extra-legroom seats sold from 2012 (given out at check-in before),
 * duty-free sold, Wi-Fi at one price; nobody sells empty middle seats or meals ahead as standard. */
export function typicalExtra(y: number, cls: CabinClass, extra: SaleExtra): SaleMode {
  void cls;
  if (extra === 'legroom') return y >= SALES_ON_BOARD.legroom.soldFrom ? 'sold' : 'included';
  if (extra === 'dutyFree' || extra === 'wifiPlans') return 'sold';
  return 'none';
}

/** Is an extra offered at all in a year (empty middle seats from 2010, Wi-Fi plans from 2014)? */
export function extraAvailable(extra: SaleExtra, y: number): boolean {
  if (extra === 'emptyMiddle') return y >= SALES_ON_BOARD.emptyMiddle.from;
  if (extra === 'wifiPlans') return y >= SALES_ON_BOARD.wifiPlans.from;
  return true;
}

/** What a paid extra on board in one mode gives per passenger: points, cost, money from sales (US$ 2025).
 * `paidWifi`: the aircraft sells Wi-Fi (plans only matter then). */
export function extraValue(extra: SaleExtra, mode: SaleMode, cls: CabinClass, t: number, paidWifi: boolean): { points: number; cost: number; revenue: number } {
  const zero = { points: 0, cost: 0, revenue: 0 };
  const S = SALES_ON_BOARD;
  switch (extra) {
    case 'legroom':
      return mode === 'sold' ? { points: S.legroom.soldPoints(t), cost: 0, revenue: S.legroom.take(cls) * S.legroom.priceUsd(t) } : zero;
    case 'emptyMiddle':
      return mode === 'sold' ? { points: 0, cost: 0, revenue: S.emptyMiddle.take(t) * S.emptyMiddle.priceUsd(t) } : zero;
    case 'preorder': {
      if (mode !== 'sold') return zero;
      const sales = S.preorder.take(t) * S.preorder.priceUsd(t);
      return { points: S.preorder.points, cost: sales * S.preorder.costShare, revenue: sales };
    }
    case 'dutyFree':
      return mode === 'sold' ? { points: S.dutyFree.points, cost: 0, revenue: S.dutyFree.netUsd(t, premium(cls)) } : zero;
    case 'wifiPlans':
      if (!paidWifi || mode !== 'tiers') return zero;
      return { points: S.wifiPlans.points(t), cost: 0, revenue: (S.wifiPlans.takeFactor * S.wifiPlans.priceFactor - 1) * WIFI.takeRate(t) * WIFI.priceUsd(t) };
  }
}

/** What a ground extra in one mode gives per passenger: points, cost, money from sales (US$ 2025). */
export function groundValue(extra: GroundExtra, mode: GroundMode, cls: CabinClass, t: number): { points: number; cost: number; revenue: number } {
  const g = GROUND[extra];
  const premium = cls === 'J' || cls === 'F';
  if (mode === 'none') return { points: 0, cost: 0, revenue: 0 };
  const unit = extra === 'chauffeur' ? GROUND.chauffeur.costUsd + (GROUND.chauffeur.costLongUsd - GROUND.chauffeur.costUsd) * t : g.costUsd;
  // An own lounge where passengers leave costs about half a contract lounge's fee: on average a little under the fee.
  const lounge = extra === 'lounge' ? 0.8 : 1;
  if (mode === 'included') return { points: extra === 'chauffeur' ? GROUND.chauffeur.points(t, premium, cls === 'F') : g.points(t, premium), cost: unit, revenue: 0 };
  const take = g.sold.take(cls);
  return { points: 0, cost: take * unit * lounge, revenue: take * g.sold.priceUsd(t) };
}

/** The context for the route model (the player's airlines). */
export function onboardOf(state: GameState, airline: Airline | undefined): { onboard?: OnboardContext } {
  if (!airline || airline.controller !== 'human') return {};
  const kind = productKind(airline);
  const cateringPaid = setupOf(airline).levers.catering === 'paid';
  const s = airline.service;
  const seatsPaid = setupOf(airline).levers.seats === 'paid';
  const base: OnboardContext = {
    kind,
    year: year(state.time),
    cateringPaid,
    seatsPaid,
    ground: (cls, extra, band) => scoped(s, 'ground', band).map((g) => g?.[extra]?.[cls]).find(Boolean) ?? typicalGround(kind, seatsPaid, cls, extra),
    extra: (cls, extra, band) => scoped(s, 'extras', band).map((g) => g?.[extra]?.[cls]).find(Boolean) ?? typicalExtra(year(state.time), cls, extra),
    meal: (cls, band) => (cls === 'Y' && cateringPaid ? 'bob' : (s?.meals?.[cls]?.[band] ?? typicalMeal(kind, cateringPaid, cls, band))),
    kit: (cls) => s?.kits?.[cls] ?? typicalKit(kind, cls),
    drinks: (cls, band) => (cls === 'Y' && cateringPaid ? 'sold' : (s?.drinks?.[cls]?.[band] ?? typicalDrinks(kind, cateringPaid, cls, band))),
    menu: (cls, band) => s?.menu?.[cls]?.[band === 'long' ? 'long' : 'near'] ?? 'standard',
    style: (cls) => s?.style?.[cls] ?? typicalStyle(year(state.time), cls),
    kitchen: kitchen(state, airline.catering),
    crew: (cls, band) => s?.crew?.[cls]?.[band === 'long' ? 'long' : 'near'] ?? 'usual',
    crewWide: crewWide(airline, state.time),
  };
  // Routes with their own product, by airport pair (both ways); passenger routes only.
  let byPair: Map<string, Route> | null = null;
  const pairs = () => {
    if (byPair) return byPair;
    byPair = new Map();
    for (const r of Object.values(state.routes)) {
      if (r.airlineId !== airline.id || (!r.service && !r.products) || r.freight || r.charter) continue;
      const origin = r.originId ?? airline.hubId;
      byPair.set(`${origin}|${r.destinationId}`, r);
      byPair.set(`${r.destinationId}|${origin}`, r);
    }
    return byPair;
  };
  base.forRoute = (a, b) => {
    const r = pairs().get(`${a}|${b}`);
    if (!r) return base;
    const own = withProducts(base, airline, r);
    return r.service ? withRouteService(own, r.service) : { ...own, forRoute: undefined };
  };
  return { onboard: base };
}

/** The airline's standard with the named products a route flies in its place (2026-12-26). */
export function withProducts(base: OnboardContext, airline: Airline, r: Pick<Route, 'products'>): OnboardContext {
  if (!r.products) return base;
  const of = (cls: CabinClass) => airline.productBook?.own?.find((p) => p.id === r.products![cls] && p.cls === cls);
  return {
    ...base,
    meal: (cls, band) => (cls === 'Y' && base.cateringPaid ? 'bob' : (of(cls)?.meals?.[band] ?? base.meal(cls, band))),
    kit: (cls) => of(cls)?.kit ?? base.kit(cls),
    drinks: (cls, band) => (cls === 'Y' && base.cateringPaid ? 'sold' : (of(cls)?.drinks?.[band] ?? base.drinks(cls, band))),
    menu: (cls, band) => of(cls)?.menu ?? base.menu(cls, band),
    style: (cls) => of(cls)?.style ?? base.style(cls),
    crew: (cls, band) => of(cls)?.crew ?? base.crew(cls, band),
    ground: (cls, extra, band) => of(cls)?.ground?.[extra] ?? base.ground(cls, extra, band),
    extra: (cls, extra, band) => of(cls)?.extras?.[extra] ?? base.extra(cls, extra, band),
  };
}

/** The airline's product with a route's own meals and kits on top. */
export function withRouteService(base: OnboardContext, rs: RouteService): OnboardContext {
  return {
    ...base,
    meal: (cls, band) => (cls === 'Y' && base.cateringPaid ? 'bob' : (rs.meals?.[cls] ?? base.meal(cls, band))),
    kit: (cls) => rs.kits?.[cls] ?? base.kit(cls),
    forRoute: undefined,
  };
}

/** A route's own meal for a class, or its own kit (null = back to the airline's standard). */
export function setRouteService(state: GameState, airlineId: string, p: { routeId: string; cls: CabinClass; meal?: MealLevel | null; kit?: KitLevel | null }): 'routeUnknown' | 'invalid' | null {
  const r: Route | undefined = state.routes[p.routeId];
  if (!r || r.airlineId !== airlineId || r.freight || r.charter) return 'routeUnknown';
  if (p.meal !== undefined) {
    if (p.meal !== null && (!MEAL_LEVELS.includes(p.meal) || (p.cls !== 'Y' && p.meal === 'bob'))) return 'invalid';
    const meals = { ...(r.service?.meals ?? {}) };
    if (p.meal === null) delete meals[p.cls];
    else meals[p.cls] = p.meal;
    r.service = { ...r.service, meals };
  }
  if (p.kit !== undefined) {
    if ((p.cls !== 'J' && p.cls !== 'F') || (p.kit !== null && !KIT_LEVELS.includes(p.kit))) return 'invalid';
    const kits = { ...(r.service?.kits ?? {}) };
    if (p.kit === null) delete kits[p.cls];
    else kits[p.cls] = p.kit;
    r.service = { ...r.service, kits };
  }
  if (r.service && !Object.keys(r.service.meals ?? {}).length && !Object.keys(r.service.kits ?? {}).length) delete r.service;
  else if (r.service) {
    if (r.service.meals && !Object.keys(r.service.meals).length) delete r.service.meals;
    if (r.service.kits && !Object.keys(r.service.kits).length) delete r.service.kits;
  }
  return null;
}

const premium = (cls: CabinClass) => cls === 'J' || cls === 'F';

/** Rating points of the hardware for a class on a flight of haul t (0 short … 1 long). */
export function hwPoints(cls: CabinClass, t: number, hw: Hardware): number {
  let p = 0;
  if (hw.wifi !== 'none') p += POINTS.wifi[hw.wifi](t) * WIFI.quality[hw.tech ?? 'ka'];
  if (hw.ife === 'stream') p += POINTS.ife.stream(t);
  if (hw.ife === 'seatback') p += POINTS.ife.seatback(t, premium(cls));
  return p;
}

/** Less than passengers expect is noticed more than more (reviews dwell on what was missing). */
export const below = (diff: number) => (diff < 0 ? diff * POINTS.belowFactor : diff);

/** The cabin crew against the usual: how many (as far as they are hired, or the law lets fewer fly), trained, happy, dressed. */
export function crewPoints(ctx: OnboardContext, cls: CabinClass, band: Band, t: number, room = 1): number {
  const care = ctx.crew(cls, band);
  const w = crewWidePoints(ctx.crewWide, cls, t);
  return below(carePoints(care, cls, t) * (care === 'more' ? ctx.crewWide.staffed : room)) + below(w.training) + below(w.mood) + below(w.uniform);
}

/** What one class on one flight offers compared with typical: points, extra cost per passenger, extra Wi-Fi income. */
export interface ProductDelta {
  points: number;
  costPerPaxUsd: number;
  revenuePerPaxUsd: number;
}

/** The difference a flight's product makes for a class (all zero for typical). */
export function productDelta(ctx: OnboardContext, a: Pick<Aircraft, 'typeId' | 'onboard'> & { look?: LookDelta; cabin?: CabinLayout }, type: AircraftType, cls: CabinClass, km: number, t: number): ProductDelta {
  const band = bandOf(km);
  const hw = a.onboard ?? typicalHardware(ctx.kind, type, ctx.year);
  const typ = typicalHardware(ctx.kind, type, ctx.year);
  const meal = ctx.meal(cls, band);
  const typMeal = typicalMeal(ctx.kind, ctx.cateringPaid, cls, band);
  const kitCls = premium(cls) ? (cls as 'J' | 'F') : null;
  const kit = kitCls && band === 'long' ? ctx.kit(kitCls) : null;
  const typKit = kitCls && band === 'long' ? typicalKit(ctx.kind, kitCls) : null;
  const mealSteps = MEAL_LEVELS.indexOf(meal) - MEAL_LEVELS.indexOf(typMeal);
  let pts = below(hwPoints(cls, t, hw) - hwPoints(cls, t, typ)) + below(mealSteps * POINTS.meal(t, premium(cls)));
  if (kit && typKit) pts += below((KIT_LEVELS.indexOf(kit) - KIT_LEVELS.indexOf(typKit)) * POINTS.kit(t));
  // Nobody expects to go without a hot meal on a long flight in a full-service cabin (sold on board is accepted only
  // where the business model sells food).
  if (band === 'long' && !ctx.cateringPaid && MEAL_LEVELS.indexOf(meal) < MEAL_LEVELS.indexOf('meal') && MEAL_LEVELS.indexOf(typMeal) >= MEAL_LEVELS.indexOf('meal')) pts -= POINTS.noMealLong;
  let groundCost = 0;
  let groundRevenue = 0;
  // Drinks, menu, service and the caterer (2026-12-26) against the usual; the look of the cabin too.
  const mealUsd = mealCostUsd(cls, meal, t);
  const styleOf = kitCls && band === 'long' ? ctx.style(kitCls) : null;
  const dine = diningValue({ drinks: ctx.drinks(cls, band), menu: ctx.menu(cls, band), style: styleOf, meal }, cls, t, mealUsd);
  const usual = diningValue({ drinks: typicalDrinks(ctx.kind, ctx.cateringPaid, cls, band), menu: 'standard', style: kitCls && band === 'long' ? typicalStyle(ctx.year, kitCls) : null, meal }, cls, t, mealUsd);
  pts += dine.parts.reduce((n, p, i) => n + below(p - usual.parts[i]!), 0) + (meal === 'bob' ? 0 : premium(cls) ? ctx.kitchen.premium : ctx.kitchen.other);
  groundCost += dine.cost * ctx.kitchen.price - usual.cost + mealUsd * (ctx.kitchen.price - 1);
  groundRevenue += dine.revenue - usual.revenue;
  pts += crewPoints(ctx, cls, band, t, a.cabin ? careChange(type, a.cabin, (c) => ctx.crew(c, band)).room : 1);
  if (a.look) pts += below(a.look.short + (a.look.long - a.look.short) * t);
  // Ground and travel extras (2026-12-22) against the typical ones.
  for (const extra of GROUND_EXTRAS) {
    if (!groundModes(extra, cls).length) continue;
    const now = groundValue(extra, ctx.ground(cls, extra, band), cls, t);
    const typ = groundValue(extra, typicalGround(ctx.kind, ctx.seatsPaid, cls, extra), cls, t);
    pts += below(now.points - typ.points);
    groundCost += now.cost - typ.cost;
    groundRevenue += now.revenue - typ.revenue;
  }
  // Paid extras on board (2026-12-22) against the typical ones.
  for (const extra of SALE_EXTRAS) {
    if (!saleModes(extra, cls, ctx.seatsPaid).length || !extraAvailable(extra, ctx.year)) continue;
    const now = extraValue(extra, ctx.extra(cls, extra, band), cls, t, hw.wifi === 'paid');
    const typ = extraValue(extra, typicalExtra(ctx.year, cls, extra), cls, t, hw.wifi === 'paid');
    pts += below(now.points - typ.points);
    groundCost += now.cost - typ.cost;
    groundRevenue += now.revenue - typ.revenue;
  }
  const lv = priceLevel(ctx.year);
  const c4 = (cls === 'F' || cls === 'J' || cls === 'W' || cls === 'Y' ? cls : 'Y') as 'Y' | 'W' | 'J' | 'F';
  let cost = (mealCostUsd(c4, meal, t) - mealCostUsd(c4, typMeal, t)) * lv;
  if (kitCls && kit && typKit) cost += (KIT_COST_USD[kitCls][kit] - KIT_COST_USD[kitCls][typKit]) * lv;
  const paid = (w: WifiLevel) => (w === 'paid' ? 1 : 0);
  const revenue = (paid(hw.wifi) - paid(typ.wifi)) * WIFI.takeRate(t) * WIFI.priceUsd(t) * lv + groundRevenue * lv;
  cost += groundCost * lv;
  return { points: pts, costPerPaxUsd: cost, revenuePerPaxUsd: revenue };
}

/** Appeal of product points for a segment (1 = typical). */
export const productAppeal = (points: number, business: boolean): number =>
  Math.min(1.3, Math.max(0.7, 1 + (POINTS.appealK * points * (business ? POINTS.businessFactor : 1)) / 100));
/** Holidaymakers pick a low-cost airline by its price: more than expected pleases them (the rating), but fills fewer
 * seats than elsewhere (2026-12-27: free Wi-Fi paid for itself at every ultra-low-cost airline). */
export const seenPoints = (kind: ProductKind, points: number, business: boolean): number => (kind === 'lowcost' && !business && points > 0 ? points * POINTS.priceFirst : points);

/** Extra weight against typical (kg) and the fuel it costs per block hour (kg). */
export function extraFuelKgPerHour(ctx: OnboardContext, a: Pick<Aircraft, 'typeId' | 'onboard' | 'seats'> & { look?: LookDelta }, type: AircraftType): number {
  if (!a.onboard) return lookFuelKgPerHour(a.look);
  const kg = (hw: Hardware) => (hw.wifi !== 'none' ? WIFI.weightKg[hw.tech ?? 'ka'] : 0) + (hw.ife === 'seatback' ? IFE.seatback.kgPerSeat * a.seats : hw.ife === 'stream' ? IFE.stream.kg : 0);
  return lookFuelKgPerHour(a.look) + (kg(a.onboard) - kg(typicalHardware(ctx.kind, type, ctx.year))) * FUEL_PER_KG_HOUR;
}

/** Monthly fees of hardware (USD in the year's money): Wi-Fi connection, entertainment content and upkeep. */
function monthlyUsd(hw: Hardware, category: AircraftCategory, seats: number): number {
  let m = 0;
  if (hw.wifi !== 'none') m += WIFI.monthly[category] * WIFI.monthlyTech[hw.tech ?? 'ka'] * (hw.wifi === 'free' ? WIFI.freeFactor : 1);
  if (hw.ife === 'seatback') m += IFE.seatback.monthlyPerSeat * seats;
  if (hw.ife === 'stream') m += IFE.stream.monthly;
  return m;
}

/** Fees per day against typical (USD; negative = saving), for the daily accounts. */
export function onboardFeesPerDayUsd(state: GameState, airline: Airline, a: Aircraft): number {
  const look = lookFeesPerDayUsd(state, airline, a);
  if (!a.onboard) return look;
  const y = year(state.time);
  const type = getAircraftType(a.typeId);
  const kind = productKind(airline);
  return look + ((monthlyUsd(a.onboard, type.category, a.seats) - monthlyUsd(typicalHardware(kind, type, y), type.category, a.seats)) / 30) * priceLevel(y);
}

/** Rivals known for their service: points over their kind's typical product. */
export function rivalProduct(airlineId: string, t: number): number {
  const rank = SERVICE_LEADERS.indexOf(airlineId);
  return rank < 0 ? 0 : leaderProduct(rank, t);
}

// ─── Fitting ─────────────────────────────────────────────────────────────────────

export type OnboardError = 'aircraftUnknown' | 'notYetAvailable' | 'notForType' | 'insufficientCash' | 'inHangar';

/** Cost (USD) and shop days to bring an aircraft to this hardware (removing things is free). */
export function fitQuote(state: GameState, airline: Airline, a: Aircraft, wanted: Hardware): { costUsd: number; days: number } {
  const y = year(state.time);
  const type = getAircraftType(a.typeId);
  const have = hardwareOf(a, productKind(airline), y);
  const lv = priceLevel(y);
  let cost = 0;
  let days = 0;
  const newTech = wifiTechIn(y);
  if (wanted.wifi !== 'none' && (have.wifi === 'none' || (newTech && have.tech !== newTech && wanted.tech === newTech))) {
    cost += WIFI.install[type.category] * WIFI.techCost[newTech ?? 'ka'];
    days = Math.max(days, WIFI.shopDays);
  }
  if (wanted.ife !== have.ife && wanted.ife !== 'none' && !(have.ife === 'seatback' && wanted.ife === 'stream')) {
    if (wanted.ife === 'seatback') {
      cost += IFE.seatback.installPerSeat * a.seats;
      days = Math.max(days, type.category === 'widebody' ? IFE.seatback.shopDays.wide : IFE.seatback.shopDays.narrow);
    } else {
      cost += IFE.stream.install;
      days = Math.max(days, IFE.stream.shopDays);
    }
  }
  return { costUsd: Math.round(cost * lv), days };
}

/** Is the hardware possible on this type in this year? */
export function fitProblem(state: GameState, a: Aircraft, wanted: Pick<Hardware, 'wifi' | 'ife'>): OnboardError | null {
  const y = year(state.time);
  const type = getAircraftType(a.typeId);
  if (type.category === 'turboprop' && (wanted.wifi !== 'none' || wanted.ife === 'seatback')) return 'notForType';
  if (wanted.wifi !== 'none' && !wifiTechIn(y)) return 'notYetAvailable';
  if (wanted.ife === 'seatback' && y < IFE.seatbackFrom) return 'notYetAvailable';
  if (wanted.ife === 'stream' && y < IFE.streamFrom) return 'notYetAvailable';
  return null;
}

/** The hardware an aircraft ends up with: Wi-Fi already fitted keeps its technology, a new fitting gets the newest. */
export function targetHardware(state: GameState, airline: Airline, a: Aircraft, wanted: Pick<Hardware, 'wifi' | 'ife'>): Hardware {
  const have = hardwareOf(a, productKind(airline), year(state.time));
  const tech = wanted.wifi === 'none' ? undefined : have.wifi !== 'none' && have.tech ? have.tech : (wifiTechIn(year(state.time)) ?? undefined);
  return { wifi: wanted.wifi, ...(tech ? { tech } : {}), ife: wanted.ife };
}

/** Puts the hardware in: paid now (written off over six years), the aircraft in the hangar for the shop days. */
function install(state: GameState, airline: Airline, a: Aircraft, wanted: Pick<Hardware, 'wifi' | 'ife'>, shop: boolean): void {
  const hw = targetHardware(state, airline, a, wanted);
  const q = fitQuote(state, airline, a, hw);
  if (q.costUsd > 0) {
    const paid = -book(state, airline.id, 'refit', money(-q.costUsd, 'USD'), a.id).amount;
    const today = state.time - (state.time % DAY);
    const left = a.onboardDepreciation && a.onboardDepreciation.until > today ? (a.onboardDepreciation.perDay * (a.onboardDepreciation.until - today)) / DAY : 0;
    const days = ONBOARD_YEARS * 365;
    a.onboardDepreciation = { perDay: (left + paid) / days, until: today + days * DAY };
  }
  if (shop && q.days > 0) a.refitUntil = Math.max(a.refitUntil ?? 0, state.time + q.days * DAY);
  a.onboard = hw;
  delete a.onboardAtCheck;
}

/** Fit (or remove) Wi-Fi and entertainment now, or at the next heavy check (no extra days out of service). */
export function setOnboard(state: GameState, airlineId: string, aircraftId: string, wanted: Pick<Hardware, 'wifi' | 'ife'>, when: 'now' | 'atCheck'): OnboardError | null {
  const airline = state.airlines[airlineId];
  const a = state.aircraft[aircraftId];
  if (!airline || !a || a.airlineId !== airlineId) return 'aircraftUnknown';
  if (!WIFI_LEVELS.includes(wanted.wifi) || !IFE_LEVELS.includes(wanted.ife)) return 'notForType';
  const problem = fitProblem(state, a, wanted);
  if (problem) return problem;
  const q = fitQuote(state, airline, a, targetHardware(state, airline, a, wanted));
  if (when === 'atCheck' && q.costUsd > 0 && a.status !== 'delivering') {
    a.onboardAtCheck = { wifi: wanted.wifi, ife: wanted.ife };
    return null;
  }
  if (airline.cash.amount < convert(money(q.costUsd, 'USD'), airline.currency, state.fx).amount) return 'insufficientCash';
  // Before delivery it is fitted at the factory or by the lessor: the same price, no days out of service.
  install(state, airline, a, wanted, a.status !== 'delivering');
  postMessage(state, { airlineId, kind: 'onboardFitted', level: 'info', params: { registration: a.registration, wifi: wanted.wifi, ife: wanted.ife, days: q.days } });
  return null;
}

/** A heavy check starts: hardware waiting for it goes in without extra days. */
export function onboardWithCheck(state: GameState, a: Aircraft): void {
  const airline = state.airlines[a.airlineId];
  if (!a.onboardAtCheck || !airline) return;
  install(state, airline, a, a.onboardAtCheck, false);
  postMessage(state, { airlineId: a.airlineId, kind: 'onboardFitted', level: 'info', params: { registration: a.registration, wifi: a.onboard!.wifi, ife: a.onboard!.ife, days: 0 } });
}

/** Meals for a class and band, or kits, for the whole airline. */
export function setService(state: GameState, airlineId: string, p: { cls: CabinClass; band?: Band; meal?: MealLevel; kit?: KitLevel }): 'airlineUnknown' | 'invalid' | null {
  const airline = state.airlines[airlineId];
  if (!airline) return 'airlineUnknown';
  const s = (airline.service ??= {});
  if (p.meal) {
    if (!p.band || !BANDS.includes(p.band) || !MEAL_LEVELS.includes(p.meal)) return 'invalid';
    ((s.meals ??= {})[p.cls] ??= {})[p.band] = p.meal;
  }
  if (p.kit) {
    if ((p.cls !== 'J' && p.cls !== 'F') || !KIT_LEVELS.includes(p.kit)) return 'invalid';
    (s.kits ??= {})[p.cls] = p.kit;
  }
  return null;
}

/** A ground extra for a class, for the whole airline (2026-12-22); null = back to what is typical. */
export function setGround(state: GameState, airlineId: string, p: { extra: GroundExtra; cls: CabinClass; mode: GroundMode | null }): 'airlineUnknown' | 'invalid' | null {
  const airline = state.airlines[airlineId];
  if (!airline) return 'airlineUnknown';
  if (!GROUND_EXTRAS.includes(p.extra) || (p.mode !== null && !groundModes(p.extra, p.cls).includes(p.mode))) return 'invalid';
  const s = (airline.service ??= {});
  const g = ((s.ground ??= {})[p.extra] ??= {});
  // For the whole airline: long flights follow too.
  if (s.long?.ground?.[p.extra]) delete s.long.ground[p.extra]![p.cls];
  if (p.mode === null) delete g[p.cls];
  else g[p.cls] = p.mode;
  return null;
}

/** A paid extra on board for a class, for the whole airline (2026-12-22); null = back to what is typical. */
export function setExtra(state: GameState, airlineId: string, p: { extra: SaleExtra; cls: CabinClass; mode: SaleMode | null }): 'airlineUnknown' | 'invalid' | null {
  const airline = state.airlines[airlineId];
  if (!airline) return 'airlineUnknown';
  const seatsPaid = setupOf(airline).levers.seats === 'paid';
  if (!SALE_EXTRAS.includes(p.extra) || (p.mode !== null && !saleModes(p.extra, p.cls, seatsPaid).includes(p.mode))) return 'invalid';
  const s = (airline.service ??= {});
  const g = ((s.extras ??= {})[p.extra] ??= {});
  if (s.long?.extras?.[p.extra]) delete s.long.extras[p.extra]![p.cls];
  if (p.mode === null) delete g[p.cls];
  else g[p.cls] = p.mode;
  return null;
}

/** Daily write-off of fitted hardware (book currency per day). */
export const onboardDepreciationPerDay = (a: Aircraft, t: SimTime): number => (a.onboardDepreciation && a.onboardDepreciation.until >= t ? a.onboardDepreciation.perDay : 0);

/** The fleet's hardware for the screens: per type, how many have what. */
export function fleetHardware(state: GameState, airline: Airline): { typeId: string; count: number; hw: Hardware; typical: boolean }[] {
  const y = year(state.time);
  const kind = productKind(airline);
  const out = new Map<string, { typeId: string; count: number; hw: Hardware; typical: boolean }>();
  for (const a of Object.values(state.aircraft)) {
    if (a.airlineId !== airline.id || !a.registration) continue;
    if (!aircraftTypeById.get(a.typeId)) continue;
    const hw = hardwareOf(a, kind, y);
    const key = `${a.typeId}|${hw.wifi}|${hw.tech ?? ''}|${hw.ife}`;
    const e = out.get(key) ?? { typeId: a.typeId, count: 0, hw, typical: !a.onboard };
    e.count++;
    out.set(key, e);
  }
  return [...out.values()];
}

export const flyingAircraft = (state: GameState, airline: Airline): Aircraft[] =>
  Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && a.status === 'active' && pairsOfAircraft(state, a.id).length > 0);
