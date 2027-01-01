// The engine's home: a background thread (Web Worker). It owns the game state, runs the clock
// and applies commands; the screen only receives copies of the state to display.
import { nextMeetingAt } from '../engine/weekOps';
import { markWatch, watchDay, type WatchDay } from '../engine/watch';
import { markPlay, playStops, type StopKind, type StopReason } from '../engine/playOn';
import { withStartups } from '../engine/startups';
import { ensureSlots } from '../engine/slots';
import { ensureHubFacilities } from '../engine/hub';
import { ensureCrew } from '../engine/crews';
import { ensureLabour } from '../engine/unions';
import { ensureMgmt } from '../engine/managers';
import { startupPlans } from '../engine/fleetPlanning';
import { catererEffects, crewEffect, lookEffect, loungeEffect, productEffects, programmeEffect, type LookEffect, type LoungeEffect } from '../engine/productEffects';
import type { PierPlan } from '../engine/gates';
import type { CampaignSpec } from '../data/marketing';
import { previewBulk, type BulkItem, type BulkPreview } from '../engine/bulk';
import { campaignQuote, type CampaignQuote } from '../engine/marketing';
import { holidayOutlook, type PlaceOutlook, type Terms } from '../engine/holidays';
import { matchQuote, type MatchRoute } from '../engine/rivalAds';
import type { FacilityPlan } from '../engine/facilities';
import { facilityEffect, ownedWorth, pierValueWeek, type FacilityEffect, type PierValue } from '../engine/hubMgmt';
import type { ProgrammeDraft } from '../engine/cabinProgramme';
import { caterersFor } from '../engine/catering';
import type { CabinLook } from '../data/cabinLook';
import type { LoungePlan } from '../engine/hub';
import type { Part } from '../engine/products';
import type { ModelId } from '../data/businessModels';
import { ensureEquity } from '../engine/shares';
import { ensureBoard } from '../engine/board';
import { jobOffers } from '../engine/jobs';
import { nextJobProblem, nextWorld } from '../engine/nextJob';
import * as Comlink from 'comlink';
import type { Airport, Country } from '../data/types';
import { advance, type WorldProvider } from '../engine/advance';
import { applyCommand, type Command, type CommandResult } from '../engine/commands';
import { worldCache } from '../engine/world';
import { loadFxHistory } from '../data/fxHistory';
import { loadAirportHistory } from '../data/airportHistory';
import { loadRealAirlines } from '../data/realAirlinesData';
import { createGame, migrate, type NewGameOptions } from '../engine/game';
import { ensureFlights } from '../engine/schedule';
import { decodeSave, encodeSave, summarize, type SaveSummary } from '../persistence/saveFile';
import type { GameState } from '../engine/state';
import { fromDate, MINUTES_PER_DAY, simTime, startOfDay, toDate, type SimTime, nextMonday } from '../engine/time';
import { awaySummary, markAway } from '../engine/away';
import { dataFile } from '../data/dataFile';
import airportsUrl from '../data/generated/airports.json?url';
import countriesUrl from '../data/generated/countries.json?url';
import weatherUrl from '../data/generated/weather.json?url';
import { setClimate, type Climate } from '../engine/weather';
import type { AwayReport, EngineSnapshot, Speed } from './protocol';

const TICK_MS = 100;
/** Real clock: how often the game time is set to the real time. */
const LIVE_TICK_MS = 1000;
/** Real clock: gaps from this many minutes on are a catch-up with a "While you were away" report. */
const AWAY_REPORT_MIN = 60;
/** Real clock: during a catch-up, the screen hears about the progress every this many game days. */
const CATCH_UP_STEP_DAYS = 7;

export interface Outcome {
  result: CommandResult;
  snapshot: EngineSnapshot;
}

let state: GameState | null = null;
let speed: Speed = 0;
let carry = 0; // fractions of a game minute not yet simulated
let lastTick = 0;
let timer: ReturnType<typeof setInterval> | null = null;
let listener: ((snapshot: EngineSnapshot) => void) | null = null;
let rev = 0;
let worldPromise: Promise<WorldProvider> | null = null;
/** Set once the world data has loaded; the clock only runs with a loaded world. Gives each game the world of its date. */
let world: WorldProvider | null = null;
let liveTimer: ReturnType<typeof setInterval> | null = null;
let catchingUp: { from: SimTime; to: SimTime; playing?: boolean } | null = null;
/** "Play on" was asked to stop (the screen's Stop button). */
let stopPlay = false;
let away: AwayReport | null = null;

function loadWorld(): Promise<WorldProvider> {
  worldPromise ??= Promise.all([
    dataFile<Airport[]>(airportsUrl),
    dataFile<Record<string, Country>>(countriesUrl),
    loadRealAirlines(),
    loadFxHistory(),
    loadAirportHistory(),
    dataFile<Climate>(weatherUrl),
  ]).then(([airports, countries, realAirlines, fxHistory, airportHistory, climate]) => {
    setClimate(climate);
    const at = worldCache({
      airports,
      countries,
      realAirlines,
      fxHistory,
      airportHistory,
    });
    // Plus the fictional startups founded in this game (Phase 6.4).
    return (world = (s: GameState) => withStartups(at(s.options.startYear, toDate(s.time)), s));
  });
  return worldPromise;
}

/** The new state for the screen, as the answer to a call. The whole game is copied on the way (16 MB for a big airline),
 * so it is sent once: either as an answer or, when nobody asked, with `emit` (2026-12-29: it went both ways). */
function snap(): EngineSnapshot {
  const snapshot: EngineSnapshot = { rev: ++rev, state, speed, ...(catchingUp ? { catchingUp } : {}), ...(away ? { away } : {}) };
  away = null;
  return snapshot;
}

/** Sends the new state to the screen without being asked (the clock, a catch-up). */
function emit(): void {
  if (listener) listener(snap());
}

function tick() {
  const now = performance.now();
  if (!state || !world || speed === 0) return;
  carry += ((now - lastTick) / 1000) * speed;
  lastTick = now;
  const minutes = Math.floor(carry);
  if (minutes < 1) return;
  carry -= minutes;
  advance(state, world, state.time + minutes);
  emit();
}

/** Real clock: the game time that matches the real time now. */
const realNow = (s: GameState): SimTime => fromDate(new Date()) + (s.options.clockOffset ?? 0);

/**
 * Real clock: brings the game up to the real time. Small steps just advance; a longer gap (the app was closed or in
 * the background) is simulated week by week with progress for the screen, then summed up in a report.
 */
let busy = false;
async function liveTick(): Promise<void> {
  if (busy || !state || !world || state.options.timeMode !== 'realclock') return;
  const target = realNow(state);
  if (target <= state.time) return;
  busy = true;
  try {
    const s = state;
    if (target - s.time < AWAY_REPORT_MIN) {
      advance(s, world, target);
      emit();
      return;
    }
    const player = Object.values(s.airlines).find((a) => a.controller === 'human');
    const mark = player ? markAway(s, player.id) : null;
    catchingUp = { from: s.time, to: target };
    emit();
    while (s.time < target && state === s) {
      advance(s, world, Math.min(target, s.time + CATCH_UP_STEP_DAYS * MINUTES_PER_DAY));
      emit();
      await new Promise((resolve) => setTimeout(resolve, 0)); // let commands and the screen in between
    }
    catchingUp = null;
    if (state === s && mark) away = awaySummary(s, mark);
    emit();
  } finally {
    busy = false;
  }
}

function startLive(): void {
  if (!liveTimer) liveTimer = setInterval(() => void liveTick(), LIVE_TICK_MS);
  void liveTick();
}

function stopLive(): void {
  if (liveTimer) clearInterval(liveTimer);
  liveTimer = null;
  catchingUp = null;
}

function setSpeed(next: Speed): EngineSnapshot {
  speed = state?.options.timeMode === 'realtime' ? next : 0;
  if (state?.options.timeMode === 'realclock') startLive();
  else stopLive();
  carry = 0;
  lastTick = performance.now();
  if (speed > 0 && !timer) timer = setInterval(tick, TICK_MS);
  if (speed === 0 && timer) {
    clearInterval(timer);
    timer = null;
  }
  return snap();
}

async function loadState(raw: unknown): Promise<EngineSnapshot | null> {
  const world = await loadWorld();
  const loaded = migrate(raw);
  if (!loaded) return null;
  ensureFlights(loaded, world(loaded));
  // Games from before Phase 7.2: the timetable keeps its slots (historic rights).
  ensureSlots(loaded, world(loaded));
  ensureHubFacilities(loaded, world(loaded));
  ensureCrew(loaded, world(loaded));
  ensureLabour(loaded, world(loaded));
  ensureMgmt(loaded, world(loaded));
  // Owners and their board (Phases 10.3/10.4).
  ensureEquity(loaded);
  ensureBoard(loaded);
  state = loaded;
  return setSpeed(0);
}

const api = {
  subscribe(callback: (snapshot: EngineSnapshot) => void) {
    listener = callback;
    emit();
    // The world data can load while the saved game is still being fetched.
    void loadWorld().catch(() => (worldPromise = null));
  },

  /** Creates a new world and founds the player's airline in it. */
  async newGame(options: NewGameOptions, founding: Extract<Command, { type: 'FoundAirline' | 'TakeOverAirline' }>): Promise<Outcome> {
    const world = await loadWorld();
    const next = createGame(options, world({ options: { startYear: options.startYear }, time: options.startTime ?? simTime(options.startYear, 1, 1) } as GameState));
    const result = applyCommand(next, world(next), founding);
    if (result.ok) state = next;
    return { result, snapshot: setSpeed(0) };
  },

  /**
   * The player's next job (2027-01-01): the same world the next morning, at a real airline that hired them or with an
   * airline they found. The old game stays as its save.
   */
  async nextJob(to: { realId: string } | { founding: Extract<Command, { type: 'FoundAirline' }>; options: Pick<NewGameOptions, 'timeMode' | 'scheduling'> }): Promise<Outcome> {
    const world = await loadWorld();
    if (!state) return { result: { ok: false, error: 'airlineUnknown' }, snapshot: snap() };
    const prev = state;
    if ('realId' in to) {
      const error = nextJobProblem(prev, world(prev), to.realId, prev.dismissed ? jobOffers(prev, world(prev)) : []);
      if (error) return { result: { ok: false, error }, snapshot: snap() };
    }
    const next = nextWorld(prev, world(prev));
    if ('realId' in to) next.options.scheduling = 'detailed';
    else Object.assign(next.options, to.options);
    const result = applyCommand(next, world(next), 'realId' in to ? { type: 'TakeOverAirline', payload: { realId: to.realId } } : to.founding);
    if (result.ok) state = next;
    return { result, snapshot: setSpeed(0) };
  },

  /** Loads a saved game (its state as plain data). Returns null if the save cannot be used. */
  load: loadState,

  /**
   * The founding team's first look at a hub (new-game screen): a throwaway game with an airline of `model` at `hubId`,
   * whose founders draw up their start-up plans as they would on day one. The game being played isn't touched.
   */
  async founderOutlook(options: NewGameOptions, hubId: string, model: ModelId, capitalEur: number): Promise<FounderOutlook> {
    const provider = await loadWorld();
    const g = createGame(options, provider({ options: { startYear: options.startYear }, time: options.startTime ?? simTime(options.startYear, 1, 1) } as GameState));
    const w = provider(g);
    const r = applyCommand(g, w, { type: 'FoundAirline', payload: { name: 'Outlook', iata: 'ZZ', icao: 'ZZZ', primary: '#000000', secondary: '#ffffff', hubId, capitalEur, controller: 'human', model } });
    if (!r.ok) return { model, plans: 0, error: r.error };
    const airline = g.airlines[(r as { id: string }).id]!;
    ensureMgmt(g, w);
    startupPlans(g, w, airline);
    const proposal = airline.mgmt?.proposals.find((p) => p.kind === 'startupPlan');
    const options2 = proposal ? (proposal.options ?? [proposal]) : [];
    const best = [...options2].sort((a, b) => (b.forecastUsd ?? 0) - (a.forecastUsd ?? 0))[0];
    if (!best) return { model, plans: 0 };
    const p = best.params as Record<string, unknown>;
    return {
      model,
      plans: options2.length,
      best: { forecastUsd: best.forecastUsd ?? 0, type: String(p.type ?? ''), count: Number(p.count ?? 0), how: String(p.how ?? ''), routes: String(p.routes ?? ''), strategy: String(p.strategy ?? '') },
    };
  },

  /** What each option for one part of a product would do to the weekly result (USD); the game isn't touched. */
  async productEffects(airlineId: string, productId: string, part: Part, values: readonly string[]): Promise<Record<string, number>> {
    const provider = await loadWorld();
    return state ? productEffects(state, provider(state), airlineId, productId, part, values) : {};
  },

  /** Change of the weekly result (USD) once a cabin programme is finished; the game isn't touched. */
  async programmeEffect(airlineId: string, draft: ProgrammeDraft): Promise<number | null> {
    const provider = await loadWorld();
    return state ? programmeEffect(state, provider(state), airlineId, draft) : null;
  },

  /** Weekly effect of each caterer the airline could sign, and of a new cabin look; the game isn't touched. */
  async catererEffects(airlineId: string, years: number): Promise<Record<string, number>> {
    const provider = await loadWorld();
    const airline = state?.airlines[airlineId];
    if (!state || !airline) return {};
    const world = provider(state);
    return catererEffects(state, world, airlineId, caterersFor(state, world, airline), years);
  },
  /** Service training or a uniform for all crews, and a lounge as planned (2026-12-26). */
  async crewEffect(airlineId: string, p: Parameters<typeof crewEffect>[3]): Promise<number> {
    const provider = await loadWorld();
    return state ? crewEffect(state, provider(state), airlineId, p) : 0;
  },
  /** Several changes at once, tried on a copy first (2027-01-01). */
  async bulkPreview(airlineId: string, items: BulkItem[]): Promise<BulkPreview | null> {
    const provider = await loadWorld();
    return state?.airlines[airlineId] ? previewBulk(state, provider(state), airlineId, items) : null;
  },
  /** What a marketing campaign costs and may bring (2026-12-30). */
  async campaignQuote(airlineId: string, spec: CampaignSpec): Promise<CampaignQuote | null> {
    const provider = await loadWorld();
    const airline = state?.airlines[airlineId];
    return state && airline ? campaignQuote(state, provider(state), airline, spec, true) : null;
  },
  /** Every place an own holiday company could sell, over a year (2026-12-31). */
  async holidayOutlook(airlineId: string, terms: Partial<Terms> = {}): Promise<PlaceOutlook[]> {
    const provider = await loadWorld();
    const airline = state?.airlines[airlineId];
    return state && airline ? holidayOutlook(state, provider(state), airline, terms, true) : [];
  },
  /** A rival's sale: each route left alone and matched (2026-12-30). */
  async matchQuote(airlineId: string, id: string): Promise<MatchRoute[] | null> {
    const provider = await loadWorld();
    const ad = state?.rivalAds?.find((x) => x.id === id);
    return state && ad ? matchQuote(state, provider(state), airlineId, ad) : null;
  },
  async loungeEffect(airlineId: string, airportId: string, plan: LoungePlan): Promise<LoungeEffect | null> {
    const provider = await loadWorld();
    return state ? loungeEffect(state, provider(state), airlineId, airportId, plan) : null;
  },
  async lookEffect(airlineId: string, look: CabinLook): Promise<LookEffect | null> {
    const provider = await loadWorld();
    return state ? lookEffect(state, provider(state), airlineId, look) : null;
  },

  async facilityEffect(airlineId: string, airportId: string, plan: FacilityPlan): Promise<FacilityEffect | null> {
    const provider = await loadWorld();
    const airline = state?.airlines[airlineId];
    return state && airline ? facilityEffect(state, provider(state), airline, airportId, plan) : null;
  },

  async ownedWorth(airlineId: string, id: string): Promise<number | null> {
    const provider = await loadWorld();
    const airline = state?.airlines[airlineId];
    return state && airline ? ownedWorth(state, provider(state), airline, id) : null;
  },

  async pierEffect(airlineId: string, airportId: string, plan: PierPlan): Promise<PierValue | null> {
    const provider = await loadWorld();
    const airline = state?.airlines[airlineId];
    return state && airline ? pierValueWeek(state, provider(state), airline, airportId, plan) : null;
  },

  async command(command: Command): Promise<Outcome> {
    if (!state) return { result: { ok: false, error: 'airlineUnknown' }, snapshot: snap() };
    const result = applyCommand(state, (await loadWorld())(state), command);
    // Switching to the real clock starts it (and catches up to today).
    if (result.ok && command.type === 'SetTimeMode') return { result, snapshot: setSpeed(0) };
    return { result, snapshot: snap() };
  },

  /** Real clock: catch up now (the app came back to the foreground). */
  async wake(): Promise<void> {
    await liveTick();
  },

  setSpeed,

  /** Turn-based mode: play to the end of the week (Monday, when the accounts close and the team meets; until 2026-12-28 always seven days, so after "Play on" weeks ended on a Sunday and the review was a week old). With `watchId` (an airline), day by day, telling the screen about each one (2026-12-28). */
  async endWeek(watchId?: string, onDay?: (day: WatchDay) => void): Promise<EngineSnapshot> {
    const s = state;
    if (busy || s?.options.timeMode !== 'weekly') return snap();
    busy = true;
    try {
      const w = await loadWorld();
      const target = nextMonday(s.time);
      if (!watchId) advance(s, w, target);
      while (watchId && s.time < target && state === s && !s.dismissed) {
        const mark = markWatch(s, watchId);
        advance(s, w, Math.min(target, startOfDay(s.time) + MINUTES_PER_DAY));
        onDay?.(watchDay(s, mark));
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
      return snap();
    } finally {
      busy = false;
    }
  },

  /**
   * Turn-based mode: play on day by day until something the player chose happens, or the weeks run out (2026-12-19).
   * Then a report of the time played, like the real clock's "While you were away".
   */
  async playOn(weeks: number, kinds: StopKind[]): Promise<EngineSnapshot> {
    const s = state;
    if (!s || s.options.timeMode !== 'weekly' || busy) return snap();
    const w = await loadWorld();
    const player = Object.values(s.airlines).find((a) => a.controller === 'human' && !a.parentId);
    if (!player) return snap();
    busy = true;
    stopPlay = false;
    try {
      const mark = markPlay(s, player.id);
      const away0 = markAway(s, player.id);
      const target = s.time + Math.max(1, Math.min(52, weeks)) * 7 * MINUTES_PER_DAY;
      catchingUp = { from: s.time, to: target, playing: true };
      emit();
      let stops: StopReason[] = [];
      let days = 0;
      while (s.time < target && state === s && !s.dismissed && !stopPlay) {
        advance(s, w, Math.min(target, startOfDay(s.time) + MINUTES_PER_DAY));
        stops = playStops(s, mark, kinds);
        if (stops.length) break;
        if (++days % 7 === 0) emit();
        await new Promise((resolve) => setTimeout(resolve, 0)); // let the Stop button and the screen in
      }
      catchingUp = null;
      if (state === s && away0) {
        const summary = awaySummary(s, away0);
        if (summary) away = { ...summary, played: { stops, stopped: stopPlay } };
      }
      return snap();
    } finally {
      busy = false;
      catchingUp = null;
    }
  },

  /** Stops "play on" at the end of the day being played. */
  stopPlaying(): void {
    stopPlay = true;
  },

  /** Turn-based mode: play on to the next monthly management meeting (2026-12-19). */
  async toMeeting(): Promise<EngineSnapshot> {
    if (!busy && state?.options.timeMode === 'weekly') advance(state, await loadWorld(), nextMeetingAt(state.time));
    return snap();
  },

  /** Packs the running game into a compressed save file (here, so the screen never stalls). */
  serialize(name: string): { bytes: Uint8Array; summary: SaveSummary } | null {
    if (!state) return null;
    const bytes = encodeSave(state, name, Date.now());
    return Comlink.transfer({ bytes, summary: summarize(state) }, [bytes.buffer as ArrayBuffer]);
  },

  /** Loads a save file (from the database or an imported file). Returns null if it is not a usable save. */
  async loadBytes(bytes: Uint8Array): Promise<EngineSnapshot | null> {
    let raw: unknown;
    try {
      raw = decodeSave(bytes).state;
    } catch {
      return null;
    }
    return loadState(raw);
  },

  quit(): EngineSnapshot {
    state = null;
    return setSpeed(0);
  },
};

/** What the founders would do at a hub with one business model (new-game screen). */
export interface FounderOutlook {
  model: ModelId;
  /** Start-up plans that would pay (0: nothing pays here). */
  plans: number;
  best?: { forecastUsd: number; type: string; count: number; how: string; routes: string; strategy: string };
  error?: string;
}

export type EngineApi = typeof api;

Comlink.expose(api);
