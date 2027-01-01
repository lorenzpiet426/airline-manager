// How many gates and stands an airport really has (counted in its OpenStreetMap layout), from the year the layout fits.
import { toDate, type SimTime } from '../engine/time';
import COUNTS from './generated/layout-counts.json';
import { LAYOUTS } from './layoutAirports';

export const hasLayout = (airportId: string, time: SimTime): boolean => !!LAYOUTS[airportId] && toDate(time).getUTCFullYear() >= LAYOUTS[airportId]!.since;
export const layoutCounts = (airportId: string, time: SimTime): { contact: number; remote: number } | undefined => (hasLayout(airportId, time) ? (COUNTS as Record<string, { contact: number; remote: number }>)[airportId] : undefined);
