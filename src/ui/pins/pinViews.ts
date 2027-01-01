// Pins on the screen (2027-01-01): what the page you are on can be pinned as, and how each pin is shown.
import type { TFunction } from 'i18next';
import { isIdle } from '../fleet/fleetFilters';
import { aircraftHours } from '../../engine/commands';
import { groupIds } from '../../engine/group';
import { livePins, parsePin } from '../../engine/pins';
import type { Airline, GameState } from '../../engine/state';
import type { EngineWorld } from '../../engine/world';
import { formatMoney, formatNumber } from '../../i18n/format';
import type { Language } from '../../settings/settings';
import { sendCommand } from '../../game/store';
import type { IconName } from '../components/Icon';
import { airlineName } from '../game/airlineName';
import { hrefFor, navItem, type Route } from '../navigation';
import { routeResult } from '../network/routeFilters';
import { PLACES } from '../search/entries';

/** Screens that are always in reach, or only make sense for a moment. */
const NOT_PINNED: readonly Route[] = ['ops', 'map', 'more', 'new', 'week', 'flight', 'flights', 'passenger', 'area', 'saves', 'sources', 'settings'];
/** What belongs to a screen's address; the rest (open a route, show a filter once) is left out. */
const KEEP = ['tab', 'dept', 'routes', 'planes', 'from', 'to', 'at', 'p', 'term', 'id'];

/** The pin for an address such as "#/finance?tab=loans", or null where pinning makes no sense. */
export function pinFor(hash: string): string | null {
  const [name = '', query = ''] = hash.replace(/^#\/?/, '').split('?');
  const params = new URLSearchParams(query);
  const id = params.get('id');
  if (name === 'route' || name === 'plane') return id ? `${name}:${id}` : null;
  if (name === 'airlines' && id) return `airline:${id}`;
  if (!name || (NOT_PINNED as readonly string[]).includes(name)) return null;
  const kept = new URLSearchParams(KEEP.filter((k) => params.has(k)).map((k) => [k, params.get(k)!]));
  return `screen:${name}${kept.size ? `?${kept}` : ''}`;
}

export interface PinView {
  pin: string;
  label: string;
  /** Last week's result of a route, an idle aircraft … */
  value?: string;
  tone?: 'normal' | 'warning' | 'caution';
  href: string;
  icon: IconName;
  colors?: { primary: string; secondary: string };
}

export function pinViews(t: TFunction, language: Language, game: GameState, world: EngineWorld | null, airline: Airline): PinView[] {
  const own = new Set(groupIds(game, airline.id));
  const code = (id: string) => world?.airportById.get(id)?.iata ?? id;
  return livePins(game).flatMap((pin): PinView[] => {
    const { kind, id } = parsePin(pin)!;
    if (kind === 'route') {
      const r = game.routes[id]!;
      if (!own.has(r.airlineId)) return [];
      const result = routeResult(game.finance[r.airlineId]?.history.at(-1)?.routes[id]);
      return [{
        pin, label: `${code(r.originId)}–${code(r.destinationId)}`, href: hrefFor('route', { id }), icon: 'network',
        ...(result === null ? {} : { value: formatMoney(language, { amount: Math.round(result), currency: game.airlines[r.airlineId]!.currency }), tone: result >= 0 ? 'normal' as const : 'warning' as const }),
      }];
    }
    if (kind === 'plane') {
      const a = game.aircraft[id]!;
      if (!own.has(a.airlineId)) return [];
      const idle = isIdle(game, a);
      return [{ pin, label: a.registration || t('network.waitingDelivery'), href: hrefFor('plane', { id }), icon: 'fleet', value: idle ? t('lists.fleet.idle') : `${formatNumber(language, aircraftHours(game, id))} h`, ...(idle ? { tone: 'caution' as const } : {}) }];
    }
    if (kind === 'airline') {
      const real = world?.realAirlines?.byId.get(id);
      return world && !real ? [] : [{ pin, label: real ? airlineName(t, language, real.name) : id, href: hrefFor('airlines', { id }), icon: 'airlines', ...(real ? { colors: real.colors } : {}) }];
    }
    const [name = 'ops', query = ''] = id.split('?');
    const params = Object.fromEntries(new URLSearchParams(query));
    const place = PLACES.find((p) => p.route === name && Object.keys(p.query ?? {}).length === Object.keys(params).length && Object.entries(p.query ?? {}).every(([k, v]) => params[k] === v));
    const item = navItem(name as Route);
    if (!item) return [];
    const names = (params.routes ?? params.planes)?.split(',').map((x) => (params.routes ? (game.routes[x] ? `${code(game.routes[x]!.originId)}–${code(game.routes[x]!.destinationId)}` : '') : (game.aircraft[x]?.registration ?? ''))).filter(Boolean);
    const label = names?.length ? names.join(' / ') : params.dept ? t(`mgmt.dept.${params.dept}`) : name === 'flows' && params.from ? `${code(params.from)}–${code(params.to ?? '')}` : t(place?.labelKey ?? item.labelKey);
    return [{ pin, label, href: `#/${id}`, icon: item.icon }];
  });
}

export const savePins = (airline: Airline, pins: string[]) => void sendCommand({ type: 'SetPins', airlineId: airline.id, payload: { pins } });
export const togglePin = (game: GameState, airline: Airline, pin: string) => {
  const now = livePins(game);
  savePins(airline, now.includes(pin) ? now.filter((p) => p !== pin) : [...now, pin]);
};
