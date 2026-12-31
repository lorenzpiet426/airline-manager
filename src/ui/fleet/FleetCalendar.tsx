// The fleet calendar (2026-12-22): one line per aircraft over the next twelve months, showing when it flies, sits idle,
// is in a heavy check, refit or paint shop, grounded, parked or sub-leased for the winter, being converted, still on its
// way to you, and when its lease ends — the things a fleet planner keeps on a wall chart.
import { hrefFor } from '../navigation';
import { Fragment, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getAircraftType } from '../../data/aircraft';
import { checkQuote } from '../../data/maintenance';
import { pairsOfAircraft } from '../../engine/schedule';
import type { Aircraft, Airline, GameState } from '../../engine/state';
import { MINUTES_PER_DAY, toDate, type SimTime } from '../../engine/time';
import { formatGameDate } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { Note } from '../components/Note';

const DAY = MINUTES_PER_DAY;
const SPAN_DAYS = 365;

type Kind = 'flying' | 'idle' | 'spare' | 'coming' | 'check' | 'shop' | 'down' | 'winter';
interface Piece {
  kind: Kind;
  from: SimTime;
  until: SimTime;
  note: string;
}

export function FleetCalendar({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const [type, setType] = useState<string>('all');
  const start = game.time - (game.time % DAY);
  const end = start + SPAN_DAYS * DAY;
  const fleet = Object.values(game.aircraft)
    .filter((a) => a.airlineId === airline.id)
    .sort((a, b) => a.typeId.localeCompare(b.typeId) || a.registration.localeCompare(b.registration));
  const types = [...new Set(fleet.map((a) => a.typeId))];
  if (fleet.length < 1) return null;
  const shown = fleet.filter((a) => type === 'all' || a.typeId === type);
  const x = (time: SimTime) => (Math.min(end, Math.max(start, time)) - start) / (end - start);
  const date = (time: SimTime) => formatGameDate(language, toDate(time), false);
  // Month lines with short labels.
  const months: { at: number; label: string }[] = [];
  const d0 = toDate(start);
  for (let i = 1; i <= 12; i++) {
    const m = new Date(Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() + i, 1));
    const at = start + ((m.getTime() - d0.getTime()) / 60000);
    if (at < end) months.push({ at: x(at), label: m.toLocaleDateString(language === 'de' ? 'de-AT' : 'en-GB', { month: 'short', timeZone: 'UTC' }) });
  }

  const pieces = (a: Aircraft): Piece[] => {
    const out: Piece[] = [];
    const flies = pairsOfAircraft(game, a.id).length > 0;
    const base: Kind = a.spare ? 'spare' : flies ? 'flying' : 'idle';
    const begin = a.status === 'delivering' ? a.deliveryAt : start;
    if (a.status === 'delivering') out.push({ kind: 'coming', from: start, until: a.deliveryAt, note: t('calendar.arrives', { date: date(a.deliveryAt) }) });
    out.push({ kind: base, from: begin, until: a.lease ? Math.min(end, a.lease.endAt) : end, note: t(`calendar.kind.${base}`) });
    const m = a.maint;
    if (m?.inCheck && m.inCheck.until > start) out.push({ kind: 'check', from: start, until: m.inCheck.until, note: t('calendar.check', { kind: m.inCheck.kind, date: date(m.inCheck.until) }) });
    if (m?.plan && m.plan.start < end) {
      const age = Math.max(0, toDate(m.plan.start).getUTCFullYear() - a.builtYear);
      const days = checkQuote(getAircraftType(a.typeId), m.plan.kind, age).days;
      out.push({ kind: 'check', from: m.plan.start, until: m.plan.start + days * DAY, note: t('calendar.plannedCheck', { kind: m.plan.kind, from: date(m.plan.start), days }) });
    }
    if (m?.aog && m.aog.until > start) out.push({ kind: 'down', from: Math.max(start, m.aog.from), until: m.aog.until, note: t('calendar.aog', { date: date(m.aog.until) }) });
    if (a.grounding) out.push({ kind: 'down', from: start, until: start + 14 * DAY, note: t('calendar.grounded') });
    for (const [until, key] of [
      [a.refitUntil, 'refit'],
      [a.paintUntil, 'paint'],
    ] as const)
      if (until && until > start) out.push({ kind: 'shop', from: start, until, note: t(`calendar.${key}`, { date: date(until) }) });
    if (a.conversion && a.conversion.until > start) out.push({ kind: 'shop', from: a.conversion.startAt, until: a.conversion.until, note: t('calendar.conversion', { from: date(a.conversion.startAt), date: date(a.conversion.until) }) });
    if (a.winter && a.winter.until > start) out.push({ kind: 'winter', from: a.winter.from, until: a.winter.until, note: t(`calendar.winter.${a.winter.crisis ? 'crisis' : a.winter.kind}`, { from: date(a.winter.from), date: date(a.winter.until) }) });
    return out.filter((p) => p.until > start && p.from < end && p.until > p.from);
  };

  return (
    <Panel title={t('calendar.title')} className="panel--wide">
      <Note>{t('calendar.intro')}</Note>
      <div className="toolbar-row">
        {types.length > 1 && (
          <label className="field field--inline">
            <span className="field__label">{t('calendar.type')}</span>
            <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="all">{t('calendar.allTypes', { count: fleet.length })}</option>
              {types.map((id) => (
                <option key={id} value={id}>
                  {getAircraftType(id).name} ({fleet.filter((a) => a.typeId === id).length})
                </option>
              ))}
            </select>
          </label>
        )}
        <span className="calendar__legend small">
          {(['flying', 'idle', 'spare', 'coming', 'check', 'shop', 'down', 'winter'] as const).map((k) => (
            <span key={k}>
              <span className={`calendar__key calendar__piece--${k}`} /> {t(`calendar.kind.${k}`)}
            </span>
          ))}
          <span>
            <span className="calendar__key calendar__key--lease" /> {t('calendar.leaseEnds')}
          </span>
        </span>
      </div>
      <div className="calendar">
        <div className="calendar__row calendar__row--head">
          <span />
          <span className="calendar__track">
            {months.map((mo) => (
              <span key={mo.at} className="calendar__month" style={{ left: `${mo.at * 100}%` }}>
                {mo.label}
              </span>
            ))}
          </span>
        </div>
        {shown.map((a, i) => (
          <Fragment key={a.id}>
            {(i === 0 || shown[i - 1]!.typeId !== a.typeId) && type === 'all' && <div className="calendar__group small muted">{getAircraftType(a.typeId).name}</div>}
            <div className="calendar__row">
              <a className="calendar__reg mono small" href={hrefFor('plane', { id: a.id })}>
                {a.registration || '—'}
              </a>
              <span className="calendar__track">
                {months.map((mo) => (
                  <span key={mo.at} className="calendar__line" style={{ left: `${mo.at * 100}%` }} />
                ))}
                {pieces(a).map((p, k) => (
                  <span key={k} className={`calendar__piece calendar__piece--${p.kind}`} style={{ left: `${x(p.from) * 100}%`, width: `${Math.max(0.4, (x(p.until) - x(p.from)) * 100)}%` }} title={`${a.registration}: ${p.note}`} />
                ))}
                {a.lease && a.lease.endAt < end && <span className="calendar__lease" style={{ left: `${x(a.lease.endAt) * 100}%` }} title={`${a.registration}: ${t('calendar.leaseEndsOn', { date: date(a.lease.endAt) })}`} />}
              </span>
            </div>
          </Fragment>
        ))}
      </div>
    </Panel>
  );
}
