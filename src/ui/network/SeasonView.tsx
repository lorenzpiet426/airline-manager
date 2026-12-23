// Planning the next season (2026-12-23): its calendar (slot requests, answers, ticket sales, first day), the airports'
// answers, every flight that changes, a suggested draft, and the season's own aircraft timeline to work on.
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { convert, money } from '../../engine/money';
import { draftSeason, preview, type PlanOption } from '../../engine/networkPlanning';
import { beforeSeason, flightsBefore, inSeason, planOf, seasonCode, seasonDates, seasonsOpen } from '../../engine/seasonPlan';
import type { Airline, GameState } from '../../engine/state';
import { toDate } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { sendCommand } from '../../game/store';
import { formatGameDate, formatMoney } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { hhmmText } from '../game/timetableText';
import { RichText } from '../help/Term';
import { ChangesTable } from '../management/ProposalCard';
import { TimelineView } from './TimelineView';

/** Routes listed before "Show all". */
const SHOWN = 12;
const STEPS = ['open', 'deadline', 'answers', 'tickets', 'start'] as const;

export function SeasonView({ game, world, airline, code }: { game: GameState; world: EngineWorld; airline: Airline; code: (id: string) => string }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const seasons = seasonsOpen(game.time);
  const [picked, setPicked] = useState<number>(() => seasons.at(-1)!);
  const start = seasons.includes(picked) ? picked : seasons.at(-1)!;
  const [idea, setIdea] = useState<{ start: number; option: PlanOption | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [all, setAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const plan = planOf(airline, start);
  const d = seasonDates(start);
  const then = useMemo(() => inSeason(game, airline.id, plan ?? { start, routes: {} }), [game, airline.id, plan, start]);
  const base = useMemo(() => beforeSeason(game, airline.id, start), [game, airline.id, start]);
  const season = seasonCode(start);
  const day = (x: number) => formatGameDate(language, toDate(x), false);

  if (game.options.scheduling !== 'detailed')
    return (
      <Panel title={t('seasonPlan.title')} code="SEASON">
        <p className="muted">{t('seasonPlan.simple')}</p>
      </Panel>
    );

  const next = STEPS.find((s) => d[s] > game.time) ?? 'start';
  const stage = plan?.publishedAt !== undefined ? 'onSale' : plan?.answeredAt !== undefined ? 'answered' : plan?.submittedAt !== undefined ? 'submitted' : game.time >= d.tickets ? 'late' : game.time >= d.deadline ? 'missed' : plan ? 'draft' : 'empty';
  const send = async (command: Parameters<typeof sendCommand>[0]) => {
    setBusy(true);
    const r = await sendCommand(command);
    setBusy(false);
    setError(r.ok ? null : t(`errors.${r.error}`));
    return r.ok;
  };
  const suggest = () => {
    setBusy(true);
    setError(null);
    // (One frame for the "working" text: the draft takes a moment.)
    setTimeout(() => {
      const { bookings: _b, messages: _m, ledger: _l, ops: _o, ...rest } = { ...base, flights: then.flights };
      void _b, _m, _l, _o;
      const copy = structuredClone({ ...rest, messages: [], ledger: [] }) as GameState;
      setIdea({ start, option: draftSeason(copy, world, copy.airlines[airline.id]!, start) });
      setBusy(false);
    }, 30);
  };
  const take = async (o: PlanOption) => {
    const routes = [...o.pkg].map(([routeId, flights]) => ({ routeId, flights }));
    // (As `UpdateTimetable` for the season's first day: a real airline's own schedule keeps its historic slots.)
    if (await send({ type: 'UpdateTimetable', airlineId: airline.id, payload: { routes, effectiveAt: start, ...(airline.realId ? { historic: true } : {}) } })) setIdea(null);
  };
  const keep = (routeId: string) =>
    send({ type: 'PlanSeason', airlineId: airline.id, payload: { start, routes: [{ routeId, flights: flightsBefore(game, game.routes[routeId]!, start).map(({ id, aircraftId, dep, days, groundMin, fares }) => ({ id, aircraftId, dep, days, groundMin, ...(fares ? { fares } : {}) })) }] } });
  const routes = Object.entries(plan?.routes ?? {}).filter(([id]) => game.routes[id]);
  const option = idea?.start === start ? idea.option : undefined;
  const usd = (x: number) => (x >= 0 ? '+' : '−') + formatMoney(language, convert(money(Math.abs(x), 'USD'), airline.currency, game.fx));

  return (
    <>
      <Panel title={t('seasonPlan.title')} code={season} className="panel--wide">
        <p className="small muted">
          <RichText text={t('seasonPlan.intro')} />
        </p>
        {seasons.length > 1 && (
          <Segmented<string>
            label={t('schedule.season')}
            value={String(start)}
            options={seasons.map((s) => ({ value: String(s), label: `${t(`schedule.${seasonDates(s).kind}`)} ${seasonCode(s)}` }))}
            onChange={(v) => {
              setPicked(Number(v));
              setError(null);
            }}
          />
        )}
        <ol className="season-steps">
          {STEPS.map((s) => (
            <li key={s} className={`season-steps__step${d[s] <= game.time ? ' season-steps__step--done' : s === next ? ' season-steps__step--next' : ''}`} aria-current={s === next ? 'step' : undefined}>
              <span className="season-steps__date mono">{day(d[s])}</span>
              <span>{t(`seasonPlan.step.${s}`)}</span>
            </li>
          ))}
        </ol>
        <p>{t(`seasonPlan.stage.${stage}`, { season, deadline: day(d.deadline), answers: day(d.answers), tickets: day(d.tickets), start: day(d.start) })}</p>
        <div className="toolbar-row">
          <button type="button" className="button" disabled={busy} onClick={suggest}>
            {t(busy ? 'schedule.looking' : 'seasonPlan.suggest')}
          </button>
          {plan && plan.publishedAt === undefined && (
            <button type="button" className="button button--primary" disabled={busy} onClick={() => void send({ type: 'PublishSeason', airlineId: airline.id, payload: { start } })}>
              {t('seasonPlan.publish')}
            </button>
          )}
        </div>
        {error && <p className="small text--warning">{error}</p>}
        {option === null && <p className="small muted">{t('seasonPlan.noIdea')}</p>}
        {option && (
          <div className="season-idea">
            <p>
              {t('seasonPlan.idea', { count: option.pkg.size })} <span className="mono text--normal">{t('schedule.effect', { value: usd(option.gain) })}</span>
            </p>
            <details>
              <summary className="small">{t('mgmt.showFlights', { count: preview(then, world, airline, option.pkg).length })}</summary>
              <ChangesTable changes={preview(then, world, airline, option.pkg)} />
            </details>
            <div className="toolbar-row">
              <button type="button" className="button button--primary" disabled={busy} onClick={() => void take(option)}>
                {t('seasonPlan.take')}
              </button>
              <button type="button" className="button" onClick={() => setIdea(null)}>
                {t('common.cancel')}
              </button>
            </div>
          </div>
        )}
      </Panel>
      {!!plan?.answers?.length && (
        <Panel title={t('seasonPlan.answers')} code="SCR" className="panel--wide">
          <ul className="plain-list small">
            {plan.answers.map((a, i) => {
              const p = Object.values(then.flights).find((x) => x.id === a.pairId);
              const flight = p ? `${airline.iata} ${p.flightNumber} ${code(game.routes[p.routeId]!.originId)}–${code(game.routes[p.routeId]!.destinationId)}` : t('seasonPlan.newFlight');
              return (
                <li key={i} className={a.to === undefined ? 'text--caution' : ''}>
                  {a.to === undefined ? t('seasonPlan.refused', { flight, airport: code(a.airportId) }) : t('seasonPlan.offered', { flight, airport: code(a.airportId), from: hhmmText(a.from ?? 0), to: hhmmText(a.to) })}
                </li>
              );
            })}
          </ul>
        </Panel>
      )}
      <Panel title={t('seasonPlan.changes', { count: routes.length })} code="PLAN" className="panel--wide">
        {routes.length === 0 ? (
          <p className="muted">{t('seasonPlan.same')}</p>
        ) : (
          <>
            <div className="table-scroll">
              <table className="table season-changes">
                <thead>
                  <tr>
                    <th>{t('mgmt.changeFlight')}</th>
                    <th>{t('mgmt.changeBefore')}</th>
                    <th>{t('mgmt.changeAfter')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {(all ? routes : routes.slice(0, SHOWN)).flatMap(([id, pairs]) => {
                    const rows = preview(base, world, airline, new Map([[id, pairs]]));
                    return rows.map((c, i) => (
                      <tr key={`${id}|${i}`}>
                        <td>
                          <span className="mono">{c.flight}</span> <span className="muted">{c.route}</span>
                        </td>
                        <td className="mono">{c.before || <span className="muted">{t('mgmt.changeNew')}</span>}</td>
                        <td className="mono">{c.after || <span className="text--caution">{t('mgmt.changeDropped')}</span>}</td>
                        {i === 0 && (
                          <td rowSpan={rows.length}>
                            <button type="button" className="button button--small" disabled={busy} onClick={() => void keep(id)}>
                              {t('seasonPlan.keep')}
                            </button>
                          </td>
                        )}
                      </tr>
                    ));
                  })}
                </tbody>
              </table>
            </div>
            {!all && routes.length > SHOWN && (
              <button type="button" className="button button--small" onClick={() => setAll(true)}>
                {t('lists.showAll', { count: routes.length })}
              </button>
            )}
          </>
        )}
      </Panel>
      <TimelineView key={`${airline.id}|${start}`} game={then} world={world} airline={airline} code={code} plan={{ start, onSale: plan?.publishedAt !== undefined || game.time >= d.tickets, real: game }} />
    </>
  );
}
