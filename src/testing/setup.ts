// Every test sees the airports' real climate, as the game does (detailed weather, 2026-12-12).
import weatherJson from '../data/generated/weather.json';
import { setClimate, type Climate } from '../engine/weather';

setClimate(weatherJson as unknown as Climate);
