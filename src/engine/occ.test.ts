// Ops control (2026-12-08): lines flown by any aircraft of their subfleet, spares, wet leases, swaps on the day; daily
// tail assignment (2026-12-10).
import { describe, expect, it } from "vitest";
import airportsJson from "../data/generated/airports.json";
import countriesJson from "../data/generated/countries.json";
import airlinesJson from "../data/generated/airlines.json";
import networksJson from "../data/generated/networks.json";
import detailsJson from "../data/generated/airline-details.json";
import registersJson from "../data/generated/registers.json";
import eurostatJson from "../data/generated/routes-eurostat.json";
import { getAircraftType } from "../data/aircraft";
import type { Airport, Country } from "../data/types";
import { advance } from "./advance";
import { economyCabin } from "./cabins";
import { applyCommand } from "./commands";
import { opsDailyStep } from "./delays";
import { createGame } from "./game";
import { ensureMaint, failureStarts } from "./maintenance";
import { addCandidate, hireManager } from "./managers";
import { lineDay, linesOf, tailOn } from "./occ";
import { buildRealAirlines } from "./realAirlines";
import { planFor } from "./operations";
import type { GameState } from "./state";
import { addMonths, simTime, startOfDay } from "./time";
import { DAYS_ALL } from "./timetable";
import { buildEngineWorld } from "./world";
import { slow } from "../testing/slow";

const real = buildRealAirlines(
  airlinesJson as never,
  networksJson as never,
  detailsJson as never,
  registersJson as never,
  eurostatJson,
);
const world = buildEngineWorld(
  airportsJson as Airport[],
  countriesJson as unknown as Record<string, Country>,
  real,
);
const DAY = 1440;
const A320 = getAircraftType("A20N");

function startup(ids = ["T1", "T2"]) {
  const state = createGame({
    seed: 7,
    startYear: 2026,
    startTime: simTime(2027, 2, 1),
    timeMode: "weekly",
    realism: "realistic",
    scheduling: "detailed",
  });
  const founded = applyCommand(state, world, {
    type: "FoundAirline",
    payload: {
      name: "Danube Ops",
      iata: "D9",
      icao: "DOP",
      primary: "#c8102e",
      secondary: "#ffffff",
      hubId: "LOWW",
      capitalEur: 200_000_000,
      controller: "human",
    },
  });
  const airlineId = (founded as { id: string }).id;
  delete state.airlines[airlineId]!.crew;
  for (const id of ids) {
    state.aircraft[id] = {
      id,
      typeId: "A20N",
      airlineId,
      registration: `OE-L${id}`,
      builtYear: 2019,
      seats: 180,
      cabin: economyCabin(A320, 180),
      status: "active",
      deliveryAt: state.time,
      locationId: "LOWW",
      lease: {
        lessor: "AerCap",
        monthlyRent: { amount: 380_000, currency: "USD" },
        deposit: { amount: 760_000, currency: "USD" },
        startAt: state.time,
        endAt: state.time + 1e7,
      },
    };
    ensureMaint(state, state.aircraft[id]!);
  }
  return { state, airlineId };
}
const open = (
  state: GameState,
  airlineId: string,
  dest: string,
  flights: { aircraftId: string; dep: number }[],
) =>
  applyCommand(state, world, {
    type: "OpenRoute",
    airlineId,
    payload: {
      destinationId: dest,
      aircraftId: "",
      frequency: 0,
      fareFactor: 1,
      flights: flights.map((f) => ({ ...f, days: DAYS_ALL, groundMin: 45 })),
    },
  });
const inCheck = (state: GameState, id: string, days: number) => {
  state.aircraft[id]!.maint!.inCheck = {
    kind: "C",
    until: startOfDay(state.time) + days * DAY,
    where: "mro",
  };
};

describe("ops control (rotations by subfleet)", () => {
  it("a spare flies the rotation of an aircraft in a check: no flight lost, the spare collects the hours", () => {
    const { state, airlineId } = startup();
    const r = open(state, airlineId, "EPKK", [
      { aircraftId: "T1", dep: 7 * 60 },
    ]);
    expect(r.ok).toBe(true);
    // A spare can't get flights of its own, and an aircraft with flights can't become a spare.
    expect(
      applyCommand(state, world, {
        type: "SetSpare",
        airlineId,
        payload: { aircraftId: "T1", spare: true },
      }),
    ).toMatchObject({ ok: false, error: "aircraftHasFlights" });
    expect(
      applyCommand(state, world, {
        type: "SetSpare",
        airlineId,
        payload: { aircraftId: "T2", spare: true },
      }).ok,
    ).toBe(true);
    expect(
      open(state, airlineId, "LKPR", [{ aircraftId: "T2", dep: 9 * 60 }]),
    ).toMatchObject({ ok: false, error: "aircraftSpare" });
    advance(state, world, state.time + DAY + 60);
    inCheck(state, "T1", 10);
    const fh1 = state.aircraft.T1!.maint!.fh;
    const fh2 = state.aircraft.T2!.maint!.fh;
    advance(state, world, startOfDay(state.time) + 4 * DAY + 60);
    expect(lineDay(state, "T1", state.time)).toMatchObject({ tail: "T2" });
    const route = Object.values(state.routes)[0]!;
    expect(planFor(state, world, route, state.time)).not.toBeNull();
    const today = state.ops!.flights.filter((f) => f.routeId === route.id);
    expect(today.length).toBeGreaterThan(0);
    for (const f of today)
      expect(f).toMatchObject({ aircraftId: "T2", line: "T1", status: "ok" });
    expect(state.aircraft.T1!.maint!.fh).toBe(fh1);
    expect(state.aircraft.T2!.maint!.fh - fh2).toBeGreaterThan(4);
    // Nothing was lost, so ops control has nothing to report.
    expect(state.messages.some((m) => m.kind === "occDay")).toBe(false);
  }, slow(15_000));

  it("without a free aircraft: a wet lease for a planned check (if allowed and worth it), else the rotation is cancelled", () => {
    const { state, airlineId } = startup(["T1"]);
    open(state, airlineId, "EPKK", [
      { aircraftId: "T1", dep: 7 * 60 },
      { aircraftId: "T1", dep: 13 * 60 },
    ]);
    advance(state, world, state.time + DAY + 60);
    inCheck(state, "T1", 10);
    const lease = state.finance[airlineId]!.week.lines.lease;
    advance(state, world, startOfDay(state.time) + 2 * DAY + 60);
    expect(tailOn(state, "T1", state.time)).toBe("wet");
    expect(state.finance[airlineId]!.week.lines.lease - lease).toBeGreaterThan(
      20_000,
    );
    expect(
      state.ops!.flights.every((f) => f.status !== "cancelled" && f.wet),
    ).toBe(true);
    // Not allowed: cancelled.
    applyCommand(state, world, {
      type: "SetOcc",
      airlineId,
      payload: { wetLease: "off" },
    });
    advance(state, world, startOfDay(state.time) + DAY + 60);
    expect(tailOn(state, "T1", state.time)).toBeNull();
    expect(state.ops!.flights.every((f) => f.status === "cancelled")).toBe(
      true,
    );
    expect(
      planFor(state, world, Object.values(state.routes)[0]!, state.time),
    ).toBeNull();
  });

  it("a good head of operations gives a cheap rotation's aircraft to a valuable one", () => {
    const { state, airlineId } = startup();
    open(state, airlineId, "EPKK", [
      { aircraftId: "T1", dep: 6 * 60 },
      { aircraftId: "T1", dep: 11 * 60 },
      { aircraftId: "T1", dep: 16 * 60 },
    ]);
    open(state, airlineId, "LOWG", [{ aircraftId: "T2", dep: 9 * 60 }]);
    applyCommand(state, world, {
      type: "SetOcc",
      airlineId,
      payload: { wetLease: "off" },
    });
    advance(state, world, state.time + DAY + 60);
    // Without a head: the duty team only finds free aircraft, so the Krakow rotation is cancelled.
    inCheck(state, "T1", 10);
    advance(state, world, startOfDay(state.time) + DAY + 60);
    expect(tailOn(state, "T1", state.time)).toBeNull();
    expect(tailOn(state, "T2", state.time)).toBe("T2");
    // With a head (skill 4) the next day: the Graz aircraft flies Krakow, Graz is cancelled.
    const mg = state.airlines[airlineId]!.mgmt!;
    const c =
      mg.candidates.find((x) => x.dept === "operations") ??
      addCandidate(state, world, state.airlines[airlineId]!, "operations");
    c.skill = 4;
    expect(hireManager(state, world, airlineId, c.id)).toBeNull();
    advance(state, world, startOfDay(state.time) + DAY + 60);
    expect(tailOn(state, "T1", state.time)).toBe("T2");
    expect(tailOn(state, "T2", state.time)).toBeNull();
  });

  it("a technical failure: the spare takes over the rest of the rotation, nobody waits for compensation", () => {
    const { state, airlineId } = startup();
    open(state, airlineId, "EPKK", [
      { aircraftId: "T1", dep: 7 * 60 },
      { aircraftId: "T1", dep: 14 * 60 },
    ]);
    applyCommand(state, world, {
      type: "SetSpare",
      airlineId,
      payload: { aircraftId: "T2", spare: true },
    });
    advance(state, world, state.time + DAY + 60);
    const from = startOfDay(state.time) + 10 * 60;
    state.aircraft.T1!.maint!.aog = { from, until: from + 30 * 60, hours: 30 };
    state.time = from;
    const comp = state.finance[airlineId]!.week.lines.disruption;
    failureStarts(state, world, "T1");
    expect(state.finance[airlineId]!.week.lines.disruption).toBe(comp);
    expect(tailOn(state, "T1", from + 60)).toBe("T2");
    expect(tailOn(state, "T1", from - 60)).toBe("T1");
    expect(state.messages.some((m) => m.kind === "occCover")).toBe(true);
    // The next days too, until it is repaired.
    advance(state, world, startOfDay(state.time) + DAY + 60);
    expect(tailOn(state, "T1", state.time + 6 * 60)).toBe("T2");
  });

  it("a very late aircraft is swapped for a free one at the base", () => {
    const { state, airlineId } = startup();
    open(state, airlineId, "EPKK", [{ aircraftId: "T1", dep: 7 * 60 }]);
    applyCommand(state, world, {
      type: "SetSpare",
      airlineId,
      payload: { aircraftId: "T2", spare: true },
    });
    advance(state, world, startOfDay(state.time) + DAY + 60);
    // The aircraft is still being repaired from last night: ready only at 15:00 UTC.
    state.ops!.ready.T1 = startOfDay(state.time) + 15 * 60;
    state.ops!.day = startOfDay(state.time) - DAY;
    opsDailyStep(state, world);
    const out = state.ops!.flights.find((f) => f.dir === 0)!;
    expect(out).toMatchObject({ aircraftId: "T2", line: "T1", swapped: true });
    expect(out.depDelay).toBeLessThan(120);
  });

  it("tail assignment: registrations change from day to day and the hours even out", () => {
    const { state, airlineId } = startup(["T1", "T2", "T3"]);
    // Three lines of very different length: Krakow three times, Budapest twice, Zagreb once a day.
    open(state, airlineId, "EPKK", [
      { aircraftId: "T1", dep: 6 * 60 },
      { aircraftId: "T1", dep: 11 * 60 },
      { aircraftId: "T1", dep: 16 * 60 },
    ]);
    open(state, airlineId, "LHBP", [
      { aircraftId: "T2", dep: 7 * 60 },
      { aircraftId: "T2", dep: 13 * 60 },
    ]);
    open(state, airlineId, "LDZA", [{ aircraftId: "T3", dep: 8 * 60 }]);
    const fh0 = ["T1", "T2", "T3"].map((id) => state.aircraft[id]!.maint!.fh);
    const flewLines = new Map<string, Set<string>>();
    for (let d = 1; d <= 14; d++) {
      advance(state, world, startOfDay(state.time) + DAY + 60);
      for (const line of ["T1", "T2", "T3"]) {
        const tail = tailOn(state, line, state.time + 8 * 60)!;
        expect(["T1", "T2", "T3"]).toContain(tail);
        (flewLines.get(tail) ?? flewLines.set(tail, new Set()).get(tail)!).add(
          line,
        );
      }
      // Every line has an aircraft and no aircraft flies two.
      const tails = ["T1", "T2", "T3"].map(
        (l) => lineDay(state, l, state.time)!.tail,
      );
      expect(new Set(tails).size).toBe(3);
    }
    // Every aircraft flew more than one line in two weeks…
    for (const id of ["T1", "T2", "T3"])
      expect(flewLines.get(id)!.size).toBeGreaterThan(1);
    // …and the hours are much closer than the lines (Krakow ≈ 3× Zagreb).
    const flown = ["T1", "T2", "T3"].map(
      (id, i) => state.aircraft[id]!.maint!.fh - fh0[i]!,
    );
    expect(Math.min(...flown) / Math.max(...flown)).toBeGreaterThan(0.6);
    expect(
      state.ops!.flights.filter((f) => f.status === "cancelled").length,
    ).toBe(0);
  });

  it("an A-check is done overnight: the aircraft gets the line back at base earliest the day before", () => {
    const { state, airlineId } = startup(["T1", "T2", "T3"]);
    // Krakow twice (back mid-afternoon), Budapest once early (back mid-morning), Zagreb once in the evening.
    open(state, airlineId, "EPKK", [
      { aircraftId: "T1", dep: 6 * 60 },
      { aircraftId: "T1", dep: 11 * 60 },
    ]);
    open(state, airlineId, "LHBP", [{ aircraftId: "T2", dep: 7 * 60 }]);
    open(state, airlineId, "LDZA", [{ aircraftId: "T3", dep: 19 * 60 }]);
    delete state.airlines[airlineId]!.crew;
    advance(state, world, startOfDay(state.time) + DAY + 60);
    // T1 is about 16 flight hours short of its A-check.
    const m = state.aircraft.T1!.maint!;
    m.a = { at: state.time - 30 * DAY, fh: m.fh - 734 };
    advance(state, world, startOfDay(state.time) + DAY + 60);
    // Today it flies the line back at base earliest (Budapest)…
    expect(linesOf(state, "T1", state.time)).toEqual(["T2"]);
    // …tonight the check is done at the base (no grounded day; back mid-morning, it is even done the same evening), and
    // tomorrow it flies again, nothing leaving before the check is done.
    advance(state, world, startOfDay(state.time) + DAY + 60);
    expect(m.a.at).toBe(startOfDay(state.time));
    expect(m.inCheck).toBeUndefined();
    expect(state.messages.some((x) => x.kind === "aCheckGrounded")).toBe(false);
    expect(linesOf(state, "T1", state.time).length).toBe(1);
    const first = state
      .ops!.flights.filter((f) => f.aircraftId === "T1")
      .sort((x, y) => x.dep - y.dep)[0]!;
    expect(first.dep).toBeGreaterThanOrEqual(m.nightCheck!);
    expect(
      state.ops!.flights.filter((f) => f.status === "cancelled").length,
    ).toBe(0);
  });

  it(
    "heavy checks of a subfleet are spread so only one aircraft is out at a time",
    () => {
      const { state, airlineId } = startup(["T1", "T2", "T3"]);
      open(state, airlineId, "EPKK", [{ aircraftId: "T1", dep: 7 * 60 }]);
      open(state, airlineId, "LHBP", [{ aircraftId: "T2", dep: 7 * 60 }]);
      open(state, airlineId, "LDZA", [{ aircraftId: "T3", dep: 7 * 60 }]);
      for (const id of ["T1", "T2", "T3"]) {
        const m = state.aircraft[id]!.maint!;
        m.c = { at: addMonths(state.time, -33), fh: m.fh - 1000 };
      }
      advance(state, world, state.time + 3 * DAY);
      const plans = ["T1", "T2", "T3"].map(
        (id) => state.aircraft[id]!.maint!.plan!,
      );
      for (const p of plans) expect(p).toBeDefined();
      const starts = plans.map((p) => p.start).sort((x, y) => x - y);
      // A C-check of an A320neo takes about a week or more: the starts are at least that far apart.
      for (let i = 1; i < starts.length; i++)
        expect(starts[i]! - starts[i - 1]!).toBeGreaterThanOrEqual(5 * DAY);
    },
    slow(60_000),
  );
});
