import { AircraftOnboard } from "../fleet/Onboard";
import { UpgradeFacts } from "../fleet/Upgrades";
import { AircraftLayout } from "../fleet/Layouts";
import { NoiseFacts } from '../fleet/NoiseFacts';
import { EngineFacts } from '../fleet/EngineFacts';
import { awayTails, lineNumber, linesOf, unavailable } from "../../engine/occ";
import { useEffect, useMemo, useState } from "react";
import { AIRLINE_LESSOR } from "../../engine/market";
import { useTranslation } from "react-i18next";
import { Panel } from "../components/Panel";
import { Segmented } from "../components/Segmented";
import { AircraftTimeline } from "../components/AircraftTimeline";
import { useEngineWorld } from "../game/useEngineWorld";
import { pairDepartureUtc, pairsOfAircraft } from "../../engine/schedule";
import { usePlayer } from "../game/usePlayer";
import { getAircraftType } from "../../data/aircraft";
import { aircraftHours } from "../../engine/commands";
import { WEEKLY_AVAILABLE_HOURS } from "../../engine/economics";
import { useGameWorld } from "../game/useEngineWorld";
import type { CommandError } from "../../engine/commands";
import { convert, money } from "../../engine/money";
import { parkUsdMonth, subleaseTerms, winterProblem } from "../../engine/winter";
import { summerLeaseEnd } from "../../engine/commands";
import { SUMMER_LEASE_RENT } from "../../data/winter";
import type {
  Aircraft,
  Airline,
  GameState,
  LeaseOffer,
} from "../../engine/state";
import { MINUTES_PER_DAY, startOfDay, toDate, yearOf } from "../../engine/time";
import { sendCommand } from "../../game/store";
import { formatGameDate, formatMoney, formatNumber } from "../../i18n/format";
import { useSettings } from "../../settings/settings";
import { hrefFor, useRouteParam } from "../navigation";
import { CabinBar } from "../fleet/CabinBar";
import { CabinEditor } from "../fleet/CabinEditor";
import { cabinText } from "../fleet/cabinText";
import { grounded, inRefit } from "../../engine/schedule";
import {
  CheckFacts,
  MaintenanceChip,
  MaintenanceTab,
} from "../fleet/Maintenance";
import { AircraftPaint, AircraftTail } from "../livery/AircraftPaint";
import { Ownership } from "../fleet/Ownership";
import { BuyUsed, OrderNew, passesFilter, type Filter } from "../fleet/BuyAndOrder";
import { FleetFamilies, FleetSummary } from "../fleet/FleetSummary";
import { MarketCycleNote } from "../fleet/MarketCycle";
import { CrewTab } from "../fleet/Crews";
import { FleetCalendar } from "../fleet/FleetCalendar";

/** The Fleet & people area's aircraft screens (2026-12-12: they were seven tabs of one screen). */
export type FleetPage = "fleet" | "acquire" | "maintenance" | "crews";
type AcquireTab = "market" | "buy" | "order";
/** Where the old tab links (#/fleet?tab=…) lead now. */
const OLD_TABS: Record<string, [FleetPage, string?]> = {
  crew: ["crews"],
  market: ["acquire", "market"],
  buy: ["acquire", "buy"],
  order: ["acquire", "order"],
  maint: ["maintenance"],
};

/** In a check or grounded by a failure right now (the card shows a maintenance chip instead of the location). */
const maintenanceChip = (game: GameState, a: Aircraft) =>
  (a.maint?.inCheck?.until ?? 0) > game.time ||
  (a.paintUntil ?? 0) > game.time ||
  (!!a.maint?.aog &&
    game.time >= a.maint.aog.from &&
    game.time < a.maint.aog.until);

export function FleetScreen({ page = "fleet" }: { page?: FleetPage }) {
  const { t } = useTranslation();
  const { game, airline } = usePlayer();
  // Links can still open an old tab (#/fleet?tab=crew): send them to the screen that has it now.
  const wanted = useRouteParam("tab");
  useEffect(() => {
    // Cabins moved to the Product screen (2026-12-22).
    if ((page === "fleet" || page === "maintenance") && wanted === "cabins") {
      window.location.replace(hrefFor("product", { tab: "cabins" }));
      return;
    }
    if (page !== "fleet" || !wanted || !OLD_TABS[wanted]) return;
    const [to, sub] = OLD_TABS[wanted]!;
    window.location.replace(hrefFor(to, sub ? { tab: sub } : undefined));
  }, [page, wanted]);
  const [acquireTab, setAcquireTab] = useState<AcquireTab>("market");
  useEffect(() => {
    if (page === "acquire" && (wanted === "market" || wanted === "buy" || wanted === "order")) setAcquireTab(wanted);
  }, [page, wanted]);
  const world = useGameWorld();
  const hubRunway = airline
    ? world?.airportById.get(airline.hubId)?.longestRunwayM
    : undefined;
  const title = t(`nav.${page === "fleet" ? "myFleet" : page}`);

  if (!game || !airline) {
    return (
      <div className="screen">
        <h1 className="screen__title">{title}</h1>
        <Panel title={title}>
          <p className="muted">{t("fleet.noGame")}</p>
          <a href={hrefFor("new")} className="button button--primary">
            {t("ops.newGame")}
          </a>
        </Panel>
      </div>
    );
  }

  return (
    <div className="screen">
      <div className="screen__head">
        <h1 className="screen__title">{title}</h1>
        {page === "fleet" && (
          <a href={hrefFor("livery")} className="button button--small">
            {t("livery.design")}
          </a>
        )}
      </div>
      {page === "fleet" ? (
        <MyFleet
          game={game}
          airline={airline}
          onMarket={() => {
            window.location.hash = hrefFor("acquire");
          }}
        />
      ) : page === "acquire" ? (
        <>
          <Segmented<AcquireTab>
            label={title}
            value={acquireTab}
            options={[
              {
                value: "market",
                label: t("fleet.tabMarket", { count: game.market.offers.length }),
              },
              {
                value: "buy",
                label: t("fleet.tabBuy", { count: game.market.sales.length }),
              },
              { value: "order", label: t("fleet.tabOrder") },
            ]}
            onChange={setAcquireTab}
          />
          {acquireTab === "market" ? (
            <Market game={game} airline={airline} />
          ) : acquireTab === "buy" ? (
            <BuyUsed game={game} airline={airline} hubRunwayM={hubRunway} />
          ) : (
            <OrderNew game={game} airline={airline} />
          )}
        </>
      ) : page === "maintenance" ? (
        <>
          <p className="small muted">
            {t("product.cabinsMoved")} <a href={hrefFor("product", { tab: "cabins" })}>{t("nav.product")} →</a>
          </p>
          <MaintenanceTab game={game} airline={airline} />
        </>
      ) : (
        <CrewTab game={game} airline={airline} />
      )}
    </div>
  );
}

function MyFleet({
  game,
  airline,
  onMarket,
}: {
  game: GameState;
  airline: Airline;
  onMarket: () => void;
}) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const world = useGameWorld();
  const engineWorld = useEngineWorld();
  // Lines still flown by an aircraft away since yesterday, looked up once for all cards (2026-12-22: once per card before).
  const awayLines = useMemo(() => {
    const out = new Map<string, string>();
    if (engineWorld)
      for (const [line, tail] of awayTails(game, engineWorld, airline, startOfDay(game.time)))
        if (!out.has(tail)) out.set(tail, line);
    return out;
  }, [engineWorld, game, airline]);
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const code = (id: string) => world?.airportById.get(id)?.iata ?? id;
  const fleet = Object.values(game.aircraft)
    .filter((a) => a.airlineId === airline.id)
    .sort((a, b) => a.deliveryAt - b.deliveryAt);

  if (!fleet.length) {
    return (
      <Panel title={t("fleet.tabFleet", { count: 0 })}>
        <p className="muted">{t("fleet.empty")}</p>
        <button
          type="button"
          className="button button--primary"
          onClick={onMarket}
        >
          {t("fleet.toMarket")}
        </button>
      </Panel>
    );
  }

  return (
    <>
      <FleetSummary game={game} airline={airline} />
      <FleetFamilies game={game} airline={airline} />
      <FleetCalendar game={game} airline={airline} />
      <ul className="cards">
        {fleet.map((aircraft) => {
          const type = getAircraftType(aircraft.typeId);
          const location = world?.airportById.get(aircraft.locationId);
          return (
            <li key={aircraft.id} className="card">
              <div className="card__head">
                <AircraftTail airline={airline} aircraft={aircraft} />
                <div className="card__title">
                  <span className="card__reg mono">
                    {aircraft.registration}
                  </span>
                  <span className="muted">
                    {type.name.startsWith(type.manufacturer)
                      ? type.name
                      : `${type.manufacturer} ${type.name}`}
                  </span>
                </div>
                {aircraft.status === "active" &&
                maintenanceChip(game, aircraft) ? (
                  <MaintenanceChip game={game} aircraft={aircraft} />
                ) : aircraft.status === "active" &&
                  inRefit(aircraft, game.time) ? (
                  <span className="chip chip--caution">
                    {t("fleet.inRefit", {
                      date: formatGameDate(
                        language,
                        toDate(aircraft.refitUntil!),
                        false,
                      ),
                    })}
                  </span>
                ) : aircraft.status === "active" ? (
                  <span className="chip chip--normal">
                    {t("fleet.atAirport", {
                      airport: location?.iata ?? aircraft.locationId,
                    })}
                  </span>
                ) : (
                  <span className="chip chip--planned">
                    {t("fleet.deliveryOn", {
                      date: formatGameDate(
                        language,
                        toDate(aircraft.deliveryAt),
                        false,
                      ),
                    })}
                  </span>
                )}
              </div>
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
                  const awayLine = awayLines.get(aircraft.id);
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
                  aria-expanded={editing === aircraft.id}
                  disabled={grounded(aircraft, game.time)}
                  onClick={() =>
                    setEditing(editing === aircraft.id ? null : aircraft.id)
                  }
                >
                  {t("cabin.edit")}
                </button>}
                {engineWorld &&
                  pairsOfAircraft(game, aircraft.id).length > 0 && (
                    <button
                      type="button"
                      className="button button--small"
                      aria-expanded={open === aircraft.id}
                      onClick={() =>
                        setOpen(open === aircraft.id ? null : aircraft.id)
                      }
                    >
                      {open === aircraft.id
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
              {editing === aircraft.id && (
                <CabinEditor
                  game={game}
                  airline={airline}
                  aircraft={aircraft}
                  onDone={() => setEditing(null)}
                />
              )}
              {engineWorld && open === aircraft.id && (
                <AircraftTimeline
                  game={game}
                  world={engineWorld}
                  aircraftId={aircraft.id}
                  code={code}
                />
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Market({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<Filter>("all");
  const [confirming, setConfirming] = useState<string | null>(null);
  const [notice, setNotice] = useState<
    { aircraftId: string } | { error: CommandError } | null
  >(null);
  const world = useGameWorld();
  const hub = world?.airportById.get(airline.hubId);

  const offers = useMemo(
    () =>
      game.market.offers
        .filter((o) => passesFilter(getAircraftType(o.typeId), filter))
        .sort((a, b) => a.monthlyRent.amount - b.monthlyRent.amount),
    [game.market.offers, filter],
  );

  const lease = async (offer: LeaseOffer, summer = false) => {
    const result = await sendCommand({
      type: "LeaseAircraft",
      airlineId: airline.id,
      payload: { offerId: offer.id, ...(summer ? { summer: true } : {}) },
    });
    setConfirming(null);
    setNotice(
      result.ok ? { aircraftId: result.id ?? "" } : { error: result.error },
    );
  };

  const leased =
    notice && "aircraftId" in notice
      ? game.aircraft[notice.aircraftId]
      : undefined;

  return (
    <>
      <p className="muted">{t("fleet.marketIntro")}</p>
      <MarketCycleNote game={game} />
      <Segmented
        label={t("fleet.filter")}
        value={filter}
        options={(
          ["all", "turboprop", "regional", "narrowbody", "widebody", "freighter"] as const
        ).map((value) => ({
          value,
          label: t(`fleet.category.${value}`),
        }))}
        onChange={setFilter}
      />
      {leased && (
        <p className="notice notice--ok">
          {t("fleet.leased", {
            type: getAircraftType(leased.typeId).name,
            registration: leased.registration,
          })}
        </p>
      )}
      {notice && "error" in notice && (
        <p className="notice notice--error">{t(`errors.${notice.error}`)}</p>
      )}
      <ul className="cards">
        {offers.map((offer) => (
          <OfferCard
            key={offer.id}
            offer={offer}
            game={game}
            airline={airline}
            hubRunwayM={hub?.longestRunwayM}
            hubCode={hub?.iata ?? airline.hubId}
            confirming={confirming === offer.id}
            onAsk={() => {
              setNotice(null);
              setConfirming(offer.id);
            }}
            onCancel={() => setConfirming(null)}
            onConfirm={(summer) => void lease(offer, summer)}
          />
        ))}
      </ul>
    </>
  );
}

function OfferCard({
  offer,
  game,
  airline,
  hubRunwayM,
  hubCode,
  confirming,
  onAsk,
  onCancel,
  onConfirm,
}: {
  offer: LeaseOffer;
  game: GameState;
  airline: Airline;
  hubRunwayM: number | undefined;
  hubCode: string;
  confirming: boolean;
  onAsk: () => void;
  onCancel: () => void;
  onConfirm: (summer?: boolean) => void;
}) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const summerEnd = summerLeaseEnd(startOfDay(game.time) + offer.deliveryDays * 1440 + 9 * 60);
  const type = getAircraftType(offer.typeId);
  const age = yearOf(game.time) - offer.builtYear;
  const rentLocal = convert(offer.monthlyRent, airline.currency, game.fx);
  const depositLocal = convert(offer.deposit, airline.currency, game.fx);
  const deliveryDate = toDate(
    startOfDay(game.time) + offer.deliveryDays * MINUTES_PER_DAY,
  );
  const shortRunway = hubRunwayM !== undefined && hubRunwayM < type.takeoffM;
  const cannotPay = airline.cash.amount < depositLocal.amount;
  const showLocal = airline.currency !== offer.monthlyRent.currency;

  return (
    <li className="card">
      <div className="card__head">
        <div className="card__title">
          <span className="card__type">{type.name}</span>
          <span className="muted">
            {type.manufacturer} · <span className="mono">{type.icao}</span> ·{" "}
            {t(`fleet.category.${type.category}`)}
          </span>
        </div>
        <span className="card__price mono">
          <span>
            {formatMoney(language, offer.monthlyRent)}
            <span className="muted small"> {t("fleet.perMonth")}</span>
          </span>
          {showLocal && (
            <span className="card__local muted small">
              ≈ {formatMoney(language, rentLocal)}
            </span>
          )}
        </span>
      </div>
      <CabinBar type={type} cabin={offer.cabin} compact />
      <dl className="facts facts--compact">
        <dt>{t("fleet.built")}</dt>
        <dd className="mono">
          {offer.builtYear} ({t("fleet.age", { count: age })})
        </dd>
        {offer.cabin.length > 0 && (
          <>
            <dt>{t("fleet.cabin")}</dt>
            <dd className="mono">{cabinText(offer.cabin)}</dd>
          </>
        )}
        <dt>{t("fleet.range")}</dt>
        <dd className="mono">{formatNumber(language, type.rangeKm)} km</dd>
        <dt>{t("fleet.takeoff")}</dt>
        <dd className={`mono ${shortRunway ? "text--caution" : ""}`}>
          {formatNumber(language, type.takeoffM)} m
        </dd>
        <dt>{t("fleet.term")}</dt>
        <dd className="mono">
          {t("fleet.years", { count: offer.termMonths / 12 })}
        </dd>
        <dt>{t("fleet.delivery")}</dt>
        <dd className="mono">
          {formatGameDate(language, deliveryDate, false)}
        </dd>
        <dt>{t("fleet.lessor")}</dt>
        <dd>
          {offer.lessor === AIRLINE_LESSOR
            ? t("fleet.airlineLessor")
            : offer.lessor}
        </dd>
      </dl>
      {shortRunway && (
        <p className="small text--caution">
          {t("fleet.runwayWarning", {
            hub: hubCode,
            runway: formatNumber(language, hubRunwayM ?? 0),
            needed: formatNumber(language, type.takeoffM),
          })}
        </p>
      )}
      {confirming ? (
        <div className="confirm">
          {summerEnd !== null && <p className="small muted">{t("winter.summerLeaseHint", { pct: Math.round((SUMMER_LEASE_RENT - 1) * 100) })}</p>}
          <p className="small">
            {t("fleet.confirmText", {
              deposit: formatMoney(language, depositLocal, false),
              rent: formatMoney(language, offer.monthlyRent),
              date: formatGameDate(language, deliveryDate, false),
              count: offer.termMonths / 12,
            })}
          </p>
          <div className="confirm__actions">
            <button type="button" className="button" onClick={onCancel}>
              {t("common.cancel")}
            </button>
            <button
              type="button"
              className="button button--primary"
              onClick={() => onConfirm()}
            >
              {t("fleet.sign")}
            </button>
            {summerEnd !== null && (
              <button
                type="button"
                className="button"
                title={t("winter.summerLeaseHint", { pct: Math.round((SUMMER_LEASE_RENT - 1) * 100) })}
                onClick={() => onConfirm(true)}
              >
                {t("winter.summerLease", { date: formatGameDate(language, toDate(summerEnd), false) })}
              </button>
            )}
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="button"
          disabled={cannotPay}
          onClick={onAsk}
          data-guide="lease"
          title={cannotPay ? t("errors.insufficientCash") : undefined}
        >
          {cannotPay ? t("errors.insufficientCash") : t("fleet.lease")}
        </button>
      )}
    </li>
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
