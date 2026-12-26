// Product decisions stand for a while (2026-12-27 play-test): heads changed drinks, meals and crew numbers up and down
// every few months, because each review only looked at that week. Real airlines set a product standard for a year or
// more. Whoever decides (the player, a head), the head of product leaves the same thing alone for a year.
import type { Command } from './commands';
import type { Airline } from './state';
import type { SimTime } from './time';
import { getAircraftType } from '../data/aircraft';

const WEEK = 7 * 1440;
/** Weeks a decision stands: service for a year, equipment for two. */
export const SETTLED_WEEKS = { service: 52, equipment: 104 };
/** Smallest fleet of a type for which the head of product starts a programme: engineering and approval are paid once. */
export const PROGRAMME_FLEET = { seats: 5, wifi: 3 };

const scopeOf = (band: string | undefined) => (band === 'long' ? 'long' : 'near');
export const partKey = (productId: string, part: { part: string; band?: string; extra?: string }): string =>
  (part.part === 'ground' || part.part === 'extra') && productId.includes('|') ? `${part.part}|${part.extra}|${productId.split('|')[0]}` : `${productId}|${part.part}|${part.band ?? part.extra ?? ''}`;
export const mealKey = (cls: string, band: string): string => partKey(`${cls}|${scopeOf(band)}`, { part: 'meal', band });

/** What a command decides about the product, or null. */
function keyOf(c: Command, typeOf: (aircraftId: string) => string | undefined): string | null {
  switch (c.type) {
    case 'SetProductPart':
      return partKey(c.payload.productId, c.payload.part);
    case 'SetService':
      return c.payload.band ? mealKey(c.payload.cls, c.payload.band) : null;
    case 'SetGround':
      return `ground|${c.payload.extra}|${c.payload.cls}`;
    case 'SetExtra':
      return `extra|${c.payload.extra}|${c.payload.cls}`;
    case 'SetRouteService':
      return `route|${c.payload.routeId}`;
    case 'SetOnboard': {
      const t = typeOf(c.payload.aircraftId);
      return t ? `hardware|${t}` : null;
    }
    case 'StartCabinProgramme':
      return c.payload.kind === 'wifi' ? `hardware|${getAircraftType(c.payload.typeId).id}` : null;
    case 'SetCrewTraining':
      return 'training';
    default:
      return null;
  }
}

/** Remembers a product decision that has just been carried out. */
export function rememberProduct(airline: Airline | undefined, c: Command, time: SimTime, typeOf: (aircraftId: string) => string | undefined): void {
  const key = airline && keyOf(c, typeOf);
  if (key) (airline.productSettled ??= {})[key] = time;
}

export const settled = (airline: Airline, key: string, time: SimTime, weeks = SETTLED_WEEKS.service): boolean => time - (airline.productSettled?.[key] ?? -Infinity) < weeks * WEEK;
