// Navigation with "hash" URLs like #/fleet. GitHub Pages only serves files, so this
// style of URL keeps working when you reload or open a link directly.
import { useSyncExternalStore } from 'react';
import type { IconName } from './components/Icon';

export type Route = 'ops' | 'map' | 'network' | 'fleet' | 'finance' | 'airlines' | 'saves' | 'sources' | 'settings' | 'more' | 'new' | 'livery' | 'flows' | 'aircraft' | 'history' | 'management' | 'flight' | 'passenger' | 'flights' | 'marketing' | 'holidays' | 'loyalty' | 'shares' | 'board' | 'career' | 'investments' | 'alliances' | 'business' | 'group' | 'charter' | 'cargo' | 'rankings' | 'achievements' | 'area' | 'help' | 'timetable' | 'fares' | 'hub' | 'rules' | 'acquire' | 'maintenance' | 'crews' | 'week' | 'product' | 'route' | 'plane' | 'report' | 'markets' | 'plan' | 'compare';

export interface NavItem {
  route: Route;
  icon: IconName;
  labelKey: string;
}

const NAV: Record<Route, NavItem> = {
  ops: { route: 'ops', icon: 'ops', labelKey: 'nav.ops' },
  map: { route: 'map', icon: 'map', labelKey: 'nav.map' },
  network: { route: 'network', icon: 'network', labelKey: 'nav.routes' },
  // The Network area's other screens (2026-12-12: were tabs of one screen).
  timetable: { route: 'timetable', icon: 'history', labelKey: 'nav.timetable' },
  // Travellers and seats to every destination from your stations (2026-12-27).
  markets: { route: 'markets', icon: 'stakes', labelKey: 'nav.markets' },
  flows: { route: 'flows', icon: 'people', labelKey: 'nav.flows' },
  fares: { route: 'fares', icon: 'finance', labelKey: 'nav.fares' },
  hub: { route: 'hub', icon: 'ops', labelKey: 'nav.hub' },
  rules: { route: 'rules', icon: 'sources', labelKey: 'nav.rules' },
  fleet: { route: 'fleet', icon: 'fleet', labelKey: 'nav.myFleet' },
  // The Fleet & people area's other screens (2026-12-12: were tabs of the Fleet screen).
  acquire: { route: 'acquire', icon: 'fleet', labelKey: 'nav.acquire' },
  maintenance: { route: 'maintenance', icon: 'settings', labelKey: 'nav.maintenance' },
  crews: { route: 'crews', icon: 'people', labelKey: 'nav.crews' },
  finance: { route: 'finance', icon: 'finance', labelKey: 'nav.finance' },
  // Cabins, onboard service, ground and onboard extras, lounges and routes' own product (2026-12-22).
  product: { route: 'product', icon: 'seat', labelKey: 'nav.product' },
  airlines: { route: 'airlines', icon: 'airlines', labelKey: 'nav.airlines' },
  management: { route: 'management', icon: 'people', labelKey: 'nav.management' },
  marketing: { route: 'marketing', icon: 'megaphone', labelKey: 'nav.marketing' },
  holidays: { route: 'holidays', icon: 'holiday', labelKey: 'nav.holidays' },
  loyalty: { route: 'loyalty', icon: 'star', labelKey: 'nav.loyalty' },
  shares: { route: 'shares', icon: 'shares', labelKey: 'nav.shares' },
  // The career ladder (2027-01-01).
  career: { route: 'career', icon: 'group', labelKey: 'nav.career' },
  board: { route: 'board', icon: 'board', labelKey: 'nav.board' },
  investments: { route: 'investments', icon: 'stakes', labelKey: 'nav.investments' },
  alliances: { route: 'alliances', icon: 'alliance', labelKey: 'nav.alliances' },
  business: { route: 'business', icon: 'briefcase', labelKey: 'nav.business' },
  group: { route: 'group', icon: 'group', labelKey: 'nav.group' },
  charter: { route: 'charter', icon: 'charter', labelKey: 'nav.charter' },
  cargo: { route: 'cargo', icon: 'cargo', labelKey: 'nav.cargo' },
  rankings: { route: 'rankings', icon: 'trophy', labelKey: 'nav.rankings' },
  achievements: { route: 'achievements', icon: 'medal', labelKey: 'nav.achievements' },
  aircraft: { route: 'aircraft', icon: 'types', labelKey: 'nav.aircraft' },
  history: { route: 'history', icon: 'history', labelKey: 'nav.history' },
  saves: { route: 'saves', icon: 'saves', labelKey: 'nav.saves' },
  sources: { route: 'sources', icon: 'sources', labelKey: 'nav.sources' },
  settings: { route: 'settings', icon: 'settings', labelKey: 'nav.settings' },
  help: { route: 'help', icon: 'help', labelKey: 'nav.help' },
  more: { route: 'more', icon: 'more', labelKey: 'nav.more' },
  // An area's overview page (#/area?id=network): what to check there and links to its screens.
  area: { route: 'area', icon: 'ops', labelKey: 'nav.overview' },
  // The new-game wizard: reached from the Ops screen, not listed in the navigation.
  new: { route: 'new', icon: 'ops', labelKey: 'nav.new' },
  // The livery designer: reached from the Fleet and Ops screens.
  livery: { route: 'livery', icon: 'fleet', labelKey: 'nav.livery' },
  // One flight and lists of flights (Phase 9.2): reached from the board, map, timetable, routes and aircraft.
  flight: { route: 'flight', icon: 'ops', labelKey: 'nav.flight' },
  // One passenger of a flight (2027-01-01).
  passenger: { route: 'passenger', icon: 'ops', labelKey: 'nav.passenger' },
  flights: { route: 'flights', icon: 'ops', labelKey: 'nav.flights' },
  // The page of one route and of one aircraft (2026-12-23): reached from the lists and wherever they are named.
  route: { route: 'route', icon: 'network', labelKey: 'nav.route' },
  plane: { route: 'plane', icon: 'fleet', labelKey: 'nav.plane' },
  // Routes or aircraft side by side (2027-01-01): reached from the lists and their pages.
  compare: { route: 'compare', icon: 'stakes', labelKey: 'nav.compare' },
  // The week in review (2026-12-13): opens after each game week, reached from Ops.
  // Quarterly and annual reports (2026-12-23).
  report: { route: 'report', icon: 'history', labelKey: 'nav.report' },
  // The business plan (2026-12-27).
  plan: { route: 'plan', icon: 'trophy', labelKey: 'nav.plan' },
  week: { route: 'week', icon: 'history', labelKey: 'nav.week' },
};

/**
 * The game is grouped into areas that follow how an airline is run (2026-12-12): the sidebar and the phone's
 * tabs show areas, not single screens. Each area (except Ops) opens on an overview of what to check there; its
 * screens are listed in a strip at the top of every screen of the area.
 */
export type AreaId = 'ops' | 'network' | 'fleet' | 'commercial' | 'company' | 'world';

export interface Area {
  id: AreaId;
  icon: IconName;
  labelKey: string;
  /** Screens of the area (the overview page comes first, except for Ops whose screen is its overview). */
  screens: Route[];
}

export const AREAS: Area[] = [
  { id: 'ops', icon: 'ops', labelKey: 'nav.ops', screens: ['ops', 'flight', 'flights'] },
  { id: 'network', icon: 'network', labelKey: 'nav.network', screens: ['network', 'markets', 'flows', 'timetable', 'fares', 'hub', 'rules'] },
  { id: 'fleet', icon: 'fleet', labelKey: 'areas.fleet.name', screens: ['fleet', 'acquire', 'maintenance', 'crews', 'management', 'livery'] },
  { id: 'commercial', icon: 'charter', labelKey: 'areas.commercial.name', screens: ['business', 'product', 'marketing', 'loyalty', 'alliances', 'holidays', 'charter', 'cargo'] },
  { id: 'company', icon: 'finance', labelKey: 'areas.company.name', screens: ['plan', 'finance', 'report', 'shares', 'board', 'career', 'group', 'investments'] },
  { id: 'world', icon: 'airlines', labelKey: 'areas.world.name', screens: ['airlines', 'aircraft', 'rankings', 'achievements', 'history'] },
];

/** Pages of one item belong to their list's place in the menu. */
const LIST_OF: Partial<Record<Route, Route>> = { route: 'network', plane: 'fleet', passenger: 'flight' };
export const listOf = (route: Route): Route => (route === 'compare' ? (readParam('planes') === null ? 'network' : 'fleet') : (LIST_OF[route] ?? route));

export const areaById = (id: string | null): Area | undefined => AREAS.find((a) => a.id === id);

/** The area a screen belongs to (none for the map, saves, settings, data sources and the new-game wizard). */
export function areaOf(route: Route, areaParam?: string | null): Area | undefined {
  if (route === 'area') return areaById(areaParam ?? null);
  return AREAS.find((a) => a.screens.includes(listOf(route)));
}

/** Where an area's entry in the menu leads: its overview, or the Ops screen. */
export const areaHref = (area: Area): string => (area.id === 'ops' ? hrefFor('ops') : hrefFor('area', { id: area.id }));

export const navItem = (route: Route): NavItem => NAV[route];

/** The bottom of the sidebar on computers and tablets (the areas and the map are above). */
export const DESKTOP_NAV_BOTTOM: NavItem[] = [NAV.help, NAV.saves, NAV.sources, NAV.settings];
/** Phone: the "More" screen lists the other areas, then these. */
export const MOBILE_MORE_BOTTOM: NavItem[] = [NAV.help, NAV.saves, NAV.sources, NAV.settings];

const ROUTES = Object.keys(NAV) as Route[];

function readRoute(): Route {
  const name = window.location.hash.replace(/^#\/?/, '').split('?')[0]!;
  return ROUTES.includes(name as Route) ? (name as Route) : 'ops';
}

/** A parameter of the current address, e.g. "id" in #/airlines?id=AUA. */
function readParam(name: string): string | null {
  const query = window.location.hash.split('?')[1];
  return query ? new URLSearchParams(query).get(name) : null;
}

export function useRouteParam(name: string): string | null {
  return useSyncExternalStore(subscribe, () => readParam(name));
}

function subscribe(listener: () => void): () => void {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
}

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, readRoute);
}

export function hrefFor(route: Route, params?: Record<string, string>): string {
  return params ? `#/${route}?${new URLSearchParams(params)}` : `#/${route}`;
}
