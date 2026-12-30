// Which messages are daily routine (2026-12-24): shown together, one line a week, instead of each on its own, and the
// first to go when the log is full. Everything else (something the player has to know or decide) stays single.
import type { GameMessage } from '../engine/state';

export type RoutineGroup = 'rivals' | 'world' | 'operations' | 'fleet' | 'crews' | 'office';
type Kind = GameMessage['kind'];

const GROUPS: Readonly<Record<RoutineGroup, readonly Kind[]>> = {
  rivals: ['aiFare', 'aiFrequency', 'rivalSale'],
  world: ['aiNewRoute', 'aiExit', 'rivalOrder', 'rivalLastOf', 'startupFounded'],
  operations: ['occDay', 'occCover', 'failure', 'safetyEvent', 'flightDiverted', 'eventCancellations', 'strikeCancellations', 'extraCancelled', 'scheduleChanged'],
  fleet: [
    'checkPlanned', 'checkStarted', 'checkDone', 'aCheckGrounded', 'refitStarted', 'refitDone', 'layoutRefit', 'cabinChanged', 'cabinRefurbished', 'cabinProgAircraft', 'cabinProgLate', 'onboardFitted', 'lookDone',
    'upgradeFitted', 'repaintStarted', 'repaintDone', 'orderPayment', 'winterBack',
  ],
  crews: ['crewReady', 'crewLeft', 'hrOffer'],
  office: [
    'managerActions', 'proposalsWaiting', 'rentPaid', 'weekReport', 'hedgeSettled', 'charterTenders', 'charterBidInvalid', 'cargoTenders', 'designationApplied',
    'incentiveAsked', 'incentiveRefused', 'gatesRented', 'groundingCompensation', 'groupTransfer', 'leverChanged', 'timetableApplied',
    'slotSeason', 'designationGranted', 'incentiveOffer', 'charterStarted', 'charterEnded', 'cargoAgentReport',
  ],
};
const GROUP_OF = new Map<Kind, RoutineGroup>(Object.entries(GROUPS).flatMap(([g, kinds]) => kinds.map((k) => [k, g as RoutineGroup] as const)));

/** The routine group of a message, or null when it stands on its own. */
export const routineGroup = (m: Pick<GameMessage, 'kind'>): RoutineGroup | null => GROUP_OF.get(m.kind) ?? null;
