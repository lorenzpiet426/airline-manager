// A manager's proposal as the player sees it (2026-12-23, out of ManagementScreen.tsx): the text, the options with their
// decision memos, the other heads' views and the buttons to decide. Used by the inbox and the to-do list on Ops.
import { workName } from '../airport/workName';
import { useTermsText } from '../fleet/WageTalks';
import { dealProblem, requestFromProposal } from '../../engine/deals';
import { getAircraftType } from '../../data/aircraft';
import { hrefFor } from '../navigation';
import { seatModelById } from '../../data/seatModels';
import { supplierOf } from '../../engine/cabinProgramme';
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import type { Command } from '../../engine/commands';
import { headsOf } from '../../engine/managers';
import { convert, money } from '../../engine/money';
import type { Airline, GameState, Opinion, PackagePart, Proposal, ProposalOption, TimetableChangeView } from '../../engine/state';
import { toDate } from '../../engine/time';
import type { UnionGroup } from '../../data/unions';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { unionName } from '../fleet/Unions';
import { familyName } from '../fleet/families';
import { clientLabel } from '../game/charterText';
import type { Airport } from '../../data/types';
import type { World } from '../../data/world';
import { useGameWorld } from '../game/useEngineWorld';
import { AskReasons } from './AskPanel';
import { StartupPlan } from './StartupChoice';
import { Note } from '../components/Note';

type Run = (command: Command) => Promise<void>;

/** Money helpers in the airline's book currency. */
export function useMoney(game: GameState, airline: Airline) {
  const { language } = useSettings();
  const fmt = (usd: number) => formatMoney(language, convert(money(usd, 'USD'), airline.currency, game.fx));
  return { fmt, signed: (usd: number) => (usd >= 0 ? '+' : '') + fmt(usd) };
}

/** A proposal or decision in words. */
export function useProposalText() {
  const plain = usePlainProposalText();
  const world = useGameWorld();
  // "OPO–BVA (Beauvais)": the first few destinations by name too (2026-12-28), not everybody knows the codes.
  return (p: Proposal, fmt: (usd: number) => string) => {
    let left = p.kind === 'startupPlan' ? 0 : 2;
    const seen = new Set<string>();
    return plain(p, fmt).replace(/([A-Z]{3}–)([A-Z]{3})(?![A-Za-z])/g, (all, from: string, code: string) => {
      const a = left > 0 && !seen.has(code) ? world && byIata(world).get(code) : undefined;
      if (!a) return all;
      seen.add(code);
      left--;
      return `${from}${code} (${a.city.replace(/\s*\((.*)\)/, ' $1')})`;
    });
  };
}

const iataMaps = new WeakMap<World, Map<string, Airport>>();
function byIata(world: World): Map<string, Airport> {
  let map = iataMaps.get(world);
  if (!map) iataMaps.set(world, (map = new Map([...world.airportById.values()].flatMap((a) => (a.iata ? [[a.iata, a] as const] : [])))));
  return map;
}

function usePlainProposalText() {
  const terms = useTermsText();
  const { t } = useTranslation();
  const { language } = useSettings();
  return (p: Proposal, fmt: (usd: number) => string) => {
    const q = p.params;
    if (p.kind === 'wageOffer') {
      return t('mgmt.proposal.wageOffer', {
        union: unionName(t, String(q.country), q.group as UnionGroup),
        group: t(`unions.group.${q.group}`),
        offer: `${formatNumber(language, Number(q.offer), 1)} %`,
        demand: `${formatNumber(language, Number(q.demand), 1)} %`,
      }) + terms(q);
    }
    if (p.kind === 'acquire') {
      const text = [
        t(`mgmt.acquire.${q.how}`, { ...q, arrival: formatGameDate(language, new Date(String(q.arrival)), false) }),
        q.asked ? '' : t(`mgmt.acquirePurpose.${q.reason}`, q),
        q.fee ? t('mgmt.acquireFee', q) : '',
        q.newFamily ? t('mgmt.acquireNewFamily') : '',
      ];
      return text.filter(Boolean).join(' ');
    }
    if (p.kind === 'startupPlan') {
      const text = [
        q.strategy ? `${t(`mgmt.strategy.${q.strategy}`)}: ${t(`mgmt.strategyHint.${q.strategy}`)}` : '',
        t('mgmt.proposal.startupPlan', { ...q, count: Number(q.count), how: t(`mgmt.how.${q.how}`) }),
        q.charters ? t('mgmt.proposal.startupCharters', { charters: q.charters }) : '',
        q.stop && q.stop !== 'offers' ? t(`mgmt.proposal.startupStop.${q.stop}`) : '',
      ];
      return text.filter(Boolean).join(' ');
    }
    if (p.kind === 'growthOrder') {
      const fmtDate = (v: string | number) => formatGameDate(language, new Date(String(v)), false);
      return `${t('mgmt.proposal.growthOrder', { ...q, first: fmtDate(q.first!), last: fmtDate(q.last!) })}${q.fit ? ` ${t('mgmt.proposal.withCabin', q)}` : ''}`;
    }
    if (p.kind === 'fleetOrder') {
      const fmtDate = (v: string | number) => formatGameDate(language, new Date(String(v)), false);
      return `${t('mgmt.proposal.fleetOrder', { ...q, first: fmtDate(q.first!), last: fmtDate(q.last!) })}${q.fit ? ` ${t('mgmt.proposal.withCabin', q)}` : ''}`;
    }
    if (p.kind === 'arrivalCabin') return t('mgmt.proposal.arrivalCabin', { ...q, count: Number(q.count), date: formatGameDate(language, new Date(String(q.date)), false) });
    if (p.kind === 'closeFindings') return t('mgmt.proposal.closeFindings', { count: Number(q.count), amount: fmt(Number(q.usd)), date: formatGameDate(language, toDate(Number(q.due)), false) });
    if (p.kind === 'safetyMeasure') return t('mgmt.proposal.safetyMeasure', { ...q, name: t(`safety.measure.${q.measure}.name`), does: t(`safety.measure.${q.measure}.does`), amount: fmt(Number(q.usd)) });
    if (p.kind === 'efficientFlying') return t('mgmt.proposal.efficientFlying', { pct: formatNumber(language, Number(q.pct), 1), amount: fmt(Number(q.usd)) });
    if (p.kind === 'hushkit' || p.kind === 'financeIpo') return t(`mgmt.proposal.${p.kind}`, { ...q, amount: fmt(Number(q.usd)) });
    if (p.kind === 'unbundle') return t('mgmt.proposal.unbundle', { model: t(`business.model.${q.model}`), loss: fmt(Number(q.loss)) });
    if (p.kind === 'switchModel') return t('mgmt.proposal.switchModel', { model: t(`business.model.${q.model}`), loss: fmt(Number(q.loss)) });
    if (p.kind === 'foundSubsidiary') return t('mgmt.proposal.foundSubsidiary', { model: t(`business.model.${q.model}`), count: Number(q.routes), loss: fmt(Number(q.loss)) });
    if (p.kind === 'buildHangar') return t('mgmt.proposal.buildHangar', { size: t(`mgmt.size.${q.size}`), cost: fmt(Number(q.usd)) });
    if (p.kind === 'crisisPlan') return `${t(`crisis.level.${q.level}`)}: ${t(`crisis.does.${q.level}`)} ${t(`crisis.why.${q.cause}`, q)}`;
    if (p.kind === 'winterPlan') {
      const d = (v: string | number | undefined) => formatGameDate(language, toDate(Number(v)), false);
      return t('mgmt.proposal.winterPlan', { count: Number(q.count), from: d(q.from), until: d(q.until) });
    }
    if (p.kind === 'specialDays') {
      const parts = [Number(q.extras) ? t('special.extras', { count: Number(q.extras) }) : '', Number(q.rests) ? t('special.rests', { count: Number(q.rests) }) : ''].filter(Boolean);
      return t('mgmt.proposal.specialDays', { name: t(`special.name.${q.special}`), date: formatGameDate(language, toDate(Number(q.main)), false), changes: parts.join(', '), gain: fmt(Number(q.gainUsd)) });
    }
    if (p.kind === 'crewReduce') return t('mgmt.proposal.crewReduce', { pilots: Number(q.pilots), cabin: Number(q.cabin), severance: fmt(Number(q.severance)) });
    if (p.kind === 'upgrade') return t('mgmt.proposal.upgrade', { name: t(`upgrade.name.${q.upgrade}`), count: Number(q.count), cost: fmt(Number(q.costUsd)), saves: fmt(Number(q.savesUsd)) });
    if (p.kind === 'refurbish') return t('mgmt.proposal.refurbish', { type: q.type, count: Number(q.count), age: Number(q.age) });
    if (p.kind === 'cabinProgramme' || p.kind === 'wifiProgramme') {
      const models = String(q.seats ?? '').split(',').filter(Boolean).map((id) => seatModelById.get(id)).filter((x) => !!x).map((x) => `${x!.maker} ${x!.model}`).join(', ');
      return p.kind === 'wifiProgramme'
        ? t('mgmt.proposal.wifiProgramme', { type: q.type, count: Number(q.count), months: Number(q.months), wifi: t(`onboard.wifi.${q.wifi}`), ife: t(`onboard.ife.${q.ife}`), supplier: supplierOf(String(q.supplier))?.name ?? '—' })
        : `${t('mgmt.proposal.cabinProgramme', { type: q.type, count: Number(q.count), months: Number(q.months), cabin: q.cabin })}${models ? ` ${t('mgmt.proposal.cabinProgrammeSeats', { seats: models })}` : ''}`;
    }
    if (p.kind === 'onboardFit') return t('mgmt.proposal.onboardFit', { ...q, wifi: t(`onboard.wifi.${q.wifi}`), ife: t(`onboard.ife.${q.ife}`) });
    if (p.kind === 'charterBid') {
      const kind = String(q.kind);
      const where = kind === 'acmi' || kind === 'cargoAcmi' || kind === 'cmi' ? t('charter.acmiAt', { base: q.origin }) : `${q.origin}–${q.destination}`;
      return t(q.registration ? 'mgmt.proposal.charterBid' : 'mgmt.proposal.charterBidBlock', {
        ...q,
        // English writes the kind small inside a sentence (German nouns stay capital); ACMI and CMI are abbreviations.
        what: `${language === 'en' ? t(`charter.kind.${kind}`).replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase()) : t(`charter.kind.${kind}`)} ${where}`,
        client: clientLabel(t, language, String(q.client ?? ''), q.who),
      });
    }
    if (p.kind === 'flightFares') {
      const parts = [Number(q.up) ? t('mix.flightFares.up', { count: Number(q.up), max: q.max }) : '', Number(q.down) ? t('mix.flightFares.down', { count: Number(q.down), min: q.min }) : ''].filter(Boolean);
      return t('mgmt.proposal.flightFares', { ...q, changes: parts.join(t('mix.flightFares.and')) });
    }
    if (p.kind === 'bucketLimits' || p.kind === 'bucketPrice') return t(`mgmt.proposal.${p.kind}`, { ...q, cls: t(`cabin.class.${q.cls}`) });
    if (p.kind === 'extraChange') {
      const mode = (m: string) => t(`sales.mode.${q.extra === 'wifiPlans' ? `wifi_${m}` : m}`);
      return t('mgmt.proposal.extraChange', { extra: t(`sales.name.${q.extra}`), cls: t(`cabin.class.${q.cls}`), from: mode(String(q.from)), to: mode(String(q.to)) });
    }
    if (p.kind === 'diningChange') {
      const cls = t(`cabin.class.${q.cls}`);
      return t('mgmt.proposal.diningChange', {
        product: q.name ?? t(`products.std.${q.scope}`, { cls }),
        what: q.band ? t('dining.drinksFor', { band: t(`onboard.band.${q.band}`) }) : t(`dining.title.${q.part}`),
        from: t(`dining.${q.part}.${q.from}`),
        to: t(`dining.${q.part}.${q.to}`),
      });
    }
    if (p.kind === 'catererTender') return t(q.renew ? 'mgmt.proposal.catererRenew' : q.now ? 'mgmt.proposal.catererSwitch' : 'mgmt.proposal.catererFirst', { ...q, count: Number(q.years) });
    if (p.kind === 'cabinLook') return t('mgmt.proposal.cabinLook', { count: Number(q.aircraft), cover: t(`look.cover.${q.cover}`), light: t(`look.light.${q.light}`) });
    if (p.kind === 'groundChange')
      return t('mgmt.proposal.groundChange', { extra: t(`ground.name.${q.extra}`), cls: t(`cabin.class.${q.cls}`), from: t(`ground.mode.${q.from}`), to: t(`ground.mode.${q.to}`) });
    if (p.kind === 'routeService')
      return t('mgmt.proposal.routeService', { route: q.route, cls: t(`cabin.class.${q.cls}`), from: t(`onboard.meal.${q.from}`), to: t(`onboard.meal.${q.to}`) });
    if (p.kind === 'serviceChange')
      return t('mgmt.proposal.serviceChange', { cls: t(`cabin.class.${q.cls}`), band: t(`onboard.band.${q.band}`), from: t(`onboard.meal.${q.from}`), to: t(`onboard.meal.${q.to}`) });
    // The head of finance (2026-12-13): amounts in the book currency.
    if (p.kind.startsWith('finance')) {
      return t(`mgmt.proposal.${p.kind}`, {
        ...q,
        amount: fmt(Number(q.amountUsd ?? 0)),
        profit: fmt(Number(q.profitUsd ?? 0)),
        cost: fmt(Number(q.costUsd ?? 0)),
        loanName: q.loan ? t(`mgmt.proposal.loanName.${q.loan}`) : '',
        onAircraft: q.registration && q.loan === 'aircraft' ? t('mgmt.proposal.onAircraft', { registration: q.registration }) : '',
        policyName: q.policy ? t(`mgmt.proposal.policyName.${q.policy}`) : '',
      });
    }
    // The hub and the partners (2026-12-13).
    if (p.kind === 'buildLounge' || p.kind === 'renewLounge') {
      const rooms = String(q.features ?? '').split(',').filter(Boolean).map((f) => t(`lounge.feature.${f}`));
      return t(`mgmt.proposal.${p.kind}`, { months: 6, ...q, qualityName: t(`lounge.quality.${q.quality}`), rooms: rooms.length ? `, ${rooms.join(', ')}` : '' });
    }
    if (p.kind === 'facility') return t(`mgmt.proposal.facility.${q.what}`, { ...q, cost: fmt(Number(q.cost)), date: formatGameDate(language, toDate(Number(q.at)), false) });
    if (p.kind === 'airportWork') return t(`mgmt.proposal.airportWork.${q.stance}`, { ...q, project: workName(t, String(q.what), String(q.name)), cost: fmt(Number(q.cost)), date: formatGameDate(language, toDate(Number(q.at)), false) });
    if (p.kind === 'hangarOthers') return t('mgmt.proposal.hangarOthers', { airport: q.airport, sizeName: t(`maint.size.${q.size}`) });
    if (p.kind === 'gateContract') return t('mgmt.proposal.gateContract', { ...q, count: Number(q.n) });
    if (p.kind === 'ownPier') return t('mgmt.proposal.ownPier', { airport: q.airport, count: Number(q.n), styleName: t(`gates.style.${q.style}`), how: t(q.joint ? 'mgmt.proposal.pierJoint' : 'mgmt.proposal.pierAlone', { cost: fmt(Number(q.cost)) }), date: formatGameDate(language, toDate(Number(q.at)), false) });
    if (p.kind === 'crewCare') return t('mgmt.proposal.crewCare', { product: q.name ?? t(`products.std.${q.scope}`, { cls: t(`cabin.class.${q.cls}`) }), from: t(`crewsvc.care.${q.from}`), to: t(`crewsvc.care.${q.to}`) });
    if (p.kind === 'crewTraining') return t('mgmt.proposal.crewTraining', { from: t(`crewsvc.training.${q.from}`), to: t(`crewsvc.training.${q.to}`) });
    if (p.kind === 'trainingCentre') {
      const twin = q.b === q.a;
      const sims = twin ? t('mgmt.proposal.twoSims', { name: familyName(String(q.a)) }) : q.b ? t('mgmt.proposal.mixedSims', { a: familyName(String(q.a)), b: familyName(String(q.b)) }) : t('mgmt.proposal.oneSim', { name: familyName(String(q.a)) });
      return t(Number(q.used) ? 'mgmt.proposal.trainingCentreUsed' : 'mgmt.proposal.trainingCentre', { airport: q.airport, sims, cost: fmt(Number(q.cost)), date: formatGameDate(language, toDate(Number(q.at)), false) });
    }
    if (p.kind === 'simulator') return t(Number(q.used) ? 'mgmt.proposal.simulatorUsed' : 'mgmt.proposal.simulator', { name: familyName(String(q.family)), cost: fmt(Number(q.cost)), date: formatGameDate(language, toDate(Number(q.at)), false) });
    if (p.kind === 'cadetClass') return t(`mgmt.proposal.cadetClass.${q.pay}`, { count: Number(q.count), need: Number(q.need), name: familyName(String(q.family)), cost: fmt(Number(q.cost)), date: formatGameDate(language, toDate(Number(q.at)), false) });
    if (p.kind === 'pilotSchool') return t('mgmt.proposal.pilotSchool', { cost: fmt(Number(q.cost)), cadets: Number(q.cadets), students: Number(q.students) });
    if (p.kind === 'leaseOutAd' || p.kind === 'leaseOutDeal') return t(`mgmt.proposal.${p.kind}`, { ...q, years: Number(q.years) });
    if (p.kind.startsWith('lesseeCut') || p.kind.startsWith('lesseeExtend')) return t(`mgmt.proposal.${p.kind}`, { ...q, rent: fmt(Number(q.rent)), before: fmt(Number(q.before)), date: formatGameDate(language, toDate(Number(q.end)), false) });
    if (p.kind === 'cardTender') return t(Number(q.renew) ? 'mgmt.proposal.cardRenew' : 'mgmt.proposal.cardTender', { ...q, members: formatNumber(language, Number(q.members)), usd: fmt(Number(q.usd)) });
    if (p.kind === 'cardDeal') return t('mgmt.proposal.cardDeal', { ...q, cents: formatNumber(language, Number(q.cents), 2) });
    if (p.kind === 'foundHolidays') return t('mgmt.proposal.foundHolidays', { ...q, count: Number(q.places), customers: formatNumber(language, Number(q.customers)), cost: fmt(Number(q.cost)) });
    if (p.kind === 'closeHolidays') return t('mgmt.proposal.closeHolidays', { ...q, lost: fmt(Number(q.lost)), cost: fmt(Number(q.cost)) });
    if (p.kind === 'holidayBeds') return t(`mgmt.proposal.holidayBeds.${q.season}`, { ...q, count: Number(q.beds), beds: formatNumber(language, Number(q.beds)), cost: fmt(Number(q.cost)), off: Math.round(Number(q.discount) * 100) });
    if (p.kind === 'matchSale') return t('mgmt.proposal.matchSale', { ...q, off: Math.round(Number(q.off) * 100), date: formatGameDate(language, toDate(Number(q.until)), false) });
    if (p.kind === 'campaign' || p.kind === 'sponsoring') return t(`mgmt.proposal.campaign.${q.what}`, { ...q, cost: fmt(Number(q.cost)), theme: q.theme ? t(`marketing.theme.${q.theme}`) : '', size: t(`marketing.size.${q.size}`), count: Number(q.weeks) / (q.what === 'sponsor' ? 52 : 1), off: `${Math.round(Number(q.off ?? 0) * 100)} %` });
    if (p.kind === 'newUniform') return t('mgmt.proposal.newUniform', { people: Number(q.people), tier: t(`crewsvc.tier.${q.tier}`) });
    if (p.kind === 'airportGrowth') return t('mgmt.proposal.airportGrowth', { ...q, count: Number(q.years) });
    if (p.kind === 'applyAlliance') return t('mgmt.proposal.applyAlliance', { ...q, sponsorText: q.sponsor ? t('mgmt.proposal.sponsorText', { sponsor: q.sponsor }) : '' });
    if (p.kind === 'makeSeasonal') return t('mgmt.proposal.makeSeasonal', { route: q.route, seasonName: t(`mgmt.proposal.seasonName.${q.season}`) });
    const text = t(`mgmt.proposal.${p.kind}`, { ...q, count: Number(q.count ?? q.weeks ?? q.frequency ?? q.years ?? 0) });
    // A seasonal new route (2026-12-10) says when it flies.
    const moved = q.movedTo && p.kind === 'openRoute' ? ` ${t('mgmt.proposal.movedNote', { registration: q.registration, airport: q.movedTo })}` : '';
    return q.season && p.kind === 'openRoute' ? `${text} ${t(`mgmt.proposal.seasonNote.${q.season}`)}${moved}` : `${text}${moved}`;
  };
}

/** One proposal in full, with its buttons. */
export function ProposalCard({ p, game, airline, run, bare }: { p: Proposal; game: GameState; airline: Airline; run: Run; /** The line above already says who and until when. */ bare?: boolean }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { fmt, signed } = useMoney(game, airline);
  const text = useProposalText();
  return (
    <>
        {(!bare || p.asked) && <Note>
          {p.asked && <strong>{t('ask.question')} · </strong>}
          {t(`mgmt.dept.${p.dept}`)} · {headsOf(game, airline)[p.dept]?.name ?? (p.kind === 'startupPlan' ? t('mgmt.founders') : p.asked ? t('ask.staff') : '')} · {formatGameDate(language, toDate(p.at), false)}
        </Note>}
        {p.options?.length ? (
          <Choice p={p} airline={airline} game={game} run={run} text={(o) => text({ ...p, kind: o.kind, params: o.params }, fmt)} />
        ) : (
          <>
        <p>{text(p, fmt)}</p>
        {p.changes && p.changes.length > 0 && <ChangesTable changes={p.changes} />}
        {p.effectiveAt !== undefined && <p className="small text--info">{t('mgmt.effectiveAt', { date: formatGameDate(language, toDate(p.effectiveAt), false) })}</p>}
        {p.forecastUsd !== null && <p className="small mono">{t('mgmt.expected', { value: signed(p.forecastUsd) })}</p>}
        <Parts list={p.parts} />
        <Opinions list={p.opinions} />
          </>
        )}
        {!p.advice && <Compete p={p} game={game} airline={airline} run={run} />}
        {p.options?.length ? (
          <div className="toolbar-row">
            {p.advice && <span className="small muted">{t('mgmt.adviceOnly')}</span>}
            <button type="button" className="button button--small" onClick={() => void run({ type: 'DeclineProposal', airlineId: airline.id, payload: { id: p.id } })}>
              {p.advice ? t('mgmt.dismiss') : t(p.taken ? 'mgmt.dropRest' : p.options.length > 1 ? 'mgmt.declineAll' : 'mgmt.decline')}
            </button>
          </div>
        ) : p.advice ? (
          <div className="toolbar-row">
            <span className="small muted">{t('mgmt.adviceOnly')}</span>
            <button type="button" className="button button--small" onClick={() => void run({ type: 'DeclineProposal', airlineId: airline.id, payload: { id: p.id } })}>
              {t('mgmt.dismiss')}
            </button>
          </div>
        ) : (
          <div className="toolbar-row">
            <button type="button" className="button button--primary button--small" onClick={() => void run({ type: 'ApproveProposal', airlineId: airline.id, payload: { id: p.id } })}>
              {t('mgmt.approve')}
            </button>
            <button type="button" className="button button--small" onClick={() => void run({ type: 'DeclineProposal', airlineId: airline.id, payload: { id: p.id } })}>
              {t('mgmt.decline')}
            </button>
          </div>
        )}
    </>
  );
}

/** An order proposal can go to the makers first: they compete for it (2026-12-27). */
function Compete({ p, game, airline, run }: { p: Proposal; game: GameState; airline: Airline; run: Run }) {
  const { t } = useTranslation();
  if (p.kind !== 'fleetOrder' && p.kind !== 'growthOrder') return null;
  const request = requestFromProposal(game, p);
  if (!request) return null;
  const problem = dealProblem(game, airline, request);
  return (
    <div className="notice">
      <p className="small">{t('deals.fromProposal', { count: request.items.length, types: request.items.map((i) => getAircraftType(i.typeId).name).join(', ') })}</p>
      {problem ? (
        <Note>{t(`errors.${problem}`)}</Note>
      ) : (
        <button type="button" className="button button--small" onClick={() => void run({ type: 'StartCampaign', airlineId: airline.id, payload: request }).then(() => window.location.assign(hrefFor('acquire', { tab: 'order' })))}>
          {t('deals.compete')}
        </button>
      )}
    </div>
  );
}

/** A choice: the manager's options side by side, each with its decision memo; the first is the manager's pick. */
function Choice({ p, airline, game, run, text }: { p: Proposal; airline: Airline; game: GameState; run: Run; text: (o: ProposalOption) => string }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { fmt, signed } = useMoney(game, airline);
  const date = (time: number) => formatGameDate(language, toDate(time), false);
  const payback = (o: ProposalOption) => {
    const weekly = o.forecastUsd ?? 0;
    if (!o.memo.cashNowUsd || weekly <= 0) return null;
    const weeks = o.memo.cashNowUsd / weekly;
    return weeks < 104 ? t('mgmt.memo.paybackMonths', { count: Math.max(1, Math.round(weeks / 4.33)) }) : t('mgmt.memo.paybackYears', { years: formatNumber(language, weeks / 52, 1) });
  };
  const fact = (key: string, v: string | number) => {
    if (key === 'revenueUsd' || key === 'routesUsd' || key === 'moreUsd' || key === 'brandUsd') return signed(Number(v));
    if (key.endsWith('Usd')) return fmt(Number(v));
    if (key === 'newFamily') return Number(v) ? t('mgmt.yes') : t('mgmt.no');
    if (key === 'lesseeHealth') return t(`leaseOut.health.${v}`);
    if (key === 'how') return t(`mgmt.how.${v}`);
    if (key === 'strategy') return t(`mgmt.strategy.${v}`);
    if (key === 'season') return t(`season.only.${v}`);
    if (key === 'payCutDate' || key === 'certificateDate') return formatGameDate(language, new Date(String(v)), false);
    if (key === 'lastDelivery') return formatGameDate(language, new Date(String(v)), false);
    if (key === 'fuelPerSeat') return `${formatNumber(language, Number(v), 1)} kg`;
    if (key === 'built') return String(v);
    if (key === 'distanceKm') return `${formatNumber(language, Number(v))} km`;
    return typeof v === 'number' ? formatNumber(language, v) : v;
  };
  // A long memo opens on request (2026-12-28: a start-up plan had 18 figures, four plans side by side 72).
  const few = (o: ProposalOption) => Object.keys(o.memo.facts).length <= 4;
  const facts = (o: ProposalOption) =>
    Object.entries(o.memo.facts).map(([k, v]) => (
      <Fragment key={k}>
        <dt>{t(`mgmt.fact.${k}`)}</dt>
        <dd className="mono">{fact(k, v)}</dd>
      </Fragment>
    ));
  if (p.kind === 'startupPlan')
    return (
      <>
        <p className="small">{t('startup.intro', { count: p.options!.length })}</p>
        <div className="options options--wide">
          {p.options!.map((o, i) => (
            <StartupPlan
              key={o.id}
              o={o}
              pick={i === 0}
              only={p.options!.length === 1}
              twin={p.options!.some((x) => x !== o && x.params.strategy === o.params.strategy)}
              money={(usd) => formatMoney(language, convert(money(usd, 'USD'), airline.currency, game.fx))}
              memo={
                <dl className="facts">
                  <dt>{t('mgmt.memo.year')}</dt>
                  <dd className="mono">{signed((o.forecastUsd ?? 0) * 52)}</dd>
                  <dt>{t('mgmt.memo.range')}</dt>
                  <dd className="mono small">
                    {signed(o.memo.low)} … {signed(o.memo.high)}
                  </dd>
                  {payback(o) && (
                    <>
                      <dt>{t('mgmt.memo.payback')}</dt>
                      <dd className="mono">{payback(o)}</dd>
                    </>
                  )}
                  {facts(o)}
                </dl>
              }
              choose={
                o.unavailable ? (
                  <p className="small text--caution">{t('mgmt.unavailable', { reason: t(`errors.${o.unavailable}`, { defaultValue: t('mgmt.notPossible') }) })}</p>
                ) : (
                  <button
                    type="button"
                    className={`button${i === 0 ? ' button--primary' : ''}`}
                    // Ops shows what happens next: when the aircraft and crews come.
                    onClick={() => void run({ type: 'ApproveProposal', airlineId: airline.id, payload: { id: p.id, optionId: o.id } }).then(() => window.location.assign(hrefFor('ops')))}
                  >
                    {t('mgmt.chooseThis')}
                  </button>
                )
              }
            />
          ))}
        </div>
      </>
    );
  return (
    <>
      <p className="small">{p.asked ? t(p.options!.length > 1 ? 'ask.answerMore' : 'ask.answer', { count: p.options!.length - 1 }) : t(`${p.exclusive ? 'mgmt.choiceOne' : 'mgmt.choiceMany'}${headsOf(game, airline)[p.dept] ? '' : 'Founders'}`, { count: p.options!.length })}</p>
      <div className="options">
        {p.options!.map((o, i) => (
          <div key={o.id} className={`option${i === 0 ? ' option--pick' : ''}${o.unavailable ? ' option--off' : ''}`}>
            <div className="option__head">
              <strong className="mono">{o.id.toUpperCase()}</strong>
              {o.params.yours ? <span className="chip">{t('ask.yours')}</span> : p.asked ? <span className="chip">{t('ask.theirs')}</span> : i === 0 && <span className="chip">{t('mgmt.pick')}</span>}
            </div>
            <p className="small">{text(o)}</p>
            <AskReasons reasons={o.reasons} verdict={o.verdict} fmt={fmt} />
            <dl className="facts">
              <dt>{t('mgmt.memo.week')}</dt>
              <dd className={`mono ${(o.forecastUsd ?? 0) >= 0 ? 'text--normal' : 'text--warning'}`}>{o.forecastUsd !== null ? signed(o.forecastUsd) : '—'}</dd>
              {o.memo.cashNowUsd > 0 && (
                <>
                  <dt>{t('mgmt.memo.cash')}</dt>
                  <dd className="mono">{fmt(o.memo.cashNowUsd)}</dd>
                </>
              )}
              <dt>{t('mgmt.memo.start')}</dt>
              <dd className="mono">{date(o.memo.startAt)}</dd>
              {payback(o) && (
                <>
                  <dt>{t('mgmt.memo.payback')}</dt>
                  <dd className="mono">{payback(o)}</dd>
                </>
              )}
              {few(o) && facts(o)}
            </dl>
            <details>
              <summary className="small">{t('mgmt.allFigures')}</summary>
              <dl className="facts">
                <dt>{t('mgmt.memo.year')}</dt>
                <dd className="mono">{o.forecastUsd !== null ? signed(o.forecastUsd * 52) : '—'}</dd>
                <dt>{t('mgmt.memo.range')}</dt>
                <dd className="mono small">
                  {signed(o.memo.low)} … {signed(o.memo.high)}
                </dd>
                {!few(o) && facts(o)}
              </dl>
            </details>
            <Parts list={o.parts} />
            <Opinions list={o.opinions} />
            {o.changes && o.changes.length > 0 && (
              <details>
                <summary className="small">{t('mgmt.showFlights', { count: o.changes.length })}</summary>
                <ChangesTable changes={o.changes} />
              </details>
            )}
            {o.effectiveAt !== undefined && <p className="small text--info">{t('mgmt.effectiveAt', { date: date(o.effectiveAt) })}</p>}
            {o.unavailable && <p className="small text--caution">{t('mgmt.unavailable', { reason: t(`errors.${o.unavailable}`, { defaultValue: t('mgmt.notPossible') }) })}</p>}
            {!p.advice && (
              <button
                type="button"
                className={`button button--small${i === 0 && !p.asked ? ' button--primary' : ''}`}
                disabled={!!o.unavailable}
                onClick={() => void run({ type: 'ApproveProposal', airlineId: airline.id, payload: { id: p.id, optionId: o.id } })}
              >
                {p.asked ? t('ask.doIt') : t(p.exclusive ? 'mgmt.chooseThis' : 'mgmt.takeThis')}
              </button>
            )}
          </div>
        ))}
      </div>
    </>
  );
}

/** A timetable package's preview: every flight that changes (time, days 1–7, aircraft) before and after. */
export function ChangesTable({ changes }: { changes: TimetableChangeView[] }) {
  const { t } = useTranslation();
  return (
    <div className="table-scroll">
      <table className="table">
        <thead>
          <tr>
            <th>{t('mgmt.changeFlight')}</th>
            <th>{t('mgmt.changeBefore')}</th>
            <th>{t('mgmt.changeAfter')}</th>
          </tr>
        </thead>
        <tbody>
          {changes.map((c, i) => (
            <tr key={i}>
              <td className="small">
                <span className="mono">{c.flight}</span> <span className="muted">{c.route}</span>
              </td>
              <td className="mono small">{c.before || <span className="muted">{t('mgmt.changeNew')}</span>}</td>
              <td className="mono small">{c.after || <span className="text--caution">{t('mgmt.changeDropped')}</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The other heads' views of a proposal (2026-12-08): support, concerns, against — and why. */
function Opinions({ list }: { list?: Opinion[] }) {
  const { t } = useTranslation();
  if (!list?.length) return null;
  const cls = (s: Opinion['stance']) => (s === 'support' ? 'text--normal' : s === 'against' ? 'text--warning' : 'text--caution');
  return (
    <ul className="plain-list small opinions">
      {list.map((o) => (
        <li key={o.dept} className={cls(o.stance)}>
          {o.stance === 'support' ? '✓' : o.stance === 'against' ? '✗' : '!'} <strong>{t(`mgmt.dept.${o.dept}`)}</strong> <span className="muted">({o.name}, {o.skill} ★)</span>: {t(`committee.stance.${o.stance}`)} — {t(`committee.reason.${o.reason}`, o.params ?? {})}
        </li>
      ))}
    </ul>
  );
}

/** A joint plan's parts (2026-12-09): what each department does when it is approved. */
function Parts({ list }: { list?: PackagePart[] }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  if (!list?.length) return null;
  const fmt = (p: Record<string, string | number>) => ({
    ...p,
    count: Number(p.count ?? p.pilots ?? 0),
    ...(p.cost !== undefined ? { cost: formatMoney(language, { amount: Number(p.cost), currency: 'USD' }) } : {}),
    ...(p.setup !== undefined ? { setup: formatMoney(language, { amount: Number(p.setup), currency: 'USD' }) } : {}),
    ...(p.yearly !== undefined ? { yearly: formatMoney(language, { amount: Number(p.yearly), currency: 'USD' }) } : {}),
    ...(p.ready ? { ready: formatGameDate(language, new Date(String(p.ready)), false) } : {}),
  });
  return (
    <div className="plan-parts">
      <p className="small"><strong>{t('committee.jointPlan')}</strong></p>
      <ul className="plain-list small">
        {list.map((x) => (
          <li key={`${x.dept}|${x.key}`}>
            <strong>{t(`mgmt.dept.${x.dept}`)}</strong>
            {x.name ? <span className="muted"> ({x.name})</span> : null}: {t(`committee.part.${x.dept}.${x.key}`, fmt(x.params))}
          </li>
        ))}
      </ul>
    </div>
  );
}
