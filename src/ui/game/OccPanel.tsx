import { useState } from "react";
import { useTranslation } from "react-i18next";
import { getAircraftType } from "../../data/aircraft";
import type { CommandError } from "../../engine/commands";
import {
  lineDay,
  lineNumber as lineNumberFn,
  subfleetSummary,
  swapThresholdMin,
  tailPlan,
  unavailable,
} from "../../engine/occ";
import { pairsOfAircraft } from "../../engine/schedule";
import type { Airline, GameState } from "../../engine/state";
import type { EngineWorld } from "../../engine/world";
import { stationOf } from "../../engine/bases";
import { startOfDay } from "../../engine/time";
import { sendCommand } from "../../game/store";
import { formatNumber } from "../../i18n/format";
import { useSettings } from "../../settings/settings";
import { Panel } from "../components/Panel";
import { Segmented } from "../components/Segmented";

type WetLease = "off" | "planned" | "all";

/** Rotations and aircraft per subfleet (type, cabin, base): how many rotations fly and how many aircraft fly them. */
export function SubfleetTable({
  game,
  world,
  airline,
}: {
  game: GameState;
  world: EngineWorld;
  airline: Airline;
}) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const rows = subfleetSummary(game, world, airline);
  if (!rows.length) return <p className="muted small">{t("occ.noFleet")}</p>;
  return (
    <div className="table-scroll">
      <table className="table">
        <thead>
          <tr>
            <th>{t("occ.subfleet")}</th>
            <th className="num">{t("occ.rotations")}</th>
            <th className="num">{t("occ.aircraft")}</th>
            <th className="num">{t("occ.spares")}</th>
            <th className="num">{t("occ.shortDays")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.group}>
              <td>
                <span className="mono">
                  {world.airportById.get(r.station)?.iata ?? r.station}
                </span>{" "}
                · {getAircraftType(r.typeId).name}{" "}
                <span className="muted small mono">{r.cabin}</span>
              </td>
              <td className="num mono">
                {formatNumber(language, r.rotations)}
              </td>
              <td
                className={`num mono ${r.aircraft > r.rotations ? "text--normal" : ""}`}
              >
                {formatNumber(language, r.aircraft)}
              </td>
              <td className="num mono">{formatNumber(language, r.spares)}</td>
              <td className={`num mono ${r.shortDays ? "text--caution" : ""}`}>
                {formatNumber(language, r.shortDays)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Ops control (OCC): who flies which rotation today, swaps, wet leases, and the rules. */
export function OccPanel({
  game,
  world,
  airline,
}: {
  game: GameState;
  world: EngineWorld;
  airline: Airline;
}) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const [error, setError] = useState<CommandError | null>(null);
  const head = airline.mgmt?.heads.operations;
  const mode: WetLease = airline.occ?.wetLease ?? "planned";
  const reg = (id: string) => game.aircraft[id]?.registration ?? id;
  const rotations = Object.values(game.aircraft).filter(
    (a) => a.airlineId === airline.id && pairsOfAircraft(game, a.id).length,
  );
  // Lines without an aircraft of their own subfleet today (wet-leased or cancelled).
  const changed = rotations
    .map((a) => ({ a, rec: lineDay(game, a.id, game.time) }))
    .filter((x) => x.rec && (x.rec.tail === "none" || x.rec.tail === "wet"));
  const plan = tailPlan(game, world, airline, game.time);
  const lineNumber = (id: string) =>
    plan.flatMap((g) => g.rows).find((r) => r.line === id)?.number ?? 0;
  const lineNumberOf = (id: string) => lineNumberFn(game, airline, id);
  const subfleetName = (id: string) => {
    const a = game.aircraft[id];
    return a
      ? `${world.airportById.get(stationOf(airline, a))?.iata ?? ""} ${getAircraftType(a.typeId).name}`
      : "";
  };
  // The aircraft that started a line today (a late one swapped out).
  const firstTail = (line: string) =>
    lineDay(game, line, game.time)?.tail ?? line;
  const swaps = (game.ops?.flights ?? []).filter(
    (f) => f.airlineId === airline.id && f.swapped && f.dir === 0,
  );
  return (
    <>
      <Panel title={t("occ.title")} code="OCC" className="panel--wide">
        <p className="small muted">{t("occ.intro")}</p>
        <p className="small">
          {head
            ? t("occ.head", { name: head.name, skill: head.skill })
            : t("occ.dutyTeam")}{" "}
          · {t("occ.swapAfter", { minutes: swapThresholdMin(airline) })}
        </p>
        <span className="field__label">{t("occ.wetLease")}</span>
        <Segmented<WetLease>
          label={t("occ.wetLease")}
          value={mode}
          options={(["off", "planned", "all"] as const).map((v) => ({
            value: v,
            label: t(`occ.wet.${v}`),
          }))}
          onChange={(v) =>
            void sendCommand({
              type: "SetOcc",
              airlineId: airline.id,
              payload: { wetLease: v },
            }).then((r) => setError(r.ok ? null : r.error))
          }
        />
        <p className="small muted">{t(`occ.wetNote.${mode}`)}</p>
        {error && (
          <p className="notice notice--error">{t(`errors.${error}`)}</p>
        )}
      </Panel>
      <Panel title={t("occ.todayTitle")} code="TAIL" className="panel--wide">
        <p className="small muted">{t("occ.tailIntro")}</p>
        {changed.length || swaps.length ? (
          <ul className="plain-list small">
            {changed.map(({ a, rec }) => (
              <li
                key={a.id}
                className={rec!.tail === "none" ? "text--warning" : ""}
              >
                {t("occ.lineOf", {
                  number: lineNumber(a.id),
                  subfleet: subfleetName(a.id),
                })}{" "}
                ({t(`board.reason.${rec!.reason ?? "other"}`)}) →{" "}
                {rec!.tail === "none" ? t("occ.cancelled") : t("occ.wetLeased")}
              </li>
            ))}
            {swaps.map((f) => (
              <li key={`${f.pairId}|${f.dep}`}>
                {t("occ.swapLine", {
                  flight: `${airline.iata} ${f.flightNumber}`,
                  from: reg(firstTail(f.line ?? "")),
                  to: reg(f.aircraftId),
                })}
              </li>
            ))}
          </ul>
        ) : (
          <p className="small">{t("occ.noProblems")}</p>
        )}
        {plan.map((g) => (
          <div key={g.group} className="table-scroll">
            <h3 className="world-panel__title">
              <span className="mono">
                {world.airportById.get(g.station)?.iata ?? g.station}
              </span>{" "}
              · {getAircraftType(g.typeId).name}{" "}
              <span className="muted small mono">{g.cabin}</span>
            </h3>
            <table className="table">
              <thead>
                <tr>
                  <th>{t("occ.line")}</th>
                  <th>{t("occ.tail")}</th>
                  <th>{t("occ.flights")}</th>
                  <th className="num">{t("occ.blockHours")}</th>
                </tr>
              </thead>
              <tbody>
                {g.rows.map((r) => (
                  <tr key={r.line}>
                    <td className="mono">{r.number}</td>
                    <td
                      className={`mono ${r.tail === "none" ? "text--warning" : r.tail === "wet" ? "text--caution" : ""}`}
                    >
                      {r.tail === "none"
                        ? t("occ.cancelled")
                        : r.tail === "wet"
                          ? t("occ.wetShort")
                          : reg(r.tail)}
                    </td>
                    <td className="mono small">
                      {r.flights.map((n) => `${airline.iata} ${n}`).join(" · ")}
                    </td>
                    <td className="num mono">
                      {formatNumber(language, Math.round(r.hours * 10) / 10)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {g.away.length > 0 && (
              <p className="small muted">
                {t("occ.awayToday")}{" "}
                {g.away
                  .map(
                    ([line, tail]) =>
                      `${reg(tail)} (${t("occ.lineShort", { number: lineNumber(line) || lineNumberOf(line) })})`,
                  )
                  .join(" · ")}
              </p>
            )}
            {g.free.length > 0 && (
              <p className="small muted">
                {t("occ.freeToday")}{" "}
                {g.free
                  .map((id) => {
                    const a = game.aircraft[id]!;
                    const why = unavailable(game, a, startOfDay(game.time));
                    return `${a.registration}${a.spare ? ` (${t("occ.spareWord")})` : why ? ` (${t(`board.reason.${why}`)})` : ""}`;
                  })
                  .join(" · ")}
              </p>
            )}
          </div>
        ))}
      </Panel>
      <Panel title={t("occ.subfleetsTitle")} code="FLT" className="panel--wide">
        <SubfleetTable game={game} world={world} airline={airline} />
        <p className="small muted">{t("occ.subfleetsNote")}</p>
      </Panel>
    </>
  );
}
