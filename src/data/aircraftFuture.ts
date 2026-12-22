// Future aircraft (2026-12-22): types announced or expected after 2026. Figures are the makers' published targets where
// they exist (seats, range, fuel saving against today's type) and otherwise estimates from the type they replace; list
// prices and lease rates follow today's types of the same size. When each one really comes is drawn per game
// (src/data/programmes.ts, src/engine/programmes.ts). Working names are marked in the programme list.
import type { AircraftType } from './aircraft';

export const FUTURE_TYPES: AircraftType[] = [
  {
    id: 'BCS5', icao: 'BCS5', manufacturer: 'Airbus', name: 'A220-500', category: 'narrowbody',
    engines: 'PW1500G (improved)', eis: 2032, built: [2031, null], retired: null,
    seats: { typical: 160, max: 180 }, rangeKm: 5900, cruiseKmh: 829, mtowKg: 76000, takeoffM: 2000,
    etopsMin: 180, listPriceUsdM: 100, lease: { ageYears: 1, usdK: 340 }, fleetWeight: 200,
    fuelKgPerHour: 1960, maintUsdPerBlockHour: 690,
  },
  {
    id: 'E275', icao: 'E275', manufacturer: 'Embraer', name: 'E175-E2', category: 'regional',
    engines: 'PW1700G', eis: 2030, built: [2029, null], retired: null,
    seats: { typical: 80, max: 90 }, rangeKm: 3700, cruiseKmh: 829, mtowKg: 44800, takeoffM: 1800,
    etopsMin: 0, listPriceUsdM: 58, lease: { ageYears: 1, usdK: 225 }, fleetWeight: 100,
    fuelKgPerHour: 1450, maintUsdPerBlockHour: 560,
  },
  {
    // Battery-hybrid: flies about 200 km on batteries alone, about 400 km with reserves on the turbine.
    id: 'ES30', icao: 'ES30', manufacturer: 'Heart Aerospace', name: 'ES-30', category: 'turboprop',
    engines: 'Electric + turbo-generator', eis: 2030, built: [2029, null], retired: null,
    seats: { typical: 30, max: 30 }, rangeKm: 400, cruiseKmh: 380, mtowKg: 21000, takeoffM: 1100,
    etopsMin: 0, listPriceUsdM: 26, lease: { ageYears: 1, usdK: 160 }, fleetWeight: 40,
    fuelKgPerHour: 130, maintUsdPerBlockHour: 210,
  },
  {
    id: 'AT7E', icao: 'AT7E', manufacturer: 'ATR', name: 'ATR EVO', category: 'turboprop',
    engines: 'Next-generation turboprop', eis: 2032, built: [2031, null], retired: null,
    seats: { typical: 72, max: 78 }, rangeKm: 1500, cruiseKmh: 510, mtowKg: 23500, takeoffM: 1300,
    etopsMin: 0, listPriceUsdM: 30, lease: { ageYears: 1, usdK: 200 }, fleetWeight: 300,
    fuelKgPerHour: 530, maintUsdPerBlockHour: 310,
  },
  {
    id: 'E3TP', icao: 'E3TP', manufacturer: 'Embraer', name: 'Embraer turboprop', category: 'turboprop',
    engines: 'Next-generation turboprop', eis: 2033, built: [2032, null], retired: null,
    seats: { typical: 76, max: 90 }, rangeKm: 1600, cruiseKmh: 556, mtowKg: 26000, takeoffM: 1300,
    etopsMin: 0, listPriceUsdM: 32, lease: { ageYears: 1, usdK: 210 }, fleetWeight: 150,
    fuelKgPerHour: 560, maintUsdPerBlockHour: 320,
  },
  {
    id: 'C929', icao: 'C929', manufacturer: 'COMAC', name: 'C929', category: 'widebody',
    engines: 'CJ-2000 / Trent', eis: 2033, built: [2032, null], retired: null,
    seats: { typical: 280, max: 405 }, rangeKm: 12000, cruiseKmh: 903, mtowKg: 245000, takeoffM: 2800,
    etopsMin: 330, listPriceUsdM: 250, lease: { ageYears: 1, usdK: 950 }, fleetWeight: 150,
    fuelKgPerHour: 5500, maintUsdPerBlockHour: 1750,
  },
  {
    id: 'ANSA-200', icao: 'NGSA', manufacturer: 'Airbus', name: 'Next single-aisle 200', category: 'narrowbody',
    engines: 'CFM RISE open fan / UltraFan', eis: 2037, built: [2036, null], retired: null,
    seats: { typical: 200, max: 230 }, rangeKm: 6500, cruiseKmh: 815, mtowKg: 88000, takeoffM: 2100,
    etopsMin: 180, listPriceUsdM: 140, lease: { ageYears: 1, usdK: 520 }, fleetWeight: 1500,
    fuelKgPerHour: 2000, maintUsdPerBlockHour: 680,
  },
  {
    id: 'ANSA-240', icao: 'NGSB', manufacturer: 'Airbus', name: 'Next single-aisle 240', category: 'narrowbody',
    engines: 'CFM RISE open fan / UltraFan', eis: 2037, built: [2036, null], retired: null,
    seats: { typical: 240, max: 265 }, rangeKm: 7000, cruiseKmh: 815, mtowKg: 100000, takeoffM: 2250,
    etopsMin: 180, listPriceUsdM: 155, lease: { ageYears: 1, usdK: 570 }, fleetWeight: 1200,
    fuelKgPerHour: 2300, maintUsdPerBlockHour: 740,
  },
  {
    id: 'BNSA-180', icao: 'BNSA', manufacturer: 'Boeing', name: 'New single-aisle 180', category: 'narrowbody',
    engines: 'Open fan / advanced turbofan', eis: 2038, built: [2037, null], retired: null,
    seats: { typical: 180, max: 210 }, rangeKm: 6500, cruiseKmh: 820, mtowKg: 84000, takeoffM: 2150,
    etopsMin: 180, listPriceUsdM: 135, lease: { ageYears: 1, usdK: 480 }, fleetWeight: 1300,
    fuelKgPerHour: 1800, maintUsdPerBlockHour: 660,
  },
  {
    id: 'BNSA-220', icao: 'BNSB', manufacturer: 'Boeing', name: 'New single-aisle 220', category: 'narrowbody',
    engines: 'Open fan / advanced turbofan', eis: 2038, built: [2037, null], retired: null,
    seats: { typical: 220, max: 250 }, rangeKm: 7000, cruiseKmh: 820, mtowKg: 96000, takeoffM: 2300,
    etopsMin: 180, listPriceUsdM: 150, lease: { ageYears: 1, usdK: 540 }, fleetWeight: 1000,
    fuelKgPerHour: 2150, maintUsdPerBlockHour: 720,
  },
  {
    id: 'BNWB', icao: 'BNWB', manufacturer: 'Boeing', name: 'Next wide-body', category: 'widebody',
    engines: 'Next-generation turbofan', eis: 2044, built: [2043, null], retired: null,
    seats: { typical: 300, max: 420 }, rangeKm: 14000, cruiseKmh: 903, mtowKg: 250000, takeoffM: 2700,
    etopsMin: 330, listPriceUsdM: 310, lease: { ageYears: 1, usdK: 1200 }, fleetWeight: 400,
    fuelKgPerHour: 4700, maintUsdPerBlockHour: 1600,
  },
  {
    id: 'ANWB', icao: 'ANWB', manufacturer: 'Airbus', name: 'Next wide-body', category: 'widebody',
    engines: 'Next-generation turbofan', eis: 2045, built: [2044, null], retired: null,
    seats: { typical: 330, max: 440 }, rangeKm: 14500, cruiseKmh: 903, mtowKg: 270000, takeoffM: 2600,
    etopsMin: 370, listPriceUsdM: 330, lease: { ageYears: 1, usdK: 1250 }, fleetWeight: 400,
    fuelKgPerHour: 5000, maintUsdPerBlockHour: 1650,
  },
];
