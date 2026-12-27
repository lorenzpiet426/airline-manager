// Loads the real airline data files on demand (≈ 7 MB, ≈ 1.3 MB compressed) and builds the engine's view of them.
// Used by the engine worker (competition) and by the screens (route planner, airline pages).
import { buildRealAirlines, type RealAirlines } from '../engine/realAirlines';
import { dataFile } from './dataFile';
import airlinesUrl from './generated/airlines.json?url';
import networksUrl from './generated/networks.json?url';
import airlineDetailsUrl from './generated/airline-details.json?url';
import registersUrl from './generated/registers.json?url';
import routesEurostatUrl from './generated/routes-eurostat.json?url';
import airlineHistoryUrl from './generated/airline-history.json?url';
import routesBtsUrl from './generated/routes-bts.json?url';
import routesEurostatWinterUrl from './generated/routes-eurostat-winter.json?url';
import routesBusiestUrl from './generated/routes-busiest.json?url';


let promise: Promise<RealAirlines> | null = null;

export function loadRealAirlines(): Promise<RealAirlines> {
  promise ??= Promise.all([
    dataFile<never>(airlinesUrl),
    dataFile<never>(networksUrl),
    dataFile<never>(airlineDetailsUrl),
    dataFile<never>(registersUrl),
    dataFile<never>(routesEurostatUrl),
    dataFile<never>(airlineHistoryUrl),
    dataFile<never>(routesBtsUrl),
    dataFile<never>(routesEurostatWinterUrl),
    dataFile<never>(routesBusiestUrl),
  ]).then(([airlines, networks, details, registers, eurostat, history, bts, winter, busiest]) =>
    buildRealAirlines(airlines, networks, details, registers, eurostat, history, bts, winter, busiest),
  );
  return promise;
}
