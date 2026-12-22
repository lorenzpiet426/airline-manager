import { cargoChannel } from '../../engine/cargo';
import { headsOf } from '../../engine/managers';
import { swapThresholdMin } from '../../engine/occ';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AskPanel, AskReasons } from '../management/AskPanel';
import { DEPARTMENTS, type AuthorityLimit, type Delegation, type Department } from '../../data/managers';
import type { Command, CommandError } from '../../engine/commands';
import { authorityLimitUsd, candidateOutlook, headhuntFeeUsd, leaseRentFactor, recruitingFactor, reliabilityFactor, salaryUsdNow } from '../../engine/managers';
import { convert, money } from '../../engine/money';
import type { Airline, GameState, Manager, Opinion, PackagePart, Proposal, ProposalOption, TimetableChangeView } from '../../engine/state';
import { toDate } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { sendCommand } from '../../game/store';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import type { UnionGroup } from '../../data/unions';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { unionName } from '../fleet/Unions';
import { useEngineWorld } from '../game/useEngineWorld';
import { clientLabel } from '../game/charterText';
import { usePlayer } from '../game/usePlayer';
import { hrefFor, navItem, useRouteParam } from '../navigation';
import { ForecastBars } from '../charts/Bars';
import { Sparkline } from '../game/Dashboard';
import { DEPT_SCREENS, deptFigures, type Figure } from '../management/departments';

const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n);

/** Money helpers in the airline's book currency. */
export function useMoney(game: GameState, airline: Airline) {
  const { language } = useSettings();
  const fmt = (usd: number) => formatMoney(language, convert(money(usd, 'USD'), airline.currency, game.fx), false);
  return { fmt, signed: (usd: number) => (usd >= 0 ? '+' : '') + fmt(usd) };
}

/** A proposal or decision in words. */
export function useProposalText() {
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
      });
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
      return t('mgmt.proposal.growthOrder', { ...q, first: fmtDate(q.first!), last: fmtDate(q.last!) });
    }
    if (p.kind === 'fleetOrder') {
      const fmtDate = (v: string | number) => formatGameDate(language, new Date(String(v)), false);
      return t('mgmt.proposal.fleetOrder', { ...q, first: fmtDate(q.first!), last: fmtDate(q.last!) });
    }
    if (p.kind === 'unbundle') return t('mgmt.proposal.unbundle', { model: t(`business.model.${q.model}`), loss: fmt(Number(q.loss)) });
    if (p.kind === 'switchModel') return t('mgmt.proposal.switchModel', { model: t(`business.model.${q.model}`), loss: fmt(Number(q.loss)) });
    if (p.kind === 'foundSubsidiary') return t('mgmt.proposal.foundSubsidiary', { model: t(`business.model.${q.model}`), count: Number(q.routes), loss: fmt(Number(q.loss)) });
    if (p.kind === 'buildHangar') return t('mgmt.proposal.buildHangar', { size: t(`mgmt.size.${q.size}`), cost: fmt(Number(q.usd)) });
    if (p.kind === 'winterPlan') {
      const d = (v: string | number | undefined) => formatGameDate(language, toDate(Number(v)), false);
      return t('mgmt.proposal.winterPlan', { count: Number(q.count), from: d(q.from), until: d(q.until) });
    }
    if (p.kind === 'crewReduce') return t('mgmt.proposal.crewReduce', { pilots: Number(q.pilots), cabin: Number(q.cabin), severance: fmt(Number(q.severance)) });
    if (p.kind === 'upgrade') return t('mgmt.proposal.upgrade', { name: t(`upgrade.name.${q.upgrade}`), count: Number(q.count), cost: fmt(Number(q.costUsd)), saves: fmt(Number(q.savesUsd)) });
    if (p.kind === 'refurbish') return t('mgmt.proposal.refurbish', { type: q.type, count: Number(q.count), age: Number(q.age) });
    if (p.kind === 'onboardFit') return t('mgmt.proposal.onboardFit', { ...q, wifi: t(`onboard.wifi.${q.wifi}`), ife: t(`onboard.ife.${q.ife}`) });
    if (p.kind === 'charterBid') {
      const kind = String(q.kind);
      const where = kind === 'acmi' || kind === 'cargoAcmi' || kind === 'cmi' ? t('charter.acmiAt', { base: q.origin }) : `${q.origin}–${q.destination}`;
      return t(q.registration ? 'mgmt.proposal.charterBid' : 'mgmt.proposal.charterBidBlock', {
        ...q,
        what: `${t(`charter.kind.${kind}`)} ${where}`,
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
    if (p.kind === 'buildLounge') return t('mgmt.proposal.buildLounge', { ...q, qualityName: t(`hub.quality.${q.quality}`) });
    if (p.kind === 'applyAlliance') return t('mgmt.proposal.applyAlliance', { ...q, sponsorText: q.sponsor ? t('mgmt.proposal.sponsorText', { sponsor: q.sponsor }) : '' });
    if (p.kind === 'makeSeasonal') return t('mgmt.proposal.makeSeasonal', { route: q.route, seasonName: t(`mgmt.proposal.seasonName.${q.season}`) });
    const text = t(`mgmt.proposal.${p.kind}`, { ...q, count: Number(q.count ?? q.weeks ?? q.frequency ?? q.years ?? 0) });
    // A seasonal new route (2026-12-10) says when it flies.
    const moved = q.movedTo && p.kind === 'openRoute' ? ` ${t('mgmt.proposal.movedNote', { registration: q.registration, airport: q.movedTo })}` : '';
    return q.season && p.kind === 'openRoute' ? `${text} ${t(`mgmt.proposal.seasonNote.${q.season}`)}${moved}` : `${text}${moved}`;
  };
}

/** Management (Phase 8.3): heads of department, how far they may decide, their proposals and their track record. */
export function ManagementScreen() {
  const { t } = useTranslation();
  const { game, airline } = usePlayer();
  const dept = useRouteParam('dept');
  const world = useEngineWorld();
  if (!game || !airline || !world || !airline.mgmt) {
    return (
      <div className="screen">
        <h1 className="screen__title">{t('mgmt.title')}</h1>
        <Panel title={t('mgmt.title')}>
          <p className="muted">{t('fleet.noGame')}</p>
          <a href={hrefFor('new')} className="button button--primary">
            {t('ops.newGame')}
          </a>
        </Panel>
      </div>
    );
  }
  if (dept && (DEPARTMENTS as readonly string[]).includes(dept)) return <DepartmentPage game={game} world={world} airline={airline} dept={dept as Department} />;
  return (
    <div className="screen">
      <h1 className="screen__title">{t('mgmt.title')}</h1>
      <Inbox game={game} airline={airline} />
      <DepartmentGrid game={game} airline={airline} />
      <AskPanel game={game} airline={airline} />
      <MeetingAnchor>
        <MeetingPanel airline={airline} />
      </MeetingAnchor>
      <TrackRecord game={game} airline={airline} />
    </div>
  );
}

/** One card per department (2026-12-22): head, delegation, proposals waiting, how their forecasts turned out. */
function DepartmentGrid({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const heads = headsOf(game, airline);
  const mg = airline.mgmt!;
  return (
    <Panel title={t('dept.gridTitle')} code="DEPT" className="panel--wide">
      <p className="small muted">{t('dept.gridIntro')}</p>
      <ul className="dept-grid">
        {DEPARTMENTS.map((dept) => {
          const head = heads[dept];
          const own = mg.heads[dept];
          const waiting = mg.proposals.filter((p) => p.dept === dept).length;
          const hit = hitRate(game, airline, dept);
          return (
            <li key={dept}>
              <a className="dept-card" href={hrefFor('management', { dept })}>
                <span className="dept-card__name">{t(`mgmt.dept.${dept}`)}</span>
                <span className="small">
                  {head ? (
                    <>
                      {head.name} <span className="mono text--caution">{stars(head.skill)}</span>
                      {!own && <span className="muted"> · {t('dept.group')}</span>}
                    </>
                  ) : (
                    <span className="text--caution">{t('dept.noHead')}</span>
                  )}
                </span>
                <span className="small muted">{dept === 'operations' ? t('dept.onTheDay') : t(`mgmt.level.${mg.delegation[dept] ?? 'approve'}`)}</span>
                <span className="small">
                  {waiting > 0 && <span className="chip chip--caution">{t('dept.waiting', { count: waiting })}</span>}
                  {hit && <span className={`chip ${hit.share >= 0.8 ? 'chip--normal' : hit.share >= 0.5 ? 'chip--caution' : 'chip--warning'}`}>{t('dept.hitChip', { pct: Math.round(hit.share * 100) })}</span>}
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/** How a department's revealed forecasts turned out: real results as a share of what was forecast (gains only). */
function hitRate(game: GameState, airline: Airline, dept: Department): { share: number; count: number } | null {
  let f = 0;
  let a = 0;
  let count = 0;
  for (const d of airline.mgmt!.decisions) {
    if (d.dept !== dept || d.forecastUsd === null || d.actualUsd === null || game.time < d.revealAt || d.forecastUsd <= 0) continue;
    f += d.forecastUsd;
    a += d.actualUsd;
    count++;
  }
  return count >= 2 && f > 0 ? { share: Math.max(0, a / f), count } : null;
}

/** A department's own page (2026-12-22): its head and delegation, what it decides, its figures, proposals and record. */
function DepartmentPage({ game, world, airline, dept }: { game: GameState; world: EngineWorld; airline: Airline; dept: Department }) {
  const { t } = useTranslation();
  const waiting = airline.mgmt!.proposals.some((p) => p.dept === dept);
  return (
    <div className="screen">
      <div className="screen__head">
        <h1 className="screen__title">{t(`mgmt.dept.${dept}`)}</h1>
        <a className="button button--small" href={hrefFor('management')}>
          ← {t('mgmt.title')}
        </a>
      </div>
      {waiting && <Inbox game={game} airline={airline} dept={dept} />}
      <DepartmentPanel game={game} world={world} airline={airline} dept={dept} />
      <Panel title={t('dept.decidesTitle')} code="DOA">
        <p className="small">{t(`mgmt.authority.own.${dept}`)}</p>
        {dept !== 'operations' && <p className="small">{t(`mgmt.authority.ceo.${dept}`)}</p>}
        <p className="small muted">{t('dept.decidesNote')}</p>
        <p className="small">
          {t('dept.screens')}{' '}
          {DEPT_SCREENS[dept].map((l, i) => (
            <Fragment key={l.route + i}>
              {i > 0 && ' · '}
              <a href={hrefFor(l.route, l.query)}>{t(navItem(l.route).labelKey)}</a>
            </Fragment>
          ))}
        </p>
      </Panel>
      <Figures game={game} airline={airline} dept={dept} />
      <TrackRecord game={game} airline={airline} dept={dept} />
    </div>
  );
}

/** The department's figures week by week (last 13 weeks), as small trend lines. */
function Figures({ game, airline, dept }: { game: GameState; airline: Airline; dept: Department }) {
  const { t } = useTranslation();
  const figures = deptFigures(game, airline, dept);
  return (
    <Panel title={t('dept.figuresTitle')} code="KPI" className="panel--wide">
      {figures.length === 0 ? <p className="small muted">{t('dept.noWeeks')}</p> : (
        <div className="dept-figures">
          {figures.map((f) => (
            <FigureTile key={f.key} airline={airline} f={f} />
          ))}
        </div>
      )}
    </Panel>
  );
}

function FigureTile({ airline, f }: { airline: Airline; f: Figure }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const [hover, setHover] = useState<number | null>(null);
  const i = hover ?? f.values.length - 1;
  const v = f.values[i] ?? null;
  const prev = i > 0 ? f.values[i - 1] ?? null : null;
  const fmt = (x: number) =>
    f.kind === 'money'
      ? formatMoney(language, { amount: Math.round(x), currency: airline.currency })
      : f.kind === 'pct'
        ? `${formatNumber(language, x * 100, 1)} %`
        : formatNumber(language, x, f.kind === 'score' || x < 100 ? 1 : 0);
  const change = v !== null && prev !== null ? v - prev : null;
  const good = change === null || change === 0 ? null : (change > 0) === f.goodUp;
  return (
    <div className="dept-figure">
      <span className="field__label">{t(`dept.fig.${f.key}`)}</span>
      <span className="dept-figure__value mono">{v === null ? '—' : fmt(v)}</span>
      <span className={`small mono ${good === null ? 'muted' : good ? 'text--normal' : 'text--warning'}`}>
        {change === null ? ' ' : `${change > 0 ? '▲' : change < 0 ? '▼' : '='} ${fmt(Math.abs(change))}`}{' '}
        <span className="muted">{hover !== null ? formatGameDate(language, toDate(f.weeks[i]!), false) : t('dept.vsLastWeek')}</span>
      </span>
      <Sparkline values={f.values} hover={hover} onHover={setHover} />
    </div>
  );
}

function Inbox({ game, airline, dept }: { game: GameState; airline: Airline; dept?: Department }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { fmt, signed } = useMoney(game, airline);
  const text = useProposalText();
  const [error, setError] = useState<CommandError | null>(null);
  const proposals = [...airline.mgmt!.proposals].filter((p) => !dept || p.dept === dept).sort((a, b) => b.at - a.at);
  const run = async (command: Parameters<typeof sendCommand>[0]) => {
    const r = await sendCommand(command);
    setError(r.ok ? null : r.error);
  };
  return (
    <Panel title={t('mgmt.inbox', { count: proposals.length })} code="INBOX" guide="inbox">
      <p className="muted small">{t('mgmt.inboxIntro')}</p>
      {proposals.length === 0 && <p className="muted">{t('mgmt.inboxEmpty')}</p>}
      <ul className="plain-list">
        {proposals.map((p) => (
          <li key={p.id} className="notice">
            <p className="small muted">
              {p.asked && <strong>{t('ask.question')} · </strong>}
              {t(`mgmt.dept.${p.dept}`)} · {headsOf(game, airline)[p.dept]?.name ?? (p.kind === 'startupPlan' ? t('mgmt.founders') : p.asked ? t('ask.staff') : '')} · {formatGameDate(language, toDate(p.at), false)}
            </p>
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
            {p.options?.length ? (
              <div className="toolbar-row">
                {p.advice && <span className="small muted">{t('mgmt.adviceOnly')}</span>}
                <button type="button" className="button button--small" onClick={() => void run({ type: 'DeclineProposal', airlineId: airline.id, payload: { id: p.id } })}>
                  {p.advice ? t('mgmt.dismiss') : t('mgmt.declineAll')}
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
          </li>
        ))}
      </ul>
      {error && <p className="notice notice--error">{t(`errors.${error}`, { defaultValue: t('mgmt.notPossible') })}</p>}
    </Panel>
  );
}

/** A choice: the manager's options side by side, each with its decision memo; the first is the manager's pick. */
function Choice({ p, airline, game, run, text }: { p: Proposal; airline: Airline; game: GameState; run: (c: Parameters<typeof sendCommand>[0]) => Promise<void>; text: (o: ProposalOption) => string }) {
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
    if (key === 'revenueUsd' || key === 'routesUsd' || key === 'brandUsd') return signed(Number(v));
    if (key.endsWith('Usd')) return fmt(Number(v));
    if (key === 'newFamily') return Number(v) ? t('mgmt.yes') : t('mgmt.no');
    if (key === 'how') return t(`mgmt.how.${v}`);
    if (key === 'strategy') return t(`mgmt.strategy.${v}`);
    if (key === 'season') return t(`season.only.${v}`);
    if (key === 'payCutDate' || key === 'certificateDate') return formatGameDate(language, new Date(String(v)), false);
    if (key === 'lastDelivery') return formatGameDate(language, new Date(String(v)), false);
    if (key === 'fuelPerSeat') return `${formatNumber(language, Number(v), 1)} kg`;
    if (key === 'distanceKm') return `${formatNumber(language, Number(v))} km`;
    return typeof v === 'number' ? formatNumber(language, v) : v;
  };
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
              <dt>{t('mgmt.memo.year')}</dt>
              <dd className="mono">{o.forecastUsd !== null ? signed(o.forecastUsd * 52) : '—'}</dd>
              <dt>{t('mgmt.memo.range')}</dt>
              <dd className="mono small">
                {signed(o.memo.low)} … {signed(o.memo.high)}
              </dd>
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
              {Object.entries(o.memo.facts).map(([k, v]) => (
                <Fragment key={k}>
                  <dt>{t(`mgmt.fact.${k}`)}</dt>
                  <dd className="mono">{fact(k, v)}</dd>
                </Fragment>
              ))}
            </dl>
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

/** The head of fleet's last review in one line: what they looked at and why they proposed something or nothing. */
function FleetReport({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { signed } = useMoney(game, airline);
  const r = airline.mgmt!.fleetReport!;
  const date = formatGameDate(language, toDate(r.at), false);
  const text =
    r.needs === 0
      ? t('mgmt.fleetReport.noNeed', { date })
      : r.proposed > 0
        ? t('mgmt.fleetReport.proposed', { date, count: r.proposed, needs: r.needs })
        : r.bestUsd === null && r.tooExpensive > 0
          ? t('mgmt.fleetReport.tooExpensive', { date, needs: r.needs })
          : r.bestUsd === null
            ? t('mgmt.fleetReport.nothingFits', { date, needs: r.needs })
            : t('mgmt.fleetReport.notWorth', { date, needs: r.needs, best: signed(r.bestUsd) });
  return <p className="small muted">{text}</p>;
}

/** A timetable package's preview: every flight that changes (time, days 1–7, aircraft) before and after. */
function ChangesTable({ changes }: { changes: TimetableChangeView[] }) {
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

function ManagerCard({ m, salary, extra }: { m: Manager; salary: string; extra?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="notice">
      <p>
        <strong>{m.name}</strong> <span className="mono text--caution" aria-label={t('mgmt.skillLabel', { count: m.skill })}>{stars(m.skill)}</span>
      </p>
      <p className="small muted">
        {t('mgmt.experience', { count: m.experience })}
        {m.specialty && ` · ${t(`mgmt.spec.${m.specialty}`)}`} · {t('mgmt.salary', { value: salary })}
      </p>
      {extra}
    </div>
  );
}

function DepartmentPanel({ game, world, airline, dept }: { game: GameState; world: EngineWorld; airline: Airline; dept: Department }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { fmt } = useMoney(game, airline);
  const [error, setError] = useState<CommandError | null>(null);
  const [showCandidates, setShowCandidates] = useState(!airline.mgmt?.heads[dept]);
  const mg = airline.mgmt!;
  const head = mg.heads[dept];
  // A subsidiary without its own head: the parent's head plans for it (group department).
  const parent = airline.parentId ? game.airlines[airline.parentId] : undefined;
  const groupHead = !head ? headsOf(game, airline)[dept] : undefined;
  const candidates = mg.candidates.filter((c) => c.dept === dept);
  const search = mg.searches?.find((x) => x.dept === dept);
  const salary = (m: Manager) => fmt(salaryUsdNow(world, airline, m, game.time));
  const run = async (command: Parameters<typeof sendCommand>[0]) => {
    const r = await sendCommand(command);
    setError(r.ok ? null : r.error);
    return r.ok;
  };
  const pct = (f: number) => `${f < 1 ? '−' : '+'}${Math.round(Math.abs(1 - f) * 100)} %`;
  const effect =
    head && dept === 'maintenance'
      ? t('mgmt.effect.maintenance', { value: pct(reliabilityFactor(airline, false)) })
      : head && dept === 'hr'
        ? t('mgmt.effect.hr', { value: pct(recruitingFactor(airline)) })
        : head && dept === 'fleet'
          ? t('mgmt.effect.fleet', { value: pct(leaseRentFactor(airline)) })
          : dept === 'operations'
            ? t('mgmt.effect.operations', { value: swapThresholdMin(airline) })
            : dept === 'cargo'
              ? t(`mgmt.effect.cargo.${cargoChannel(game, airline).kind}`, { name: cargoChannel(game, airline).name, value: Math.round(cargoChannel(game, airline).reach * 100) })
              : null;

  return (
    <Panel title={t(`mgmt.dept.${dept}`)} code={dept.slice(0, 4).toUpperCase()}>
      <p className="muted small">{t(`mgmt.does.${dept}`)}</p>
      {head ? (
        <ManagerCard
          m={head}
          salary={salary(head)}
          extra={
            <>
              {effect && <p className="small text--normal">{effect}</p>}
              {dept === 'fleet' && mg.fleetReport && <FleetReport game={game} airline={airline} />}
              <button type="button" className="button button--small" onClick={() => void run({ type: 'FireManager', airlineId: airline.id, payload: { dept } })}>
                {t('mgmt.fire')}
              </button>
            </>
          }
        />
      ) : (
        <p className="small">
          {groupHead && parent
            ? t('mgmt.groupHead', { name: groupHead.name, skill: groupHead.skill, parent: parent.name })
            : dept === 'hr'
              ? t('mgmt.noHeadHr')
              : dept === 'operations'
                ? t('mgmt.noHeadOps')
                : dept === 'charter'
                  ? t('mgmt.noHeadCharter')
                : dept === 'cargo'
                  ? t(cargoChannel(game, airline).kind === 'group' ? 'mgmt.noHeadCargoGroup' : 'mgmt.noHeadCargo', { name: cargoChannel(game, airline).name })
                  : t('mgmt.noHead')}
        </p>
      )}
      {!head && effect && <p className="small text--normal">{effect}</p>}
      {/* Ops control always acts at once (there is no time to wait for an OK on the day). */}
      {dept !== 'operations' && (
        <>
          <span className="field__label">{t('mgmt.delegation')}</span>
          <Segmented<Delegation>
            label={t('mgmt.delegation')}
            value={mg.delegation[dept] ?? 'approve'}
            options={(['advise', 'approve', 'limits', 'auto'] as const).map((v) => ({ value: v, label: t(`mgmt.level.${v}`) }))}
            onChange={(level) => void run({ type: 'SetDelegation', airlineId: airline.id, payload: { dept, level } })}
          />
          <p className="small muted">{t(`mgmt.levelNote.${mg.delegation[dept] ?? 'approve'}`)}</p>
          {mg.delegation[dept] === 'limits' && <AuthorityLimits game={game} airline={airline} dept={dept} run={run} />}
        </>
      )}
      <button type="button" className="button button--small" onClick={() => setShowCandidates(!showCandidates)}>
        {showCandidates ? t('mgmt.hideCandidates') : t('mgmt.showCandidates', { count: candidates.length })}
      </button>
      {showCandidates && (
        <>
          <p className="small muted">{t('mgmt.candidatesNote', { count: Math.round(candidateOutlook(game, airline) * 10) / 10 })}</p>
          {!candidates.length && <p className="small">{t('mgmt.noCandidates')}</p>}
          {candidates.map((c) => (
            <ManagerCard
              key={c.id}
              m={c}
              salary={salary(c)}
              extra={
                <>
                  <span className="small muted">
                    {c.headhunted ? `${t('mgmt.headhunted')} · ` : ''}
                    {c.until !== undefined && t('mgmt.availableUntil', { date: formatGameDate(language, toDate(c.until), false) })}
                  </span>
                  <button type="button" className="button button--primary button--small" onClick={() => void run({ type: 'HireManager', airlineId: airline.id, payload: { candidateId: c.id } })}>
                    {head ? t('mgmt.replace') : t('mgmt.hire')}
                  </button>
                </>
              }
            />
          ))}
          {search ? (
            <p className="small muted">{t('mgmt.headhuntRunning', { date: formatGameDate(language, toDate(search.readyAt), false) })}</p>
          ) : (
            <>
              <button type="button" className="button button--small" onClick={() => void run({ type: 'Headhunt', airlineId: airline.id, payload: { dept } })}>
                {t('mgmt.headhunt', { fee: fmt(headhuntFeeUsd(game, world, airline)) })}
              </button>
              <p className="small muted">{t('mgmt.headhuntNote')}</p>
            </>
          )}
        </>
      )}
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
    </Panel>
  );
}

function TrackRecord({ game, airline, dept }: { game: GameState; airline: Airline; dept?: Department }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { fmt, signed } = useMoney(game, airline);
  const text = useProposalText();
  const all = [...airline.mgmt!.decisions].reverse().filter((d) => !dept || d.dept === dept);
  const decisions = all.slice(0, 25);
  // The last revealed forecasts against what really happened, as bars.
  const shown = all.filter((d) => d.forecastUsd !== null && d.actualUsd !== null && game.time >= d.revealAt).slice(0, 10);
  const hit = dept ? hitRate(game, airline, dept) : null;
  return (
    <Panel title={t('mgmt.record')} code="LOG" className="panel--wide">
      <p className="muted small">{t('mgmt.recordIntro')}</p>
      {hit && <p className="small">{t('dept.hitText', { pct: Math.round(hit.share * 100), count: hit.count })}</p>}
      {shown.length > 0 && (
        <ForecastBars
          label={t('mgmt.record')}
          forecastLabel={t('dept.forecast')}
          actualLabel={t('dept.actual')}
          rows={shown.map((d) => ({
            key: d.id,
            label: (
              <span title={text(d, fmt)}>
                {formatGameDate(language, toDate(d.decidedAt), false)}
                {!dept && <span className="muted"> · {t(`mgmt.dept.${d.dept}`)}</span>}
              </span>
            ),
            forecast: d.forecastUsd!,
            actual: d.actualUsd,
            forecastText: signed(d.forecastUsd!),
            actualText: signed(d.actualUsd!),
          }))}
        />
      )}
      {decisions.length === 0 && <p className="muted">{t('mgmt.recordEmpty')}</p>}
      <ul className="plain-list">
        {decisions.map((d) => (
          <li key={d.id} className="small">
            <span className="muted">
              {formatGameDate(language, toDate(d.decidedAt), false)} · {t(`mgmt.dept.${d.dept}`)} · {t(`mgmt.by.${d.by}`)}
            </span>
            <br />
            {text(d, fmt)}
            {d.alternatives ? <span className="muted"> {t('mgmt.alternatives', { count: d.alternatives })}</span> : null}
            {d.forecastUsd !== null && (
              <>
                <br />
                <span className="mono">
                  {t('mgmt.expected', { value: signed(d.forecastUsd) })} ·{' '}
                  {game.time >= d.revealAt && d.actualUsd !== null ? (
                    <span className={d.actualUsd >= 0 ? 'text--normal' : 'text--warning'}>{t('mgmt.actual', { value: signed(d.actualUsd) })}</span>
                  ) : (
                    <span className="muted">{t('mgmt.actualLater', { date: formatGameDate(language, toDate(d.revealAt), false) })}</span>
                  )}
                </span>
              </>
            )}
          </li>
        ))}
      </ul>
    </Panel>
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

/** Delegation of authority (2026-12-19): the department's limit and what always comes to the CEO. */
function AuthorityLimits({ game, airline, dept, run }: { game: GameState; airline: Airline; dept: Department; run: (c: Command) => unknown }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const current = airline.mgmt?.limits?.[dept] ?? 'standard';
  const toBook = (usd: number) => Math.round(usd * ((game.fx[airline.currency] ?? 1) / (game.fx.USD ?? 1)));
  const amount = (limit: AuthorityLimit) =>
    formatMoney(language, { amount: toBook(authorityLimitUsd(game, { ...airline, mgmt: { ...airline.mgmt!, limits: { ...airline.mgmt!.limits, [dept]: limit } } }, dept)), currency: airline.currency });
  return (
    <>
      <Segmented<AuthorityLimit>
        label={t('mgmt.authority.limit')}
        value={current}
        options={(['tight', 'standard', 'wide'] as const).map((v) => ({ value: v, label: `${t(`mgmt.authority.${v}`)} · ${amount(v)}` }))}
        onChange={(limit) => void run({ type: 'SetDelegation', airlineId: airline.id, payload: { dept, level: 'limits', limit } })}
      />
      <p className="small">{t('mgmt.authority.upTo', { amount: amount(current) })}</p>
    </>
  );
}

/** "Meeting ▸▸" in turn-based games opens this screen at the meeting's report (#/management?show=meeting). */
function MeetingAnchor({ children }: { children: ReactNode }) {
  const show = useRouteParam('show');
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (show === 'meeting') ref.current?.scrollIntoView({ block: 'start' });
  }, [show]);
  return (
    <div ref={ref} style={{ scrollMarginTop: 96 }}>
      {children}
    </div>
  );
}

/** The last monthly management meeting (2026-12-08). */
function MeetingPanel({ airline }: { airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const meetings = airline.mgmt?.meetings ?? [];
  const [index, setIndex] = useState(meetings.length - 1);
  const m = meetings[Math.min(index, meetings.length - 1)];
  if (!m) {
    return (
      <Panel title={t('committee.title')} code="MEET">
        <p className="muted small">{t('committee.none')}</p>
      </Panel>
    );
  }
  const date = (time: number) => formatGameDate(language, toDate(time), false);
  const cls = (l: string) => (l === 'warning' ? 'text--warning' : l === 'caution' ? 'text--caution' : l === 'normal' ? 'text--normal' : '');
  const money = (p: Record<string, string | number>) => (p.amount !== undefined ? { ...p, amount: formatMoney(language, { amount: Number(p.amount), currency: String(p.currency) }) } : p);
  return (
    <Panel title={t('committee.title')} code={date(m.at)}>
      {meetings.length > 1 && (
        <div className="toolbar-row">
          {meetings.map((x, i) => (
            <button key={x.at} type="button" className={`button button--small${i === Math.min(index, meetings.length - 1) ? ' button--primary' : ''}`} onClick={() => setIndex(i)}>
              {date(x.at)}
            </button>
          ))}
        </div>
      )}
      <ul className="plain-list small">
        {m.items.map((i) => (
          <li key={i.dept} className={cls(i.level)}>
            <strong>{t(`mgmt.dept.${i.dept}`)}</strong>
            {i.name ? <span className="muted"> ({i.name})</span> : null}: {t(`committee.item.${i.dept}.${i.key}`, { ...money(i.params), count: Number(i.params.count ?? 0) })}
          </li>
        ))}
      </ul>
      <h3 className="panel__subtitle">{t('committee.planTitle')}</h3>
      {m.plan.length ? (
        <ul className="plain-list small">
          {m.plan.map((x, k) => (
            <li key={k}>
              <span className="mono">{date(x.at)}</span> · {t(`committee.plan.${x.key}`, { ...x.params, ...(x.params.kind ? { kind: t(`charter.kind.${x.params.kind}`) } : {}), count: Number(x.params.count ?? 0) })}
            </li>
          ))}
        </ul>
      ) : (
        <p className="small muted">{t('committee.planNone')}</p>
      )}
      <p className="small">{t('committee.waiting', { count: m.waiting })}</p>
    </Panel>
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
