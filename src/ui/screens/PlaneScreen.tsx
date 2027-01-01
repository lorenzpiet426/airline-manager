// The page of one aircraft (2026-12-23): what it does today and this week, its routes and what they earn against what
// the aircraft costs, proposals waiting, cabin, ownership, technical condition, its last flights and its story.
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { getAircraftType } from "../../data/aircraft";
import { aircraftHours } from "../../engine/commands";
import { WEEKLY_AVAILABLE_HOURS } from "../../engine/economics";
import { awayTails } from "../../engine/occ";
import { grounded, pairsOfAircraft } from "../../engine/schedule";
import type { Aircraft, Airline, GameState } from "../../engine/state";
import { startOfDay, yearOf } from "../../engine/time";
import type { EngineWorld } from "../../engine/world";
import { sendCommand } from "../../game/store";
import { formatMoney, formatNumber } from "../../i18n/format";
import { useSettings } from "../../settings/settings";
import { AircraftTimeline } from "../components/AircraftTimeline";
import { Panel } from "../components/Panel";
import { flightsOf, messagesAbout, sumFlights, weeklyAircraftCost } from "../details/about";
import { DecisionList, DetailNav, Fact, FlightMoney, WaitingPanel } from "../details/DetailParts";
import { CabinBar } from "../fleet/CabinBar";
import { CabinEditor } from "../fleet/CabinEditor";
import { cabinText } from "../fleet/cabinText";
import { EngineFacts } from "../fleet/EngineFacts";
import { StatusChip } from "../fleet/FleetList";
import { isIdle } from "../fleet/fleetFilters";
import { AircraftLayout } from "../fleet/Layouts";
import { CheckFacts } from "../fleet/Maintenance";
import { NoiseFacts } from "../fleet/NoiseFacts";
import { AircraftOnboard } from "../fleet/Onboard";
import { Ownership } from "../fleet/Ownership";
import { TodayFacts, WinterActions } from "../fleet/TodayFacts";
import { UpgradeFacts } from "../fleet/Upgrades";
import { MessageLog } from "../game/MessageLog";
import { useEngineWorld, useGameWorld } from "../game/useEngineWorld";
import { usePlayer } from "../game/usePlayer";
import { Term } from "../help/Term";
import { AircraftPaint } from "../livery/AircraftPaint";
import { hrefFor, useRouteParam } from "../navigation";
import { lfClass } from "../network/lfClass";
import { FlightTable } from "./FlightScreen";
import { Note } from '../components/Note';

const LAST_FLIGHTS = 10;

export function PlaneScreen() {
  const { t } = useTranslation();
  const { game, airline } = usePlayer();
  const world = useEngineWorld();
  const id = useRouteParam("id") ?? "";
  if (!game || !airline || !world) return null;
  const aircraft = game.aircraft[id];
  if (!aircraft || aircraft.airlineId !== airline.id) {
    return (
      <div className="screen">
        <Panel title={t("nav.plane")}>
          <p className="muted">{t("detail.planeGone")}</p>
          <a className="button button--primary" href={hrefFor("fleet")}>
            {t("nav.myFleet")}
          </a>
        </Panel>
      </div>
    );
  }
  return <PlanePage key={id} game={game} world={world} airline={airline} aircraft={aircraft} />;
}

function PlanePage({ game, world, airline, aircraft }: { game: GameState; world: EngineWorld; airline: Airline; aircraft: Aircraft }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const gameWorld = useGameWorld();
  const [editing, setEditing] = useState(false);
  const type = getAircraftType(aircraft.typeId);
  const passenger = type.payloadT === undefined;
  const code = (id: string) => world.airportById.get(id)?.iata ?? id;
  const money = (n: number) => formatMoney(language, { amount: Math.round(n), currency: airline.currency });
  const num = (n: number, d = 0) => formatNumber(language, n, d);
  const awayLine = useMemo(() => [...awayTails(game, world, airline, startOfDay(game.time))].find(([, tail]) => tail === aircraft.id)?.[0], [game, world, airline, aircraft.id]);

  const flights = flightsOf(game, { aircraft: aircraft.id });
  const sum = sumFlights(flights);
  const cost = aircraft.status === "active" ? weeklyAircraftCost(game, airline, aircraft) : 0;
  const pairs = pairsOfAircraft(game, aircraft.id);
  const used = aircraftHours(game, aircraft.id);
  const max = WEEKLY_AVAILABLE_HOURS[type.category];
  const age = yearOf(game.time) - aircraft.builtYear;
  const lf = sum.seats > 0 ? sum.pax / sum.seats : null;
  const messages = messagesAbout(game, airline.id, "registration", aircraft.registration);
  // The routes it flew in the last seven days (ops control changes aircraft daily); before its first flights, the planned ones.
  const flew = [...new Set(flights.filter((f) => f.econ).map((f) => f.routeId))].filter((id) => game.routes[id]);
  const routeIds = flew.length ? flew : [...new Set(pairs.map((p) => p.routeId))].filter((id) => game.routes[id]);

  return (
    <div className="screen">
      <DetailNav list="fleet" id={aircraft.id} back={t("nav.myFleet")} label={(id) => game.aircraft[id]?.registration || "—"} />
      <header className="detail-head">
        <div>
          <h1 className="detail-head__title mono">{aircraft.registration || t("network.waitingDelivery")}</h1>
          <p className="muted">
            <a href={hrefFor("aircraft", { id: type.id })}>{type.name}</a> · {t("fleet.built")} {aircraft.builtYear}
            {age > 0 && ` (${t("fleet.age", { count: age })})`} · {passenger ? t("lists.seats", { count: aircraft.seats }) : `${num(type.payloadT ?? 0)} t`}
          </p>
          <p className="chip-row">
            <StatusChip game={game} aircraft={aircraft} />
          </p>
        </div>
        <div className="toolbar-row">
          <a className="button" href={hrefFor('map', { plane: aircraft.id })}>
            {t('plane.watch')}
          </a>
          <a className="button" href={hrefFor('compare', { planes: aircraft.id })}>
            {t('compare.button')}
          </a>
          {isIdle(game, aircraft) && passenger && (
            <a className="button button--primary" href={hrefFor("network", { plan: aircraft.id })}>
              {t("lists.planRoute")}
            </a>
          )}
          {aircraft.status === "active" && (aircraft.spare || !pairs.length) && (
            <button
              type="button"
              className="button"
              title={t("occ.spareHint")}
              onClick={() => void sendCommand({ type: "SetSpare", airlineId: airline.id, payload: { aircraftId: aircraft.id, spare: !aircraft.spare } })}
            >
              {aircraft.spare ? t("occ.unsetSpare") : t("occ.setSpare")}
            </button>
          )}
          <WinterActions game={game} airline={airline} aircraft={aircraft} />
        </div>
      </header>

      <div className="grid detail-grid">
        {(aircraft.status === "active" || flights.length > 0) && (
          <Panel title={t("detail.sevenDays")} className="panel--wide">
            <div className="dept-figures">
              <Fact label={<Term id="utilisation">{t("lists.head.hours")}</Term>} value={`${num(used)} h`} sub={t("detail.ofHours", { max: num(max) })} />
              <Fact label={t("detail.flightsFlown")} value={num(sum.flown)} sub={sum.cancelled ? t("detail.cancelled", { count: sum.cancelled }) : undefined} />
              {lf !== null && passenger && <Fact label={<Term id="loadFactor">{t("lists.head.load")}</Term>} value={`${num(lf * 100)} %`} tone={lfClass(lf)} />}
              {sum.flown > 0 && <Fact label={t("detail.onTime")} value={`${num((sum.onTime / sum.flown) * 100)} %`} />}
              {(sum.flown > 0 || cost > 0) && <Fact label={t("detail.afterAircraft")} value={money(sum.result - cost)} tone={sum.result - cost >= 0 ? "text--normal" : "text--warning"} sub={t("detail.beforeCrews")} />}
            </div>
            <dl className="facts facts--compact">
              <TodayFacts game={game} airline={airline} aircraft={aircraft} awayLine={awayLine} />
            </dl>
          </Panel>
        )}

        <WaitingPanel game={game} airline={airline} id={aircraft.id} />

        {routeIds.length > 0 && (
          <Panel title={t(flew.length ? "detail.itsRoutes" : "fleet.routesOf")}>
            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th>{t("lists.head.route")}</th>
                    <th className="num">{t("nav.flights")}</th>
                    <th className="num">{t("flight.lf")}</th>
                    <th className="num">{t("flight.result")}</th>
                  </tr>
                </thead>
                <tbody>
                  {routeIds.map((id) => {
                    const r = game.routes[id]!;
                    const s = sumFlights(flights.filter((f) => f.routeId === id));
                    const share = s.seats > 0 ? s.pax / s.seats : null;
                    return (
                      <tr key={id}>
                        <td className="mono">
                          <a href={hrefFor("route", { id })}>
                            {code(r.originId)}–{code(r.destinationId)}
                          </a>
                        </td>
                        <td className="num mono">{num(s.flown)}</td>
                        <td className={`num mono ${share === null ? "" : lfClass(share)}`}>{share === null ? "—" : `${num(share * 100)} %`}</td>
                        <td className={`num mono ${s.flown && s.result < 0 ? "text--warning" : ""}`}>{s.flown ? money(s.result) : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Note>{t("detail.itsRoutesNote")}</Note>
          </Panel>
        )}

        {sum.flown > 0 && (
          <Panel title={t("detail.money")}>
            <FlightMoney sum={sum} currency={airline.currency} label={t("detail.money")} extra={{ label: t(aircraft.lease ? "detail.rent" : "detail.writeOff"), value: cost }} />
            <Note>{t("detail.planeMoneyNote")}</Note>
          </Panel>
        )}

        {pairs.length > 0 && (
          <Panel title={t("timeline.title", { registration: aircraft.registration })} className="panel--wide">
            <AircraftTimeline game={game} world={world} aircraftId={aircraft.id} code={code} />
          </Panel>
        )}

        <Panel title={t("detail.cabinLivery")}>
          <AircraftPaint game={game} airline={airline} aircraft={aircraft} />
          <CabinBar type={type} cabin={aircraft.cabin} compact />
          {passenger && (
            <>
              <p className="mono small">{cabinText(aircraft.cabin)}</p>
              <AircraftLayout game={game} airline={airline} aircraft={aircraft} />
              <AircraftOnboard game={game} airline={airline} aircraft={aircraft} />
              <button type="button" className="button button--small" aria-expanded={editing} disabled={grounded(aircraft, game.time)} onClick={() => setEditing(!editing)}>
                {t("cabin.edit")}
              </button>
            </>
          )}
        </Panel>

        <Panel title={t("detail.owning")}>
          <Ownership game={game} airline={airline} aircraft={aircraft} />
        </Panel>

        {editing && (
          <Panel title={t("cabin.edit")} className="panel--wide">
            <CabinEditor game={game} airline={airline} aircraft={aircraft} onDone={() => setEditing(false)} />
          </Panel>
        )}

        <Panel title={t("detail.technical")}>
          <CheckFacts game={game} airline={airline} aircraft={aircraft} />
          <EngineFacts game={game} aircraft={aircraft} />
          <UpgradeFacts game={game} airline={airline} aircraft={aircraft} />
          <NoiseFacts game={game} airline={airline} aircraft={aircraft} />
        </Panel>

        <Panel title={t("detail.story")}>
          {messages.length > 0 ? <MessageLog messages={messages} world={gameWorld} limit={10} /> : <Note>{t("detail.noStory")}</Note>}
          <DecisionList game={game} airline={airline} id={aircraft.id} />
        </Panel>

        {flights.length > 0 && (
          <Panel title={t("flight.lastFlights")} className="panel--wide">
            <FlightTable game={game} world={world} airline={airline} flights={flights.slice(-LAST_FLIGHTS).reverse()} showDate />
            {flights.length > LAST_FLIGHTS && (
              <a className="button button--small" href={hrefFor("flights", { aircraft: aircraft.id })}>
                {t("detail.allFlights", { count: flights.length })}
              </a>
            )}
          </Panel>
        )}
      </div>
    </div>
  );
}
