// Single dates on the timetable (2026-12-23): coming holidays and events with how busy each day is, suggested extra
// flights and resting flights, what is planned, and a form for one's own extra flight or a day off.
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PEAK_FROM, PLAN_AHEAD_DAYS, QUIET_BELOW } from '../../data/specialDays';
import { changeOf, findExtra, periodDays, suggestDates, type DateChange, type DateIdea, type ExtraSpec } from '../../engine/dateFlights';
import { convert, money } from '../../engine/money';
import { pairsOfRoute, restsOn } from '../../engine/schedule';
import { isoDay, specialPeriods, type SpecialPeriod } from '../../engine/specialDays';
import type { Airline, GameState, Route } from '../../engine/state';
import { hasDay } from '../../engine/timetable';
import { simTime, toDate, weekdayOf } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { sendCommand } from '../../game/store';
import { formatMoney, formatNumber, localeFor } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { hhmmText } from '../game/timetableText';
import { hrefFor } from '../navigation';

interface Props {
  game: GameState;
  world: EngineWorld;
  airline: Airline;
  code: (id: string) => string;
}
const DAY = 1440;
const useDayText = () => {
  const { language } = useSettings();
  return (time: number, year = false) => toDate(time).toLocaleDateString(localeFor(language), { weekday: 'short', day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' });
};
const ideaKey = (i: DateIdea) => `${i.routeId}|${i.date}|${i.rest?.pairId ?? 'x'}`;

export function SpecialDays({ game, world, airline, code }: Props) {
  const { t } = useTranslation();
  const dayText = useDayText();
  const editable = game.options.scheduling === 'detailed';
  const today = Math.floor(game.time / DAY);
  const periods = useMemo(() => specialPeriods(game, world, airline.id, PLAN_AHEAD_DAYS), [today, game.routes, world, airline.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [picked, setPicked] = useState<string | null>(null);
  const keyOf = (p: SpecialPeriod) => `${p.id}|${p.main}`;
  const period = periods.find((p) => keyOf(p) === picked) ?? [...periods].sort((a, b) => b.routes.length - a.routes.length || a.main - b.main)[0];
  return (
    <>
      <Panel title={t('special.title')} code="CAL" className="panel--wide">
        <p className="small muted">{t(editable ? 'special.intro' : 'special.introSimple')}</p>
        {!period ? (
          <p className="muted">{t('special.none')}</p>
        ) : (
          <>
            <div className="chips-row" role="group" aria-label={t('special.title')}>
              {periods.map((p) => (
                <button key={keyOf(p)} type="button" className="tt-day tt-day--wide" aria-pressed={p === period} onClick={() => setPicked(keyOf(p))}>
                  {t(`special.name.${p.id}`)} · {dayText(p.main)}
                </button>
              ))}
            </div>
            <Period key={keyOf(period)} game={game} world={world} airline={airline} code={code} period={period} editable={editable} />
          </>
        )}
      </Panel>
      {editable && <OwnDate game={game} world={world} airline={airline} code={code} />}
      <Panel title={t('special.planned')} code="ADHOC" className="panel--wide">
        <PlannedDates game={game} airline={airline} code={code} />
      </Panel>
    </>
  );
}

function Period({ game, world, airline, code, period, editable }: Props & { period: SpecialPeriod; editable: boolean }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const dayText = useDayText();
  const today = Math.floor(game.time / DAY);
  const days = useMemo(() => periodDays(game, world, period), [today, world, period]); // eslint-disable-line react-hooks/exhaustive-deps
  const [ideas, setIdeas] = useState<DateIdea[] | null>(null);
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const usd = (x: number) => formatMoney(language, convert(money(Math.round(x), 'USD'), airline.currency, game.fx));
  const chosen = (ideas ?? []).filter((i) => !left.has(ideaKey(i)));
  const max = Math.max(1.6, ...days.map((d) => d.factor));
  const apply = async () => {
    const r = await sendCommand({ type: 'SetDates', airlineId: airline.id, payload: { ...changeOf(chosen), lenient: true } });
    setNote(r.ok ? { text: t('special.saved') } : { text: t(`errors.${r.error}`), bad: true });
    if (r.ok) setIdeas(null);
  };
  return (
    <>
      <p className="small">
        {t(`special.kind.${period.kind}`)} · {t('special.routes', { count: period.routes.length })}
      </p>
      {days.length === 0 ? (
        <p className="small muted">{t('special.noFigures')}</p>
      ) : (
        <figure className="busy" aria-label={t('special.chart')}>
          <figcaption className="small muted">{t('special.chart')}</figcaption>
          <div className="busy__scroll">
            <div className="busy__days">
              <span className="busy__line" style={{ bottom: `calc((100% - 32px) * ${(0.68 / max).toFixed(3)} + 32px)` }} aria-hidden="true" />
              {days.map((d) => (
                <div key={d.day} className={`busy__day${d.factor >= PEAK_FROM ? ' busy__day--peak' : d.factor < QUIET_BELOW ? ' busy__day--quiet' : ''}`} title={`${dayText(d.day)}: ${Math.round(d.factor * 100)} %`}>
                  <span className="busy__plot">
                    <span className="busy__value mono">{Math.round(d.factor * 100)}</span>
                    <span className="busy__bar" style={{ height: `${((d.factor / max) * 68).toFixed(1)}%` }} />
                  </span>
                  <span className="busy__date mono">
                    {toDate(d.day).toLocaleDateString(localeFor(language), { weekday: 'narrow', timeZone: 'UTC' })}
                    <br />
                    {toDate(d.day).getUTCDate()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </figure>
      )}
      {editable && days.length > 0 && !ideas && (
        <button type="button" className="button" onClick={() => { setNote(null); setLeft(new Set()); setIdeas(suggestDates(game, world, airline, period)); }}>
          {t('special.suggest')}
        </button>
      )}
      {note && <p className={note.bad ? 'small text--warning' : 'small text--normal'} role="status">{note.text}</p>}
      {ideas && ideas.length === 0 && <p className="small muted">{t('special.noIdeas')}</p>}
      {!!ideas?.length && (
        <>
          <div className="table-scroll special__list">
            <table className="table">
              <thead>
                <tr>
                  <th />
                  <th>{t('special.date')}</th>
                  <th>{t('nav.route')}</th>
                  <th>{t('special.change')}</th>
                  <th className="num">{t('special.busy')}</th>
                  <th className="num">{t('special.effect')}</th>
                </tr>
              </thead>
              <tbody>
                {ideas.map((i) => {
                  const k = ideaKey(i);
                  const route = game.routes[i.routeId]!;
                  return (
                    <tr key={k}>
                      <td>
                        <input
                          type="checkbox"
                          checked={!left.has(k)}
                          aria-label={`${dayText(i.date)} ${code(route.destinationId)}`}
                          onChange={() => {
                            const next = new Set(left);
                            if (!next.delete(k)) next.add(k);
                            setLeft(next);
                          }}
                        />
                      </td>
                      <td className="mono">{dayText(i.date)}</td>
                      <td className="mono">
                        <a href={hrefFor('route', { id: route.id })}>
                          {code(route.originId)}–{code(route.destinationId)}
                        </a>
                      </td>
                      <td>
                        {i.extra ? (
                          <span className="text--normal">{t('special.extraAt', { time: hhmmText(i.extra.dep), aircraft: game.aircraft[i.extra.aircraftId]?.registration })}</span>
                        ) : (
                          t('special.restAt', { time: hhmmText(i.rest!.dep), flight: `${airline.iata} ${game.flights[i.rest!.pairId]?.flightNumber ?? ''}` })
                        )}
                      </td>
                      <td className="num mono">{formatNumber(language, i.factor * 100, 0)} %</td>
                      <td className="num mono">+{usd(i.gain)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="button-row">
            <button type="button" className="button button--primary" disabled={!chosen.length} onClick={() => void apply()}>
              {t('special.apply', { count: chosen.length })}
            </button>
            <span className="small">{t('special.total', { amount: usd(chosen.reduce((n, i) => n + i.gain, 0)) })}</span>
            <button type="button" className="button button--small" onClick={() => setIdeas(null)}>
              {t('schedule.close')}
            </button>
          </div>
          <p className="small muted">{t('special.effectNote')}</p>
        </>
      )}
    </>
  );
}

/** One route on one date: an extra flight at a time of one's choice, or a day off for a regular one. */
function OwnDate({ game, world, airline, code }: Props) {
  const { t } = useTranslation();
  const routes = Object.values(game.routes)
    .filter((r) => r.airlineId === airline.id && !r.charter && !r.freight)
    .sort((a, b) => code(a.originId).localeCompare(code(b.originId)) || code(a.destinationId).localeCompare(code(b.destinationId)));
  const [routeId, setRouteId] = useState('');
  const route: Route | undefined = game.routes[routeId] ?? routes[0];
  const first = Math.floor(game.time / DAY) * DAY + DAY;
  const [date, setDate] = useState(isoDay(first + 14 * DAY));
  const [extra, setExtra] = useState<ExtraSpec | null | undefined>(undefined);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  if (!route) return null;
  const parts = date.split('-').map(Number);
  const day = parts.length === 3 && parts.every((x) => Number.isFinite(x)) ? simTime(parts[0]!, parts[1]!, parts[2]!) : 0;
  const valid = day >= first && day <= first + (PLAN_AHEAD_DAYS - 1) * DAY;
  const flights = valid ? pairsOfRoute(game, route.id).filter((p) => hasDay(p.days, weekdayOf(day))) : [];
  const send = async (payload: DateChange) => {
    const r = await sendCommand({ type: 'SetDates', airlineId: airline.id, payload });
    setNote(r.ok ? { text: t('special.saved') } : { text: t(`errors.${r.error}`), bad: true });
    if (r.ok) setExtra(undefined);
  };
  const change = (f: () => void) => {
    f();
    setExtra(undefined);
    setNote(null);
  };
  return (
    <Panel title={t('special.own')} code="DATE" className="panel--wide">
      <div className="schedule__fields">
        <label className="field">
          <span className="field__label">{t('nav.route')}</span>
          <select className="input" value={route.id} onChange={(e) => change(() => setRouteId(e.target.value))}>
            {routes.map((r) => (
              <option key={r.id} value={r.id}>
                {code(r.originId)}–{code(r.destinationId)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field__label">{t('special.date')}</span>
          <input className="input mono" type="date" value={date} min={isoDay(first)} max={isoDay(first + (PLAN_AHEAD_DAYS - 1) * DAY)} onChange={(e) => change(() => setDate(e.target.value))} />
        </label>
      </div>
      {!valid ? (
        <p className="small text--caution">{t('errors.dateInvalid')}</p>
      ) : (
        <>
          <ul className="plain-list special__flights">
            {flights.length === 0 && <li className="small muted">{t('special.noFlight')}</li>}
            {flights.map((p) => {
              const off = restsOn(p, day);
              return (
                <li key={p.id} className="small">
                  <span className="mono">
                    {airline.iata} {p.flightNumber} · {hhmmText(p.dep)}
                  </span>{' '}
                  {off && <span className="text--caution">{t('special.resting')}</span>}{' '}
                  <button type="button" className="button button--small" onClick={() => void send(off ? { restore: [{ pairId: p.id, date: day }] } : { rest: [{ pairId: p.id, date: day }] })}>
                    {t(off ? 'special.restore' : 'special.rest')}
                  </button>
                </li>
              );
            })}
          </ul>
          {!extra ? (
            <div className="button-row">
              <button type="button" className="button" onClick={() => { setNote(null); setExtra(findExtra(game, world, airline, route, day)); }}>
                {t('special.addExtra')}
              </button>
              {extra === null && <span className="small text--caution">{t('special.noFree')}</span>}
            </div>
          ) : (
            <div className="schedule__fields">
              <div className="field">
                <span className="field__label">{t('timetable.dep')}</span>
                <span className="special__time">
                  <select className="input mono" aria-label={t('timetable.hour')} value={Math.floor(extra.dep / 60)} onChange={(e) => setExtra({ ...extra, dep: Number(e.target.value) * 60 + (extra.dep % 60) })}>
                    {Array.from({ length: 24 }, (_, h) => (
                      <option key={h} value={h}>
                        {String(h).padStart(2, '0')}
                      </option>
                    ))}
                  </select>
                  <select className="input mono" aria-label={t('timetable.minute')} value={extra.dep % 60} onChange={(e) => setExtra({ ...extra, dep: Math.floor(extra.dep / 60) * 60 + Number(e.target.value) })}>
                    {Array.from({ length: 12 }, (_, m) => (
                      <option key={m} value={m * 5}>
                        {String(m * 5).padStart(2, '0')}
                      </option>
                    ))}
                  </select>
                </span>
              </div>
              <span className="small mono">{game.aircraft[extra.aircraftId]?.registration}</span>
              <button type="button" className="button button--primary" onClick={() => void send({ extras: [extra] })}>
                {t('special.saveExtra')}
              </button>
              <button type="button" className="button button--small" onClick={() => setExtra(undefined)}>
                {t('schedule.close')}
              </button>
            </div>
          )}
          <p className="small muted">{t('special.ownNote')}</p>
        </>
      )}
      {note && <p className={note.bad ? 'small text--warning' : 'small text--normal'} role="status">{note.text}</p>}
    </Panel>
  );
}

/** Extra flights and resting flights to come (of one route, if given). */
export function PlannedDates({ game, airline, code, routeId }: Omit<Props, 'world'> & { routeId?: string }) {
  const { t } = useTranslation();
  const dayText = useDayText();
  const [error, setError] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const rows = [
    ...Object.values(game.extraFlights ?? {})
      .filter((x) => x.airlineId === airline.id)
      .map((x) => ({ key: x.id, date: x.date, routeId: x.routeId, flight: x.flightNumber, dep: x.dep, extra: game.aircraft[x.aircraftId]?.registration ?? '—', undo: { remove: [x.id] } as DateChange })),
    ...Object.values(game.flights)
      .filter((p) => p.airlineId === airline.id)
      .flatMap((p) => (p.off ?? []).map((date) => ({ key: `${p.id}|${date}`, date, routeId: p.routeId, flight: p.flightNumber, dep: p.dep, extra: '', undo: { restore: [{ pairId: p.id, date }] } as DateChange }))),
  ]
    .filter((r) => r.date + DAY > game.time && game.routes[r.routeId] && (!routeId || r.routeId === routeId))
    .sort((a, b) => a.date - b.date || a.dep - b.dep);
  if (!rows.length) return <p className="small muted">{t('special.nonePlanned')}</p>;
  const undo = async (change: DateChange) => {
    const r = await sendCommand({ type: 'SetDates', airlineId: airline.id, payload: change });
    setError(r.ok ? null : t(`errors.${r.error}`));
  };
  return (
    <>
      <ul className="plain-list special__flights">
        {(all ? rows : rows.slice(0, 12)).map((r) => (
          <li key={r.key} className="small">
            <span className="mono">
              {dayText(r.date)} · {airline.iata} {r.flight} · {code(game.routes[r.routeId]!.originId)}–{code(game.routes[r.routeId]!.destinationId)}
            </span>{' '}
            <span className={r.extra ? 'text--normal' : 'text--caution'}>
              {r.extra ? t('special.extraAt', { time: hhmmText(r.dep), aircraft: r.extra }) : `${hhmmText(r.dep)}: ${t('special.resting')}`}
            </span>{' '}
            {r.date > game.time && (
              <button type="button" className="button button--small" onClick={() => void undo(r.undo)}>
                {t(r.extra ? 'special.cancelExtra' : 'special.restore')}
              </button>
            )}
          </li>
        ))}
      </ul>
      {rows.length > 12 && (
        <button type="button" className="button button--small" onClick={() => setAll(!all)}>
          {all ? t('special.less') : t('special.more', { count: rows.length })}
        </button>
      )}
      {error && <p className="small text--warning" role="status">{error}</p>}
    </>
  );
}
