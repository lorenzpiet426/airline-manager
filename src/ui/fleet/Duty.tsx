// Crew duty limits (2026-12-12): how the timetable's pairs are crewed (turnaround, night stop, slip crew, relief pilots),
// hotel nights, last week's discretion / standby / cancellations, and the standby crews kept at each base.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HOTEL_NIGHT_USD } from '../../data/ftl';
import { getAircraftType } from '../../data/aircraft';
import { cabinCrewPerFlight } from '../../engine/crews';
import { crewPlan, hotelNightsPerWeek, standbyCrews } from '../../engine/duty';
import { convert, money } from '../../engine/money';
import type { Airline, GameState } from '../../engine/state';
import type { EngineWorld } from '../../engine/world';
import type { CommandError } from '../../engine/commands';
import { sendCommand } from '../../game/store';
import { formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { seasonalShare } from '../../engine/winter';
import { seasonalSaving } from '../../engine/crews';
import { RichText } from '../help/Term';

export function DutyPanel({ game, world, airline, familyName }: { game: GameState; world: EngineWorld; airline: Airline; familyName: (f: string) => string }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const [error, setError] = useState<CommandError | null>(null);
  const n = (v: number) => formatNumber(language, v);
  // How the pairs are crewed.
  const patterns = { turn: 0, nightStop: 0, slip: 0 };
  let relief = 0;
  for (const p of Object.values(game.flights)) {
    if (p.airlineId !== airline.id) continue;
    const r = game.routes[p.routeId];
    const a = game.aircraft[p.aircraftId];
    if (!r || !a || r.charter) continue;
    const plan = crewPlan(world, a.typeId, r, p, game.time);
    patterns[plan.pattern]++;
    if (plan.pilots[0] > 2 || plan.pilots[1] > 2) relief++;
  }
  const cabin = (id: string) => {
    const a = game.aircraft[id];
    return a ? cabinCrewPerFlight(getAircraftType(a.typeId), a.seats, a.cabin) : 0;
  };
  const nights = hotelNightsPerWeek(game, world, airline, cabin);
  const hotelYear = formatMoney(language, convert(money(nights * HOTEL_NIGHT_USD * 52, 'USD'), airline.currency, game.fx), false);
  // Last 7 days on the day of operation.
  const hist = (game.ops?.history ?? []).filter((f) => f.airlineId === airline.id);
  const count = (fn: (f: (typeof hist)[number]) => boolean) => hist.filter(fn).length;
  const standby = [...standbyCrews(game, airline).entries()].sort();
  const set = async (station: string, family: string, value: number | null) => {
    const r = await sendCommand({ type: 'SetStandby', airlineId: airline.id, payload: { station, family, count: value } });
    setError(r.ok ? null : r.error);
  };
  return (
    <Panel title={t('duty.title')} code="FTL">
      <p className="muted small">
        <RichText text={t('duty.intro')} />
      </p>
      <dl className="facts facts--compact">
        <dt>{t('duty.pairs')}</dt>
        <dd>{t('duty.patterns', { turn: n(patterns.turn), nightStop: n(patterns.nightStop), slip: n(patterns.slip), relief: n(relief) })}</dd>
        <dt>{t('duty.hotels')}</dt>
        <dd className="mono">{t('duty.hotelsValue', { nights: n(nights), cost: hotelYear })}</dd>
        <dt>{t('duty.lastWeek')}</dt>
        <dd>
          {t('duty.events', {
            discretion: n(count((f) => f.duty === 'discretion')),
            standby: n(count((f) => f.duty === 'standby')),
            cancelled: n(count((f) => f.reason === 'crewDuty')),
            late: n(count((f) => f.reason === 'lateAircraft')),
          })}
        </dd>
      </dl>
      <h3 className="small">{t('duty.standbyTitle')}</h3>
      <p className="muted small">{t('duty.standbyIntro')}</p>
      {standby.length === 0 ? (
        <p className="muted small">{t('duty.noStandby')}</p>
      ) : (
        <div className="table-scroll">
          <table className="table table--compact">
            <thead>
              <tr>
                <th>{t('duty.base')}</th>
                <th>{t('duty.family')}</th>
                <th className="num">{t('duty.crewsPerDay')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {standby.map(([key, value]) => {
                const [station, family] = key.split('|') as [string, string];
                const own = airline.crew?.standby?.[key] !== undefined;
                return (
                  <tr key={key}>
                    <td className="mono">{world.airportById.get(station)?.iata ?? station}</td>
                    <td>{familyName(family)}</td>
                    <td className="num">
                      <span className="tt-time">
                        <button type="button" className="button button--small" disabled={value <= 0} onClick={() => void set(station, family, value - 1)} aria-label={t('duty.less')}>
                          −
                        </button>
                        <span className="mono">{n(value)}</span>
                        <button type="button" className="button button--small" onClick={() => void set(station, family, value + 1)} aria-label={t('duty.more')}>
                          +
                        </button>
                      </span>
                    </td>
                    <td>
                      {own ? (
                        <button type="button" className="button button--small" onClick={() => void set(station, family, null)}>
                          {t('duty.default')}
                        </button>
                      ) : (
                        <span className="muted small">{t('duty.isDefault')}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
    </Panel>
  );
}


/** Seasonal crew contracts (2026-12-12): the share of crews paid only while the timetable needs them. */
export function SeasonalCrewPanel({ game, world, airline }: { game: GameState; world: EngineWorld; airline: Airline }) {
  const { t } = useTranslation();
  const [error, setError] = useState<CommandError | null>(null);
  const share = seasonalShare(airline);
  const own = airline.crew?.seasonal !== undefined;
  const saving = [...seasonalSaving(game, world, airline).values()];
  const now = saving.length ? Math.round((100 * saving.reduce((a, b) => a + b, 0)) / saving.length) : 0;
  const set = async (value: number | null) => {
    const r = await sendCommand({ type: 'SetSeasonalCrew', airlineId: airline.id, payload: { share: value } });
    setError(r.ok ? null : r.error);
  };
  const steps = [0, 0.1, 0.2, 0.3, 0.4, 0.5];
  return (
    <Panel title={t('winter.crewTitle')} code="SEAS">
      <p className="muted small">{t('winter.crewIntro')}</p>
      <Segmented
        label={t('winter.crewShare')}
        value={String(Math.round(share * 100))}
        options={steps.map((x) => ({ value: String(Math.round(x * 100)), label: `${Math.round(x * 100)} %` }))}
        onChange={(v) => void set(Number(v) / 100)}
      />
      <p className="small">
        {own ? (
          <button type="button" className="button button--small" onClick={() => void set(null)}>
            {t('duty.default')}
          </button>
        ) : (
          <span className="muted">{t('winter.crewDefault')}</span>
        )}{' '}
        {now > 0 && t('winter.crewNow', { pct: now })}
      </p>
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
    </Panel>
  );
}
