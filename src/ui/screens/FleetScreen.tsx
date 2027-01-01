import { arrivalText } from "../fleet/arrivalText";
import { Auctions } from "../fleet/Auctions";
import { useEffect, useMemo, useState } from "react";
import { AIRLINE_LESSOR } from "../../engine/market";
import { useTranslation } from "react-i18next";
import { Panel } from "../components/Panel";
import { Segmented } from "../components/Segmented";
import { usePlayer } from "../game/usePlayer";
import { getAircraftType } from "../../data/aircraft";
import { useGameWorld } from "../game/useEngineWorld";
import type { CommandError } from "../../engine/commands";
import { convert } from "../../engine/money";
import { summerLeaseEnd } from "../../engine/commands";
import { SUMMER_LEASE_RENT } from "../../data/winter";
import type { Airline, GameState, LeaseOffer } from "../../engine/state";
import { MINUTES_PER_DAY, startOfDay, toDate, yearOf } from "../../engine/time";
import { sendCommand } from "../../game/store";
import { formatGameDate, formatMoney, formatNumber } from "../../i18n/format";
import { useSettings } from "../../settings/settings";
import { hrefFor, useRouteParam } from "../navigation";
import { CabinBar } from "../fleet/CabinBar";
import { cabinText } from "../fleet/cabinText";
import { MaintenanceTab } from "../fleet/Maintenance";
import { BuyUsed, OrderNew, passesFilter, type Filter } from "../fleet/BuyAndOrder";
import { MarketCycleNote } from "../fleet/MarketCycle";
import { CrewTab } from "../fleet/Crews";
import { FleetList } from "../fleet/FleetList";
import { ShortList, ShortRow } from "../components/ShortList";
import { Note } from '../components/Note';
import { Tabs } from '../components/Tabs';
import { LeasedOutTab } from '../fleet/LeasedOut';
import { TrainingTab } from '../fleet/Training';

/** The Fleet & people area's aircraft screens (2026-12-12: they were seven tabs of one screen). */
export type FleetPage = "fleet" | "acquire" | "maintenance" | "crews";
type AcquireTab = "market" | "buy" | "auction" | "order";
/** Where the old tab links (#/fleet?tab=…) lead now. */
const OLD_TABS: Record<string, [FleetPage, string?]> = {
  crew: ["crews"],
  market: ["acquire", "market"],
  buy: ["acquire", "buy"],
  order: ["acquire", "order"],
  maint: ["maintenance"],
};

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
    if (page === "acquire" && (wanted === "market" || wanted === "buy" || wanted === "auction" || wanted === "order")) setAcquireTab(wanted);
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
        <>
          <Tabs route="fleet" value={wanted === "leased" ? "leased" : "own"} options={[{ value: "own", label: t("leaseOut.tabOwn") }, { value: "leased", label: airline.leasedOut?.length ? t("leaseOut.tabCount", { count: airline.leasedOut.length }) : t("leaseOut.tab") }]} />
          {wanted === "leased" ? <LeasedOutTab game={game} airline={airline} /> : <FleetList game={game} airline={airline} />}
        </>
      ) : page === "acquire" ? (
        <>
          <Segmented<AcquireTab> look="tabs"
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
              { value: "auction", label: t("fleet.tabAuction", { count: (game.market.auctions ?? []).filter((l) => !l.own).length }) },
              { value: "order", label: t("fleet.tabOrder") },
            ]}
            onChange={setAcquireTab}
          />
          {acquireTab === "market" ? (
            <Market game={game} airline={airline} />
          ) : acquireTab === "buy" ? (
            <BuyUsed game={game} airline={airline} hubRunwayM={hubRunway} />
          ) : acquireTab === "auction" ? (
            <Auctions game={game} airline={airline} />
          ) : (
            <OrderNew game={game} airline={airline} />
          )}
        </>
      ) : page === "maintenance" ? (
        <>
          <Note>
            {t("product.cabinsMoved")} <a href={hrefFor("product", { tab: "cabins" })}>{t("nav.product")} →</a>
          </Note>
          <MaintenanceTab game={game} airline={airline} />
        </>
      ) : (
        <>
          <Tabs route="crews" value={wanted === "training" ? "training" : "crews"} options={[{ value: "crews", label: t("nav.crews") }, { value: "training", label: t("training.title") }]} />
          {wanted === "training" ? <TrainingTab key={airline.id} game={game} airline={airline} /> : <CrewTab game={game} airline={airline} />}
        </>
      )}
    </div>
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
      <ShortList
        items={offers}
        empty={t("lists.none")}
        head={[t("lists.head.type"), t("fleet.cabin"), t("lists.head.age"), t("fleet.delivery"), t("lists.head.rent")]}
        row={(offer) => (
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
        )}
      />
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
    <ShortRow
      title={type.name}
      sub={type.manufacturer}
      cells={[
        <span className="mono small">{cabinText(offer.cabin) || t("fleet.category.freighter")}</span>,
        <span className="small">{age > 0 ? t("lists.years", { count: age }) : t("lists.brandNew")}</span>,
        <span className="small">{formatGameDate(language, deliveryDate, false)}</span>,
      ]}
      value={`${formatMoney(language, rentLocal)}`}
      guide="lease"
    >
      <CabinBar type={type} cabin={offer.cabin} compact />
      <dl className="facts facts--compact">
        <dt>{t("lists.head.rent")}</dt>
        <dd className="mono">
          {formatMoney(language, offer.monthlyRent)} {t("fleet.perMonth")}
          {showLocal && <span className="muted"> ≈ {formatMoney(language, rentLocal)}</span>}
        </dd>
        <dt>{t("fleet.built")}</dt>
        <dd className="mono">
          {offer.builtYear} ({t("fleet.age", { count: age })})
        </dd>
        {offer.cabin.length > 0 && (
          <>
            <dt>{t("fleet.cabin")}</dt>
            <dd className="mono">{cabinText(offer.cabin)}</dd>
            <dt>{t("fleet.cabinArrival")}</dt>
            <dd>{arrivalText(t, game, airline, offer.typeId)}</dd>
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
          {summerEnd !== null && <Note>{t("winter.summerLeaseHint", { pct: Math.round((SUMMER_LEASE_RENT - 1) * 100) })}</Note>}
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
          title={cannotPay ? t("errors.insufficientCash") : undefined}
        >
          {cannotPay ? t("errors.insufficientCash") : t("fleet.lease")}
        </button>
      )}
    </ShortRow>
  );
}
