import { familyName } from '../fleet/families';
import { useTermsText } from '../fleet/WageTalks';
import { workLabel, workName } from '../airport/workName';
import { Fragment } from 'react';
import { routineGroup, type RoutineGroup } from '../../data/messages';
import { useTranslation } from 'react-i18next';
import { groundingName } from '../fleet/groundingName';
import type { GameMessage } from '../../engine/state';
import { toDate } from '../../engine/time';
import type { World } from '../../data/world';
import { countryName, formatGameDate, formatMoney, formatMonthYear, formatNumber, formatZulu } from '../../i18n/format';
import { airlineName } from './airlineName';
import { clientLabel } from './charterText';
import { unionName } from '../fleet/Unions';
import type { UnionGroup } from '../../data/unions';
import { useSettings } from '../../settings/settings';

/** The ops message log (like ACARS messages in a cockpit), newest first. */
export function MessageLog({ messages, world, limit = 30, tags, grouped }: { messages: GameMessage[]; world: World | null; limit?: number; tags?: Record<string, string>; /** Routine reports together, one line a week (2026-12-24). */ grouped?: boolean }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const terms = useTermsText();
  const single = grouped ? messages.filter((m) => !routineGroup(m)) : messages;
  const shown = single.slice(-limit).reverse();
  if (!shown.length && !(grouped && messages.length)) return <p className="muted">{t('ops.noMessages')}</p>;

  const money = (p: GameMessage['params']) => formatMoney(language, { amount: Number(p.amount), currency: String(p.currency) });
  const date = (v: string | number | undefined) => formatGameDate(language, toDate(Number(v)), false);
  const findings = (keys: unknown) => String(keys ?? '').split(',').filter(Boolean).map((k) => t(`auction.finding.${k}`)).join(', ');
  // Where a world event happens: airports by code, countries and continents by name.
  const placeNames = (area: string, where: string) =>
    area === 'world'
      ? t('world.worldwide')
      : where
          .split(',')
          .map((x) => (area === 'continents' ? t(`world.continent.${x}`) : area === 'countries' ? countryName(language, x, world?.countries[x]?.name ?? x) : x))
          .join(', ');
  // Another airline's troubles: what they mean for the player.
  const touched = (p: GameMessage['params'], gone = false) =>
    `${Number(p.shared) > 0 ? ` ${t(gone ? 'msg.aiSharedGone' : 'msg.aiShared', { count: Number(p.shared) })}` : ''}${p.partner ? ` ${t('msg.aiPartner')}` : ''}`;
  const text = (m: GameMessage) => {
    // Modelled carriers of historical games are named in the player's language.
    const p = typeof m.params.airline === 'string' ? { ...m.params, airline: airlineName(t, language, m.params.airline) } : m.params;
    switch (m.kind) {
      case 'founded':
        return t('msg.founded', { name: p.name, hub: p.hub, capital: formatMoney(language, { amount: Number(p.capital), currency: String(p.currency) }) });
      case 'takenOver':
        return t('msg.takenOver', p);
      case 'takeoverRoutes':
        return t('msg.takeoverRoutes', p);
      case 'leaseSigned':
        return t('msg.leaseSigned', { ...p, date: formatGameDate(language, toDate(Number(p.deliveryAt)), false) });
      case 'delivered': {
        const airport = world?.airportById.get(String(p.airport));
        return t('msg.delivered', { ...p, airport: airport?.iata ?? p.airport });
      }
      case 'rentPaid':
        return t('msg.rentPaid', { amount: formatMoney(language, { amount: Number(p.amount), currency: String(p.currency) }) });
      case 'cashNegative':
        return t('msg.cashNegative');
      case 'routeOpened':
        return t('msg.routeOpened', p);
      case 'routeClosed':
        return t('msg.routeClosed', p);
      case 'weekReport': {
        const currency = String(p.currency);
        return t(Number(p.profit) >= 0 ? 'msg.weekProfit' : 'msg.weekLoss', {
          revenue: formatMoney(language, { amount: Number(p.revenue), currency }),
          profit: formatMoney(language, { amount: Math.abs(Number(p.profit)), currency }),
        });
      }
      // AI airlines (2.1b)
      case 'rivalsCut':
        return t('msg.rivalsCut', p);
      case 'rivalsBack':
        return t('msg.rivalsBack');
      case 'aiFare':
        return t('msg.aiFare', { ...p, value: Math.abs(Number(p.value)) });
      case 'aiFrequency':
        return t('msg.aiFrequency', { ...p, count: Number(p.value) });
      case 'aiEnter':
        return t('msg.aiEnter', { ...p, count: Number(p.value) });
      case 'aiExit':
        return Number(p.value) === 0 ? t('msg.aiExitClosed', p) : t('msg.aiExitReduced', { ...p, count: Number(p.value) });
      case 'aiNewRoute':
        return t('msg.aiNewRoute', { ...p, count: Number(p.value) });
      case 'aiBankrupt':
        return `${t('msg.aiBankrupt', { ...p, count: Number(p.routes) })}${touched(p, true)}`;
      case 'aiCourt':
        return `${t('msg.aiCourt', p)}${touched(p)}`;
      case 'aiCourtOut':
        return t('msg.aiCourtOut', p);
      case 'aiRescued':
        return t('msg.aiRescued', { ...p, country: countryName(language, String(p.country), String(p.country)) });
      case 'stakeDiluted':
        return t(Number(p.percent) >= 100 ? 'msg.stakeWorthless' : 'msg.stakeDiluted', p);
      case 'currencyChanged':
        return t('msg.currencyChanged', { ...p, rate: formatNumber(language, Number(p.rate), 6) });
      case 'airportMoved':
        return t('msg.airportMoved', p);
      case 'baseOpened':
        return t('msg.baseOpened', p);
      case 'crewReady':
        return t('msg.crewReady', { ...p, count: Number(p.count) });
      case 'crewLeft':
        return t('msg.crewLeft', { count: Number(p.count) });
      case 'crewCancellations':
        return t('msg.crewCancellations', { count: Number(p.count) });
      case 'talksOpened':
      case 'unionAnswer':
      case 'agreementSigned':
      case 'hrOffer':
      case 'strikeAnnounced':
      case 'mediationStarted':
      case 'mediationProposal':
      case 'mediationRejected': {
        // Each kind carries only some of these fields.
        const pct = (v: unknown) => (v === undefined ? '' : `${formatNumber(language, Number(v), 1)} %`);
        const day = (v: unknown) => (v === undefined ? '' : formatGameDate(language, toDate(Number(v)), false));
        const kind = m.kind === 'strikeAnnounced' && Number(p.warning) ? 'warningStrikeAnnounced' : m.kind === 'mediationRejected' ? `mediationRejected_${p.by}` : m.kind;
        const extra = m.kind === 'unionAnswer' ? (p.hint ? ` ${language === 'de' ? '„' : '“'}${t(`pay.hint.${p.hint}`)}${language === 'de' ? '“' : '”'}` : '') : m.kind === 'agreementSigned' || m.kind === 'hrOffer' || m.kind === 'mediationProposal' ? terms(p) : '';
        return t(`msg.${kind}`, {
          union: unionName(t, String(p.country), p.group as UnionGroup),
          group: t(`unions.group.${p.group}`),
          country: countryName(language, String(p.country), String(p.country)),
          demand: pct(p.demand),
          offer: pct(p.offer),
          raise: pct(p.raise),
          proposal: pct(p.proposal),
          until: day(p.until),
          from: day(p.from),
          count: Number(p.days ?? 0),
        }) + extra;
      }
      case 'staffBonus':
        return t('msg.staffBonus', { union: unionName(t, String(p.country), p.group as UnionGroup), group: t(`unions.group.${p.group}`), share: formatNumber(language, Number(p.share), 1), amount: money(p) });
      case 'guaranteeBroken':
        return t('msg.guaranteeBroken', { union: unionName(t, String(p.country), p.group as UnionGroup), group: t(`unions.group.${p.group}`), now: p.now, count: Number(p.promised) });
      case 'managerHired':
      case 'managerLeft':
        return t(`msg.${m.kind}`, { name: p.name, deptName: t(`mgmt.dept.${p.dept}`) });
      case 'headhuntDone':
        return t('msg.headhuntDone', { count: Number(p.count), deptName: t(`mgmt.dept.${p.dept}`) });
      case 'managerActions':
      case 'proposalsWaiting':
        return t(`msg.${m.kind}`, { count: Number(p.count) });
      case 'loanTaken':
      case 'loanRepaid':
        return t(`msg.${m.kind}`, {
          kind: t(`debt.kinds.${p.kind}`),
          amount: formatMoney(language, { amount: Number(p.amount), currency: String(p.currency) }),
          rate: formatNumber(language, Number(p.rate ?? 0), 2),
          count: Number(p.years ?? 0),
        });
      case 'insolvencyWarning':
        return t('msg.insolvencyWarning', { count: Number(p.days) });
      case 'bankrupt':
        return t('msg.bankrupt', { name: p.name });
      case 'saleLeaseback':
        return t('msg.saleLeaseback', {
          registration: p.registration,
          amount: formatMoney(language, { amount: Number(p.amount), currency: String(p.currency) }),
          rent: formatMoney(language, { amount: Number(p.rent), currency: 'USD' }),
        });
      case 'ipoDone':
      case 'sharesIssued':
      case 'dividendPaid':
      case 'sharesBoughtBack':
        return t(`msg.${m.kind}`, { amount: formatMoney(language, { amount: Number(p.amount), currency: String(p.currency) }), shares: formatNumber(language, Number(p.shares ?? 0)), price: p.price, perShare: p.perShare });
      case 'boardReview':
      case 'boardWarning':
        return t(`msg.${m.kind}`, { confidence: p.confidence, delta: `${Number(p.delta) > 0 ? '+' : ''}${formatNumber(language, Number(p.delta), 1)}` });
      case 'boardTargets':
        return t('msg.boardTargets', { year: p.year });
      case 'capitalInjection':
        return t('msg.capitalInjection', { amount: formatMoney(language, { amount: Number(p.amount), currency: String(p.currency) }), owner: p.owner });
      case 'jobCall':
      case 'jobOffer':
      case 'jobNo':
      case 'jobLapsed':
      case 'jobLeak':
        return t(`msg.${m.kind}`, { name: p.name });
      case 'ceoDismissed':
        return t(p.reason === 'bankrupt' ? 'msg.ceoBankrupt' : 'msg.ceoDismissed');
      case 'modelSwitch':
        return t('msg.modelSwitch', { model: t(`business.model.${p.model}`) });
      case 'leverChanged':
        return t('msg.leverChanged', { levers: String(p.levers).split(',').map((l) => t(`business.lever.${l}`)).join(', ') });
      case 'extraCancelled':
        return t('msg.extraCancelled', { ...p, date: formatGameDate(language, toDate(Number(p.at)), false) });
      // Season planning and changed flights (2026-12-23).
      case 'scheduleChanged':
        return t('msg.scheduleChanged', { count: Number(p.flights), pax: formatNumber(language, Number(p.pax)), refunded: formatNumber(language, Number(p.refunded)), amount: formatMoney(language, { amount: Number(p.amount), currency: String(p.currency) }) });
      case 'seasonSubmitted':
        return t('msg.seasonSubmitted', { season: p.season, count: Number(p.routes), date: formatGameDate(language, toDate(Number(p.at)), false) });
      case 'seasonAnswers':
        return t(Number(p.offered) || Number(p.refused) ? 'msg.seasonAnswersMixed' : 'msg.seasonAnswers', p);
      case 'seasonOnSale':
        return t('msg.seasonOnSale', { season: p.season, count: Number(p.routes), date: formatGameDate(language, toDate(Number(p.start)), false) });
      case 'timetableApplied':
      case 'timetableFailed':
        return t(`msg.${m.kind}`, { ...p, count: Number(p.routes ?? 0) });
      // Ops control (2026-12-08).
      case 'occDay':
        return t('msg.occDay', { moved: Number(p.moved), wet: Number(p.wet), cancelled: Number(p.cancelled), amount: formatMoney(language, { amount: Number(p.amount), currency: String(p.currency) }) });
      case 'occCover':
        return t('msg.occCover', p);
      case 'headCareer':
      case 'headAsks':
        return t(`msg.head.${p.what}`, { ...p, deptName: t(`mgmt.dept.${p.dept}`), fromDept: p.what === 'moved' ? t(`mgmt.dept.${p.from}`) : '', chiefName: p.chief ? t(`career.chief.${p.chief}`) : '', date: p.at ? formatGameDate(language, toDate(Number(p.at)), false) : '' });
      case 'planGoalReached':
        return t('msg.planGoalReached', { goal: t(`plan.goal.${p.goal}.name`) });
      case 'dealOffers':
      case 'dealAnswers':
      case 'dealFinal':
      case 'dealExpired':
        return t(`msg.${m.kind}`, { ...p, count: Number(p.count) });
      case 'planEnded':
        return t('msg.planEnded', { met: p.met, count: Number(p.count) });
      case 'directionReport':
        return t(`msg.directionReport.${p.verdict}`, { dept: t(`mgmt.dept.${p.dept}`), name: t(`directions.${p.dept}.${p.to}.name`) });
      case 'budgetProposed':
        return t('msg.budgetProposed', { ...p, date: formatGameDate(language, toDate(Number(p.at)), false) });
      case 'budgetApproved':
        return t('msg.budgetApproved', p);
      case 'yearReview':
        return t('msg.yearReview', { ...p, amount: formatMoney(language, { amount: Number(p.amount), currency: String(p.currency) }) });
      case 'outlookPublished':
      case 'outlookRaised':
      case 'outlookLowered': {
        const cash = (v: unknown) => formatMoney(language, { amount: Number(v), currency: String(p.currency) });
        return t(`msg.${m.kind}`, { year: p.year, range: t('outlook.range', { low: cash(p.low), high: cash(p.high) }) });
      }
      case 'quarterReport':
        return (p.move === undefined ? '' : `${t('report.priceMove', { move: `${Number(p.move) >= 0 ? '+' : '−'}${formatNumber(language, Math.abs(Number(p.move)) * 100, 1)} %` })} `) + t(Number(p.quarter) === 4 ? 'msg.annualReport' : 'msg.quarterReport', { period: t('report.quarter', { quarter: p.quarter, year: p.year }), result: formatMoney(language, { amount: Number(p.result), currency: String(p.currency) }) });
      case 'managementMeeting':
        return `${t('msg.managementMeeting')} ${t('msg.meetingIssues', { count: Number(p.issues) })}, ${t('msg.meetingWaiting', { count: Number(p.waiting) })}.`;
      case 'cabinRefurbished':
        return t('msg.cabinRefurbished', { ...p, amount: formatMoney(language, { amount: Number(p.amount), currency: String(p.currency) }) });
      case 'brandFalling': {
        const drags = String(p.drags ?? '').split(',').filter(Boolean);
        const points = String(p.points ?? '').split(',');
        return t('msg.brandFalling', { from: p.from, to: p.to, drags: drags.map((d, i) => `${t(`mgmt.brandPart.${d}`)} (${points[i]})`).join(', ') || '—' });
      }
      case 'layoutRefit':
        return t('msg.layoutRefit', { ...p, amount: formatMoney(language, { amount: Number(p.amount), currency: String(p.currency) }) });
      // Charter and ACMI (Phase 11.4).
      case 'charterTenders':
        return t('msg.charterTenders', { count: Number(p.count) });
      case 'cargoTenders':
        return t('msg.cargoTenders', { count: Number(p.count) });
      case 'cargoAgentReport': {
        const mo = (x: unknown) => formatMoney(language, { amount: Number(x), currency: String(p.currency) });
        return [
          t('msg.cargoAgentReport', { name: p.name, revenue: mo(p.revenue), commission: mo(p.commission) }),
          t(Number(p.pays) ? 'msg.cargoAgentPays' : 'msg.cargoAgentNotYet', { gain: mo(p.gain), salary: mo(p.salary) }),
        ].join(' ');
      }
      case 'designationApplied':
      case 'designationGranted':
      case 'designationRefused': {
        const c = (x: unknown) => countryName(language, String(x ?? ''), String(x ?? ''));
        return t(`msg.${m.kind}`, { side: c(p.side), other: c(p.other), cap: Number(p.cap ?? 0), holders: String(p.holders ?? ''), n: Number(p.n ?? 0), by: p.by ? t('rights.byHead', { name: String(p.by) }) : '' });
      }
      case 'cmiShort':
        return t('msg.cmiShort', { client: clientLabel(t, language, String(p.client ?? ''), p.who), share: Number(p.share) });
      case 'charterWon':
      case 'charterLost':
      case 'charterBidInvalid':
      case 'charterStarted':
      case 'charterEnded':
      case 'charterCancelled':
      case 'charterBroken':
      case 'acmiGrounded': {
        const iata = (id: string | number | undefined) => world?.airportById.get(String(id))?.iata ?? String(id ?? '');
        const route = p.kind === 'acmi' || p.kind === 'cargoAcmi' || p.kind === 'cmi' ? t('charter.acmiAt', { base: iata(p.origin) }) : `${iata(p.origin)}–${iata(p.destination)}`;
        const what = p.kind ? `${t(`charter.kind.${p.kind}`)} ${route}` : route;
        return t(`msg.${m.kind}`, {
          ...p,
          client: clientLabel(t, language, String(p.client ?? ''), p.who),
          what,
          route,
          winner: p.winner || t('charter.anotherAirline'),
          amount: p.amount !== undefined ? formatMoney(language, { amount: Number(p.amount), currency: String(p.currency) }) : '',
          date: p.from !== undefined ? date(p.from) : '',
          error: p.error ? t(`errors.${p.error}`) : '',
        });
      }
      // Alliances and codeshares (Phase 11.1).
      case 'allianceApplied':
      case 'allianceInvited':
      case 'allianceRejected':
      case 'allianceJoining':
      case 'allianceJoined':
      case 'allianceLeft':
      case 'ownAllianceFounded':
      case 'ownAllianceJoined':
      case 'codeshareSigned':
      case 'codeshareEnded':
        return t(`msg.${m.kind}`, { ...p, count: Number(p.weeks ?? p.months ?? p.count ?? p.members ?? 0) });
      // Other airlines' shares and takeovers (Phase 10.5).
      case 'stakeNews':
        return t(Number(p.share) === -1 ? 'msg.stakeNewsOffer' : Number(p.share) === -2 ? 'msg.stakeNewsProhibited' : Number(p.share) === -3 ? 'msg.stakeNewsDone' : 'msg.stakeNews', p);
      case 'stakeDisclosed':
      case 'takeoverOffered':
      case 'offerFailed':
      case 'reviewPhase2':
      case 'takeoverProhibited':
      case 'takeoverDone':
      case 'aiTakeover':
      case 'stakeTendered':
      case 'delisted':
      case 'bidReceived':
      case 'bidFailed':
      case 'airlineSold':
        return t(`msg.${m.kind}`, { ...p, count: Number(p.routes ?? p.weeks ?? 0) });
      case 'airlineMerged':
        return t('msg.airlineMerged', { ...p, count: Number(p.aircraft) });
      case 'ceoGrant':
        return t('msg.ceoGrant', { shares: formatNumber(language, Number(p.shares)) });
      case 'ownTrade':
        return t(Number(p.shares) > 0 ? 'msg.ownBuy' : 'msg.ownSell', { shares: formatNumber(language, Math.abs(Number(p.shares))), price: p.price, currency: p.currency });
      case 'hedgeSettled':
        return t(Number(p.result) >= 0 ? 'msg.hedgeGain' : 'msg.hedgeLoss', { month: p.month, amount: formatMoney(language, { amount: Math.abs(Number(p.result)), currency: String(p.currency) }) });
      case 'marginCall':
        return t('msg.marginCall', {
          amount: formatMoney(language, { amount: Number(p.amount), currency: String(p.currency) }),
          total: formatMoney(language, { amount: Number(p.total), currency: String(p.currency) }),
        });
      case 'loyaltyMilestone':
        return t('msg.loyaltyMilestone', { name: p.name, members: formatNumber(language, Number(p.members)) });
      case 'flightDiverted':
        return t('msg.flightDiverted', {
          flight: p.flight,
          from: world?.airportById.get(String(p.from))?.iata ?? p.from,
          to: world?.airportById.get(String(p.to))?.iata ?? p.to,
          alt: world?.airportById.get(String(p.alt))?.iata ?? p.alt,
          cause: t(`board.cause.${p.cause}`),
        });
      case 'strikeCancellations':
        return t('msg.strikeCancellations', { count: Number(p.count) });
      case 'gatesRented':
        return t('msg.gatesRented', p);
      case 'loungeOrdered':
        return t('msg.loungeOrdered', p);
      case 'workPlanned':
      case 'workApproved':
      case 'workRefused':
      case 'workCourt':
      case 'workLate':
      case 'workOpened':
        return t(`msg.${m.kind}`, { ...p, city: world?.airports.find((a) => a.iata === p.airport)?.city ?? String(p.city), project: (m.kind === 'workLate' ? workLabel : workName)(t, String(p.what), String(p.name)), date: formatMonthYear(language, toDate(Number(p.at))), gates: Number(p.gates ?? 0) });
      case 'facilityStarted':
      case 'facilityOpened':
        return t(`msg.${m.kind}`, { airport: p.airport, what: t(`services.kind.${p.what}`), date: p.at ? date(p.at) : '' });
      case 'trainingStarted':
      case 'trainingOpen':
      case 'schoolOpen':
        return t(`msg.${m.kind}`, { airport: p.airport ?? '', date: p.at ? date(p.at) : '' });
      case 'simulatorReady':
        return t('msg.simulatorReady', { name: familyName(String(p.family)) });
      case 'cadetsStarted':
      case 'cadetsDone':
        return t(`msg.${m.kind}`, { count: Number(p.count), started: Number(p.started ?? 0), airport: p.airport, date: date(p.at) });
      case 'leaseOutOffer':
      case 'leaseOutSigned':
      case 'leaseOutBack':
      case 'lesseeFailed':
      case 'lesseeGivesBack':
      case 'lesseeCut':
      case 'lesseeStays':
      case 'lesseeLeaves':
        return t(`msg.${m.kind}`, { registration: p.registration, lessee: p.lessee, years: p.years ?? '', percent: p.percent ?? '', date: p.at || p.start ? date(p.at ?? p.start) : '', end: p.end ? date(p.end) : '', amount: p.amount !== undefined ? formatMoney(language, { amount: Number(p.amount), currency: String(p.currency) }) : '' });
      case 'cardOffers':
        return t('msg.cardOffers', { count: Number(p.count), date: date(p.until) });
      case 'cardStarted':
      case 'cardEnded':
        return t(`msg.${m.kind}`, { bank: String(p.bank), name: String(p.name ?? '') });
      case 'holidaysOpen':
        return t('msg.holidaysOpen', { name: String(p.name) });
      case 'campaignStarted':
        return t('msg.campaignStarted', { airport: p.airport, what: t(`marketing.kind.${p.kind}.name`) });
      case 'rivalsMatch':
      case 'rivalsAdvertise':
        return t(m.kind === 'rivalsMatch' ? `msg.rivalsMatch.${p.kind === 'launch' ? 'launch' : 'sale'}` : 'msg.rivalsAdvertise', {
          airport: p.airport,
          rivals: Number(p.more) > 0 ? t('msg.rivalsMore', { rivals: p.rivals, count: Number(p.more) }) : p.rivals,
          off: Math.round(Number(p.off) * 100),
          date: date(p.until),
        });
      case 'rivalSale':
        return t('msg.rivalSale', { count: Number(p.routes), rivals: Number(p.more) > 0 ? t('msg.rivalsMore', { rivals: p.rivals, count: Number(p.more) }) : p.rivals, off: Math.round(Number(p.off) * 100), date: date(p.until) });
      case 'campaignDone':
        return t(Number(p.result) >= 0 ? 'msg.campaignPaid' : 'msg.campaignLost', { airport: p.airport, what: t(`marketing.kind.${p.kind}.name`), pax: formatNumber(language, Number(p.pax)), amount: formatMoney(language, { amount: Math.abs(Number(p.result)), currency: String(p.currency) }) });
      case 'uniformOrdered':
      case 'loungeRebuild':
      case 'pierStarted':
      case 'pierLate':
        return t(`msg.${m.kind}`, { ...p, date: date(p.at) });
      case 'uniformLaunched':
      case 'uniformTrouble':
        return t(`msg.${m.kind}`, { people: formatNumber(language, Number(p.people)) });
      case 'loungeReady':
        return t('msg.loungeReady', p);
      case 'gateDealEnded':
      case 'gateDealCut':
      case 'gatesTaken':
      case 'pierOpened':
      case 'pierSold':
      case 'pierStopped':
        return t(`msg.${m.kind}`, p);
      case 'slotsBought':
        return t('msg.slotsBought', { ...p, count: Number(p.count) });
      case 'slotsAtRisk':
      case 'slotSeason':
        return t(`msg.${m.kind}`, p);
      case 'startupFounded':
        return t('msg.startupFounded', { ...p, count: Number(p.routes) });
      case 'subsidiaryJoined':
        return t('msg.subsidiaryJoined', { ...p, count: Number(p.aircraft) });
      case 'airlineFounded':
        return t('msg.airlineFounded', p);
      case 'airlineCeased':
        return t(p.successor ? 'msg.airlineCeasedSuccessor' : 'msg.airlineCeased', p);
      case 'cabinChanged':
        return t('msg.cabinChanged', p);
      case 'refitStarted':
        return t('msg.refitStarted', {
          ...p,
          count: Number(p.days),
          amount: formatMoney(language, { amount: Number(p.amount), currency: String(p.currency) }),
          date: formatGameDate(language, toDate(Number(p.until)), false),
        });
      case 'refitDone':
        return t('msg.refitDone', p);
      case 'ordered':
        return t('msg.ordered', { ...p, count: Number(p.count), amount: money(p), first: date(p.first), last: date(p.last) });
      case 'orderPayment':
        return t('msg.orderPayment', { amount: money(p) });
      case 'orderCancelled':
        return t('msg.orderCancelled', { ...p, amount: money(p) });
      case 'bought':
        return t('msg.bought', { ...p, amount: money(p), date: date(p.deliveryAt) });
      // Used-aircraft auctions (2026-12-30).
      case 'auctionAnnounced':
        return t('msg.auctionAnnounced', { ...p, date: date(p.at) });
      case 'auctionDefault':
      case 'auctionSold':
      case 'auctionUnsold':
        return t(`msg.${m.kind}`, { ...p, amount: money(p) });
      case 'inspectionReady':
        return t(p.findings ? 'msg.inspectionReady' : 'msg.inspectionGood', { ...p, list: findings(p.findings), amount: formatMoney(language, { amount: Number(p.usd), currency: 'USD' }) });
      case 'auctionHint':
      case 'auctionToday':
      case 'auctionWon':
      case 'auctionLost': {
        const cash = (v: unknown) => formatMoney(language, { amount: Number(v), currency: String(p.currency ?? 'USD') });
        const name = `${Number(p.count) > 1 ? `${p.count} × ` : ''}${p.type}`;
        return t(m.kind === 'auctionWon' && Number(p.repair) > 0 ? 'msg.auctionWonRepair' : `msg.${m.kind}`, { ...p, name, amount: cash(p.amount), yours: cash(p.yours), repair: cash(p.repair), list: findings(p.findings), date: p.at ? date(p.at) : '' });
      }
      // Passenger-to-freighter conversions (Phase 11.5b).
      case 'conversionBooked':
        return t('msg.conversionBooked', { ...p, amount: money(p), start: date(p.startAt), until: date(p.until) });
      case 'conversionStarted':
        return t('msg.conversionStarted', { ...p, until: date(p.until) });
      case 'conversionDone':
        return t('msg.conversionDone', p);
      case 'sold':
      case 'scrapped':
        return t(`msg.${m.kind}`, { ...p, amount: money(p) });
      case 'leaseEnding':
        return t('msg.leaseEnding', { ...p, date: date(p.endAt) });
      case 'leaseEnded':
        return t('msg.leaseEnded', { ...p, count: Number(p.routes) });
      case 'leaseReturned':
        return t('msg.leaseReturned', { ...p, count: Number(p.routes), amount: money(p) });
      case 'leaseExtended':
        return t('msg.leaseExtended', { ...p, amount: money(p), date: date(p.endAt) });
      // Maintenance (Phase 4.2)
      case 'checkPlanned':
        return t('msg.checkPlanned', { ...p, check: t(`maint.check.${p.check}`), date: date(p.start), due: date(p.due) });
      case 'checkMoved':
        return t('msg.checkMoved', { ...p, check: t(`maint.check.${p.check}`), date: date(p.start) });
      case 'checkStarted':
        return t(Number(p.reserves) > 0 ? 'msg.checkStartedReserves' : 'msg.checkStarted', {
          ...p,
          check: t(`maint.check.${p.check}`),
          where: t(`maint.where.${p.where}`),
          date: date(p.until),
          amount: money(p),
          reserves: formatMoney(language, { amount: Number(p.reserves), currency: String(p.currency) }),
        });
      case 'checkDone':
        return t('msg.checkDone', { ...p, check: t(`maint.check.${p.check}`) });
      case 'aCheckGrounded':
        return t('msg.aCheckGrounded', p);
      case 'failure':
        return t('msg.failure', { ...p, count: Number(p.flights), date: `${date(p.until)} ${formatZulu(toDate(Number(p.until)))}`, amount: money(p) });
      case 'safetyEvent':
        return t('msg.safetyEvent', { ...p, what: t(`safety.event.${p.cause}`), count: Number(p.flights), date: `${date(p.until)} ${formatZulu(toDate(Number(p.until)))}`, amount: money(p) });
      case 'safetyAudit':
        return Number(p.count) ? t('msg.safetyAudit', { count: Number(p.count), date: date(p.due) }) : t('msg.safetyAuditClean');
      case 'auditLate':
        return t('msg.auditLate', { count: Number(p.count) });
      case 'postsOutgrown':
        return t('msg.postsOutgrown', { count: Number(p.count), aircraft: p.aircraft, date: date(p.until) });
      case 'postsEnded':
        return t('msg.postsEnded', { count: Number(p.count) });
      case 'hangarOrdered': {
        const airport = world?.airportById.get(String(p.airport));
        return t('msg.hangarOrdered', { ...p, size: t(`maint.size.${p.size}`), airport: airport?.iata ?? p.airport, date: date(p.readyAt), amount: money(p) });
      }
      // Liveries (Phase 4.3)
      case 'liveryChanged':
        return t('msg.liveryChanged', { count: Number(p.count) });
      case 'repaintStarted':
        return t('msg.repaintStarted', { ...p, date: date(p.until), amount: money(p) });
      case 'repaintDone':
        return t('msg.repaintDone', p);
      // World events (Phase 5.1)
      case 'worldEvent':
      case 'eventAffects':
        return t(m.kind === 'worldEvent' ? 'msg.worldEvent' : 'msg.eventAffects', {
          what: p.historic ? t(`hist.${p.historic}.name`) : t(`world.kind.${p.event}`, { label: p.label }),
          where: placeNames(String(p.area), String(p.where)),
          date: Number(p.open) ? t('world.openEnd') : date(p.until),
          depth: p.depth,
        });
      case 'eventCancellations':
        return t('msg.eventCancellations', {
          count: Number(p.flights),
          pax: p.pax,
          amount: money(p),
          why: String(p.events).split(',').map((k) => t(`world.kind.${k}`, { label: '' }).replace(' ()', '')).join(', '),
        });
      case 'noProfitableRoute':
        // The best route earns a little, but too little to propose (shown as "earns only", not as a negative loss).
        if (Number(p.loss) < 0) return t('msg.noProfitableRouteThin', { registration: p.registration, route: p.route, frequency: p.frequency, earn: formatMoney(language, { amount: -Number(p.loss), currency: String(p.currency) }) });
        return t(Number(p.wide) ? 'msg.noProfitableRouteWide' : 'msg.noProfitableRoute', { registration: p.registration, route: p.route, frequency: p.frequency, loss: formatMoney(language, { amount: Number(p.loss), currency: String(p.currency) }) });
      case 'planArrived':
      case 'planRoutesOpened':
      case 'replacementDone':
      case 'replacementFailed':
      case 'fleetOrdered':
      case 'optionLapsed':
      case 'winterBack':
        return t(`msg.${m.kind}`, p);
      case 'optionFirmed':
        return t('msg.optionFirmed', { type: p.type, date: date(p.date) });
      case 'crisisWarning':
        return `${t(`msg.crisisWarning_${p.cause}`, p)} ${t(p.heads === 0 ? 'msg.crisisNoHeads' : p.cause === 'market' ? 'msg.crisisHeadsMarket' : 'msg.crisisHeads')}`;
      case 'crisisStarted':
        return t('msg.crisisStarted', { ...p, level: t(`crisis.levelShort.${p.level}`), date: date(p.date) });
      case 'crisisParked':
      case 'crisisReturned':
        return t(`msg.${m.kind}`, { ...p, count: Number(p.count) });
      case 'crisisOver':
        return t('msg.crisisOver');
      case 'ownerHelp':
        return t(p.ownerKind === 'investors' || p.ownerKind === 'public' ? 'msg.ownerHelp_new' : 'msg.ownerHelp_group', { amount: money(p), owner: p.owner });
      case 'ordersDeferred':
        return t('msg.ordersDeferred', { count: Number(p.count), date: date(p.first) });
      case 'winterParked':
        return t('msg.winterParked', { registration: p.registration, from: date(p.from), until: date(p.until) });
      case 'winterSubleased':
        return t('msg.winterSubleased', { registration: p.registration, lessee: p.lessee, rent: formatMoney(language, { amount: Number(p.rent), currency: String(p.currency) }) });
      case 'planPartMissing':
        return t('msg.planPartMissing', { type: p.type, routes: p.routes });
      case 'planRoutesFailed':
        return t(p.reason === 'slots' ? 'msg.planRoutesFailedSlots' : 'msg.planRoutesFailed', { registration: p.registration, route: p.route, airport: p.airport });
      case 'replacementWaits':
      case 'planWaitsCrews':
      case 'planWaitsRights':
        return t(`msg.${m.kind}`, { ...p, date: date(p.date) });
      case 'achievement':
        return t('msg.achievement', { name: t(`achievements.item.${p.id}.name`) });
      case 'achievements':
        return t('msg.achievements', { count: Number(p.count) });
      case 'awardsPresented':
        return t('msg.awardsPresented', { airline: p.airline, year: p.year });
      case 'awardWon':
        return t('msg.awardWon', { year: p.year, award: p.award === 'region' ? t('rankings.award.region', { region: t(`rankings.region.${p.region}`) }) : t(`rankings.award.${p.award}`) });
      case 'scenarioResult':
        return t('msg.scenarioResult', { scenario: t(`goals.name.${p.scenario}`), medal: t(`goals.medal.${p.medal}`) });
      case 'hardcoreOn':
        return t('msg.hardcoreOn');
      // Onboard product (2026-12-13)
      case 'catererSigned':
        return t('msg.catererSigned', { ...p, start: date(p.start), until: date(p.until) });
      case 'catererStarts':
      case 'catererEnding':
        return t(`msg.${m.kind}`, { ...p, until: date(p.until) });
      case 'lookDone':
        return t('msg.lookDone', { count: Number(p.aircraft) });
      case 'cabinProgStart':
        return t('msg.cabinProgStart', { ...p, first: date(p.first), amount: formatMoney(language, { amount: Number(p.amount), currency: String(p.currency) }) });
      case 'cabinProgDelay':
        return t('msg.cabinProgDelay', { ...p, count: Number(p.months), first: date(p.first) });
      case 'cabinProgFirst':
        return t('msg.cabinProgFirst', { ...p, until: date(p.until) });
      case 'cabinProgAircraft':
        return t(Number(p.until) ? 'msg.cabinProgAircraft' : 'msg.cabinProgAircraftCheck', { ...p, until: date(p.until) });
      case 'cabinProgApproved':
      case 'cabinProgDone':
      case 'cabinProgStopped':
        return t(`msg.${m.kind}`, { ...p, count: Number(p.count) });
      case 'cabinProgLate':
      case 'cabinProgShort':
        return t(`msg.${m.kind}`, p);
      case 'onboardFitted':
        return t('msg.onboardFitted', { registration: p.registration, wifi: t(`onboard.wifi.${p.wifi}`), ife: t(`onboard.ife.${p.ife}`) });
      // Airport incentives (2026-12-13)
      case 'incentiveOffer':
        return t('msg.incentiveOffer', { ...p, until: date(p.until) });
      case 'talkAnswer':
        return t('msg.talkAnswer', { ...p, until: date(p.until), marketing: formatMoney(language, { amount: Number(p.marketing), currency: 'USD' }) });
      case 'growthRefused':
        return t('msg.growthRefused', { airport: p.airport, why: t(`talks.refused.${p.why}`) });
      case 'growthOffer':
      case 'growthFinal':
      case 'growthSigned':
        return t(`msg.${m.kind}`, { ...p, off: formatNumber(language, Number(p.off), 1), growth: formatNumber(language, Number(p.growth)), count: Number(p.count) });
      case 'growthPaid':
      case 'growthMissed':
      case 'growthDropped':
        return t(`msg.${m.kind}`, { ...p, pax: formatNumber(language, Number(p.pax)), target: formatNumber(language, Number(p.target)), amount: p.amount !== undefined ? money(p) : '' });
      case 'growthEnded':
      case 'growthExpired':
        return t(`msg.${m.kind}`, p);
      case 'incentiveAsked':
      case 'incentiveRefused':
      case 'incentiveSigned':
      case 'incentiveEnded':
      case 'incentiveWarning':
        return t(`msg.${m.kind}`, p);
      case 'incentiveBroken':
        return t('msg.incentiveBroken', { airport: p.airport, amount: money(p) });
      // Fleet groundings (2026-12-13)
      case 'groundingNews':
      case 'groundingOverNews':
      case 'groundingStarted':
      case 'groundingEnded':
        return t(`msg.${m.kind}`, { name: groundingName(t, p), count: Number(p.count ?? 0), until: p.until ? date(p.until) : '' });
      case 'groundingCompensation':
        return t('msg.groundingCompensation', { name: groundingName(t, p), maker: p.maker, amount: money(p), days: formatNumber(language, Number(p.days)) });
      case 'deliveryHeld':
        return t('msg.deliveryHeld', { registration: p.registration, until: date(p.until) });
      // Aircraft programmes (2026-12-22)
      case 'programmeLaunched':
      case 'programmeFirstFlight':
      case 'programmeCertified':
      case 'programmeInService':
      case 'programmeCancelled':
      case 'programmeShelved':
      case 'programmeDelayed':
        return t(`msg.${m.kind}`, { maker: p.maker, name: p.name, eis: p.eis ? formatMonthYear(language, toDate(Number(p.eis))) : '', count: Number(p.months ?? 0) });
      case 'ordersDelayed':
        return t('msg.ordersDelayed', { type: p.type, count: Number(p.count), first: date(p.first) });
      case 'ordersCancelledByMaker':
        return t('msg.ordersCancelledByMaker', { name: p.name, count: Number(p.count), amount: money(p) });
      // Noise rules (Phase 12.3)
      case 'rivalOrder':
        return t('msg.rivalOrder', { ...p, count: Number(p.count) });
      case 'rivalNewType':
      case 'rivalLastOf':
        return t(`msg.${m.kind}`, p);
      case 'upgradeAvailable':
        return t('msg.upgradeAvailable', { maker: p.maker, name: t(`upgrade.name.${p.upgrade}`), count: Number(p.count) });
      case 'upgradeFitted':
        return p.until
          ? t('msg.upgradeFittedShop', { registration: p.registration, name: t(`upgrade.name.${p.upgrade}`), until: date(p.until) })
          : t('msg.upgradeFitted', { registration: p.registration, name: t(`upgrade.name.${p.upgrade}`) });
      case 'hushkitFitted':
        return t('msg.hushkitFitted', { registration: p.registration, until: date(p.until) });
      case 'noiseBanSoon':
        return t(Number(p.hushkit) ? 'msg.noiseBanSoonKit' : 'msg.noiseBanSoon', { registration: p.registration, airport: p.airport, from: String(p.from) });
      case 'startupNoPlan':
        return t('msg.startupNoPlan', { hub: p.hub, model: t(`business.model.${p.model}`) });
      // Own subsidiaries (Phase 11.3)
      case 'subsidiaryFounded':
        return t('msg.subsidiaryFounded', { name: p.name, hub: p.hub, capital: formatMoney(language, { amount: Number(p.capital), currency: String(p.currency) }), date: date(p.date) });
      case 'subsidiaryHandover':
        return t('msg.subsidiaryHandover', { name: p.name, count: Number(p.count) }) + (p.kept ? t('msg.subsidiaryHandoverKept', { kept: p.kept }) : '');
      case 'certificateReady':
        return t('msg.certificateReady', p);
      case 'groupTransfer':
        return t('msg.groupTransfer', { from: p.from, amount: money(p) });
      case 'groupAircraft':
        return t('msg.groupAircraft', p);
      case 'groupSupport':
        return t('msg.groupSupport', { name: p.name, amount: money(p) });
      case 'hangarReady': {
        const airport = world?.airportById.get(String(p.airport));
        return t('msg.hangarReady', { size: t(`maint.size.${p.size}`), airport: airport?.iata ?? p.airport });
      }
      default: {
        // A new kind of message without a text here doesn't compile (2026-12-25: ten kinds had shown empty lines).
        const missing: never = m.kind;
        return missing;
      }
    }
  };

  const line = (m: GameMessage) => {
    const at = toDate(m.at);
    return (
      <li key={m.id} className={`msglog__item msglog__item--${m.level}`}>
        <span className="msglog__time mono">
          {formatGameDate(language, at, false)} {formatZulu(at)}
        </span>
        <span className="msglog__text">
          {tags && m.airlineId && tags[m.airlineId] ? <span className="chip chip--small">{tags[m.airlineId]}</span> : null} {text(m)}
        </span>
      </li>
    );
  };
  if (!grouped) return <ol className="msglog">{shown.map(line)}</ol>;
  // By week, newest first: what matters one by one, then the week's routine reports in a line that opens.
  const oldest = single.length > limit ? shown.at(-1)!.at : -Infinity;
  const weeks = new Map<number, GameMessage[]>();
  /** Weeks without anything but routine become one line (2026-12-28). */
  let quiet = false;
  const lastWeek = messages.length ? mondayOf(messages.at(-1)!.at) : 0;
  const keyOf = (m: GameMessage) => mondayOf(m.at);
  const busy = new Set(messages.filter((m) => !routineGroup(m)).map(keyOf));
  for (const m of messages) if (m.at >= oldest) (weeks.get(mondayOf(m.at)) ?? weeks.set(mondayOf(m.at), []).get(mondayOf(m.at))!).push(m);
  return (
    <ol className="msglog msglog--grouped">
      {[...weeks].sort((a, b) => b[0] - a[0]).map(([start, list]) => {
        const calm = !busy.has(start) && start !== lastWeek;
        if (calm && quiet) return null;
        quiet = calm;
        if (calm) {
          // This week and the quiet ones right before it.
          let from = start;
          while (weeks.has(from - 7 * DAY) && !busy.has(from - 7 * DAY)) from -= 7 * DAY;
          const count = (start - from) / (7 * DAY) + 1;
          return (
            <li key={start} className="msglog__week small muted">
              {count > 1 ? t('msgGroup.quietWeeks', { from: formatGameDate(language, toDate(from), false), to: formatGameDate(language, toDate(start + 6 * DAY), false) }) : t('msgGroup.quietWeek', { date: formatGameDate(language, toDate(start), false) })}
            </li>
          );
        }
        const routine = list.filter((m) => routineGroup(m)).reverse();
        const groups = new Map<RoutineGroup, number>();
        for (const m of routine) groups.set(routineGroup(m)!, (groups.get(routineGroup(m)!) ?? 0) + 1);
        return (
          <Fragment key={start}>
            <li className="msglog__week small muted">{t('msgGroup.week', { date: formatGameDate(language, toDate(start), false) })}</li>
            {list.filter((m) => !routineGroup(m)).reverse().map(line)}
            {routine.length > 0 && (
              <li className="msglog__routine">
                <details>
                  <summary className="small">
                    {t('msgGroup.routine', { count: routine.length })}: {[...groups].sort((a, b) => b[1] - a[1]).map(([g, n]) => `${t(`msgGroup.${g}`)} ${n}`).join(' · ')}
                  </summary>
                  <ol className="msglog__inner">{routine.map(line)}</ol>
                </details>
              </li>
            )}
          </Fragment>
        );
      })}
    </ol>
  );
}

const DAY = 1440;
/** The Monday a time's week starts on (1 January 1950 was a Sunday). */
const mondayOf = (time: number) => (Math.floor((time / DAY - 1) / 7) * 7 + 1) * DAY;
