// Commands: the only way to change the game. The player (and later AI airlines and other players)
// send a command; the engine checks it against the rules and either applies it or explains why not.
import { inspectLot, placeAuctionBid, roomTurn, sellAtAuction, watchLot, withdrawSale, type AuctionError, type Hire, type RoomAction } from './auctions';
import { clonePlain } from './clone';
import type { PlanGoalKind } from '../data/businessPlan';
import { negotiate, signOffer, startCampaign, walkAway, type DealAsks, type DealError, type DealRequest } from './deals';
import { dropPlan, setPlan, type PlanError } from './businessPlan';
import { rememberProduct } from './productMemory';
import { assignProduct, createProduct, removeProduct, renameProduct, setProductPart, type Part, type ProductError } from './products';
import { shareAllPosts, sharePost, type PostError } from './posts';
import { closeFindings, startEfficientFlying, startMeasure, type SafetyError } from './safety';
import type { SafetyMeasure } from '../data/safety';
import type { TeamSize, TeamTraining } from '../data/teams';
import { confirmHead, setTeam, trainDeputy, type TeamError } from './teams';
import { answerHead, moveHead, promoteHead, trainHead, type CareerError, type HeadAnswer } from './careers';
import type { Direction } from '../data/directions';
import { giveDirection, settleObjection, type DirectionError } from './directions';
import type { Ambition } from '../data/budget';
import { changeOutlook, publishOutlook, type OutlookError } from './outlook';
import type { Stance } from '../data/outlook';
import { approveBudget, setAmbition, warnManager, type BudgetError } from './budget';
import { clashesWithPlan, planPackage, planSeason, publishSeason, rebook, seasonsOpen, settleChanges } from './seasonPlan';
import { applyDates, type DateChange, type DateError } from './dateFlights';
import { fitProblem, setExtra, setGround, setOnboard, setRouteService, setService, targetHardware } from './onboard';
import { fitUpgrade } from './upgrades';
import { askGrowth, endTalk, signGrowth, talkToAirport, type TalkError, type Wish } from './airportTalks';
import { askIncentive, routeClosed, signIncentives } from './incentives';
import { setStandby } from './duty';
import { switchToHardcore } from './hardcore';
import { chapter2Ban, ensureNightQuota, fitHushkit, quotaExceeded, quotaUsage } from './noise';
import { buyPermits, setSaf } from './climate';
import { applyDesignation, applyForRoutes, capExceeded, ensureRights, routeRightsProblem, usageNow, type DesignationError, type RightsError } from './trafficRights';
import { clearCargoRate, setCargoRate, validRate } from './cargo';
import { iataSeasonAt, seasonProblem } from './seasons';
import { endWinter, parkForWinter, setSeasonalShare, subleaseForWinter, type WinterError } from './winter';
import { SUMMER_LEASE_RENT } from '../data/winter';
import { changeCabinProgramme, startCabinProgramme, unapprovedSeats, wifiNeedsProgramme, type CabinProgrammeError, type ProgrammeDraft } from './cabinProgramme';
import { setCabinLook, type LookError } from './cabinLook';
import { signCaterer, type CateringError } from './catering';
import { orderUniform, setTraining, type CrewServiceError } from './crewService';
import type { TrainingLevel, UniformDesign } from '../data/crewService';
import type { LoungeFeature } from '../data/lounges';
import { adoptCabin, layoutOnDelivery, layoutStatus, refitNow, refurbishCabin, refurbishQuote, removeLayout, setLayout, type LayoutError } from './layouts';
import { acmiContractOf, breakContract, placeBid, withdrawBid, type CharterError } from './charter';
import { setLever, startModel, switchModel, type BusinessError } from './businessModel';
import type { Lever, ModelId } from '../data/businessModels';
import type { Aircraft, AircraftPlan, Airline, CrewRole, FlightPair, LoungeQuality } from './state';
import { askManagers, type AskIdea } from './askManagers';
import { setBucketLimits, setFareBuckets, setOverbooking, type FareError } from './bookings';
import type { CampaignSpec } from '../data/marketing';
import { matchRival, type RivalAdError } from './rivalAds';
import { bookCampaign, stopCampaign, type CampaignError } from './marketing';
import { answerLessee, askLessee, offerLease, sellLeased, signLeaseOut, stopLeaseOffer, type LeaseOutError } from './leaseOut';
import type { LeaseYears, RentLevel } from '../data/leaseOut';
import { buildCentre, buySimulator, closeSchool, extendCentre, openSchool, sellCentre, sellSimulator, setHours, startClass, stopClass, type TrainingError } from './training';
import type { Bays, CadetPay, ClassSize, HourPrice } from '../data/training';
import { askBanks, askMore, dropTender, endCard, sellAhead, setCardPerks, signCard, type CardError } from './cards';
import type { CardPerks } from '../data/cards';
import { closeHolidays, foundHolidays, setHolidays, signBeds, type HolidayError, type HolidaySettings } from './holidays';
import { leaveProgramme, setProgramme, startProgramme, type LoyaltyError } from './loyalty';
import { repayLoan, saleLeaseback, takeLoan, type DebtError } from './debt';
import { hedgeDeal, setHedgePolicy, type HedgeError } from './hedging';
import { acceptInvitation, applyToAlliance, endCodeshare, foundAlliance, inviteToAlliance, leaveAlliance, removeFromAlliance, signCodeshare, type AllianceError } from './alliances';
import { applyPackage } from './networkPlanning';
import { returnFromCrisis, startCrisisPlan, type CrisisError, type CrisisProposal } from './crisis';
import { answerBid, mergeAirline, offerTakeover, tradeStake, type InvestError } from './investments';
import { buyBack, ensureEquity, goPublic, issueShares, payDividend, tradeOwnShares, type ShareError } from './shares';
import { ensureBoard } from './board';
import type { HedgePolicy } from '../data/hedging';
import type { Tier } from '../data/loyalty';
import { FLIGHT_FARE_RANGE, type FareBucket } from '../data/fares';
import { release } from './agenda';
import { crewsFit, crewsReady, keepRoutes, planRoute } from './routeStart';
import { approveProposal, lightCopy, recheckInbox, comingDestinations, declineProposal, ensureMgmt, fireManager, hireManager, setDelegation, startHeadhunt, type ManagerError } from './managers';
import type { AuthorityLimit, Delegation, Department } from '../data/managers';
import { acceptDemand, answerProposal, callMediation, ensureLabour, offerWage, type UnionError } from './unions';
import { ensureCrew, hireAgency, hireCrew, planCrew, releaseCrew, setCrewPay, trainCrew, type CrewError } from './crews';
import { certified, foundSubsidiary, transferAircraft, transferCapital, type FoundSubsidiaryPayload, type GroupError } from './group';
import { closeBase, openBase, stationAircraft, stationOf, stationsOf, type BaseError } from './bases';
import type { GateDealYears } from '../data/gates';
import { setStance, type Stance as WorkStance, type WorkError } from './airportWorks';
import { buildFacility, closeFacility, serveOthers, type FacilityError, type FacilityPlan } from './facilities';
import { buildPier, endGateDeal, givePierUp, signGateDeal, type GateError, type PierPlan } from './gates';
import { buildLounge, closeLounge, rebuildLounge, ensureGates, ensureHubFacilities, setGates } from './hub';
import { acquireSlots, buySlots, ensureSlots, grantHistoricSlots, requestSlots, slotNeeds, type SlotShortfall } from './slots';
import { takeOver, type TakeoverError } from './takeover';
import { defaultLivery, repaint, setLivery, type LiveryError, type RepaintError } from './livery';
import { getAircraftType, isFreighter } from '../data/aircraft';
import { ECB_RATES } from '../data/currencies';
import { regulatedRange } from '../data/eras';
import { currencyAt } from '../data/fxHistory';
import { answerJob, setLooking } from './jobs';
import { setPins } from './pins';
import { priceLevelAt } from './era';
import { registrationPattern } from '../data/registrations';
import { book, nextId, postMessage, schedule } from './core';
import { roundTripHours, WEEKLY_AVAILABLE_HOURS } from './economics';
import type { Airport } from '../data/types';
import { convertAircraft, type ConversionError } from './conversion';
import { aircraftHours, autoPlanAircraft, checkLegs, fitsWeek, grounded, inRefit, makeDetailed, pairsOfAircraft, pairsOfRoute, setRoutePairs, validateSpecs, type FlightSpec, type ScheduleError } from './schedule';
import { distanceKm } from './geo';
import { convert, money, roundNice, type FxRates, type Money } from './money';
import { newFinance } from './operations';
import { randomInt } from './rng';
import { cabinCode, cleanSection, DEFAULT_CLASS_FARES, REFIT_DEPRECIATION_YEARS, refitQuote, totalSeats, validateCabin, type CabinError } from './cabins';
import { newReputation } from './reputation';
import { startupPlans } from './fleetPlanning';
import { buyAircraft, cancelOrder, disposeAircraft, exerciseOption, extendLease, orderAircraft, orderFleet, returnLeased, type FleetError } from './fleet';
import type { CabinStyle } from './cabins';
import type { HangarSize } from '../data/maintenance';
import { buildHangar, moveCheck, type MaintError } from './maintenance';
import type { WageTerms, Livery, CabinClass, CabinLayout, ClassFares, Controller, GameState, Route, RouteSeason } from './state';
import { MINUTES_PER_DAY, simTime, startOfDay, toDate, type SimTime } from './time';
import type { EngineWorld } from './world';

export type { EngineWorld } from './world';
export { aircraftHours } from './schedule';
export type { FlightSpec } from './schedule';

/** Starting capital choices for a startup, in euros (converted into the hub's currency). */
export const CAPITAL_OPTIONS_EUR = [25_000_000, 75_000_000, 200_000_000] as const;

export interface FoundAirline {
  type: 'FoundAirline';
  payload: {
    name: string;
    iata: string;
    icao: string;
    primary: string;
    secondary: string;
    hubId: string;
    capitalEur: number;
    controller: Controller;
    /** Business model to start with (Phase 11.2; default: network). */
    model?: ModelId;
  };
}

/** Takes over a real airline as its CEO (Phase 6.2): its fleet, routes and a planned timetable become the player's. */
export interface TakeOverAirline {
  type: 'TakeOverAirline';
  payload: { realId: string };
}

export interface LeaseAircraft {
  type: 'LeaseAircraft';
  airlineId: string;
  /** `summer`: only until the end of the coming IATA summer, at a higher rent (2026-12-12). */
  payload: { offerId: string; summer?: boolean };
}

/** Winter work for an aircraft (2026-12-12): park or sub-lease it for the coming IATA winter, or end a parking early. */
export interface WinterAircraft {
  type: 'WinterAircraft';
  airlineId: string;
  payload: { aircraftId: string; action: 'park' | 'sublease' | 'end' };
}

/** Share of crews on seasonal contracts (0–0.5; null = the business model's default; 2026-12-12). */
export interface SetSeasonalCrew {
  type: 'SetSeasonalCrew';
  airlineId: string;
  payload: { share: number | null };
}

export interface RouteSettings {
  /** Where the route starts (Phase 7.4): the hub (default) or a base. Fixed once the route is open. */
  originId?: string;
  aircraftId: string;
  /** Round trips per week. */
  frequency: number;
  /** Economy fare relative to the market fare, 0.5 … 1.5. */
  fareFactor: number;
  /** Premium classes' fares relative to their market fares, 0.5 … 1.5 (default: market fare). */
  classFares?: ClassFares;
  /** Detailed scheduling: the route's complete timetable (aircraftId/frequency are then taken from it). */
  flights?: FlightSpec[];
  /** Seasonal route (2026-12-10): summer or winter only, optionally between two dates; null = all year (changing a
   * route: undefined keeps its setting). */
  season?: RouteSeason | null;
  /** A freighter route (Phase 11.5b), optionally with one stop; fixed once the route is open. */
  freight?: { viaId?: string };
}

export interface OpenRoute {
  type: 'OpenRoute';
  airlineId: string;
  /** whenCrewed: opens on the day its aircraft and crews are there (2026-12-24). */
  payload: RouteSettings & { destinationId: string; whenCrewed?: boolean };
}

export interface UpdateRoute {
  type: 'UpdateRoute';
  airlineId: string;
  payload: RouteSettings & { routeId: string };
}

/** Ask an airport for an incentive deal on a route (2026-12-13). */
export interface AskIncentive {
  type: 'AskIncentive';
  airlineId: string;
  payload: { airportId: string; otherId: string };
}
/** Talks with airports (2026-12-27): ask for a growth deal, answer an offer, sign or end it. */
export interface AskGrowth { type: 'AskGrowth'; airlineId: string; payload: { airportId: string; growth: number; years: number; byHead?: boolean } }
export interface TalkToAirport { type: 'TalkToAirport'; airlineId: string; payload: { id: string } & Wish }
export interface SignGrowth { type: 'SignGrowth'; airlineId: string; payload: { id: string } }
export interface EndTalk { type: 'EndTalk'; airlineId: string; payload: { id: string } }
export interface CloseRoute {
  type: 'CloseRoute';
  airlineId: string;
  /** at: the first day without flights (announced ahead: nobody is owed compensation); null = keep the route after all. */
  payload: { routeId: string; at?: SimTime | null };
}

/** Switches the game from Simple to Detailed scheduling (one way: the timetable is kept and becomes editable). */
export interface SetScheduling {
  type: 'SetScheduling';
  airlineId: string;
  payload: { scheduling: 'detailed' };
}

/** Changes an aircraft's cabin: free before delivery, otherwise a refit in the hangar (money and days). */
export interface RefitCabin {
  type: 'RefitCabin';
  airlineId: string;
  payload: { aircraftId: string; cabin: CabinLayout };
}

/**
 * Ties the game to the real clock (one way). `now` is the real time when the player switched (commands carry their
 * time, the engine never reads the clock itself). A game behind today catches up to now; a game ahead of today keeps
 * its date and runs on at real speed.
 */
export interface AnswerJob {
  type: 'AnswerJob';
  airlineId: string;
  /** A headhunter's call: go to the interview, or end the talks (2027-01-01). */
  payload: { realId: string; yes: boolean };
}
/** What the player wants one tap away (2027-01-01). */
export interface SetPins {
  type: 'SetPins';
  airlineId: string;
  payload: { pins: string[] };
}
export interface SetLooking {
  type: 'SetLooking';
  airlineId: string;
  payload: { looking: boolean };
}
export interface SetTimeMode {
  type: 'SetTimeMode';
  airlineId: string;
  /** Between continuous time and weekly turns a game can switch at any time (2026-12-28). */
  payload: { timeMode: 'realclock'; now: SimTime } | { timeMode: 'realtime' | 'weekly' };
}

/** Fleet ownership (Phase 4.1). */
export interface OrderAircraft {
  type: 'OrderAircraft';
  airlineId: string;
  /** `fit`: the cabin becomes the type's standard; `layoutId`: one of the airline's layouts. */
  payload: { typeId: string; count: number; cabin: CabinStyle; engine?: string; fit?: PlannedCabin; layoutId?: string };
}
export interface CancelOrder {
  type: 'CancelOrder';
  airlineId: string;
  payload: { aircraftId: string };
}
/** Fleet planning: lease, buy or order one aircraft with what it is for (on arrival it replaces an aircraft or the
 * head of network plans its flights). */
export interface AcquireAircraft {
  type: 'AcquireAircraft';
  airlineId: string;
  /** `option`: firm up a purchase option (`optionId`). */
  payload: { how: 'lease' | 'buy' | 'order' | 'option' | 'auction'; offerId?: string; /** auction: the highest price to bid. */ bidUsd?: number; typeId?: string; builtYear?: number; cabin?: CabinStyle; optionId?: string; plan?: AircraftPlan; fit?: PlannedCabin };
}
/** A fleet-plan order: firm aircraft (each with what it is for) and purchase options of one type. */
export interface OrderFleet {
  type: 'OrderFleet';
  airlineId: string;
  payload: { typeId: string; cabin: CabinStyle; firm: number; options: number; plans?: (AircraftPlan | null)[]; fit?: PlannedCabin };
}
/** A cabin planned with an aircraft: a standard layout of its type, fitted before delivery (2026-12-24). */
export interface PlannedCabin {
  name: string;
  cabin: CabinLayout;
}
/** A start-up plan: several aircraft at once, each with the routes it opens on arrival. */
export interface StartupPlan {
  type: 'StartupPlan';
  airlineId: string;
  payload: {
    items: {
      how: 'lease' | 'buy';
      offerId: string;
      /** The planned type: another offer of it is taken if this one has gone. */
      typeId?: string;
      plan: AircraftPlan;
      /** The business model's cabin, fitted before delivery (free) and kept as the type's standard layout. */
      cabin?: CabinLayout;
      /** Tour operators' charter series bid for with this aircraft (leisure start-ups). */
      charters?: { tenderId: string; dep: number; priceUsd: number }[];
    }[];
  };
}
/** Firms up a purchase option. */
export interface ExerciseOption {
  type: 'ExerciseOption';
  airlineId: string;
  payload: { optionId: string };
}
export interface BuyAircraft {
  type: 'BuyAircraft';
  airlineId: string;
  payload: { offerId: string };
}
/** Used-aircraft auctions (2026-12-30): follow, inspect, bid (0 takes the bid back), a turn in the room, sell your own. */
export interface WatchLot { type: 'WatchLot'; airlineId: string; payload: { lotId: string; on: boolean } }
export interface InspectLot { type: 'InspectLot'; airlineId: string; payload: { lotId: string } }
export interface BidLot { type: 'BidLot'; airlineId: string; payload: { lotId: string; usd: number } }
export interface RoomTurn { type: 'RoomTurn'; airlineId: string; payload: { lotId: string; action: RoomAction } }
export interface SellAtAuction { type: 'SellAtAuction'; airlineId: string; payload: { aircraftId: string; reserveUsd: number } }
export interface WithdrawSale { type: 'WithdrawSale'; airlineId: string; payload: { lotId: string } }
export interface SellAircraft {
  type: 'SellAircraft';
  airlineId: string;
  payload: { aircraftId: string; scrap?: boolean };
}
export interface ReturnLease {
  type: 'ReturnLease';
  airlineId: string;
  payload: { aircraftId: string };
}
export interface ExtendLease {
  type: 'ExtendLease';
  airlineId: string;
  payload: { aircraftId: string; years: number };
}

/** Liveries (Phase 4.3): a new livery for the airline, repainting an aircraft now or with its next heavy check. */
export interface SetLivery {
  type: 'SetLivery';
  airlineId: string;
  payload: { livery: Livery };
}
export interface Repaint {
  type: 'Repaint';
  airlineId: string;
  payload: { aircraftId: string; atCheck: boolean };
}

/** Maintenance (Phase 4.2): move the next heavy check, build an own hangar at the hub. */
export interface MoveCheck {
  type: 'MoveCheck';
  airlineId: string;
  payload: { aircraftId: string; start: SimTime };
}
export interface BuildHangar {
  type: 'BuildHangar';
  airlineId: string;
  payload: { size: HangarSize };
}

/** Slots (Phase 7.2): buy them where trading is allowed, or ask for them in the next season's allocation. */
export interface BuySlots {
  type: 'BuySlots';
  airlineId: string;
  payload: { airportId: string; hours: number[] };
}
export interface RequestSlots {
  type: 'RequestSlots';
  airlineId: string;
  payload: { airportId: string; hours: number[] };
}

/** The hub on the ground (Phase 7.3): gates rented (totals), building or closing the hub lounge. */
export interface RentGates {
  type: 'RentGates';
  airlineId: string;
  /** At the hub (default) or a base. */
  payload: { contact: number; remote: number; airportId?: string };
}
/** Contact gates for 3, 5 or 10 years at a fixed rent; out of it early; an own pier; stopping or selling it (2026-12-29). */
export interface SignGateDeal {
  type: 'SignGateDeal';
  airlineId: string;
  payload: { airportId: string; contact: number; years: GateDealYears };
}
export interface EndGateDeal {
  type: 'EndGateDeal';
  airlineId: string;
  payload: { airportId: string };
}
export interface BuildPier {
  type: 'BuildPier';
  airlineId: string;
  payload: PierPlan & { airportId: string };
}
/** Own handling, transfer team, baggage system or cargo centre; giving it up; working for other airlines (2026-12-29). */
export interface BuildFacility {
  type: 'BuildFacility';
  airlineId: string;
  payload: FacilityPlan & { airportId: string };
}
/** Your word on an airport's project: for it, against it, a part of the money, or none (2026-12-29). */
export interface AirportStance {
  type: 'AirportStance';
  airlineId: string;
  payload: { workId: string; stance: WorkStance; share?: number };
}
export interface CloseFacility {
  type: 'CloseFacility';
  airlineId: string;
  payload: { id: string };
}
export interface ServeOthers {
  type: 'ServeOthers';
  airlineId: string;
  /** A facility or a hangar. */
  payload: { id: string; on: boolean };
}
export interface GivePierUp {
  type: 'GivePierUp';
  airlineId: string;
  payload: { pierId: string };
}
export interface BuildLounge {
  type: 'BuildLounge';
  airlineId: string;
  /** At the hub (default) or a base. */
  payload: { seats: number; quality: LoungeQuality; airportId?: string; features?: LoungeFeature[] };
}
/** Another size or standard, other rooms, or just renewed (2026-12-26): closed for some months. */
export interface RebuildLounge {
  type: 'RebuildLounge';
  airlineId: string;
  payload: { airportId: string; seats: number; quality: LoungeQuality; features: LoungeFeature[] };
}
/** Service training of the cabin crews, and a new uniform (2026-12-26). */
export interface SetCrewTraining {
  type: 'SetCrewTraining';
  airlineId: string;
  payload: { level: TrainingLevel };
}
export interface OrderUniform {
  type: 'OrderUniform';
  airlineId: string;
  payload: UniformDesign & { tested: boolean };
}
export interface CloseLounge {
  type: 'CloseLounge';
  airlineId: string;
  payload: { airportId: string };
}

/** Bases (Phase 7.4): open or close one, station an aircraft at the hub or a base. */
export interface OpenBase {
  type: 'OpenBase';
  airlineId: string;
  payload: { airportId: string };
}
export interface CloseBase {
  type: 'CloseBase';
  airlineId: string;
  payload: { airportId: string };
}
export interface StationAircraft {
  type: 'StationAircraft';
  airlineId: string;
  payload: { aircraftId: string; airportId: string };
}

/** Crews (Phase 8.1): hiring, training (upgrade or another type rating), letting go, pay, automatic planning. */
export interface HireCrew {
  type: 'HireCrew';
  airlineId: string;
  /** `agency`: contract crews from an agency (ready in two weeks, dearer) instead of own hires. */
  payload: { station: string; role: CrewRole; family: string | null; count: number; agency?: boolean };
}
export interface TrainCrew {
  type: 'TrainCrew';
  airlineId: string;
  payload: { station: string; kind: 'upgrade' | 'rating'; family: string; count: number; from?: { family: string; role: 'captain' | 'firstOfficer' } };
}
export interface ReleaseCrew {
  type: 'ReleaseCrew';
  airlineId: string;
  payload: { station: string; role: CrewRole; family: string | null; count: number };
}
export interface SetCrewPay {
  type: 'SetCrewPay';
  airlineId: string;
  payload: { station: string; pay: number };
}
export interface SetCrewAuto {
  type: 'SetCrewAuto';
  airlineId: string;
  payload: { auto: boolean };
}
/** Standby crews per day at a base for a licence family (crew duty limits, 2026-12-12); null = the default. */
export interface SetStandby {
  type: 'SetStandby';
  airlineId: string;
  payload: { station: string; family: string; count: number | null };
}

const wageTerms = ({ raise, years, oneOff, roster, guarantee, bonus }: WageTerms): WageTerms => ({ raise, ...(years ? { years } : {}), ...(oneOff ? { oneOff } : {}), ...(roster ? { roster } : {}), ...(guarantee ? { guarantee: true } : {}), ...(bonus ? { bonus: true } : {}) });
/** Wage talks (Phase 8.2): an offer (the raise and what comes with it), accepting the union's demand, mediation and its proposal. */
export interface OfferWage {
  type: 'OfferWage';
  airlineId: string;
  payload: { key: string } & WageTerms;
}
export interface AcceptDemand {
  type: 'AcceptDemand';
  airlineId: string;
  payload: { key: string };
}
export interface CallMediation {
  type: 'CallMediation';
  airlineId: string;
  payload: { key: string };
}
export interface AnswerProposal {
  type: 'AnswerProposal';
  airlineId: string;
  payload: { key: string; accept: boolean };
}

/** Managers (Phase 8.3): hiring and letting go heads of department, what they may decide, their proposals. */
export interface HireManager {
  type: 'HireManager';
  airlineId: string;
  payload: { candidateId: string };
}
/** A headhunter looks for heads of a department (2026-12-09). */
export interface Headhunt {
  type: 'Headhunt';
  airlineId: string;
  payload: { dept: Department };
}
/** Yearly goals and budgets (2026-12-23): how ambitious a head's goal is, approve the budget, warn a head far behind. */
export interface SetAmbition {
  type: 'SetAmbition';
  airlineId: string;
  payload: { dept: Department; ambition: Ambition };
}
export interface ApproveBudget {
  type: 'ApproveBudget';
  airlineId: string;
  payload: Record<string, never>;
}
/** The year's forecast (2026-12-24): publish it, or follow or refuse finance's change. */
export interface PublishOutlook {
  type: 'PublishOutlook';
  airlineId: string;
  payload: { stance: Stance };
}
export interface ChangeOutlook {
  type: 'ChangeOutlook';
  airlineId: string;
  payload: { follow: boolean };
}
/** The business plan (2026-12-27): up to three goals for one to three years, or dropping it. */
export interface SetPlan {
  type: 'SetPlan';
  airlineId: string;
  payload: { goals: { kind: PlanGoalKind; target: number }[]; years: number };
}
/** Aircraft deals (2026-12-27): invite makers, answer their offers, sign one, or end it. */
export interface StartCampaign { type: 'StartCampaign'; airlineId: string; payload: DealRequest }
export interface Negotiate { type: 'Negotiate'; airlineId: string; payload: { asks: DealAsks } }
export interface SignOffer { type: 'SignOffer'; airlineId: string; payload: { maker: string } }
export interface EndCampaign { type: 'EndCampaign'; airlineId: string; payload: Record<string, never> }
export interface DropPlan {
  type: 'DropPlan';
  airlineId: string;
  payload: Record<string, never>;
}
export interface WarnManager {
  type: 'WarnManager';
  airlineId: string;
  payload: { dept: Department };
}
/** Directions (2026-12-24): ask a head to lean one way (null: their own judgement), and the word after an objection. */
export interface AnswerHead {
  type: 'AnswerHead';
  airlineId: string;
  payload: { id: string; how: HeadAnswer };
}
export interface CareerMove {
  type: 'TrainHead' | 'PromoteHead' | 'ConfirmHead' | 'TrainDeputy';
  airlineId: string;
  payload: { dept: Department };
}
/** The team under a head (2026-12-24). */
export interface SetTeam {
  type: 'SetTeam';
  airlineId: string;
  payload: { dept: Department; size?: TeamSize; training?: TeamTraining };
}
export interface MoveHead {
  type: 'MoveHead';
  airlineId: string;
  payload: { dept: Department; to: Department };
}
export interface GiveDirection {
  type: 'GiveDirection';
  airlineId: string;
  payload: { dept: Department; to: Direction | null };
}
export interface SettleObjection {
  type: 'SettleObjection';
  airlineId: string;
  payload: { dept: Department; how: 'insist' | 'halfway' | 'drop' };
}
export interface FireManager {
  type: 'FireManager';
  airlineId: string;
  payload: { dept: Department };
}
export interface SetDelegation {
  type: 'SetDelegation';
  airlineId: string;
  /** With `limit`, the department's authority limit when it decides within limits (2026-12-19). */
  payload: { dept: Department; level: Delegation; limit?: AuthorityLimit };
}
export interface ApproveProposal {
  type: 'ApproveProposal';
  airlineId: string;
  /** With `optionId`, that option of a choice (else the manager's pick). */
  payload: { id: string; optionId?: string };
}
export interface DeclineProposal {
  type: 'DeclineProposal';
  airlineId: string;
  payload: { id: string };
}
/** New fares on a route (economy factor and premium classes), e.g. from the head of revenue management. */
export interface SetFares {
  type: 'SetFares';
  airlineId: string;
  /** `flightFares`: per pair id, the outbound and return flight's fares relative to the route's (1 = route fare). */
  payload: { routeId: string; fareFactor: number; classFares?: ClassFares; flightFares?: Record<string, [number, number]> };
}
/** The HR department's crew plan (hiring and training for the timetable). */
export interface RunCrewPlan {
  type: 'RunCrewPlan';
  airlineId: string;
  payload: Record<string, never>;
}

/** Fare buckets and seat limits (Phase 9.3). */
export interface SetFareBuckets {
  type: 'SetFareBuckets';
  airlineId: string;
  payload: { cls: CabinClass; buckets: FareBucket[] };
}
/** Overbooking per cabin, for the airline or one route (2026-12-12; null = back to the default / the airline's). */
export interface SetOverbooking {
  type: 'SetOverbooking';
  airlineId: string;
  payload: { routeId?: string; cls: CabinClass; level: import('../data/fares').OverbookLevel | null };
}

export interface SetBucketLimits {
  type: 'SetBucketLimits';
  airlineId: string;
  payload: { routeId: string; cls: CabinClass; limits: Record<string, number | null> };
}

/** Frequent-flyer programme (Phase 9.4): start an own one, change its rules, leave or close it. */
export interface StartLoyalty {
  type: 'StartLoyalty';
  airlineId: string;
  payload: { name: string };
}
export interface SetLoyalty {
  type: 'SetLoyalty';
  airlineId: string;
  payload: { name: string; earn: number; thresholds: Record<Tier, number>; awardShare: number; expiryMonths: number };
}
export interface LeaveLoyalty {
  type: 'LeaveLoyalty';
  airlineId: string;
  payload: Record<string, never>;
}

/** Loans, bonds and sale-and-leaseback (Phase 10.1). */
export interface TakeLoan {
  type: 'TakeLoan';
  airlineId: string;
  payload: { kind: 'bank' | 'aircraft' | 'bond'; amount: number; years: number; aircraftId?: string };
}
export interface RepayLoan {
  type: 'RepayLoan';
  airlineId: string;
  payload: { loanId: string };
}
export interface SaleLeaseback {
  type: 'SaleLeaseback';
  airlineId: string;
  payload: { aircraftId: string };
}

/** Hedging (Phase 10.2): the ladder policy, or a single deal by hand. */
export interface SetHedgePolicy {
  type: 'SetHedgePolicy';
  airlineId: string;
  payload: { policy: HedgePolicy };
}
export interface HedgeDeal {
  type: 'HedgeDeal';
  airlineId: string;
  payload: { kind: 'fuelSwap' | 'fuelCall' | 'fxForward'; monthsAhead: number; amount: number };
}

/** Shares (Phase 10.3): going public, new shares, dividends, buybacks, the player's own shares. */
export interface GoPublic {
  type: 'GoPublic';
  airlineId: string;
  payload: { share: number };
}
export interface IssueShares {
  type: 'IssueShares';
  airlineId: string;
  payload: { share: number };
}
export interface PayDividend {
  type: 'PayDividend';
  airlineId: string;
  payload: { total: number };
}
export interface BuyBack {
  type: 'BuyBack';
  airlineId: string;
  payload: { share: number };
}
export interface TradeOwnShares {
  type: 'TradeOwnShares';
  airlineId: string;
  payload: { shares: number };
}
/** Other airlines (Phase 10.5): buy (+) or sell (−) a share of a listed company; a takeover offer (euros per share);
 * merge one of a controlled company's airlines; answer a bid for the player's own airline. */
export interface TradeStake {
  type: 'TradeStake';
  airlineId: string;
  payload: { listedId: string; share: number };
}
export interface OfferTakeover {
  type: 'OfferTakeover';
  airlineId: string;
  payload: { listedId: string; price: number; minAcceptance: number };
}
export interface MergeAirline {
  type: 'MergeAirline';
  airlineId: string;
  payload: { listedId: string; memberId: string };
}
/** Business model (Phase 11.2): one lever, or a whole model. */
export interface SetLever {
  type: 'SetLever';
  airlineId: string;
  payload: { lever: Lever; value: string };
}
export interface SwitchModel {
  type: 'SwitchModel';
  airlineId: string;
  /** `fareMult`: every route's fares × this at the same time (a low-cost ticket with the extras on top). */
  payload: { model: ModelId; fareMult?: number };
}
/** Alliances and codeshares (Phase 11.1). */
export interface AllianceCommand {
  type: 'ApplyAlliance' | 'AcceptAlliance' | 'LeaveAlliance' | 'FoundAlliance' | 'InviteToAlliance' | 'RemoveFromAlliance' | 'SignCodeshare' | 'EndCodeshare';
  airlineId: string;
  payload: { alliance?: string; name?: string; partnerId?: string };
}
/** A timetable package (network planning): several routes' flights at once; with `effectiveAt`, from that day (season). */
export interface UpdateTimetable {
  type: 'UpdateTimetable';
  airlineId: string;
  /** historic: a taken-over real airline's own season schedule (its slots are historic rights, granted). partial: a whole
   * season's schedule goes ahead without the flights that no longer fit (2026-12-25), instead of failing altogether. */
  payload: { routes: { routeId: string; flights: FlightSpec[] }[]; effectiveAt?: SimTime; label?: string; historic?: boolean; partial?: boolean };
}
/** Extra flights on single dates and regular ones resting (2026-12-23). */
export interface SetDates {
  type: 'SetDates';
  airlineId: string;
  payload: DateChange;
}
/** The next season's timetable (2026-12-23): put routes' new flights into the plan, or put the plan on sale. */
export interface PlanSeason {
  type: 'PlanSeason';
  airlineId: string;
  /** start: the season's first day (else the latest open for planning). */
  payload: { routes: { routeId: string; flights: FlightSpec[] }[]; start?: SimTime };
}
export interface PublishSeason {
  type: 'PublishSeason';
  airlineId: string;
  payload: { start?: SimTime };
}
export interface AnswerBid {
  type: 'AnswerBid';
  airlineId: string;
  payload: { tender: boolean };
}

/** A joint plan (2026-12-09): several commands approved together — all happen, or none (e.g. open a base and lease the
 * aircraft stationed there). */
export interface ApplyPlan {
  type: 'ApplyPlan';
  airlineId: string;
  payload: { commands: Command[] };
}

/** Standard cabin layouts (2026-12-08): create or change one, remove it, give an aircraft one (refit now or at the
 * next heavy check; free before delivery). */
export interface LayoutCommand {
  type: 'SetLayout' | 'RemoveLayout' | 'AssignLayout' | 'RefurbishCabin';
  airlineId: string;
  payload: { id?: string; typeId?: string; name?: string; cabin?: CabinLayout; aircraftId?: string; layoutId?: string; when?: 'now' | 'atCheck' };
}

/** Ops control (2026-12-08): keep an aircraft as a spare; when ops control may wet-lease aircraft. */
export interface OccCommand {
  type: 'SetSpare' | 'SetOcc';
  airlineId: string;
  payload: { aircraftId?: string; spare?: boolean; wetLease?: 'off' | 'planned' | 'all' };
}

/** Freight (Phase 11.5a): the rate level asked for belly space (share of the market rate), for all routes or one
 * route (rate null: the route follows the airline's level again). */
export interface SetCargoRate {
  type: 'SetCargoRate';
  airlineId: string;
  payload: { rate: number | null; routeId?: string | null };
}

/** Converts an owned passenger aircraft into a freighter at a conversion shop (Phase 11.5b). */
export interface ConvertAircraft {
  type: 'ConvertAircraft';
  airlineId: string;
  payload: { aircraftId: string };
}

/** Charter (Phase 11.4): bid for a tender (price in the airline's book currency), withdraw a bid, break a contract. */
export interface CharterCommand {
  type: 'BidCharter' | 'WithdrawCharterBid' | 'BreakCharter';
  airlineId: string;
  payload: { tenderId?: string; contractId?: string; aircraftId?: string; dep?: number; price?: number };
}

/** Traffic rights (Phase 12.1): apply for a designation under a bilateral agreement (side = the airline's country or a
 * single-market state of one of its bases; other = the other country). */
export interface ApplyDesignation {
  type: 'ApplyDesignation';
  airlineId: string;
  payload: { side: string; other: string };
}

/** Hardcore realism (Phase 12.4): a Realistic game becomes Hardcore (one way). */
export interface SetRealism {
  type: 'SetRealism';
  airlineId: string;
  payload: Record<string, never>;
}

/** Noise (Phase 12.3): a hush kit for a Chapter 2 jet. */
export interface FitHushkit {
  type: 'FitHushkit';
  airlineId: string;
  payload: { aircraftId: string };
}

/** Climate (Phase 12.2): buy EU emission permits ahead; set the voluntary SAF share (0 … 0.2). */
/** Wi-Fi and entertainment on one aircraft, now or at its next heavy check (2026-12-13). */
/** Sign a cabin programme (new seats or Wi-Fi for a type), or change, pause or stop one (2026-12-26). */
export interface StartCabinProgramme {
  type: 'StartCabinProgramme';
  airlineId: string;
  payload: ProgrammeDraft;
}
export interface ChangeCabinProgramme {
  type: 'ChangeCabinProgramme';
  airlineId: string;
  payload: { id: string; rollout?: 'lines' | 'checks'; lines?: number; restSummer?: boolean; paused?: boolean; stop?: boolean };
}
export interface SetOnboard {
  type: 'SetOnboard';
  airlineId: string;
  payload: { aircraftId: string; wifi: import('../data/onboard').WifiLevel; ife: import('../data/onboard').IfeLevel; when?: 'now' | 'atCheck' };
}
/** An upgrade kit on one aircraft: now, with its next heavy check, or taking back that plan (2026-12-22). */
export interface FitUpgrade {
  type: 'FitUpgrade';
  airlineId: string;
  payload: { aircraftId: string; upgradeId: string; when: 'now' | 'atCheck' | 'cancel' };
}
/** Meals for a class and flight length, or kits and bedding for a premium class (2026-12-13). */
export interface SetService {
  type: 'SetService';
  airlineId: string;
  payload: { cls: CabinClass; band?: import('../data/onboard').Band; meal?: import('../data/onboard').MealLevel; kit?: import('../data/onboard').KitLevel };
}
/** A route's own meal for a class or kit for a premium class (2026-12-22); null = the airline's standard again. */
export interface SetRouteService {
  type: 'SetRouteService';
  airlineId: string;
  payload: { routeId: string; cls: CabinClass; meal?: import('../data/onboard').MealLevel | null; kit?: import('../data/onboard').KitLevel | null };
}
/** A ground and travel extra for a class (2026-12-22); null = typical again. */
export interface SetGround {
  type: 'SetGround';
  airlineId: string;
  payload: { extra: import('../data/ground').GroundExtra; cls: CabinClass; mode: import('../data/ground').GroundMode | null };
}
/** A paid extra on board for a class (2026-12-22); null = typical again. */
export interface SetExtra {
  type: 'SetExtra';
  airlineId: string;
  payload: { extra: import('../data/onboardSales').SaleExtra; cls: CabinClass; mode: import('../data/onboardSales').SaleMode | null };
}
/** Named products (2026-12-26). */
export interface SetProductPart {
  type: 'SetProductPart';
  airlineId: string;
  payload: { productId: string; part: Part; value: string | null };
}
/** A catering contract (2026-12-26): at the end of today's one, or as soon as possible (`early`, with a penalty). */
export interface SignCaterer {
  type: 'SignCaterer';
  airlineId: string;
  payload: { caterer: string; years: number; early?: boolean };
}
/** The cabin design aircraft get one after the other (null = stop). */
export interface SetCabinLook {
  type: 'SetCabinLook';
  airlineId: string;
  payload: { look: import('../data/cabinLook').CabinLook | null };
}
export interface CreateProduct {
  type: 'CreateProduct';
  airlineId: string;
  payload: { from: string; name: string; routeIds?: string[] };
}
export interface RenameProduct {
  type: 'RenameProduct';
  airlineId: string;
  payload: { productId: string; name: string };
}
export interface RemoveProduct {
  type: 'RemoveProduct';
  airlineId: string;
  payload: { productId: string };
}
export interface AssignProduct {
  type: 'AssignProduct';
  airlineId: string;
  payload: { productId: string; routeIds: string[] };
}
export interface ClimateCommand {
  type: 'BuyPermits' | 'SetSaf';
  airlineId: string;
  payload: { tonnes?: number; share?: number };
}

/** Own subsidiaries (Phase 11.3): found one, move money or an aircraft between the group's airlines. */
export interface FoundSubsidiary {
  type: 'FoundSubsidiary';
  airlineId: string;
  payload: FoundSubsidiaryPayload;
}
export interface TransferCapital {
  type: 'TransferCapital';
  airlineId: string;
  payload: { toId: string; amount: number };
}
export interface TransferAircraft {
  type: 'TransferAircraft';
  airlineId: string;
  payload: { aircraftId: string; toId: string };
}

export interface AskManagers {
  type: 'AskManagers';
  airlineId: string;
  payload: { idea: AskIdea };
}

/** An extraordinary management meeting (2026-12-24): the heads bring everything they have prepared today. */
export interface CallMeeting {
  type: 'CallMeeting';
  airlineId: string;
  payload: Record<string, never>;
}
/** A route planned for later (waiting for its aircraft or crews) is dropped again (2026-12-24). */
export interface DropPlannedRoute {
  type: 'DropPlannedRoute';
  airlineId: string;
  payload: { aircraftId: string; destinationId: string };
}
/** Shared posts, safety and flight operations (2026-12-24). holder null = give the post up; auto = fill all open ones. */
export interface SharePost { type: 'SharePost'; airlineId: string; payload: { post: Department; holder: Department | null } | { auto: true } }
export interface StartSafetyMeasure { type: 'SafetyMeasure'; airlineId: string; payload: { measure: SafetyMeasure } }
export interface CloseFindings { type: 'CloseFindings'; airlineId: string; payload: Record<string, never> }
export interface StartEfficientFlying { type: 'EfficientFlying'; airlineId: string; payload: Record<string, never> }

/** The crisis plan (2026-12-25): the plan the CEO chose, and parked aircraft coming back (or the plan's end). */
export interface StartCrisis { type: 'StartCrisisPlan'; airlineId: string; payload: CrisisProposal }
export interface EndCrisis { type: 'ReturnFromCrisis'; airlineId: string; payload: { aircraft: string[]; end: boolean } }

/** Marketing campaigns (2026-12-30). */
export interface BookCampaign { type: 'BookCampaign'; airlineId: string; payload: CampaignSpec }
/** Fares down with a rival's sale on these routes until it ends; none = back to normal (2026-12-30). */
export interface MatchRival { type: 'MatchRival'; airlineId: string; payload: { id: string; routeIds: string[] } }
/** The credit card with the airline's name (2026-12-31). */
export interface AskBanks { type: 'AskBanks'; airlineId: string; payload: Record<string, never> }
export interface AskMore { type: 'AskMore'; airlineId: string; payload: { offerId: string; what: 'cents' | 'signing' | 'guarantee' } }
export interface SignCard { type: 'SignCard'; airlineId: string; payload: { offerId: string } }
export interface DropCardOffers { type: 'DropCardOffers'; airlineId: string; payload: Record<string, never> }
export interface SetCardPerks { type: 'SetCardPerks'; airlineId: string; payload: { perks: CardPerks } }
export interface SellPointsAhead { type: 'SellPointsAhead'; airlineId: string; payload: { usd: number } }
export interface EndCard { type: 'EndCard'; airlineId: string; payload: Record<string, never> }
/** The airline's own holiday company (2026-12-31). */
export interface FoundHolidays { type: 'FoundHolidays'; airlineId: string; payload: { name: string } }
export interface SetHolidays { type: 'SetHolidays'; airlineId: string; payload: HolidaySettings }
export interface SignBeds { type: 'SignBeds'; airlineId: string; payload: { airportId: string; season: SimTime; beds: number } }
export interface CloseHolidays { type: 'CloseHolidays'; airlineId: string; payload: Record<string, never> }
export interface StopCampaign { type: 'StopCampaign'; airlineId: string; payload: { id: string } }

/** The own training centre (2026-12-31): building, simulators, hours for others, cadets, pilot school. */
export type TrainingCommand = { airlineId: string } & (
  | { type: 'BuildTraining'; payload: { airportId: string; bays: Bays; sims: { family: string; used?: boolean }[] } }
  | { type: 'BuySimulator'; payload: { family: string; used?: boolean } }
  | { type: 'SellSimulator'; payload: { id: string } }
  | { type: 'ExtendTraining'; payload: Record<string, never> }
  | { type: 'SellTraining'; payload: Record<string, never> }
  | { type: 'SetSimHours'; payload: { others?: boolean; price?: HourPrice } }
  | { type: 'StartClass'; payload: { station: string; family: string; size: ClassSize; pay: CadetPay } }
  | { type: 'StopClass'; payload: { id: string } }
  | { type: 'OpenSchool'; payload: Record<string, never> }
  | { type: 'CloseSchool'; payload: Record<string, never> }
);
/** Leasing out own aircraft (2027-01-01). */
export type LeaseOutCommand = { airlineId: string } & (
  | { type: 'OfferLease'; payload: { aircraftId: string; rent: RentLevel; years: LeaseYears } }
  | { type: 'StopLeaseOffer'; payload: { aircraftId: string } }
  | { type: 'AskLessee'; payload: { aircraftId: string; offerId: string; what: 'rent' | 'deposit' } }
  | { type: 'SignLeaseOut'; payload: { aircraftId: string; offerId: string } }
  | { type: 'AnswerLessee'; payload: { id: string; yes: boolean } }
  | { type: 'SellLeased'; payload: { id: string } }
);
export type Command = LeaseOutCommand | TrainingCommand | AirportStance | BuildFacility | CloseFacility | ServeOthers | SignGateDeal | EndGateDeal | BuildPier | GivePierUp | RebuildLounge | SetCrewTraining | OrderUniform | SignCaterer | SetCabinLook | StartCabinProgramme | ChangeCabinProgramme | SetProductPart | CreateProduct | RenameProduct | RemoveProduct | AssignProduct | StartCrisis | EndCrisis | PublishOutlook | ChangeOutlook | SharePost | StartSafetyMeasure | CloseFindings | StartEfficientFlying | CallMeeting | DropPlannedRoute | SetTeam | AnswerHead | CareerMove | MoveHead | GiveDirection | SettleObjection | SetAmbition | ApproveBudget | WarnManager | PlanSeason | PublishSeason | SetDates | SetOnboard | FitUpgrade | SetService | SetRouteService | SetGround | SetExtra | AskIncentive | AskManagers | WinterAircraft | SetSeasonalCrew | SetRealism | FitHushkit | ClimateCommand | ApplyDesignation | ConvertAircraft | SetCargoRate | ApplyPlan | LayoutCommand | OccCommand | CharterCommand | FoundSubsidiary | TransferCapital | TransferAircraft | StartupPlan | AcquireAircraft | OrderFleet | ExerciseOption | SetLever | SwitchModel | UpdateTimetable | AllianceCommand | TradeStake | OfferTakeover | MergeAirline | AnswerBid | GoPublic | IssueShares | PayDividend | BuyBack | TradeOwnShares | SetHedgePolicy | HedgeDeal | TakeLoan | RepayLoan | SaleLeaseback | StartLoyalty | SetLoyalty | LeaveLoyalty | SetFareBuckets | SetBucketLimits | SetOverbooking | HireManager | Headhunt | FireManager | SetDelegation | ApproveProposal | DeclineProposal | SetFares | RunCrewPlan | OfferWage | AcceptDemand | CallMediation | AnswerProposal | HireCrew | TrainCrew | ReleaseCrew | SetCrewPay | SetCrewAuto | SetStandby | OpenBase | CloseBase | StationAircraft | RentGates | BuildLounge | CloseLounge | BuySlots | RequestSlots | TakeOverAirline | SetLivery | Repaint | MoveCheck | BuildHangar | OrderAircraft | CancelOrder | BuyAircraft | SellAircraft | ReturnLease | ExtendLease | SetTimeMode | FoundAirline | LeaseAircraft | OpenRoute | UpdateRoute | CloseRoute | SetScheduling | RefitCabin
  | SetPlan
  | AnswerJob
  | SetLooking
  | SetPins
  | DropPlan
  | WatchLot
  | InspectLot
  | BidLot
  | RoomTurn
  | SellAtAuction
  | WithdrawSale
  | StartCampaign
  | BookCampaign
  | StopCampaign
  | AskBanks
  | AskMore
  | SignCard
  | DropCardOffers
  | SetCardPerks
  | SellPointsAhead
  | EndCard
  | FoundHolidays
  | SetHolidays
  | SignBeds
  | CloseHolidays
  | MatchRival
  | Negotiate
  | SignOffer
  | EndCampaign
  | AskGrowth
  | TalkToAirport
  | SignGrowth
  | EndTalk;

export const FARE_FACTOR_RANGE = [0.5, 1.5] as const;

/** The fare factors allowed between two airports now: before deregulation only small deviations (Phase 5.3). */
export function fareRange(state: GameState, from: { country: string }, to: { country: string }): readonly [number, number] {
  return regulatedRange(from.country, to.country, toDate(state.time)) ?? FARE_FACTOR_RANGE;
}
export const MAX_FREQUENCY = 84;

export type CommandError =
  | DealError
  | AuctionError
  | TalkError
  | CateringError
  | LookError
  | ProductError
  | CrisisError
  | 'noSeasonPlan'
  | PostError
  | SafetyError
  | BudgetError
  | OutlookError
  | DirectionError
  | CareerError
  | TeamError
  | 'seasonClash'
  | DateError
  | 'dismissed'
  | 'jobUnknown'
  | 'jobNotNow'
  | 'airportUnknown'
  | 'alreadyAsked'
  | 'notYetAvailable'
  | 'notForType'
  | 'invalid'
  | WinterError
  | 'notSummer'
  | 'standbyInvalid'
  | RightsError
  | DesignationError
  | 'rightsCap'
  | 'nightQuota'
  | 'alreadyHardcore'
  | 'noiseBanned'
  | 'noiseNight'
  | 'noHushkit'
  | 'noUpgrade'
  | 'tonnesInvalid'
  | 'notEts'
  | 'safInvalid'
  | 'notDetailed'
  | 'seasonInvalid'
  | 'nameLength'
  | 'iataFormat'
  | 'icaoFormat'
  | 'codeTaken'
  | 'colorFormat'
  | 'hubUnknown'
  | 'capitalInvalid'
  | 'airlineUnknown'
  | 'offerGone'
  | 'insufficientCash'
  | 'airportUnknown'
  | 'sameAirport'
  | 'routeExists'
  | 'routeUnknown'
  | 'aircraftUnknown'
  | 'frequencyInvalid'
  | 'fareInvalid'
  | 'range'
  | 'runwayOrigin'
  | 'runwayDestination'
  | 'etops'
  | 'aircraftBusy'
  | 'alreadyDetailed'
  | 'alreadyRealClock'
  | 'inRefit'
  | 'cabinUnchanged'
  | 'freightRoute'
  | ConversionError
  | CabinError
  | FleetError
  | MaintError
  | LiveryError
  | RepaintError
  | ScheduleError
  | TakeoverError
  | 'noSlot'
  | 'notTradable'
  | 'noGate'
  | 'gatesUnavailable'
  | 'gatesNeeded'
  | 'gateDeal'
  | 'baseGates'
  | GateError
  | FacilityError
  | WorkError
  | CrewServiceError
  | CampaignError
  | HolidayError
  | CardError
  | TrainingError
  | LeaseOutError
  | RivalAdError
  | 'loungeInvalid'
  | 'loungeClosed'
  | 'loungeExists'
  | 'loungeUnknown'
  | 'originNotBase'
  | 'aircraftElsewhere'
  | BaseError
  | CrewError
  | UnionError
  | ManagerError
  | FareError
  | LoyaltyError
  | DebtError
  | HedgeError
  | ShareError
  | InvestError
  | AllianceError
  | BusinessError
  | GroupError
  | CharterError
  | LayoutError
  | CabinProgrammeError
  | 'needsProgramme'
  | 'charterRoute'
  | 'noCertificate'
  | PlanError;

/** A failed command can say more: the airport and hours without a free slot (Phase 7.2). */
export type CommandResult = { ok: true; id?: string } | { ok: false; error: CommandError; slots?: SlotShortfall; rights?: { side: string; other: string; allowed: number; used: number }; nightQuota?: { airport: string; movements: number; allowedMovements: number; qc: number; allowedQc: number } };

const fail = (error: CommandError): CommandResult => ({ ok: false, error });

/**
 * Applies a timetable change, then takes the slots it needs (Phase 7.2). Without free slots at a coordinated airport
 * the change is undone and the result names the airport and the hours.
 */
function withSlots(state: GameState, world: EngineWorld, airlineId: string, change: () => CommandResult): CommandResult {
  ensureSlots(state, world);
  ensureHubFacilities(state, world);
  const airline = state.airlines[airlineId];
  const before = {
    routes: clonePlain(state.routes),
    flights: clonePlain(state.flights),
    slots: clonePlain(state.slots),
    gates: airline?.gates ? { ...airline.gates } : undefined,
    messages: state.messages.length,
    next: state.nextId,
  };
  // Traffic rights (Phase 12.1): flights a week used under each bilateral agreement before the change.
  ensureRights(state, world);
  const rightsBefore = airline ? usageNow(state, world, airline) : new Map<string, number>();
  ensureNightQuota(state, world);
  const quotaBefore = airline ? quotaUsage(state, world, airline) : new Map();
  const nightHeld = airline?.nightQuota ? clonePlain(airline.nightQuota) : undefined;
  const undo = (result: CommandResult): CommandResult => {
    state.routes = before.routes;
    state.flights = before.flights;
    state.slots = before.slots;
    if (airline && before.gates) airline.gates = before.gates;
    state.messages.length = before.messages;
    state.nextId = before.next;
    return result;
  };
  const result = change();
  if (!result.ok) return result;
  const over = airline ? capExceeded(state, world, airline, rightsBefore) : null;
  if (over) return undo({ ok: false, error: 'rightsCap', rights: over });
  // Night quotas (Phase 12.3).
  const night = airline ? quotaExceeded(state, world, airline, quotaBefore) : null;
  if (night) {
    if (airline) {
      if (nightHeld) airline.nightQuota = nightHeld;
      else delete airline.nightQuota;
    }
    return undo({ ok: false, error: 'nightQuota', nightQuota: night });
  }
  let shortfall = acquireSlots(state, world, airlineId);
  if (shortfall) {
    // Flights that were short of a slot before the change don't stop it (2026-12-22).
    const now = { routes: state.routes, flights: state.flights };
    Object.assign(state, { routes: before.routes, flights: before.flights });
    const needed = slotNeeds(state, world, airlineId);
    Object.assign(state, now);
    shortfall = acquireSlots(state, world, airlineId, needed);
  }
  if (shortfall) return undo({ ok: false, error: 'noSlot', slots: shortfall });
  // Enough gates at the hub for the busiest moment (remote stands are rented as needed, Phase 7.3).
  if (!ensureGates(state, world, airlineId)) return undo(fail('noGate'));
  if (airline && state.options.scheduling === 'detailed') {
    const touched = changedRoutes(state, airline, before);
    if (clashesWithPlan(state, world, airline, touched)) return undo({ ok: false, error: 'seasonClash' });
  }
  // Tickets already sold for flights that changed (2026-12-23): moved, refunded, paid for.
  if (airline && state.bookings && state.options.scheduling === 'detailed') changedTickets(state, world, airline, before);
  // The HR department starts hiring for the new flights at once (Phase 8.1).
  ensureCrew(state, world);
  if (airline?.crew?.auto) planCrew(state, world, airlineId);
  return result;
}

/** A new aircraft on its way: the HR department starts hiring and training its crews at once (they take up to 13 weeks). */
/** An aircraft with a plan was bought: what must start now for its routes. */
function preparePlan(state: GameState, world: EngineWorld, airlineId: string, a: Aircraft): void {
  const plan = a.plan;
  const owner = state.airlines[airlineId];
  if (!plan || !owner) return;
  // Designations its routes need are asked for now, so the answers come before it arrives (Phase 12.1).
  const station = world.airportById.get(plan.station ?? owner.hubId);
  if (station && plan.destinations?.length) applyForRoutes(state, world, owner, station, plan.destinations);
  // HR plans its crews now (station, family) so they are there when it arrives.
  if (plan.station !== owner.hubId) a.baseId = plan.station;
  planCrewsAhead(state, world, airlineId, { ok: true, id: a.id });
}

/** What auctions need from here: a registration, and the preparations for an aircraft won. */
export const auctionHire = (state: GameState, world: EngineWorld): Hire => ({
  newRegistration: (c) => newRegistration(state, c),
  arrived: (airlineId, id) => {
    const a = state.aircraft[id];
    if (a?.plan) preparePlan(state, world, airlineId, a);
    else planCrewsAhead(state, world, airlineId, { ok: true, id });
  },
});

function planCrewsAhead(state: GameState, world: EngineWorld, airlineId: string, result: CommandResult): CommandResult {
  if (!result.ok) return result;
  ensureCrew(state, world);
  if (state.airlines[airlineId]?.crew?.auto) planCrew(state, world, airlineId);
  return result;
}

export function applyCommand(state: GameState, world: EngineWorld, command: Command): CommandResult {
  const r = carryOut(state, world, command);
  if (r.ok && 'airlineId' in command) rememberProduct(state.airlines[command.airlineId], command, state.time, (id) => state.aircraft[id]?.typeId);
  return r;
}

function carryOut(state: GameState, world: EngineWorld, command: Command): CommandResult {
  // A dismissed CEO decides nothing any more (Phase 10.4).
  if (state.dismissed) return fail('dismissed');
  switch (command.type) {
    case 'FoundAirline': {
      const r = foundAirline(state, world, command.payload);
      // Its owners: the founder and the investors (Phase 10.3), and their board (Phase 10.4).
      if (r.ok) {
        if (command.payload.model && r.id) startModel(state.airlines[r.id]!, command.payload.model);
        ensureEquity(state);
        ensureBoard(state);
        // The founders' start-up plans wait in the inbox (Management).
        ensureMgmt(state, world);
        if (r.id) startupPlans(state, world, state.airlines[r.id]!);
      }
      return r;
    }
    case 'TakeOverAirline': {
      const r = takeOver(state, world, command.payload.realId);
      if (r.ok) {
        ensureEquity(state);
        ensureBoard(state);
      }
      return r.ok ? { ok: true, id: r.result.airlineId } : fail(r.error);
    }
    case 'StartupPlan': {
      // Every aircraft of the plan that can still be had (an offer may have gone): leased or bought with its routes.
      let first: CommandResult = fail('offerGone');
      for (const item of command.payload.items) {
        // A planned offer that has gone is replaced by another of the type (AcquireAircraft); if none is left, a message
        // says what is missing (2026-12-20: a start-up got 1 of its 3 aircraft and nobody said so).
        const r = applyCommand(state, world, { type: 'AcquireAircraft', airlineId: command.airlineId, payload: { how: item.how, offerId: item.offerId, ...(item.typeId ? { typeId: item.typeId } : {}), plan: item.plan } });
        if (!r.ok)
          postMessage(state, { airlineId: command.airlineId, kind: 'planPartMissing', level: 'caution', params: { type: item.typeId ? getAircraftType(item.typeId).name : '', routes: (item.plan?.destinations ?? []).map((d) => world.airportById.get(d)?.iata ?? d).join(', '), reason: r.error ?? '' } });
        if (r.ok && !first.ok) first = r;
        else if (!r.ok && !first.ok) first = r;
        const a = r.ok && r.id ? state.aircraft[r.id] : undefined;
        if (!a) continue;
        // The model's cabin as the type's standard layout, fitted now (free before delivery).
        if (item.cabin) adoptCabin(state, state.airlines[command.airlineId]!, a, { name: `${getAircraftType(a.typeId).name} ${cabinCode(item.cabin)}`, cabin: item.cabin });
        for (const c of item.charters ?? []) placeBid(state, world, c.tenderId, { airlineId: command.airlineId, aircraftId: a.id, dep: c.dep, priceUsd: c.priceUsd });
      }
      return first;
    }
    case 'AcquireAircraft': {
      const { how, typeId, cabin, plan } = command.payload;
      let offerId = command.payload.offerId;
      // Its main route is taken by now — flown, or planned for another aircraft on its way (2026-12-24): the plan no
      // longer holds, so the proposal goes instead of an aircraft arriving without work.
      const planner = state.airlines[command.airlineId];
      const main = plan?.destinations?.[0];
      if (planner && main && (plan.reason === 'newRoute' || plan.reason === 'growth')) {
        const from = plan.station ?? planner.hubId;
        if (comingDestinations(state, planner.id, from).has(main) || Object.values(state.routes).some((r) => r.airlineId === planner.id && !r.charter && !r.freight && r.originId === from && r.destinationId === main)) return fail('routeExists');
      }
      // The offer has gone since the proposal was made (another airline took it): the same type from another lessor or
      // seller, the cheapest first (2026-12-20), not much older than the one chosen (2026-12-24).
      if (how === 'auction') {
        const e = planner ? placeAuctionBid(state, planner, offerId ?? '', command.payload.bidUsd ?? 0, { ...(plan ? { plan } : {}), ...(command.payload.fit ? { fit: command.payload.fit } : {}) }) : 'airlineUnknown';
        return e ? fail(e) : { ok: true };
      }
      const list = how === 'lease' ? state.market.offers : how === 'buy' ? state.market.sales : undefined;
      if (list && typeId && offerId && !list.some((o) => o.id === offerId)) {
        const price = (o: (typeof list)[number]) => ('priceUsd' in o ? o.priceUsd : convert(o.monthlyRent, 'USD', state.fx).amount);
        const alike = (list as (typeof list)[number][]).filter((o) => o.typeId === typeId && o.expiresAt > state.time && o.builtYear >= (command.payload.builtYear ?? 0) - 3).sort((x, y) => price(x) - price(y));
        offerId = alike[0]?.id ?? offerId;
      }
      const sub: Command =
        how === 'option'
          ? { type: 'ExerciseOption', airlineId: command.airlineId, payload: { optionId: command.payload.optionId ?? '' } }
          : how === 'order'
          ? { type: 'OrderAircraft', airlineId: command.airlineId, payload: { typeId: typeId ?? '', count: 1, cabin: cabin ?? 'single' } }
          : { type: how === 'lease' ? 'LeaseAircraft' : 'BuyAircraft', airlineId: command.airlineId, payload: { offerId: offerId ?? '' } };
      if (how === 'order' && !typeId) return fail('notOrderable');
      const r = applyCommand(state, world, sub);
      const a = r.ok && r.id ? state.aircraft[r.id] : undefined;
      if (a && command.payload.fit && state.airlines[command.airlineId]) adoptCabin(state, state.airlines[command.airlineId]!, a, command.payload.fit);
      if (a && plan) {
        a.plan = plan;
        preparePlan(state, world, command.airlineId, a);
      }
      return r;
    }
    case 'LeaseAircraft':
      return planCrewsAhead(state, world, command.airlineId, leaseAircraft(state, world, command.airlineId, command.payload.offerId, command.payload.summer));
    case 'AskManagers': {
      const r = askManagers(state, world, command.airlineId, command.payload.idea);
      return 'error' in r ? fail(r.error as CommandError) : { ok: true, id: r.id };
    }
    case 'WinterAircraft': {
      const { aircraftId, action } = command.payload;
      const error =
        action === 'park' ? parkForWinter(state, world, command.airlineId, aircraftId) : action === 'sublease' ? subleaseForWinter(state, world, command.airlineId, aircraftId) : endWinter(state, command.airlineId, aircraftId);
      return error ? fail(error) : { ok: true };
    }
    case 'SetSeasonalCrew': {
      const error = setSeasonalShare(state, command.airlineId, command.payload.share);
      return error ? fail(error) : { ok: true };
    }
    case 'FoundSubsidiary': {
      const r = foundSubsidiary(state, world, command.airlineId, command.payload);
      if ('error' in r) return fail(r.error);
      // Its heads of department can be hired at once; the founding team plans its first aircraft from about three months
      // before the certificate (fleet planning).
      ensureMgmt(state, world);
      return { ok: true, id: r.id };
    }
    case 'TransferCapital': {
      const error = transferCapital(state, command.airlineId, command.payload.toId, command.payload.amount);
      return error ? fail(error) : { ok: true };
    }
    case 'TransferAircraft': {
      if (state.aircraft[command.payload.aircraftId]?.airlineId !== command.airlineId) return fail('aircraftUnknown');
      const error = transferAircraft(state, command.payload.aircraftId, command.payload.toId);
      if (error) return fail(error);
      ensureCrew(state, world);
      for (const id of [command.airlineId, command.payload.toId]) if (state.airlines[id]?.crew?.auto) planCrew(state, world, id);
      return { ok: true };
    }
    case 'DropPlannedRoute': {
      const a = state.aircraft[command.payload.aircraftId];
      const i = a?.airlineId === command.airlineId ? (a.plan?.destinations?.indexOf(command.payload.destinationId) ?? -1) : -1;
      if (!a || i < 0) return fail('routeUnknown');
      keepRoutes(a, a.plan!.destinations!.map((_, k) => k).filter((k) => k !== i));
      return { ok: true };
    }
    case 'OpenRoute':
      // A new subsidiary flies once its air operator certificate is there (Phase 11.3).
      if (!certified(state.airlines[command.airlineId], state.time)) return fail('noCertificate');
      if (command.payload.whenCrewed) {
        const { whenCrewed: _when, ...route } = command.payload;
        void _when;
        const now: Command = { ...command, payload: route };
        const ids = new Set(route.flights?.length ? route.flights.map((f) => f.aircraftId) : [route.aircraftId]);
        const a = state.aircraft[[...ids][0]!];
        const airline = state.airlines[command.airlineId]!;
        if (ids.size > 1 || !a || a.airlineId !== airline.id || route.freight) return applyCommand(state, world, now);
        if (comingDestinations(state, airline.id, route.originId ?? airline.hubId).has(route.destinationId)) return fail('routeExists');
        const sim = lightCopy(state);
        const tried = applyCommand(sim, world, now);
        if (!tried.ok) return tried;
        if (a.status === 'active' && (!airline.crew || crewsFit(state, sim, world, airline.id))) return applyCommand(state, world, now);
        if (a.plan?.replaces) return fail('aircraftBusy');
        const ready = crewsReady(state, sim, world, airline).at;
        planRoute(airline, a, route, a.status === 'active' ? Math.min(ready, state.time + 15 * MINUTES_PER_DAY) : undefined);
        if (a.status === 'active') {
          const iata = (id: string) => world.airportById.get(id)?.iata ?? id;
          postMessage(state, { airlineId: airline.id, kind: 'planWaitsCrews', level: 'info', params: { registration: a.registration, routes: `${iata(route.originId ?? airline.hubId)}–${iata(route.destinationId)}`, date: ready } });
        }
        return planCrewsAhead(state, world, airline.id, { ok: true });
      }
      {
        const opened = stamp(state, withSlots(state, world, command.airlineId, () => openRoute(state, world, command.airlineId, command.payload)), null, true);
        // Airport incentives both ends offer are signed with the new route (2026-12-13).
        if (opened.ok && opened.id && state.routes[opened.id]) signIncentives(state, world, state.routes[opened.id]!);
        return opened;
      }
    case 'AskGrowth':
    case 'TalkToAirport':
    case 'SignGrowth':
    case 'EndTalk': {
      const airline = state.airlines[command.airlineId];
      if (!airline) return fail('airlineUnknown');
      const error =
        command.type === 'AskGrowth'
          ? askGrowth(state, world, airline, command.payload)
          : command.type === 'TalkToAirport'
            ? talkToAirport(state, world, airline, command.payload.id, command.payload)
            : command.type === 'SignGrowth'
              ? signGrowth(state, world, airline, command.payload.id)
              : endTalk(state, airline, command.payload.id);
      return error ? fail(error) : { ok: true };
    }
    case 'AskIncentive': {
      const error = askIncentive(state, world, command.airlineId, command.payload.airportId, command.payload.otherId);
      return error ? fail(error) : { ok: true };
    }
    case 'SetLever':
    case 'SwitchModel': {
      if (!state.airlines[command.airlineId]) return fail('airlineUnknown');
      const error =
        command.type === 'SetLever'
          ? setLever(state, world, command.airlineId, command.payload.lever, command.payload.value as never)
          : switchModel(state, world, command.airlineId, command.payload.model);
      if (error) return fail(error);
      const mult = command.type === 'SwitchModel' ? command.payload.fareMult : undefined;
      if (mult && mult > 0 && mult !== 1) {
        for (const r of Object.values(state.routes)) {
          if (r.airlineId !== command.airlineId) continue;
          const from = world.airportById.get(r.originId);
          const to = world.airportById.get(r.destinationId);
          if (!from || !to) continue;
          const [lo, hi] = fareRange(state, from, to);
          const k = (f: number) => Math.round(Math.min(Math.min(FARE_FACTOR_RANGE[1], hi), Math.max(Math.max(FARE_FACTOR_RANGE[0], lo), f * mult)) * 100) / 100;
          applyCommand(state, world, { type: 'SetFares', airlineId: command.airlineId, payload: { routeId: r.id, fareFactor: k(r.fareFactor), classFares: Object.fromEntries(Object.entries(r.classFares ?? {}).map(([c, v]) => [c, k(v ?? 1)])) } } as Command);
        }
      }
      return { ok: true };
    }
    case 'UpdateTimetable': {
      const airline = state.airlines[command.airlineId];
      if (!airline) return fail('airlineUnknown');
      const { effectiveAt, label } = command.payload;
      const partial = !!command.payload.partial;
      const routes = partial ? command.payload.routes.filter((r) => state.routes[r.routeId]) : command.payload.routes;
      const historic = !!command.payload.historic && !!airline.realId;
      if (effectiveAt !== undefined && effectiveAt > state.time) {
        if (routes.some((r) => state.routes[r.routeId]?.airlineId !== airline.id)) return fail('routeUnknown');
        if (routes.some((r) => state.routes[r.routeId]?.charter)) return fail('charterRoute');
        // For the next season: into the season plan (2026-12-23).
        if (seasonsOpen(state.time).includes(effectiveAt)) return planSeason(state, world, airline.id, routes, historic, effectiveAt, partial);
        return planPackage(state, world, airline.id, { at: effectiveAt, routes, label: label ?? '', ...(historic ? { historic } : {}) });
      }
      if (routes.some((r) => state.routes[r.routeId]?.charter)) return fail('charterRoute');
      return stamp(
        state,
        withSlots(state, world, command.airlineId, () => {
          const r = applyPackage(state, world, command.airlineId, routes);
          // The real airline flies these every year: its slots for them are historic rights (renewed each season).
          if (r.ok && historic) grantHistoricSlots(state, world, airline.id);
          return r;
        }),
        routes.map((r) => r.routeId),
        false,
      );
    }
    case 'StartCrisisPlan':
      return startCrisisPlan(state, world, command.airlineId, command.payload);
    case 'ReturnFromCrisis':
      return returnFromCrisis(state, world, command.airlineId, command.payload.aircraft, command.payload.end);
    case 'PlanSeason':
      return planSeason(state, world, command.airlineId, command.payload.routes, false, command.payload.start);
    case 'PublishSeason':
      return publishSeason(state, world, command.airlineId, command.payload.start);
    case 'SetDates': {
      const error = applyDates(state, world, command.airlineId, command.payload);
      return error ? fail(error) : { ok: true };
    }
    case 'ApplyPlan': {
      // All or nothing: the game as it was comes back if one step fails.
      const before = clonePlain(state);
      let last: CommandResult = { ok: true };
      for (const c of command.payload.commands) {
        last = applyCommand(state, world, c);
        if (!last.ok) {
          for (const k of Object.keys(state) as (keyof GameState)[]) delete state[k];
          Object.assign(state, before);
          return last;
        }
      }
      return last;
    }
    case 'SetLayout': {
      const p = command.payload;
      const r = setLayout(state, command.airlineId, { ...(p.id ? { id: p.id } : {}), typeId: p.typeId ?? '', name: p.name ?? '', cabin: p.cabin ?? [] });
      return 'error' in r ? fail(r.error) : { ok: true, id: r.id };
    }
    case 'RemoveLayout': {
      const error = removeLayout(state, command.airlineId, command.payload.id ?? '');
      return error ? fail(error) : { ok: true };
    }
    case 'AssignLayout': {
      const airline = state.airlines[command.airlineId];
      const a = state.aircraft[command.payload.aircraftId ?? ''];
      if (!airline) return fail('airlineUnknown');
      if (!a || a.airlineId !== airline.id) return fail('aircraftUnknown');
      const l = airline.layouts?.find((x) => x.id === command.payload.layoutId);
      if (!l) return fail('layoutUnknown');
      if (l.typeId !== a.typeId) return fail('wrongType');
      a.layoutId = l.id;
      delete a.refitAtCheck;
      if (layoutStatus(airline, a) === 'standard') return { ok: true, id: a.id };
      if (a.status === 'delivering') {
        refitNow(state, a, l);
        return { ok: true, id: a.id };
      }
      if (unapprovedSeats(state, airline, a.typeId, l.cabin).length) return fail('needsProgramme');
      if (command.payload.when === 'atCheck') {
        a.refitAtCheck = true;
        return { ok: true, id: a.id };
      }
      if (inRefit(a, state.time)) return fail('inRefit');
      if (grounded(a, state.time)) return fail('inCheck');
      const quote = refitQuote(getAircraftType(a.typeId), a.cabin, l.cabin, priceLevelAt(state.time));
      if (airline.cash.amount < convert(money(quote.costUsd, 'USD'), airline.currency, state.fx).amount) return fail('insufficientCash');
      const r = refitNow(state, a, l);
      postMessage(state, { airlineId: airline.id, kind: 'refitStarted', level: 'caution', params: { registration: a.registration, cabin: cabinCode(l.cabin), days: r.days, amount: Math.round(convert(money(r.costUsd, 'USD'), airline.currency, state.fx).amount), currency: airline.currency, until: a.refitUntil ?? state.time } });
      return { ok: true, id: a.id };
    }
    case 'RefurbishCabin': {
      const airline = state.airlines[command.airlineId];
      const a = state.aircraft[command.payload.aircraftId ?? ''];
      if (!airline) return fail('airlineUnknown');
      if (!a || a.airlineId !== airline.id || a.status !== 'active') return fail('aircraftUnknown');
      const when = command.payload.when === 'now' ? 'now' : 'atCheck';
      if (when === 'now') {
        if (inRefit(a, state.time)) return fail('inRefit');
        if (grounded(a, state.time)) return fail('inCheck');
        const q = refurbishQuote(getAircraftType(a.typeId), a.cabin, priceLevelAt(state.time));
        if (airline.cash.amount < convert(money(q.costUsd, 'USD'), airline.currency, state.fx).amount) return fail('insufficientCash');
      }
      const r = refurbishCabin(state, airline, a, when);
      if (r) postMessage(state, { airlineId: airline.id, kind: 'refitStarted', level: 'caution', params: { registration: a.registration, cabin: cabinCode(a.cabin), days: r.days, amount: Math.round(convert(money(r.costUsd, 'USD'), airline.currency, state.fx).amount), currency: airline.currency, until: a.refitUntil ?? state.time } });
      return { ok: true, id: a.id };
    }
    case 'SetSpare': {
      const a = state.aircraft[command.payload.aircraftId ?? ''];
      if (!a || a.airlineId !== command.airlineId) return fail('aircraftUnknown');
      if (command.payload.spare) {
        if (pairsOfAircraft(state, a.id).length) return fail('aircraftHasFlights');
        if (acmiContractOf(state, a.id)) return fail('aircraftOnAcmi');
        a.spare = true;
      } else delete a.spare;
      return { ok: true };
    }
    case 'ConvertAircraft': {
      const r = convertAircraft(state, command.airlineId, command.payload.aircraftId);
      return r.ok ? { ok: true } : fail(r.error);
    }
    case 'SetCargoRate': {
      const airline = state.airlines[command.airlineId];
      if (!airline) return fail('airlineUnknown');
      const { rate, routeId } = command.payload;
      if (routeId && state.routes[routeId]?.airlineId !== airline.id) return fail('routeUnknown');
      if (rate === null) {
        if (!routeId) return fail('fareInvalid');
        clearCargoRate(airline, routeId);
        return { ok: true };
      }
      if (!validRate(rate)) return fail('fareInvalid');
      setCargoRate(airline, rate, routeId);
      return { ok: true };
    }
    case 'SetOcc': {
      const airline = state.airlines[command.airlineId];
      const mode = command.payload.wetLease;
      if (!airline) return fail('airlineUnknown');
      if (mode !== 'off' && mode !== 'planned' && mode !== 'all') return fail('delegationInvalid');
      airline.occ = { wetLease: mode };
      return { ok: true };
    }
    case 'FitHushkit': {
      const error = fitHushkit(state, command.airlineId, command.payload.aircraftId);
      return error ? fail(error) : { ok: true };
    }
    case 'BuyPermits': {
      const error = buyPermits(state, command.airlineId, command.payload.tonnes ?? 0);
      return error ? fail(error) : { ok: true };
    }
    case 'StartCabinProgramme': {
      const r = startCabinProgramme(state, command.airlineId, command.payload);
      return 'error' in r ? fail(r.error) : { ok: true, id: r.id };
    }
    case 'ChangeCabinProgramme': {
      const error = changeCabinProgramme(state, command.airlineId, command.payload);
      return error ? fail(error) : { ok: true };
    }
    case 'SetOnboard': {
      const p = command.payload;
      const by = state.airlines[command.airlineId];
      const on = state.aircraft[p.aircraftId];
      if (by && on?.airlineId === by.id && !fitProblem(state, on, p) && wifiNeedsProgramme(state, by, on, targetHardware(state, by, on, p))) return fail('needsProgramme');
      const error = setOnboard(state, command.airlineId, p.aircraftId, { wifi: p.wifi, ife: p.ife }, p.when ?? 'now');
      return error ? fail(error) : { ok: true };
    }
    case 'FitUpgrade': {
      const error = fitUpgrade(state, command.airlineId, command.payload);
      return error ? fail(error) : { ok: true };
    }
    case 'SetService': {
      const error = setService(state, command.airlineId, command.payload);
      return error ? fail(error) : { ok: true };
    }
    case 'SetGround': {
      const error = setGround(state, command.airlineId, command.payload);
      return error ? fail(error) : { ok: true };
    }
    case 'SetExtra': {
      const error = setExtra(state, command.airlineId, command.payload);
      return error ? fail(error) : { ok: true };
    }
    case 'SetRouteService': {
      const error = setRouteService(state, command.airlineId, command.payload);
      return error ? fail(error) : { ok: true };
    }
    case 'SetProductPart': {
      const error = setProductPart(state, command.airlineId, command.payload);
      return error ? fail(error) : { ok: true };
    }
    case 'SignCaterer': {
      const error = signCaterer(state, world, command.airlineId, command.payload);
      return error ? fail(error) : { ok: true };
    }
    case 'SetCabinLook': {
      const error = setCabinLook(state, command.airlineId, command.payload.look);
      return error ? fail(error) : { ok: true };
    }
    case 'CreateProduct': {
      const r = createProduct(state, command.airlineId, command.payload);
      return typeof r === 'string' ? fail(r) : { ok: true, id: r.id };
    }
    case 'RenameProduct': {
      const error = renameProduct(state, command.airlineId, command.payload);
      return error ? fail(error) : { ok: true };
    }
    case 'RemoveProduct': {
      const error = removeProduct(state, command.airlineId, command.payload.productId);
      return error ? fail(error) : { ok: true };
    }
    case 'AssignProduct': {
      const error = assignProduct(state, command.airlineId, command.payload);
      return error ? fail(error) : { ok: true };
    }
    case 'SetSaf': {
      const error = setSaf(state, command.airlineId, command.payload.share ?? 0);
      return error ? fail(error) : { ok: true };
    }
    case 'ApplyDesignation': {
      const error = applyDesignation(state, world, command.airlineId, command.payload.side, command.payload.other);
      if (error) return fail(error);
      postMessage(state, { airlineId: command.airlineId, kind: 'designationApplied', level: 'info', params: { side: command.payload.side, other: command.payload.other } });
      return { ok: true };
    }
    case 'BidCharter':
    case 'WithdrawCharterBid':
    case 'BreakCharter': {
      const airline = state.airlines[command.airlineId];
      if (!airline) return fail('airlineUnknown');
      const p = command.payload;
      const toUsd = (state.fx.USD ?? 1) / (state.fx[airline.currency] ?? 1);
      const error =
        command.type === 'BidCharter'
          ? placeBid(state, world, p.tenderId ?? '', { airlineId: airline.id, ...(p.aircraftId ? { aircraftId: p.aircraftId } : {}), ...(p.dep !== undefined ? { dep: p.dep } : {}), priceUsd: (p.price ?? 0) * toUsd })
          : command.type === 'WithdrawCharterBid'
            ? withdrawBid(state, p.tenderId ?? '', airline.id)
            : breakContract(state, p.contractId ?? '', airline.id);
      return error ? fail(error) : { ok: true };
    }
    case 'UpdateRoute':
      if (state.routes[command.payload.routeId]?.charter) return fail('charterRoute');
      return stamp(state, withSlots(state, world, command.airlineId, () => updateRoute(state, world, command.airlineId, command.payload)), [command.payload.routeId], true);
    case 'BuySlots': {
      if (!state.airlines[command.airlineId]) return fail('airlineUnknown');
      const error = buySlots(state, world, command.airlineId, command.payload.airportId, command.payload.hours);
      return error ? fail(error) : { ok: true };
    }
    case 'HireCrew':
    case 'TrainCrew':
    case 'ReleaseCrew':
    case 'SetCrewPay':
    case 'SetCrewAuto': {
      const airline = state.airlines[command.airlineId];
      if (!airline) return fail('airlineUnknown');
      ensureCrew(state, world);
      const error =
        command.type === 'HireCrew'
          ? command.payload.agency
            ? hireAgency(state, command.airlineId, command.payload.station, command.payload.role, command.payload.family, command.payload.count)
            : hireCrew(state, world, command.airlineId, command.payload.station, command.payload.role, command.payload.family, command.payload.count)
          : command.type === 'TrainCrew'
            ? trainCrew(state, command.airlineId, command.payload.station, command.payload.kind, command.payload.family, command.payload.count, command.payload.from)
            : command.type === 'ReleaseCrew'
              ? releaseCrew(state, world, command.airlineId, command.payload.station, command.payload.role, command.payload.family, command.payload.count)
              : command.type === 'SetCrewPay'
                ? setCrewPay(state, command.airlineId, command.payload.station, command.payload.pay)
                : ((airline.crew!.auto = command.payload.auto),
                  airline.mgmt && (airline.mgmt.delegation.flightops = command.payload.auto ? 'auto' : 'approve'),
                  command.payload.auto && planCrew(state, world, command.airlineId),
                  null);
      return error ? fail(error) : { ok: true };
    }
    case 'SetStandby': {
      if (!state.airlines[command.airlineId]) return fail('airlineUnknown');
      ensureCrew(state, world);
      const error = setStandby(state, command.airlineId, command.payload.station, command.payload.family, command.payload.count);
      if (!error && state.airlines[command.airlineId]!.crew?.auto) planCrew(state, world, command.airlineId);
      return error ? fail(error as CommandError) : { ok: true };
    }
    case 'AnswerHead':
    case 'TrainHead':
    case 'PromoteHead':
    case 'ConfirmHead':
    case 'TrainDeputy':
    case 'SetTeam':
    case 'MoveHead': {
      const airline = state.airlines[command.airlineId];
      if (!airline) return fail('airlineUnknown');
      ensureMgmt(state, world);
      const error =
        command.type === 'AnswerHead' ? answerHead(state, airline, command.payload.id, command.payload.how)
        : command.type === 'TrainHead' ? trainHead(state, airline, command.payload.dept)
        : command.type === 'ConfirmHead' ? confirmHead(state, airline, command.payload.dept)
        : command.type === 'TrainDeputy' ? trainDeputy(state, airline, command.payload.dept)
        : command.type === 'SetTeam' ? setTeam(state, world, airline, command.payload.dept, (command as SetTeam).payload.size, (command as SetTeam).payload.training)
        : command.type === 'PromoteHead' ? promoteHead(state, airline, command.payload.dept)
        : moveHead(state, airline, command.payload.dept, (command as MoveHead).payload.to);
      return error ? fail(error) : { ok: true };
    }
    case 'GiveDirection':
    case 'SettleObjection': {
      const airline = state.airlines[command.airlineId];
      if (!airline) return fail('airlineUnknown');
      ensureMgmt(state, world);
      const error = command.type === 'GiveDirection' ? giveDirection(state, world, airline, command.payload.dept, command.payload.to) : settleObjection(state, airline, command.payload.dept, command.payload.how);
      return error ? fail(error) : { ok: true };
    }
    case 'PublishOutlook':
    case 'ChangeOutlook': {
      const airline = state.airlines[command.airlineId];
      if (!airline) return fail('airlineUnknown');
      const error = command.type === 'PublishOutlook' ? publishOutlook(state, world, airline, command.payload.stance) : changeOutlook(state, world, airline, command.payload.follow);
      return error ? fail(error) : { ok: true };
    }
    case 'StartCampaign':
    case 'Negotiate':
    case 'EndCampaign': {
      const airline = state.airlines[command.airlineId];
      if (!airline) return fail('airlineUnknown');
      const error = command.type === 'StartCampaign' ? startCampaign(state, airline, command.payload) : command.type === 'Negotiate' ? negotiate(state, airline, command.payload.asks) : walkAway(state, airline);
      return error ? fail(error) : { ok: true };
    }
    case 'WatchLot':
    case 'InspectLot':
    case 'BidLot':
    case 'SellAtAuction':
    case 'WithdrawSale': {
      const airline = state.airlines[command.airlineId];
      if (!airline) return fail('airlineUnknown');
      const error =
        command.type === 'WatchLot' ? watchLot(state, command.payload.lotId, command.payload.on)
        : command.type === 'InspectLot' ? inspectLot(state, airline, command.payload.lotId)
        : command.type === 'BidLot' ? placeAuctionBid(state, airline, command.payload.lotId, command.payload.usd)
        : command.type === 'SellAtAuction' ? sellAtAuction(state, airline, command.payload.aircraftId, command.payload.reserveUsd)
        : withdrawSale(state, airline, command.payload.lotId);
      return error ? fail(error) : { ok: true };
    }
    case 'RoomTurn': {
      const airline = state.airlines[command.airlineId];
      if (!airline) return fail('airlineUnknown');
      const r = roomTurn(state, world, airline, command.payload.lotId, command.payload.action, auctionHire(state, world));
      return typeof r === 'string' ? fail(r) : { ok: true, ...(r.ids[0] ? { id: r.ids[0] } : {}) };
    }
    case 'SetPlan':
    case 'DropPlan': {
      const airline = state.airlines[command.airlineId];
      if (!airline) return fail('airlineUnknown');
      const error = command.type === 'SetPlan' ? setPlan(state, world, airline, command.payload.goals, command.payload.years) : dropPlan(state, airline);
      return error ? fail(error) : { ok: true };
    }
    case 'SetAmbition':
    case 'ApproveBudget':
    case 'WarnManager': {
      const airline = state.airlines[command.airlineId];
      if (!airline) return fail('airlineUnknown');
      const error = command.type === 'SetAmbition' ? setAmbition(airline, command.payload.dept, command.payload.ambition) : command.type === 'ApproveBudget' ? approveBudget(state, airline) : warnManager(state, airline, command.payload.dept);
      return error ? fail(error) : { ok: true };
    }
    case 'CallMeeting': {
      const airline = state.airlines[command.airlineId];
      if (!airline) return fail('airlineUnknown');
      release(state, airline, true);
      recheckInbox(state, world, airline);
      return { ok: true };
    }
    case 'SharePost':
    case 'SafetyMeasure':
    case 'CloseFindings':
    case 'EfficientFlying': {
      const airline = state.airlines[command.airlineId];
      if (!airline) return fail('airlineUnknown');
      ensureMgmt(state, world);
      const error =
        command.type === 'SharePost'
          ? 'auto' in command.payload
            ? (shareAllPosts(state, airline), null)
            : sharePost(state, airline, command.payload.post, command.payload.holder)
          : command.type === 'SafetyMeasure'
            ? startMeasure(state, airline, command.payload.measure)
            : command.type === 'CloseFindings'
              ? closeFindings(state, airline)
              : startEfficientFlying(state, airline);
      return error ? fail(error) : { ok: true };
    }
    case 'HireManager':
    case 'Headhunt':
    case 'FireManager':
    case 'SetDelegation':
    case 'ApproveProposal':
    case 'DeclineProposal': {
      const airline = state.airlines[command.airlineId];
      if (!airline) return fail('airlineUnknown');
      ensureMgmt(state, world);
      if (command.type === 'ApproveProposal') {
        const r = approveProposal(state, world, command.airlineId, command.payload.id, command.payload.optionId);
        return r ? fail(r.error as CommandError) : { ok: true };
      }
      const error =
        command.type === 'HireManager'
          ? hireManager(state, world, command.airlineId, command.payload.candidateId)
          : command.type === 'Headhunt'
            ? startHeadhunt(state, world, command.airlineId, command.payload.dept)
          : command.type === 'FireManager'
            ? fireManager(state, world, command.airlineId, command.payload.dept)
            : command.type === 'SetDelegation'
              ? (setDelegation(state, command.airlineId, command.payload.dept, command.payload.level, command.payload.limit) ??
                (command.payload.dept === 'flightops' && (command.payload.level === 'auto' || command.payload.level === 'limits') && airline.crew ? (planCrew(state, world, command.airlineId), null) : null))
              : declineProposal(state, command.airlineId, command.payload.id);
      return error ? fail(error) : { ok: true };
    }
    case 'ApplyAlliance':
    case 'AcceptAlliance':
    case 'LeaveAlliance':
    case 'FoundAlliance':
    case 'InviteToAlliance':
    case 'RemoveFromAlliance':
    case 'SignCodeshare':
    case 'EndCodeshare': {
      if (!state.airlines[command.airlineId]) return fail('airlineUnknown');
      const id = command.airlineId;
      const p = command.payload;
      const error =
        command.type === 'ApplyAlliance'
          ? applyToAlliance(state, world, id, p.alliance ?? '')
          : command.type === 'AcceptAlliance'
            ? acceptInvitation(state, id)
            : command.type === 'LeaveAlliance'
              ? leaveAlliance(state, world, id)
              : command.type === 'FoundAlliance'
                ? foundAlliance(state, world, id, p.name ?? '')
                : command.type === 'InviteToAlliance'
                  ? inviteToAlliance(state, world, id, p.partnerId ?? '')
                  : command.type === 'RemoveFromAlliance'
                    ? removeFromAlliance(state, world, id, p.partnerId ?? '')
                    : command.type === 'SignCodeshare'
                      ? signCodeshare(state, world, id, p.partnerId ?? '')
                      : endCodeshare(state, world, id, p.partnerId ?? '');
      return error ? fail(error) : { ok: true };
    }
    case 'TradeStake':
    case 'OfferTakeover':
    case 'MergeAirline':
    case 'AnswerBid': {
      if (!state.airlines[command.airlineId]) return fail('airlineUnknown');
      const error =
        command.type === 'TradeStake'
          ? tradeStake(state, world, command.airlineId, command.payload.listedId, command.payload.share)
          : command.type === 'OfferTakeover'
            ? offerTakeover(state, world, command.airlineId, command.payload.listedId, command.payload.price, command.payload.minAcceptance)
            : command.type === 'MergeAirline'
              ? mergeAirline(state, world, command.airlineId, command.payload.listedId, command.payload.memberId)
              : answerBid(state, command.airlineId, command.payload.tender);
      return error ? fail(error) : { ok: true };
    }
    case 'GoPublic':
    case 'IssueShares':
    case 'PayDividend':
    case 'BuyBack':
    case 'TradeOwnShares': {
      if (!state.airlines[command.airlineId]) return fail('airlineUnknown');
      ensureEquity(state);
      const p = command.payload as { share?: number; total?: number; shares?: number };
      const error =
        command.type === 'GoPublic'
          ? goPublic(state, command.airlineId, p.share!)
          : command.type === 'IssueShares'
            ? issueShares(state, command.airlineId, p.share!)
            : command.type === 'PayDividend'
              ? payDividend(state, command.airlineId, p.total!)
              : command.type === 'BuyBack'
                ? buyBack(state, command.airlineId, p.share!)
                : tradeOwnShares(state, command.airlineId, p.shares!);
      return error ? fail(error) : { ok: true };
    }
    case 'SetHedgePolicy':
    case 'HedgeDeal': {
      if (!state.airlines[command.airlineId]) return fail('airlineUnknown');
      const error =
        command.type === 'SetHedgePolicy'
          ? setHedgePolicy(state, world, command.airlineId, command.payload.policy)
          : hedgeDeal(state, world, command.airlineId, command.payload.kind, command.payload.monthsAhead, command.payload.amount);
      return error ? fail(error) : { ok: true };
    }
    case 'TakeLoan':
    case 'RepayLoan':
    case 'SaleLeaseback': {
      if (!state.airlines[command.airlineId]) return fail('airlineUnknown');
      const error =
        command.type === 'TakeLoan'
          ? takeLoan(state, command.airlineId, command.payload.kind, command.payload.amount, command.payload.years, command.payload.aircraftId)
          : command.type === 'RepayLoan'
            ? repayLoan(state, command.airlineId, command.payload.loanId)
            : saleLeaseback(state, command.airlineId, command.payload.aircraftId);
      return error ? fail(error) : { ok: true };
    }
    case 'StartLoyalty':
    case 'SetLoyalty':
    case 'LeaveLoyalty': {
      if (!state.airlines[command.airlineId]) return fail('airlineUnknown');
      const error =
        command.type === 'StartLoyalty'
          ? startProgramme(state, command.airlineId, command.payload.name)
          : command.type === 'SetLoyalty'
            ? setProgramme(state, command.airlineId, command.payload)
            : leaveProgramme(state, command.airlineId);
      return error ? fail(error) : { ok: true };
    }
    case 'SetFareBuckets':
    case 'SetBucketLimits': {
      if (!state.airlines[command.airlineId]) return fail('airlineUnknown');
      const error =
        command.type === 'SetFareBuckets'
          ? setFareBuckets(state, command.airlineId, command.payload.cls, command.payload.buckets)
          : setBucketLimits(state, command.airlineId, command.payload.routeId, command.payload.cls, command.payload.limits);
      return error ? fail(error) : { ok: true };
    }
    case 'SetOverbooking': {
      const error = setOverbooking(state, command.airlineId, command.payload.routeId, command.payload.cls, command.payload.level);
      return error ? fail(error) : { ok: true };
    }
    case 'SetFares': {
      const route = state.routes[command.payload.routeId];
      if (!route || route.airlineId !== command.airlineId) return fail('routeUnknown');
      if (route.charter) return fail('charterRoute');
      if (route.freight) return fail('freightRoute');
      const from = world.airportById.get(route.originId);
      const to = world.airportById.get(route.destinationId);
      if (!from || !to) return fail('airportUnknown');
      const [low, high] = fareRange(state, from, to);
      const fares = [command.payload.fareFactor, ...Object.values(command.payload.classFares ?? {})];
      if (!fares.every((f) => Number.isFinite(f) && f >= Math.max(0.5, low) - 1e-9 && f <= Math.min(1.5, high) + 1e-9)) return fail('fareInvalid');
      // Each flight's own level: −30 … +30 % (before deregulation only within the official band).
      const flightFares = Object.entries(command.payload.flightFares ?? {});
      const [fLow, fHigh] = [Math.max(FLIGHT_FARE_RANGE[0], low), Math.min(FLIGHT_FARE_RANGE[1], high)];
      for (const [pairId, pf] of flightFares) {
        if (state.flights[pairId]?.routeId !== route.id) return fail('routeUnknown');
        if (!pf.every((f) => Number.isFinite(f) && f >= fLow - 1e-9 && f <= fHigh + 1e-9)) return fail('fareInvalid');
      }
      route.fareFactor = command.payload.fareFactor;
      if (command.payload.classFares) route.classFares = { ...route.classFares, ...command.payload.classFares };
      for (const [pairId, pf] of flightFares) {
        const pair = state.flights[pairId]!;
        if (pf[0] === 1 && pf[1] === 1) delete pair.fares;
        else pair.fares = [pf[0], pf[1]];
      }
      route.faresAt = state.time;
      return { ok: true, id: route.id };
    }
    case 'RunCrewPlan': {
      if (!state.airlines[command.airlineId]?.crew) return fail('airlineUnknown');
      planCrew(state, world, command.airlineId);
      return { ok: true };
    }
    case 'OfferWage':
    case 'AcceptDemand':
    case 'CallMediation':
    case 'AnswerProposal': {
      if (!state.airlines[command.airlineId]) return fail('airlineUnknown');
      ensureLabour(state, world);
      const key = command.payload.key;
      const error =
        command.type === 'OfferWage'
          ? offerWage(state, world, command.airlineId, key, wageTerms(command.payload))
          : command.type === 'AcceptDemand'
            ? acceptDemand(state, world, command.airlineId, key)
            : command.type === 'CallMediation'
              ? callMediation(state, command.airlineId, key)
              : answerProposal(state, world, command.airlineId, key, command.payload.accept);
      return error ? fail(error) : { ok: true };
    }
    case 'OpenBase':
    case 'CloseBase':
    case 'StationAircraft': {
      if (!state.airlines[command.airlineId]) return fail('airlineUnknown');
      const error =
        command.type === 'OpenBase'
          ? openBase(state, world, command.airlineId, command.payload.airportId)
          : command.type === 'CloseBase'
            ? closeBase(state, command.airlineId, command.payload.airportId)
            : stationAircraft(state, command.airlineId, command.payload.aircraftId, command.payload.airportId);
      return error ? fail(error) : { ok: true };
    }
    case 'RentGates': {
      if (!state.airlines[command.airlineId]) return fail('airlineUnknown');
      ensureHubFacilities(state, world);
      const error = setGates(state, world, command.airlineId, command.payload.contact, command.payload.remote, command.payload.airportId);
      return error ? fail(error) : { ok: true };
    }
    case 'AirportStance': {
      if (!state.airlines[command.airlineId]) return fail('airlineUnknown');
      const error = setStance(state, command.airlineId, command.payload.workId, command.payload.stance, command.payload.share);
      return error ? fail(error) : { ok: true };
    }
    case 'OfferLease':
    case 'StopLeaseOffer':
    case 'AskLessee':
    case 'SignLeaseOut':
    case 'AnswerLessee':
    case 'SellLeased': {
      const airline = state.airlines[command.airlineId];
      if (!airline) return fail('airlineUnknown');
      const error = ((): LeaseOutError | null => {
        switch (command.type) {
          case 'OfferLease': return offerLease(state, world, airline, command.payload);
          case 'StopLeaseOffer': return stopLeaseOffer(airline, command.payload.aircraftId);
          case 'AskLessee': return askLessee(state, airline, command.payload);
          case 'SignLeaseOut': return signLeaseOut(state, world, airline, command.payload.aircraftId, command.payload.offerId);
          case 'AnswerLessee': return answerLessee(state, world, airline, command.payload.id, command.payload.yes);
          default: return sellLeased(state, airline, command.payload.id);
        }
      })();
      return error ? fail(error) : { ok: true };
    }
    case 'BuildTraining':
    case 'BuySimulator':
    case 'SellSimulator':
    case 'ExtendTraining':
    case 'SellTraining':
    case 'SetSimHours':
    case 'StartClass':
    case 'StopClass':
    case 'OpenSchool':
    case 'CloseSchool': {
      const id = command.airlineId;
      if (!state.airlines[id]) return fail('airlineUnknown');
      const error = ((): TrainingError | null => {
        switch (command.type) {
          case 'BuildTraining': return buildCentre(state, world, id, command.payload);
          case 'BuySimulator': return buySimulator(state, id, command.payload);
          case 'SellSimulator': return sellSimulator(state, id, command.payload.id);
          case 'ExtendTraining': return extendCentre(state, id);
          case 'SellTraining': return sellCentre(state, id);
          case 'SetSimHours': return setHours(state, id, command.payload);
          case 'StartClass': return startClass(state, world, id, command.payload);
          case 'StopClass': return stopClass(state, id, command.payload.id);
          case 'OpenSchool': return openSchool(state, id);
          default: return closeSchool(state, id);
        }
      })();
      return error ? fail(error) : { ok: true };
    }
    case 'BuildFacility':
    case 'CloseFacility':
    case 'ServeOthers': {
      if (!state.airlines[command.airlineId]) return fail('airlineUnknown');
      ensureHubFacilities(state, world);
      const id = command.airlineId;
      const error =
        command.type === 'BuildFacility'
          ? buildFacility(state, world, id, command.payload.airportId, command.payload)
          : command.type === 'CloseFacility'
            ? closeFacility(state, id, command.payload.id)
            : serveOthers(state, id, command.payload.id, command.payload.on);
      return error ? fail(error) : { ok: true };
    }
    case 'SignGateDeal':
    case 'EndGateDeal':
    case 'BuildPier':
    case 'GivePierUp': {
      if (!state.airlines[command.airlineId]) return fail('airlineUnknown');
      ensureHubFacilities(state, world);
      const id = command.airlineId;
      const error =
        command.type === 'SignGateDeal'
          ? signGateDeal(state, world, id, command.payload.airportId, command.payload.contact, command.payload.years)
          : command.type === 'EndGateDeal'
            ? endGateDeal(state, id, command.payload.airportId)
            : command.type === 'BuildPier'
              ? buildPier(state, world, id, command.payload.airportId, command.payload)
              : givePierUp(state, world, id, command.payload.pierId);
      return error ? fail(error) : { ok: true };
    }
    case 'BuildLounge': {
      if (!state.airlines[command.airlineId]) return fail('airlineUnknown');
      const error = buildLounge(state, world, command.airlineId, command.payload.seats, command.payload.quality, command.payload.airportId, command.payload.features);
      return error ? fail(error) : { ok: true };
    }
    case 'RebuildLounge': {
      if (!state.airlines[command.airlineId]) return fail('airlineUnknown');
      const { airportId, ...plan } = command.payload;
      const error = rebuildLounge(state, world, command.airlineId, airportId, plan);
      return error ? fail(error) : { ok: true };
    }
    case 'SetCrewTraining': {
      const error = setTraining(state, command.airlineId, command.payload.level);
      return error ? fail(error) : { ok: true };
    }
    case 'BookCampaign': {
      if (!state.airlines[command.airlineId]) return fail('airlineUnknown');
      const r = bookCampaign(state, world, command.airlineId, command.payload);
      return 'error' in r ? fail(r.error) : { ok: true, id: r.id };
    }
    case 'AskBanks':
    case 'AskMore':
    case 'SignCard':
    case 'DropCardOffers':
    case 'SetCardPerks':
    case 'SellPointsAhead':
    case 'EndCard': {
      const id = command.airlineId;
      if (!state.airlines[id]) return fail('airlineUnknown');
      const run = (): CardError | null => {
        switch (command.type) {
          case 'AskBanks': return askBanks(state, world, id);
          case 'AskMore': return askMore(state, id, command.payload.offerId, command.payload.what);
          case 'SignCard': return signCard(state, id, command.payload.offerId);
          case 'DropCardOffers': return dropTender(state, id);
          case 'SetCardPerks': return setCardPerks(state, id, command.payload.perks);
          case 'SellPointsAhead': return sellAhead(state, id, command.payload.usd);
          case 'EndCard': return endCard(state, id);
        }
      };
      const error = run();
      return error ? fail(error) : { ok: true };
    }
    case 'FoundHolidays':
    case 'SetHolidays':
    case 'SignBeds':
    case 'CloseHolidays': {
      const id = command.airlineId;
      if (!state.airlines[id]) return fail('airlineUnknown');
      const error =
        command.type === 'FoundHolidays'
          ? foundHolidays(state, world, id, command.payload.name)
          : command.type === 'SetHolidays'
            ? setHolidays(state, id, command.payload)
            : command.type === 'SignBeds'
              ? signBeds(state, world, id, command.payload.airportId, command.payload.season, command.payload.beds)
              : closeHolidays(state, id);
      return error ? fail(error) : { ok: true };
    }
    case 'StopCampaign': {
      if (!state.airlines[command.airlineId]) return fail('airlineUnknown');
      const error = stopCampaign(state, command.airlineId, command.payload.id);
      return error ? fail(error) : { ok: true };
    }
    case 'MatchRival': {
      if (!state.airlines[command.airlineId]) return fail('airlineUnknown');
      const error = matchRival(state, world, command.airlineId, command.payload.id, command.payload.routeIds);
      return error ? fail(error) : { ok: true };
    }
    case 'OrderUniform': {
      const error = orderUniform(state, command.airlineId, command.payload);
      return error ? fail(error) : { ok: true };
    }
    case 'CloseLounge': {
      if (!state.airlines[command.airlineId]) return fail('airlineUnknown');
      const error = closeLounge(state, command.airlineId, command.payload.airportId);
      return error ? fail(error) : { ok: true };
    }
    case 'RequestSlots':
      if (!state.airlines[command.airlineId]) return fail('airlineUnknown');
      requestSlots(state, world, command.payload.airportId, command.payload.hours);
      return { ok: true };
    case 'CloseRoute':
      if (state.routes[command.payload.routeId]?.charter) return fail('charterRoute');
      if (command.payload.at !== undefined) {
        const { routeId, at } = command.payload;
        const route = state.routes[routeId];
        const airline = state.airlines[command.airlineId];
        if (!route || !airline || route.airlineId !== airline.id) return fail('routeUnknown');
        if (at === null) delete route.closesAt;
        else if (at <= state.time) return fail('dateInvalid');
        else {
          route.closesAt = at;
          settleChanges(state, world, airline, rebook(state, world, airline, [routeId]));
        }
        return { ok: true };
      }
      {
        const closed = closeRoute(state, world, command.airlineId, command.payload.routeId);
        // Leaving early: deals are paid back for the years not flown (2026-12-13).
        if (closed.ok) routeClosed(state, world, command.payload.routeId);
        return closed;
      }
    case 'SetScheduling':
      if (state.options.scheduling === 'detailed') return fail('alreadyDetailed');
      if (!state.airlines[command.airlineId]) return fail('airlineUnknown');
      makeDetailed(state);
      return { ok: true };
    case 'OrderFleet':
    case 'SignOffer':
    case 'ExerciseOption': {
      const airline = state.airlines[command.airlineId];
      const country = world.airportById.get(airline?.hubId ?? '')?.country ?? 'XX';
      const reg = (c: string) => newRegistration(state, c);
      if (command.type === 'ExerciseOption') return planCrewsAhead(state, world, command.airlineId, exerciseOption(state, command.airlineId, command.payload.optionId, reg, country));
      let deal: { plans?: (AircraftPlan | null)[]; fit?: PlannedCabin };
      let r: ReturnType<typeof orderFleet>;
      if (command.type === 'SignOffer') {
        if (!airline) return fail('airlineUnknown');
        const s = signOffer(state, airline, command.payload.maker, reg, country);
        if (!s.ok) return fail(s.error);
        r = s;
        deal = { ...(s.campaign.plans ? { plans: s.campaign.plans } : {}), ...(s.offer.fit ? { fit: s.offer.fit } : {}) };
      } else {
        const { typeId, cabin, firm, options } = command.payload;
        r = orderFleet(state, command.airlineId, { typeId, cabin, firm, options }, reg, country);
        deal = command.payload;
      }
      // Each firm aircraft knows what it is for (the aircraft it replaces, or growth).
      if (r.ok) (r.ids ?? []).forEach((id, i) => {
        const plan = deal.plans?.[i];
        if (plan && state.aircraft[id]) state.aircraft[id]!.plan = plan;
        if (deal.fit && airline && state.aircraft[id]) adoptCabin(state, airline, state.aircraft[id]!, deal.fit);
      });
      return planCrewsAhead(state, world, command.airlineId, r.ok ? { ok: true, ...(r.id ? { id: r.id } : {}) } : r);
    }
    case 'OrderAircraft':
    case 'BuyAircraft': {
      const airline = state.airlines[command.airlineId];
      const country = world.airportById.get(airline?.hubId ?? '')?.country ?? 'XX';
      const reg = (c: string) => newRegistration(state, c);
      const before = new Set(command.type === 'OrderAircraft' ? Object.keys(state.aircraft) : []);
      const got = planCrewsAhead(
        state,
        world,
        command.airlineId,
        command.type === 'OrderAircraft' ? orderAircraft(state, command.airlineId, command.payload, reg, country) : buyAircraft(state, command.airlineId, command.payload.offerId, reg, country),
      );
      if (got.ok && airline && command.type === 'OrderAircraft' && (command.payload.fit || command.payload.layoutId))
        for (const a of Object.values(state.aircraft)) {
          if (before.has(a.id) || a.airlineId !== airline.id) continue;
          if (command.payload.fit) adoptCabin(state, airline, a, command.payload.fit);
          else if (airline.layouts?.some((l) => l.id === command.payload.layoutId && l.typeId === a.typeId)) {
            a.layoutId = command.payload.layoutId;
            layoutOnDelivery(state, a, true);
          }
        }
      return got;
    }
    case 'CancelOrder':
      return cancelOrder(state, world, command.airlineId, command.payload.aircraftId);
    case 'SellAircraft':
      // An aircraft securing a loan can't be sold until the loan is repaid (Phase 10.1).
      if (state.airlines[command.airlineId]?.loans?.some((l) => l.aircraftId === command.payload.aircraftId)) return fail('aircraftPledged');
      return disposeAircraft(state, world, command.airlineId, command.payload.aircraftId, command.payload.scrap ? 'scrap' : 'sell');
    case 'ReturnLease':
      return returnLeased(state, world, command.airlineId, command.payload.aircraftId, true);
    case 'ExtendLease':
      return extendLease(state, command.airlineId, command.payload.aircraftId, command.payload.years);
    case 'AnswerJob': {
      const error = answerJob(state, command.payload.realId, command.payload.yes);
      return error ? fail(error) : { ok: true };
    }
    case 'SetPins':
      setPins(state, command.payload.pins);
      return { ok: true };
    case 'SetLooking':
      setLooking(state, command.payload.looking);
      return { ok: true };
    case 'SetTimeMode':
      if (state.options.timeMode === 'realclock') return fail('alreadyRealClock');
      if (!state.airlines[command.airlineId]) return fail('airlineUnknown');
      state.options.timeMode = command.payload.timeMode;
      if (command.payload.timeMode !== 'realclock') return { ok: true };
      state.options.clockOffset = Math.max(0, state.time - command.payload.now);
      return { ok: true };
    case 'SetRealism': {
      if (!state.airlines[command.airlineId]) return fail('airlineUnknown');
      const error = switchToHardcore(state);
      return error ? fail(error) : { ok: true };
    }
    case 'SetLivery':
      return setLivery(state, command.airlineId, command.payload.livery);
    case 'Repaint':
      return repaint(state, command.airlineId, command.payload.aircraftId, command.payload.atCheck);
    case 'MoveCheck':
      return moveCheck(state, world, command.airlineId, command.payload.aircraftId, command.payload.start);
    case 'BuildHangar':
      return buildHangar(state, command.airlineId, command.payload.size);
    case 'RefitCabin':
      return refitCabin(state, command.airlineId, command.payload.aircraftId, command.payload.cabin);
  }
}

/**
 * Starting capital for a startup, in the hub country's currency, rounded to a headline figure. The choices are in
 * today's euros; a historical game gets the same buying power in the money of its year (`priceLevel` = then-year
 * dollars per today's dollar).
 */
export function startingCapital(fx: FxRates, capitalEur: number, currency: string, priceLevel = 1): Money {
  if (priceLevel === 1) return money(roundNice(convert(money(capitalEur, 'EUR'), currency, fx).amount), currency);
  const usd = capitalEur * (ECB_RATES.USD ?? 1) * priceLevel;
  return money(roundNice(convert(money(usd, 'USD'), currency, fx).amount), currency);
}

/** The currency a new airline keeps its books in: the hub country's money of the time (if its rate is known). */
export function bookCurrencyAt(state: GameState, country: string): string {
  const currency = currencyAt(country, toDate(state.time));
  return state.fx[currency] ? currency : 'USD';
}

function foundAirline(state: GameState, world: EngineWorld, p: FoundAirline['payload']): CommandResult {
  const name = p.name.trim();
  if (name.length < 2 || name.length > 40) return fail('nameLength');
  // Designators: IATA style = 2 characters (letters/digits, not two digits); ICAO = 3 letters.
  const iata = p.iata.trim().toUpperCase();
  const icao = p.icao.trim().toUpperCase();
  if (!/^[A-Z0-9]{2}$/.test(iata) || /^\d\d$/.test(iata)) return fail('iataFormat');
  if (!/^[A-Z]{3}$/.test(icao)) return fail('icaoFormat');
  const airlines = Object.values(state.airlines);
  if (airlines.some((a) => a.iata === iata || a.icao === icao)) return fail('codeTaken');
  if (![p.primary, p.secondary].every((c) => /^#[0-9a-f]{6}$/i.test(c))) return fail('colorFormat');
  const hub = world.airportById.get(p.hubId);
  if (!hub) return fail('hubUnknown');
  if (!(CAPITAL_OPTIONS_EUR as readonly number[]).includes(p.capitalEur)) return fail('capitalInvalid');

  const id = nextId(state, 'AL');
  const currency = bookCurrencyAt(state, hub.country);
  state.airlines[id] = {
    id,
    name,
    iata,
    icao,
    controller: p.controller,
    hubId: hub.id,
    colors: { primary: p.primary.toLowerCase(), secondary: p.secondary.toLowerCase() },
    currency,
    cash: money(0, currency),
    foundedAt: state.time,
    // A new airline has no crews yet: it hires them (Phase 8.1; the HR department plans automatically).
    ...(p.controller === 'human' ? { crew: { stations: {}, auto: true, hired: {} } } : {}),
  };
  state.finance[id] = newFinance(state.time);
  if (p.controller === 'human') state.reputation[id] = newReputation();
  state.airlines[id]!.liveries = [defaultLivery(state.airlines[id]!.colors, name, p.iata.toUpperCase())];
  const capital = book(state, id, 'capital', startingCapital(state.fx, p.capitalEur, currency, state.options.startYear !== undefined ? priceLevelAt(state.time) : 1));
  postMessage(state, {
    airlineId: id,
    kind: 'founded',
    level: 'info',
    params: { name, hub: hub.iata ?? hub.icao ?? hub.id, capital: capital.amount, currency },
  });
  return { ok: true, id };
}

function leaseAircraft(state: GameState, world: EngineWorld, airlineId: string, offerId: string, summer = false): CommandResult {
  const airline = state.airlines[airlineId];
  if (!airline) return fail('airlineUnknown');
  const index = state.market.offers.findIndex((o) => o.id === offerId && o.expiresAt > state.time);
  if (index < 0) return fail('offerGone');
  const offer = state.market.offers[index]!;
  const deliveryAt = startOfDay(state.time) + offer.deliveryDays * MINUTES_PER_DAY + 9 * 60;
  // A summer-only lease (2026-12-12): delivered for the coming IATA summer, back at its end, a dearer monthly rent and
  // one month's deposit.
  const summerEnd = summer ? summerLeaseEnd(deliveryAt) : null;
  if (summer && summerEnd === null) return fail('notSummer');
  const deposit = summer ? money(Math.round(offer.monthlyRent.amount * SUMMER_LEASE_RENT), offer.monthlyRent.currency) : offer.deposit;
  // The lessor wants the security deposit in cash on signing.
  if (airline.cash.amount < convert(deposit, airline.currency, state.fx).amount) return fail('insufficientCash');

  state.market.offers.splice(index, 1);
  const hub = world.airportById.get(airline.hubId);
  const d = toDate(deliveryAt);
  const id = nextId(state, 'AC');
  const registration = newRegistration(state, hub?.country ?? 'XX');
  state.aircraft[id] = {
    id,
    typeId: offer.typeId,
    airlineId,
    registration,
    builtYear: offer.builtYear,
    seats: offer.seats,
    cabin: offer.cabin,
    status: 'delivering',
    deliveryAt,
    locationId: airline.hubId,
    lease: {
      lessor: offer.lessor,
      monthlyRent: summer ? money(Math.round(offer.monthlyRent.amount * SUMMER_LEASE_RENT), offer.monthlyRent.currency) : offer.monthlyRent,
      deposit,
      startAt: deliveryAt,
      endAt: summerEnd ?? simTime(d.getUTCFullYear(), d.getUTCMonth() + 1 + offer.termMonths, d.getUTCDate()),
      ...(summer ? { summer: true } : {}),
    },
  };
  book(state, airlineId, 'leaseDeposit', money(-deposit.amount, deposit.currency), id);
  schedule(state, { at: deliveryAt, kind: 'delivery', aircraftId: id });
  postMessage(state, {
    airlineId,
    kind: 'leaseSigned',
    level: 'info',
    params: { registration, type: getAircraftType(offer.typeId).name, lessor: offer.lessor, deliveryAt },
  });
  return { ok: true, id };
}

/** End of a summer-only lease delivered at `deliveryAt`: the end of that IATA summer (or of the next one when the
 * aircraft arrives at most 45 days before it); null when it would arrive too late in a summer (under 60 days left). */
export function summerLeaseEnd(deliveryAt: SimTime): SimTime | null {
  const s = iataSeasonAt(deliveryAt);
  if (s.kind === 'summer') return s.end - deliveryAt >= 60 * MINUTES_PER_DAY ? s.end : null;
  return s.end - deliveryAt <= 45 * MINUTES_PER_DAY ? iataSeasonAt(s.end).end : null;
}

/** Checks route settings against all rules; shared by opening and changing a route (and by the planner screen). */
export function validateRoute(
  state: GameState,
  world: EngineWorld,
  airlineId: string,
  destinationId: string,
  settings: RouteSettings,
  exceptRouteId?: string,
): CommandError | null {
  const airline = state.airlines[airlineId];
  if (!airline) return 'airlineUnknown';
  const originId = (exceptRouteId ? state.routes[exceptRouteId]?.originId : settings.originId) ?? airline.hubId;
  if (!stationsOf(airline).includes(originId)) return 'originNotBase';
  const from = world.airportById.get(originId);
  const to = world.airportById.get(destinationId);
  if (!from || !to) return 'airportUnknown';
  if (from.id === to.id) return 'sameAirport';
  const fares = [settings.fareFactor, ...Object.values(settings.classFares ?? {})];
  const [low, high] = fareRange(state, from, to);
  if (!fares.every((f) => f >= low - 1e-9 && f <= high + 1e-9)) return 'fareInvalid';
  if (seasonProblem(settings.season ?? undefined)) return 'seasonInvalid';
  const existing = exceptRouteId ? state.routes[exceptRouteId] : undefined;
  // Traffic rights for a new route (Phase 12.1); existing routes keep theirs.
  if (!existing) {
    const rights = routeRightsProblem(state, world, airline, from.id, to.id, { ...(settings.freight?.viaId && { viaId: settings.freight.viaId }), ...(settings.freight && { freight: true }) });
    if (rights) return rights;
  }
  const season = settings.season === undefined ? existing?.season : (settings.season ?? undefined);
  const freight = existing ? existing.freight : settings.freight;
  let via: Airport | undefined;
  if (freight?.viaId) {
    via = world.airportById.get(freight.viaId);
    if (!via) return 'airportUnknown';
    if (via.id === from.id || via.id === to.id) return 'sameAirport';
  }
  if (state.options.scheduling === 'detailed') {
    const base: Route = existing ?? { ...draftRoute(airlineId, from, to, freight ? { ...freight, via } : undefined), id: '' };
    const route: Route = { ...base };
    if (season) route.season = season;
    else delete route.season;
    return validateSpecs(state, world, route, settings.flights ?? [])?.error ?? null;
  }
  const aircraft = state.aircraft[settings.aircraftId];
  if (!aircraft || aircraft.airlineId !== airlineId) return 'aircraftUnknown';
  if (stationOf(airline, aircraft) !== originId) return 'aircraftElsewhere';
  if (!Number.isInteger(settings.frequency) || settings.frequency < 1 || settings.frequency > MAX_FREQUENCY) return 'frequencyInvalid';
  const type = getAircraftType(aircraft.typeId);
  if (isFreighter(type) !== !!freight) return freight ? 'freighterNeeded' : 'passengerAircraftNeeded';
  const problem = checkLegs(world, type, { originId: from.id, destinationId: to.id, ...(freight ? { freight } : {}) });
  if (problem) return problem;
  // Chapter 2 jets banned at either end (Phase 12.3).
  if ([from, to, ...(via ? [via] : [])].some((x) => chapter2Ban(type, aircraft, x.country, state.time))) return 'noiseBanned';
  const km = via ? distanceKm(from, via) + distanceKm(via, to) : distanceKm(from, to);
  const hours = aircraftHours(state, aircraft.id, exceptRouteId, season) + roundTripHours(type, km) * settings.frequency;
  if (hours > WEEKLY_AVAILABLE_HOURS[type.category] + 1e-9) return 'aircraftBusy';
  // Enough hours isn't enough: the round trips must fit between the others and the nights (2026-12-28).
  const unchanged = existing && existing.aircraftId === aircraft.id && existing.frequency === settings.frequency && JSON.stringify(existing.season) === JSON.stringify(season);
  if (!unchanged) {
    const { season: _was, ...base } = existing ?? draftRoute(airlineId, from, to, freight ? { ...freight, via } : undefined);
    void _was;
    if (!fitsWeek(state, world, aircraft.id, { ...base, aircraftId: aircraft.id, frequency: settings.frequency, ...(season ? { season } : {}) })) return 'aircraftBusy';
  }
  return null;
}

/** A route that is not saved yet (for checks and forecasts in the planner). */
export function draftRoute(
  airlineId: string,
  from: { id: string; lat: number; lon: number },
  to: { id: string; lat: number; lon: number },
  freight?: { viaId?: string; via?: { lat: number; lon: number } },
): Route {
  const via = freight?.via;
  return {
    id: 'draft',
    airlineId,
    originId: from.id,
    destinationId: to.id,
    // A freighter route with a stop: the distance flown (both legs).
    distanceKm: Math.round(via ? distanceKm(from, via) + distanceKm(via, to) : distanceKm(from, to)),
    ...(freight ? { freight: freight.viaId ? { viaId: freight.viaId } : {} } : {}),
    aircraftId: '',
    frequency: 0,
    fareFactor: 1,
    classFares: { ...DEFAULT_CLASS_FARES },
    flightNumber: 0,
    openedAt: 0,
  };
}

function openRoute(state: GameState, world: EngineWorld, airlineId: string, p: OpenRoute['payload']): CommandResult {
  const error = validateRoute(state, world, airlineId, p.destinationId, p);
  if (error) return fail(error);
  const airline = state.airlines[airlineId]!;
  // Charter routes (Phase 11.4) don't count: a scheduled route can fly to the same airport. A freighter route (11.5b)
  // can fly where a passenger route flies (one of each kind per pair).
  const all = Object.values(state.routes).filter((r) => r.airlineId === airlineId && !r.charter);
  const routes = all.filter((r) => !!r.freight === !!p.freight);
  const originId = p.originId ?? airline.hubId;
  // One route per pair of airports (either way round).
  if (routes.some((r) => (r.originId === originId && r.destinationId === p.destinationId) || (r.originId === p.destinationId && r.destinationId === originId))) {
    return fail('routeExists');
  }
  const from = world.airportById.get(originId)!;
  const to = world.airportById.get(p.destinationId)!;
  // Flight numbers: outbound odd (101, 103 …), return = outbound + 1, like most airlines; freighters from 8001 (many
  // cargo airlines use 8000s).
  const used = new Set(all.map((r) => r.flightNumber));
  let flightNumber = p.freight ? 8001 : 101;
  while (used.has(flightNumber)) flightNumber += 2;
  const route: Route = {
    ...draftRoute(airlineId, from, to, p.freight ? { ...p.freight, via: p.freight.viaId ? world.airportById.get(p.freight.viaId) : undefined } : undefined),
    id: nextId(state, 'R'),
    aircraftId: p.aircraftId,
    frequency: p.frequency,
    fareFactor: p.fareFactor,
    classFares: { ...DEFAULT_CLASS_FARES, ...p.classFares },
    flightNumber,
    openedAt: state.time,
    ...(p.season ? { season: p.season } : {}),
  };
  state.routes[route.id] = route;
  if (state.options.scheduling === 'detailed') setRoutePairs(state, route, p.flights ?? []);
  else autoPlanAircraft(state, world, route.aircraftId);
  postMessage(state, {
    airlineId,
    kind: 'routeOpened',
    level: 'info',
    params: { flight: `${airline.iata} ${flightNumber}`, from: from.iata ?? from.id, to: to.iata ?? to.id, frequency: route.frequency },
  });
  return { ok: true, id: route.id };
}

function updateRoute(state: GameState, world: EngineWorld, airlineId: string, p: UpdateRoute['payload']): CommandResult {
  const route = state.routes[p.routeId];
  if (!route || route.airlineId !== airlineId) return fail('routeUnknown');
  const error = validateRoute(state, world, airlineId, route.destinationId, p, route.id);
  if (error) return fail(error);
  route.fareFactor = p.fareFactor;
  if (p.classFares) route.classFares = { ...route.classFares, ...p.classFares };
  if (p.season === null) delete route.season;
  else if (p.season) route.season = p.season;
  if (state.options.scheduling === 'detailed') {
    setRoutePairs(state, route, p.flights ?? []);
  } else {
    const before = route.aircraftId;
    route.aircraftId = p.aircraftId;
    route.frequency = p.frequency;
    autoPlanAircraft(state, world, route.aircraftId);
    if (before !== route.aircraftId) autoPlanAircraft(state, world, before);
  }
  return { ok: true, id: route.id };
}

/** Routes of the airline whose flights aren't what they were (new ones included). */
function changedRoutes(state: GameState, airline: Airline, was: Pick<GameState, 'flights' | 'routes'>): Set<string> {
  const before = was.flights;
  const now = state.flights;
  const changed = new Set<string>();
  const key = (p: FlightPair | undefined) => (p ? `${p.dep}|${p.days}|${p.groundMin}|${p.aircraftId}` : '');
  for (const id of new Set([...Object.keys(before), ...Object.keys(now)])) {
    const p = now[id] ?? before[id]!;
    if (p.airlineId === airline.id && key(before[id]) !== key(now[id])) changed.add(p.routeId);
  }
  // A route made seasonal (or all-year) doesn't fly on the days it did.
  for (const r of Object.values(state.routes)) if (r.airlineId === airline.id && was.routes[r.id] && JSON.stringify(r.season) !== JSON.stringify(was.routes[r.id]!.season)) changed.add(r.id);
  return changed;
}
/** Moves the tickets of every flight that isn't where it was. */
function changedTickets(state: GameState, world: EngineWorld, airline: Airline, before: Pick<GameState, 'flights' | 'routes'>): void {
  const changed = changedRoutes(state, airline, before);
  if (changed.size) settleChanges(state, world, airline, rebook(state, world, airline, [...changed]));
}

function closeRoute(state: GameState, world: EngineWorld, airlineId: string, routeId: string): CommandResult {
  const route = state.routes[routeId];
  if (!route || route.airlineId !== airlineId) return fail('routeUnknown');
  delete state.routes[routeId];
  const aircraftIds = new Set(pairsOfRoute(state, routeId).map((p) => p.aircraftId));
  for (const pair of pairsOfRoute(state, routeId)) delete state.flights[pair.id];
  if (state.options.scheduling === 'simple') for (const id of aircraftIds) autoPlanAircraft(state, world, id);
  const airline = state.airlines[airlineId]!;
  if (state.bookings) settleChanges(state, world, airline, rebook(state, world, airline, [routeId]));
  const to = world.airportById.get(route.destinationId);
  postMessage(state, {
    airlineId,
    kind: 'routeClosed',
    level: 'info',
    params: { flight: `${airline.iata} ${route.flightNumber}`, to: to?.iata ?? route.destinationId },
  });
  return { ok: true, id: routeId };
}

function refitCabin(state: GameState, airlineId: string, aircraftId: string, cabin: CabinLayout): CommandResult {
  const airline = state.airlines[airlineId];
  const aircraft = state.aircraft[aircraftId];
  if (!airline) return fail('airlineUnknown');
  if (!aircraft || aircraft.airlineId !== airlineId) return fail('aircraftUnknown');
  if (inRefit(aircraft, state.time)) return fail('inRefit');
  if (grounded(aircraft, state.time)) return fail('inCheck');
  const type = getAircraftType(aircraft.typeId);
  const error = validateCabin(type, cabin);
  if (error) return fail(error);
  const quote = refitQuote(type, aircraft.cabin, cabin, priceLevelAt(state.time));
  if (quote.costUsd === 0 && quote.days === 0) return fail('cabinUnchanged');
  const layout = cabin.map(cleanSection);

  // Before delivery the new layout is part of the transition work (repaint, paperwork) the lessor does anyway.
  if (aircraft.status === 'delivering') {
    aircraft.cabin = layout;
    aircraft.seats = totalSeats(layout);
    postMessage(state, { airlineId, kind: 'cabinChanged', level: 'info', params: { registration: aircraft.registration, cabin: cabinCode(layout) } });
    return { ok: true, id: aircraft.id };
  }

  // Seats new to the airline on this type: a cabin programme (2026-12-26).
  if (unapprovedSeats(state, airline, aircraft.typeId, layout).length) return fail('needsProgramme');
  const cost = convert(money(quote.costUsd, 'USD'), airline.currency, state.fx);
  if (airline.cash.amount < cost.amount) return fail('insufficientCash');
  book(state, airlineId, 'refit', money(-quote.costUsd, 'USD'), aircraft.id);
  // The investment is written off over six years (or until the lease ends), together with what is left of older refits.
  const today = startOfDay(state.time);
  const left = aircraft.cabinDepreciation && aircraft.cabinDepreciation.until > today ? (aircraft.cabinDepreciation.perDay * (aircraft.cabinDepreciation.until - today)) / MINUTES_PER_DAY : 0;
  const until = Math.min(aircraft.lease?.endAt ?? Infinity, today + REFIT_DEPRECIATION_YEARS * 365 * MINUTES_PER_DAY);
  const days = Math.max(1, (until - today) / MINUTES_PER_DAY);
  aircraft.cabinDepreciation = { perDay: (cost.amount + left) / days, until };
  aircraft.cabin = layout;
  aircraft.seats = totalSeats(layout);
  aircraft.refitUntil = today + (quote.days + 1) * MINUTES_PER_DAY;
  schedule(state, { at: aircraft.refitUntil, kind: 'refitDone', aircraftId: aircraft.id });
  postMessage(state, {
    airlineId,
    kind: 'refitStarted',
    level: 'caution',
    params: { registration: aircraft.registration, cabin: cabinCode(layout), days: quote.days, amount: cost.amount, currency: airline.currency, until: aircraft.refitUntil },
  });
  return { ok: true, id: aircraft.id };
}

/** A registration that follows the country's pattern and is not used yet in this game. */
export function newRegistration(state: GameState, country: string): string {
  const pattern = registrationPattern(country);
  const taken = new Set([...Object.values(state.aircraft), ...Object.values(state.airlines).flatMap((x) => x.leasedOut?.map((l) => l.aircraft) ?? [])].map((a) => a.registration));
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (let attempt = 0; attempt < 1000; attempt++) {
    const reg = pattern.replace(/[?#%]/g, (ch) =>
      ch === '?' ? letters[randomInt(state, 0, 25)]! : String(ch === '#' ? randomInt(state, 0, 9) : randomInt(state, 1, 9)),
    );
    if (!taken.has(reg)) return reg;
  }
  throw new Error(`No free registration for ${country}`);
}

/** A decision about routes' timetables (and fares) is remembered on the routes (2026-12-13). */
function stamp(state: GameState, r: CommandResult, routeIds: string[] | null, fares: boolean): CommandResult {
  if (!r.ok) return r;
  for (const id of routeIds ?? (r.id ? [r.id] : [])) {
    const route = state.routes[id];
    if (!route) continue;
    route.decidedAt = state.time;
    if (fares) route.faresAt = state.time;
  }
  return r;
}
