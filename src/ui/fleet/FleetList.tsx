// The aircraft list (2026-12-23): one line per aircraft — where it flies, weekly hours, lease end, age — with filters,
// search and sorting; a tap opens everything about the aircraft in place. The fleet calendar is the other view.
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { getAircraftType } from "../../data/aircraft";
import { aircraftHours } from "../../engine/commands";
import { WEEKLY_AVAILABLE_HOURS } from "../../engine/economics";
import { convert, money } from "../../engine/money";
import { awayTails, lineNumber, linesOf, unavailable } from "../../engine/occ";
import { grounded, inRefit, pairDepartureUtc, pairsOfAircraft } from "../../engine/schedule";
import type { Aircraft, Airline, GameState } from "../../engine/state";
import { startOfDay, toDate, yearOf } from "../../engine/time";
import { parkUsdMonth, subleaseTerms, winterProblem } from "../../engine/winter";
import { sendCommand } from "../../game/store";
import { formatGameDate, formatMoney } from "../../i18n/format";
import { useSettings } from "../../settings/settings";
import { ShareBar } from "../charts/Bars";
import { AircraftTimeline } from "../components/AircraftTimeline";
import { Panel } from "../components/Panel";
import { Segmented } from "../components/Segmented";
import { FilterChips, matches, SearchBox, ShortList, ShortRow, useKept } from "../components/ShortList";
import { useEngineWorld, useGameWorld } from "../game/useEngineWorld";
import { AircraftPaint, AircraftTail } from "../livery/AircraftPaint";
import { hrefFor, useRouteParam } from "../navigation";
import { CabinBar } from "./CabinBar";
import { CabinEditor } from "./CabinEditor";
import { cabinText } from "./cabinText";
import { EngineFacts } from "./EngineFacts";
import { FLEET_FILTERS, isIdle, passesFleet, type FleetFilter } from "./fleetFilters";
import { FleetCalendar } from "./FleetCalendar";
import { FleetFamilies, FleetSummary } from "./FleetSummary";
import { AircraftLayout } from "./Layouts";
import { CheckFacts, MaintenanceChip } from "./Maintenance";
import { NoiseFacts } from "./NoiseFacts";
import { AircraftOnboard } from "./Onboard";
import { Ownership } from "./Ownership";
import { UpgradeFacts } from "./Upgrades";

type Sort = "type" | "hours" | "age";

/** In a check or grounded by a failure right now (the card shows a maintenance chip instead of the location). */
const maintenanceChip = (game: GameState, a: Aircraft) =>
  (a.maint?.inCheck?.until ?? 0) > game.time ||
  (a.paintUntil ?? 0) > game.time ||
  (!!a.maint?.aog &&
    game.time >= a.maint.aog.from &&
    game.time < a.maint.aog.until);

/** What is special about an aircraft now: in a check, shop or grounded, on its way, spare, without flights. */
function StatusChip({ game, aircraft }: { game: GameState; aircraft: Aircraft }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const date = (time: number) => formatGameDate(language, toDate(time), false);
  if (aircraft.status !== "active") return <span className="chip chip--planned">{t("fleet.deliveryOn", { date: date(aircraft.deliveryAt) })}</span>;
  if (maintenanceChip(game, aircraft)) return <MaintenanceChip game={game} aircraft={aircraft} />;
  if (inRefit(aircraft, game.time)) return <span className="chip chip--caution">{t("fleet.inRefit", { date: date(aircraft.refitUntil!) })}</span>;
  if (aircraft.grounding) return <span className="chip chip--warning">{t("lists.fleet.out")}</span>;
  if (aircraft.spare) return <span className="chip">{t("occ.spareShort")}</span>;
  if (isIdle(game, aircraft)) {
    // A signed charter that starts later already keeps some of its hours.
    const starts = Object.values(game.charter?.contracts ?? {}).filter((c) => c.aircraftId === aircraft.id && c.status === "upcoming").map((c) => c.from);
    return (
      <>
        <span className="chip chip--caution">{t("lists.fleet.idle")}</span>
        {starts.length > 0 && <span className="chip chip--planned">{t("lists.fleet.charterFrom", { date: date(Math.min(...starts)) })}</span>}
      </>
    );
  }
  return null;
}

export function FleetList({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const world = useGameWorld();
  const engineWorld = useEngineWorld();
  const [view, setView] = useKept<"list" | "calendar">("fleet.view", "list");
  const [filter, setFilter] = useKept<FleetFilter>("fleet.filter", "all");
  const [typeId, setTypeId] = useKept("fleet.type", "all");
  const [sort, setSort] = useKept<Sort>("fleet.sort", "type");
  const [search, setSearch] = useKept("fleet.search", "");
  // A link can set the filter (#/fleet?show=idle from the to-do list); the others are cleared so nothing is hidden.
  const wanted = useRouteParam("show");
  useEffect(() => {
    if (!wanted || !(FLEET_FILTERS as readonly string[]).includes(wanted)) return;
    setView("list");
    setFilter(wanted as FleetFilter);
    setTypeId("all");
    setSearch("");
    window.history.replaceState(null, "", hrefFor("fleet"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted]);
  // Lines still flown by an aircraft away since yesterday, looked up once for all (2026-12-22).
  const awayLines = useMemo(() => {
    const out = new Map<string, string>();
    if (engineWorld)
      for (const [line, tail] of awayTails(game, engineWorld, airline, startOfDay(game.time)))
        if (!out.has(tail)) out.set(tail, line);
    return out;
  }, [engineWorld, game, airline]);
  const code = (id: string) => world?.airportById.get(id)?.iata ?? id;
  const fleet = Object.values(game.aircraft).filter((a) => a.airlineId === airline.id);

  if (!fleet.length) {
    return (
      <Panel title={t("fleet.tabFleet", { count: 0 })}>
        <p className="muted">{t("fleet.empty")}</p>
        <a className="button button--primary" href={hrefFor("acquire")}>
          {t("fleet.toMarket")}
        </a>
      </Panel>
    );
  }

  const name = (a: Aircraft) => getAircraftType(a.typeId).name;
  const flies = (a: Aircraft) => [...new Set(pairsOfAircraft(game, a.id).map((p) => game.routes[p.routeId]?.destinationId ?? ""))].filter(Boolean).map(code);
  const types = [...new Set(fleet.map((a) => a.typeId))].sort((a, b) => getAircraftType(a).name.localeCompare(getAircraftType(b).name));
  // The chosen type may have left the fleet (or belong to the group's other airline).
  const chosen = types.includes(typeId) ? typeId : "all";
  const pool = fleet.filter((a) => (chosen === "all" || a.typeId === chosen) && (!search || matches(search, `${a.registration} ${name(a)} ${flies(a).join(" ")}`)));
  const order: Record<Sort, (a: Aircraft, b: Aircraft) => number> = {
    type: (a, b) => name(a).localeCompare(name(b)),
    hours: (a, b) => aircraftHours(game, a.id) - aircraftHours(game, b.id),
    age: (a, b) => a.builtYear - b.builtYear,
  };
  const shown = pool.filter((a) => passesFleet(game, a, filter)).sort((a, b) => order[sort](a, b) || a.registration.localeCompare(b.registration));

  return (
    <>
      <FleetSummary game={game} airline={airline} />
      <FleetFamilies game={game} airline={airline} />
      <Segmented<"list" | "calendar">
        label={t("lists.view")}
        value={view}
        options={[
          { value: "list", label: t("lists.viewList") },
          { value: "calendar", label: t("lists.viewCalendar") },
        ]}
        onChange={setView}
      />
      {view === "calendar" ? (
        <FleetCalendar game={game} airline={airline} />
      ) : (
        <>
          {fleet.length > 1 && (
            <>
              <FilterChips
                label={t("lists.filter")}
                value={filter}
                options={FLEET_FILTERS.map((f) => ({ value: f, label: t(`lists.fleet.${f}`), count: pool.filter((a) => passesFleet(game, a, f)).length }))}
                onChange={setFilter}
              />
              <div className="toolbar-row routes__tools">
                <SearchBox value={search} onChange={setSearch} placeholder={t("lists.searchAircraft")} />
                <label className="field field--inline">
                  <span className="field__label">{t("mix.sortBy")}</span>
                  <select className="input" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                    {(["type", "hours", "age"] as const).map((v) => (
                      <option key={v} value={v}>
                        {t(`lists.sort.${v}`)}
                      </option>
                    ))}
                  </select>
                </label>
                {types.length > 1 && (
                  <label className="field field--inline">
                    <span className="field__label">{t("mix.show")}</span>
                    <select className="input" value={chosen} onChange={(e) => setTypeId(e.target.value)}>
                      <option value="all">{t("lists.allTypes", { count: fleet.length })}</option>
                      {types.map((id) => (
                        <option key={id} value={id}>
                          {getAircraftType(id).name} ({fleet.filter((a) => a.typeId === id).length})
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            </>
          )}
          <ShortList
            items={shown}
            empty={t("lists.none")}
            head={[t("lists.head.aircraft"), t("lists.head.flies"), t("lists.head.hours"), t("lists.head.lease"), t("lists.head.age")]}
            row={(a) => {
              const max = WEEKLY_AVAILABLE_HOURS[getAircraftType(a.typeId).category];
              const used = aircraftHours(game, a.id);
              const to = flies(a);
              const age = yearOf(game.time) - a.builtYear;
              return (
                <ShortRow
                  key={a.id}
                  title={
                    <span className="short-row__tail">
                      <AircraftTail airline={airline} aircraft={a} size={22} />
                      {a.registration}
                    </span>
                  }
                  sub={name(a)}
                  chips={<StatusChip game={game} aircraft={a} />}
                  cells={[
                    <span className="mono small" title={to.join(" · ")}>
                      {to.slice(0, 3).join(" · ")}
                      {to.length > 3 && ` +${to.length - 3}`}
                    </span>,
                    <ShareBar share={Math.min(1, used / max)} text={`${Math.round(used)} h`} plain />,
                    <span className="small">{a.lease ? t("lists.leaseUntil", { date: formatGameDate(language, toDate(a.lease.endAt), false) }) : t("lists.owned")}</span>,
                  ]}
                  value={age > 0 ? t("lists.years", { count: age }) : t("lists.brandNew")}
                >
                  <AircraftDetails game={game} airline={airline} aircraft={a} awayLine={awayLines.get(a.id)} />
                </ShortRow>
              );
            }}
          />
        </>
      )}
    </>
  );
}

/** Everything about an aircraft, shown when its line is open. */
function AircraftDetails({ game, airline, aircraft, awayLine }: { game: GameState; airline: Airline; aircraft: Aircraft; awayLine: string | undefined }) {
  const { t } = useTranslation();
  const world = useGameWorld();
  const engineWorld = useEngineWorld();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const code = (id: string) => world?.airportById.get(id)?.iata ?? id;
  const type = getAircraftType(aircraft.typeId);
  return (
    <>
      {isIdle(game, aircraft) && type.payloadT === undefined && (
        <p>
          <a className="button button--small button--primary" href={hrefFor("network", { plan: aircraft.id })}>
            {t("lists.planRoute")}
          </a>
        </p>
      )}
      <AircraftPaint
        game={game}
        airline={airline}
        aircraft={aircraft}
      />
      <CabinBar type={type} cabin={aircraft.cabin} compact />
      {type.payloadT === undefined && (
        <>
          <AircraftLayout
            game={game}
            airline={airline}
            aircraft={aircraft}
          />
          <AircraftOnboard
            game={game}
            airline={airline}
            aircraft={aircraft}
          />
        </>
      )}
      <dl className="facts facts--compact">
        {type.payloadT === undefined && (
          <>
            <dt>{t("fleet.cabin")}</dt>
            <dd className="mono">{cabinText(aircraft.cabin)}</dd>
          </>
        )}
        <dt>{t("fleet.built")}</dt>
        <dd className="mono">
          {aircraft.builtYear}
          {aircraft.builtYear <= yearOf(game.time) &&
            ` (${t("fleet.age", { count: yearOf(game.time) - aircraft.builtYear })})`}
        </dd>
        <dt>{t("fleet.hours")}</dt>
        <dd className="mono">
          {t("fleet.hoursValue", {
            used: Math.round(aircraftHours(game, aircraft.id)),
            max: WEEKLY_AVAILABLE_HOURS[type.category],
          })}
        </dd>
        <dt>{t("fleet.routesOf")}</dt>
        <dd className="mono">
          {aircraft.spare
            ? t("occ.spareShort")
            : [
                ...new Set(
                  pairsOfAircraft(game, aircraft.id).map(
                    (p) => game.routes[p.routeId]?.destinationId ?? "",
                  ),
                ),
              ]
                .filter(Boolean)
                .map(code)
                .join(" · ") || t("fleet.noRoutes")}
        </dd>
        {(() => {
          // Ops control today (tail assignment, 2026-12-10): which line this aircraft flies.
          if (
            !engineWorld ||
            !game.ops?.lines?.[String(startOfDay(game.time))] ||
            aircraft.status !== "active"
          )
            return null;
          const lines = linesOf(game, aircraft.id, game.time);
          const why = unavailable(
            game,
            aircraft,
            startOfDay(game.time),
          );
          const text = lines.length
            ? lines
                .map((id) => {
                  const flights = pairsOfAircraft(game, id)
                    .filter(
                      (p) =>
                        game.routes[p.routeId] &&
                        pairDepartureUtc(
                          engineWorld,
                          game.routes[p.routeId]!,
                          p,
                          startOfDay(game.time),
                        ) !== null,
                    )
                    .map((p) => `${airline.iata} ${p.flightNumber}`);
                  return t("occ.fliesLine", {
                    number: lineNumber(game, airline, id),
                    flights: flights.join(", "),
                  });
                })
                .join(" · ")
            : awayLine
              ? t("occ.awayLine", {
                  number: lineNumber(game, airline, awayLine),
                })
              : why
                ? t("occ.outToday", {
                    reason: t(`board.reason.${why}`),
                  })
                : aircraft.spare
                  ? t("occ.spareToday")
                  : t("occ.noLineToday");
          return (
            <>
              <dt>{t("occ.today")}</dt>
              <dd className="small">{text}</dd>
            </>
          );
        })()}
      </dl>
      <Ownership game={game} airline={airline} aircraft={aircraft} />
      <EngineFacts game={game} aircraft={aircraft} />
      <UpgradeFacts game={game} airline={airline} aircraft={aircraft} />
      <NoiseFacts game={game} airline={airline} aircraft={aircraft} />
      <CheckFacts game={game} airline={airline} aircraft={aircraft} />
      <div className="button-row">
        {type.payloadT === undefined && <button
          type="button"
          className="button button--small"
          aria-expanded={editing}
          disabled={grounded(aircraft, game.time)}
          onClick={() =>
            setEditing(!editing)
          }
        >
          {t("cabin.edit")}
        </button>}
        {engineWorld &&
          pairsOfAircraft(game, aircraft.id).length > 0 && (
            <button
              type="button"
              className="button button--small"
              aria-expanded={open}
              onClick={() =>
                setOpen(!open)
              }
            >
              {open
                ? t("timeline.hide")
                : t("timeline.show")}
            </button>
          )}
        {pairsOfAircraft(game, aircraft.id).length > 0 && (
          <a
            className="button button--small"
            href={hrefFor("flights", { aircraft: aircraft.id })}
          >
            {t("flight.lastFlights")}
          </a>
        )}
        {aircraft.status === "active" &&
          (aircraft.spare ||
            pairsOfAircraft(game, aircraft.id).length === 0) && (
            <button
              type="button"
              className="button button--small"
              title={t("occ.spareHint")}
              onClick={() =>
                void sendCommand({
                  type: "SetSpare",
                  airlineId: airline.id,
                  payload: {
                    aircraftId: aircraft.id,
                    spare: !aircraft.spare,
                  },
                })
              }
            >
              {aircraft.spare ? t("occ.unsetSpare") : t("occ.setSpare")}
            </button>
          )}
        <WinterActions game={game} airline={airline} aircraft={aircraft} />
      </div>
      {editing && (
        <CabinEditor
          game={game}
          airline={airline}
          aircraft={aircraft}
          onDone={() => setEditing(false)}
        />
      )}
      {engineWorld && open && (
        <AircraftTimeline
          game={game}
          world={engineWorld}
          aircraftId={aircraft.id}
          code={code}
        />
      )}
    </>
  );
}

/** Winter work on a fleet card (2026-12-12): park or sub-lease an aircraft with nothing to fly in the coming winter. */
function WinterActions({ game, airline, aircraft }: { game: GameState; airline: Airline; aircraft: Aircraft }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const [error, setError] = useState<string | null>(null);
  const send = async (action: "park" | "sublease" | "end") => {
    const r = await sendCommand({ type: "WinterAircraft", airlineId: airline.id, payload: { aircraftId: aircraft.id, action } });
    setError(r.ok ? null : r.error);
  };
  const w = aircraft.winter;
  if (w && w.until > game.time) {
    return (
      <>
        <span className="chip">
          {w.kind === "park"
            ? t("winter.parked", { from: formatGameDate(language, toDate(w.from), false), until: formatGameDate(language, toDate(w.until), false) })
            : t("winter.subleased", { lessee: w.lessee ?? "", from: formatGameDate(language, toDate(w.from), false), until: formatGameDate(language, toDate(w.until), false) })}
        </span>
        {w.kind === "park" && (
          <button type="button" className="button button--small" onClick={() => void send("end")}>
            {t("winter.endPark")}
          </button>
        )}
      </>
    );
  }
  if (winterProblem(game, aircraft, airline.id)) return null;
  const terms = subleaseTerms(game, aircraft);
  const rent = formatMoney(language, convert(money(terms.rentUsd, "USD"), airline.currency, game.fx), false);
  const storage = formatMoney(language, convert(money(parkUsdMonth(aircraft), "USD"), airline.currency, game.fx), false);
  return (
    <>
      <button type="button" className="button button--small" title={t("winter.parkHint", { storage })} onClick={() => void send("park")}>
        {t("winter.park")}
      </button>
      <button type="button" className="button button--small" title={t("winter.subleaseHint", { rent })} onClick={() => void send("sublease")}>
        {t("winter.sublease", { rent })}
      </button>
      {error && <span className="small notice--error">{t(`errors.${error}`)}</span>}
    </>
  );
}
