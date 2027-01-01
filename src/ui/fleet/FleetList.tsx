// The aircraft list (2026-12-23): one line per aircraft — where it flies, weekly hours, lease end, age — with filters,
// search and sorting; a tap opens everything about the aircraft in place. The fleet calendar is the other view.
import { useEffect, useMemo, } from "react";
import { useTranslation } from "react-i18next";
import { getAircraftType } from "../../data/aircraft";
import { aircraftHours } from "../../engine/commands";
import { WEEKLY_AVAILABLE_HOURS } from "../../engine/economics";
import { awayTails, } from "../../engine/occ";
import { inRefit, pairsOfAircraft } from "../../engine/schedule";
import type { Aircraft, Airline, GameState } from "../../engine/state";
import { startOfDay, toDate, yearOf } from "../../engine/time";
import { formatGameDate, } from "../../i18n/format";
import { useSettings } from "../../settings/settings";
import { ShareBar } from "../charts/Bars";
import { Panel } from "../components/Panel";
import { Segmented } from "../components/Segmented";
import { FilterChips, matches, SearchBox, ShortList, ShortRow, useKept } from "../components/ShortList";
import { useEngineWorld, useGameWorld } from "../game/useEngineWorld";
import { AircraftTail } from "../livery/AircraftPaint";
import { rememberOrder } from "../details/listOrder";
import { hrefFor, useRouteParam } from "../navigation";
import { TodayFacts } from "./TodayFacts";
import { cabinText } from "./cabinText";
import { FLEET_FILTERS, isIdle, passesFleet, type FleetFilter } from "./fleetFilters";
import { FleetCalendar } from "./FleetCalendar";
import { FleetFamilies, FleetSummary } from "./FleetSummary";
import { PickBar, PickButton, usePicked } from "../bulk/PickBar";
import { FleetChanges } from "../bulk/FleetChanges";
import { CheckFacts, MaintenanceChip } from "./Maintenance";

type Sort = "type" | "hours" | "age";

/** In a check or grounded by a failure right now (the card shows a maintenance chip instead of the location). */
const maintenanceChip = (game: GameState, a: Aircraft) =>
  (a.maint?.inCheck?.until ?? 0) > game.time ||
  (a.paintUntil ?? 0) > game.time ||
  (!!a.maint?.aog &&
    game.time >= a.maint.aog.from &&
    game.time < a.maint.aog.until);

/** What is special about an aircraft now: in a check, shop or grounded, on its way, spare, without flights. */
export function StatusChip({ game, aircraft }: { game: GameState; aircraft: Aircraft }) {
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
  const picked = usePicked("fleet", Object.values(game.aircraft).filter((a) => a.airlineId === airline.id).map((a) => a.id));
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
  rememberOrder("fleet", shown.map((a) => a.id));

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
                <PickButton picked={picked} />
              </div>
            </>
          )}
          <ShortList
            id="fleet"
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
                  pick={picked.on ? { on: picked.picked.includes(a.id), toggle: () => picked.toggle(a.id) } : undefined}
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
                  <AircraftQuick game={game} airline={airline} aircraft={a} awayLine={awayLines.get(a.id)} />
                </ShortRow>
              );
            }}
          />
          <PickBar kind="plane" game={game} airline={airline} picked={picked} shown={shown.map((a) => a.id)}>
            <FleetChanges game={game} airline={airline} fleet={picked.picked.map((id) => game.aircraft[id]!)} />
          </PickBar>
        </>
      )}
    </>
  );
}

/** A quick look when the line is open; everything else is on the aircraft's page. */
function AircraftQuick({ game, airline, aircraft, awayLine }: { game: GameState; airline: Airline; aircraft: Aircraft; awayLine: string | undefined }) {
  const { t } = useTranslation();
  const type = getAircraftType(aircraft.typeId);
  return (
    <>
      <dl className="facts facts--compact">
        {type.payloadT === undefined && (
          <>
            <dt>{t("fleet.cabin")}</dt>
            <dd className="mono">{cabinText(aircraft.cabin)}</dd>
          </>
        )}
        <dt>{t("fleet.hours")}</dt>
        <dd className="mono">{t("fleet.hoursValue", { used: Math.round(aircraftHours(game, aircraft.id)), max: WEEKLY_AVAILABLE_HOURS[type.category] })}</dd>
        <TodayFacts game={game} airline={airline} aircraft={aircraft} awayLine={awayLine} />
      </dl>
      <CheckFacts game={game} airline={airline} aircraft={aircraft} />
      <div className="button-row">
        <a className="button button--small button--primary" href={hrefFor("plane", { id: aircraft.id })}>
          {t("detail.openPage", { name: aircraft.registration || type.name })}
        </a>
        {isIdle(game, aircraft) && type.payloadT === undefined && (
          <a className="button button--small" href={hrefFor("network", { plan: aircraft.id })}>
            {t("lists.planRoute")}
          </a>
        )}
      </div>
    </>
  );
}
