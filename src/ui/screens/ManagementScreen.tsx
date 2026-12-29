import { cargoChannel } from '../../engine/cargo';
import { headsOf } from '../../engine/managers';
import { swapThresholdMin } from '../../engine/occ';
import { Fragment, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CrisisPanel } from '../management/Crisis';
import { AgendaPanel } from '../management/Agenda';
import { AskPanel } from '../management/AskPanel';
import { useMoney, useProposalText } from '../management/ProposalCard';
import { DEPARTMENTS, type AuthorityLimit, type Delegation, type Department } from '../../data/managers';
import type { Command, CommandError } from '../../engine/commands';
import { authorityLimitUsd, candidateOutlook, headhuntFeeUsd, leaseRentFactor, recruitingFactor, reliabilityFactor, salaryUsdNow } from '../../engine/managers';
import type { Airline, GameState, Manager } from '../../engine/state';
import { toDate } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { sendCommand } from '../../game/store';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { RichText } from '../help/Term';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { Tabs, useCut, useTab } from '../components/Tabs';
import { useEngineWorld } from '../game/useEngineWorld';
import { usePlayer } from '../game/usePlayer';
import { NoteText } from '../report/ReportScreen';
import { hrefFor, navItem, useRouteParam } from '../navigation';
import { MANAGER_SEVERANCE_MONTHS } from '../../data/managers';
import { severanceMonths } from '../../engine/budget';
import { CareerChip, PersonPanel, RequestsPanel, TraitChips } from '../management/Career';
import { PostsRow, PostsSummary } from '../management/Posts';
import { FlyingPanel, SafetyPanel } from '../management/Safety';
import { TasksPanel } from '../management/TasksPanel';
import { TeamPanel } from '../management/TeamPanel';
import { DirectionChip, DirectionPanel } from '../management/Directions';
import { BudgetPanel, DeptGoal, DeptGoalChip } from '../management/Budget';
import { ForecastBars } from '../charts/Bars';
import { Sparkline } from '../game/Dashboard';
import { DEPT_SCREENS, deptFigures, type Figure } from '../management/departments';

const TABS = ['decisions', 'departments', 'meeting', 'goals', 'record'] as const;

const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n);

/** Management (Phase 8.3): heads of department, how far they may decide, their proposals and their track record. */
export function ManagementScreen() {
  const { t } = useTranslation();
  const { game, airline } = usePlayer();
  const dept = useRouteParam('dept');
  // Links to a part of the former long page (?show=…) open its tab.
  const tab = useTab(TABS, { meeting: 'meeting', budget: 'goals', crisis: 'decisions' });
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
      <Tabs route="management" value={tab} options={TABS.map((v) => ({ value: v, label: t(`tabs.management.${v}`) }))} />
      {tab === 'decisions' && (
        <>
          <RequestsPanel game={game} world={world} airline={airline} />
          <CrisisPanel game={game} world={world} airline={airline} />
          <AgendaPanel game={game} airline={airline} />
          {/* A brand-new airline first chooses its founders' plan (2026-12-28). */}
          {(Object.keys(headsOf(game, airline)).length > 0 || Object.values(game.aircraft).some((a) => a.airlineId === airline.id)) && <AskPanel game={game} airline={airline} />}
        </>
      )}
      {tab === 'departments' && <DepartmentGrid game={game} airline={airline} />}
      {tab === 'meeting' && <MeetingPanel key={airline.id} airline={airline} />}
      {tab === 'goals' && <BudgetPanel game={game} world={world} airline={airline} />}
      {tab === 'record' && <TrackRecord game={game} airline={airline} />}
    </div>
  );
}

/** One card per department (2026-12-22): head, delegation, proposals waiting, how their forecasts turned out. */
function DepartmentGrid({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const heads = headsOf(game, airline);
  const mg = airline.mgmt!;
  const people = (dept: Department) => mg.candidates.filter((c) => c.dept === dept).length;
  // Nobody hired yet: say what a head is for and where to start.
  const first = !Object.values(heads).some(Boolean);
  return (
    <Panel title={t('dept.gridTitle')} code="DEPT" className="panel--wide" guide="departments">
      <p className="small muted">{t(first ? 'dept.gridFirst' : 'dept.gridIntro')}</p>
      <PostsSummary game={game} airline={airline} />
      <ul className="dept-grid">
        {DEPARTMENTS.map((dept) => {
          const head = heads[dept];
          const own = mg.heads[dept];
          const waiting = mg.proposals.filter((p) => p.dept === dept && !p.held).length;
          const hit = hitRate(game, airline, dept);
          return (
            <li key={dept}>
              <a className="dept-card" href={hrefFor('management', { dept })}>
                <span className="dept-card__name">{t(`mgmt.dept.${dept}`)}</span>
                <span className="small">
                  {head ? (
                    <>
                      {head.name} <span className="mono text--caution">{stars(head.skill)}</span>
                      {!own && <span className="muted"> · {head.alsoOf && mg.heads[head.alsoOf]?.id === head.id ? t('posts.short', { dept: t(`mgmt.dept.${head.alsoOf}`) }) : t('dept.group')}</span>}
                    </>
                  ) : (
                    <span className="muted">{t(`dept.short.${dept}`)}</span>
                  )}
                </span>
                {!head && (
                  <span className="small">
                    {first && (dept === 'network' || dept === 'revenue') && <span className="chip chip--planned">{t('dept.startHere')}</span>}
                    {people(dept) > 0 ? <span className="text--accent">{t('dept.candidates', { count: people(dept) })}</span> : <span className="muted">{t(dept === 'safety' ? 'dept.noHeadSafety' : 'dept.noHead')}</span>}
                  </span>
                )}
                {head && <span className="small muted">{dept === 'operations' ? t('dept.onTheDay') : t(`mgmt.level.${mg.delegation[dept] ?? 'approve'}`)}</span>}
                <span className="small">
                  {waiting > 0 && <span className="chip chip--caution">{t('dept.waiting', { count: waiting })}</span>}
                  {own && <CareerChip airline={airline} m={own} />}
                  <DirectionChip airline={airline} dept={dept} />
                  {own && <DeptGoalChip game={game} airline={airline} dept={dept} />}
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
  const { fmt } = useMoney(game, airline);
  const waiting = airline.mgmt!.proposals.some((p) => p.dept === dept);
  return (
    <div className="screen">
      <div className="screen__head">
        <h1 className="screen__title">{t(`mgmt.dept.${dept}`)}</h1>
        <a className="button button--small" href={hrefFor('management', { tab: 'departments' })}>
          ← {t('tabs.management.departments')}
        </a>
      </div>
      {waiting && <AgendaPanel game={game} airline={airline} dept={dept} />}
      <DepartmentPanel game={game} world={world} airline={airline} dept={dept} />
      {dept === 'safety' && <SafetyPanel game={game} world={world} airline={airline} fmt={fmt} />}
      {dept === 'flightops' && <FlyingPanel game={game} airline={airline} fmt={fmt} />}
      <TasksPanel game={game} world={world} airline={airline} dept={dept} />
      <PersonPanel game={game} world={world} airline={airline} dept={dept} fmt={fmt} />
      <TeamPanel game={game} world={world} airline={airline} dept={dept} fmt={fmt} />
      <DirectionPanel game={game} airline={airline} dept={dept} />
      <DeptGoal game={game} airline={airline} dept={dept} />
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
      <LastSaid game={game} world={world} airline={airline} dept={dept} />
      {dept !== 'safety' && <Figures game={game} airline={airline} dept={dept} />}
      <TrackRecord game={game} airline={airline} dept={dept} />
    </div>
  );
}

/** What the head said in the last quarterly report (2026-12-23). */
function LastSaid({ game, world, airline, dept }: { game: GameState; world: EngineWorld; airline: Airline; dept: Department }) {
  const { t } = useTranslation();
  const r = airline.reports?.filter((x) => x.ready).at(-1);
  const n = r?.notes.find((x) => x.dept === dept);
  if (!r || !n) return null;
  const code = (id: string | undefined) => (id ? (world.airportById.get(id)?.iata ?? id) : '');
  return (
    <Panel title={t('report.lastSaid', { period: t('report.quarter', { quarter: r.quarter, year: r.year }) })} code="Q">
      <NoteText n={n} currency={airline.currency} routeName={(id) => `${code(game.routes[id]?.originId)}–${code(game.routes[id]?.destinationId)}`} />
      <a className="button button--small" href={hrefFor('report', { p: `${r.year}-Q${r.quarter}` })}>
        {t('overview.open')}
      </a>
    </Panel>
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

/** The head of fleet's last review in one line: what they looked at and why they proposed something or nothing. */
function FleetReport({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { signed } = useMoney(game, airline);
  const r = airline.mgmt!.fleetReport!;
  const date = formatGameDate(language, toDate(r.at), false);
  const text =
    r.needs === 0
      ? t(r.losing ? 'mgmt.fleetReport.losing' : 'mgmt.fleetReport.noNeed', { date })
      : r.proposed > 0
        ? t('mgmt.fleetReport.proposed', { date, count: r.proposed, needs: r.needs })
        : r.bestUsd === null && r.tooExpensive > 0
          ? t('mgmt.fleetReport.tooExpensive', { date, needs: r.needs })
          : r.bestUsd === null
            ? t('mgmt.fleetReport.nothingFits', { date, needs: r.needs })
            : t('mgmt.fleetReport.notWorth', { date, needs: r.needs, best: signed(r.bestUsd) });
  return <p className="small muted">{text}</p>;
}

function ManagerCard({ m, salary, extra, time }: { m: Manager; salary: string; extra?: ReactNode; time: number }) {
  const { t } = useTranslation();
  return (
    <div className="notice">
      <p>
        <strong>{m.name}</strong> <span className="mono text--caution" aria-label={t('mgmt.skillLabel', { count: m.skill })}>{stars(m.skill)}</span> <TraitChips m={m} time={time} />
        {m.returning && !m.hiredAt && <span className="chip chip--normal">{t('career.returning')}</span>}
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
  const inHouse = !!groupHead?.alsoOf && mg.heads[groupHead.alsoOf]?.id === groupHead.id;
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
      <p>{t(`dept.short.${dept}`)}</p>
      <details>
        <summary className="small">{t('dept.inDetail')}</summary>
        <p className="muted small"><RichText text={t(`mgmt.does.${dept}`)} /></p>
      </details>
      {head ? (
        <ManagerCard
          m={head}
          time={game.time}
          salary={salary(head)}
          extra={
            <>
              {effect && <p className="small text--normal">{effect}</p>}
              {dept === 'fleet' && mg.fleetReport && <FleetReport game={game} airline={airline} />}
              <button type="button" className="button button--small" onClick={() => void run({ type: 'FireManager', airlineId: airline.id, payload: { dept } })}>
                {t('mgmt.fire', { count: severanceMonths(game, airline, head, MANAGER_SEVERANCE_MONTHS) })}
              </button>
            </>
          }
        />
      ) : (
        <p className="small">
          {inHouse
            ? t(mg.shared?.[dept] ? 'posts.inHouse' : 'posts.standsIn', { name: groupHead!.name, dept: t(`mgmt.dept.${groupHead!.alsoOf!}`) })
            : groupHead && parent
            ? t('mgmt.groupHead', { name: groupHead.name, skill: groupHead.skill, parent: parent.name })
            : dept === 'hr'
              ? t('mgmt.noHeadHr')
              : dept === 'safety' || dept === 'flightops'
                ? t(`mgmt.noHeadOf.${dept}`)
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
      <PostsRow game={game} airline={airline} dept={dept} />
      {/* Ops control always acts at once (there is no time to wait for an OK on the day). */}
      {/* Without anyone there is nobody to delegate to: the candidates come first (2026-12-28). */}
      {dept !== 'operations' && (head || groupHead) && (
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
              time={game.time}
              salary={salary(c)}
              extra={
                <>
                  <span className="small muted">
                    {c.headhunted ? `${t('mgmt.headhunted')} · ` : ''}
                    {c.until !== undefined && t('mgmt.availableUntil', { date: formatGameDate(language, toDate(c.until), false) })}
                  </span>{' '}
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
  const decisions = all;
  const cut = useCut(all, 8);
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
        {cut.head.map((d) => (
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
      {cut.button}
    </Panel>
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
  // A small airline's three limits are the same amount: nothing to choose yet (2026-12-28).
  const same = amount('tight') === amount('wide');
  return (
    <>
      {!same && <Segmented<AuthorityLimit>
        label={t('mgmt.authority.limit')}
        value={current}
        options={(['tight', 'standard', 'wide'] as const).map((v) => ({ value: v, label: `${t(`mgmt.authority.${v}`)} · ${amount(v)}` }))}
        onChange={(limit) => void run({ type: 'SetDelegation', airlineId: airline.id, payload: { dept, level: 'limits', limit } })}
      />}
      <p className="small">{t('mgmt.authority.upTo', { amount: amount(current) })}</p>
    </>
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
