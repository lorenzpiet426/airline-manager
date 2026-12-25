// Pieces of an aircraft's details shared by the fleet list and the aircraft's page: what it flies today, winter work.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { convert, money } from "../../engine/money";
import { lineNumber, linesOf, unavailable } from "../../engine/occ";
import { pairDepartureUtc, pairsOfAircraft } from "../../engine/schedule";
import type { Aircraft, Airline, GameState } from "../../engine/state";
import { startOfDay, toDate } from "../../engine/time";
import { parkUsdMonth, subleaseTerms, winterProblem } from "../../engine/winter";
import { sendCommand } from "../../game/store";
import { formatGameDate, formatMoney } from "../../i18n/format";
import { useSettings } from "../../settings/settings";
import { useEngineWorld } from "../game/useEngineWorld";

/** Ops control today (tail assignment, 2026-12-10): which line this aircraft flies. */
export function TodayFacts({ game, airline, aircraft, awayLine }: { game: GameState; airline: Airline; aircraft: Aircraft; awayLine: string | undefined }) {
  const { t } = useTranslation();
  const engineWorld = useEngineWorld();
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
}

/** Winter work on an aircraft's page (2026-12-12): park or sub-lease an aircraft with nothing to fly in the coming winter. */
export function WinterActions({ game, airline, aircraft }: { game: GameState; airline: Airline; aircraft: Aircraft }) {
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
          {w.crisis
            ? t("winter.crisisParked", { from: formatGameDate(language, toDate(w.from), false) })
            : w.kind === "park"
            ? t("winter.parked", { from: formatGameDate(language, toDate(w.from), false), until: formatGameDate(language, toDate(w.until), false) })
            : t("winter.subleased", { lessee: w.lessee ?? "", from: formatGameDate(language, toDate(w.from), false), until: formatGameDate(language, toDate(w.until), false) })}
        </span>
        {w.kind === "park" && !w.crisis && (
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
