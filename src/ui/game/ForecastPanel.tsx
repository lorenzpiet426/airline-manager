// The weather forecast for the player's stations and busiest destinations (detailed weather, 2026-12-12): today and the
// next two days, with what the weather will likely do to the operation.
import { useTranslation } from 'react-i18next';
import { stationsOf } from '../../engine/bases';
import type { Airline, GameState } from '../../engine/state';
import { forecast, type ForecastItem } from '../../engine/weather';
import { toDate } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { RichText } from '../help/Term';
import { severityOf, WxSymbol } from './Weather';
import { Note } from '../components/Note';

const DAY = 24 * 60;

/** The hub, bases and up to six busiest destinations (by flights a week). */
export function forecastAirports(game: GameState, airline: Airline): string[] {
  const stations = stationsOf(airline);
  const weekly = new Map<string, number>();
  for (const p of Object.values(game.flights)) {
    const r = game.routes[p.routeId];
    if (!r || r.airlineId !== airline.id || r.charter) continue;
    weekly.set(r.destinationId, (weekly.get(r.destinationId) ?? 0) + 1);
  }
  const busiest = [...weekly.entries()].filter(([id]) => !stations.includes(id)).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id]) => id);
  return [...stations, ...busiest];
}

export function ForecastPanel({ game, world, airline }: { game: GameState; world: EngineWorld; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const ids = forecastAirports(game, airline).filter((id) => world.airportById.has(id));
  const days = [0, 1, 2];
  const dayName = (d: number) =>
    d === 0 ? t('weather.today') : d === 1 ? t('weather.tomorrow') : toDate(game.time + d * DAY).toLocaleDateString(language, { weekday: 'long', timeZone: 'UTC' });
  const notes: string[] = [];
  const kinds = new Set<string>();
  const rows = ids.map((id) => {
    const a = world.airportById.get(id)!;
    const cells = days.map((d) => forecast(a, game.time, d));
    cells.forEach((items, d) => {
      for (const it of items)
        if (it.chance === 'likely' && severityOf(it.severity) !== 'light') {
          notes.push(t('weather.note', { airport: a.iata ?? a.id, day: dayName(d), kind: t(`weather.kind.${it.kind}`), level: t(`weather.level.${severityOf(it.severity)}`) }));
          kinds.add(it.kind);
        }
    });
    return { id, code: a.iata ?? a.id, city: a.city, cells };
  });
  const cell = (items: ForecastItem[]) =>
    items.length === 0 ? (
      <span className="muted small">{t('weather.fine')}</span>
    ) : (
      items.map((it) => (
        <span key={it.kind} className={it.chance === 'possible' ? 'wx-possible' : undefined}>
          <WxSymbol kind={it.kind} severity={it.severity} />
          <span className="small">{t(`weather.kind.${it.kind}`)}{it.chance === 'possible' ? '?' : ''} </span>
        </span>
      ))
    );
  return (
    <Panel title={t('weather.forecastTitle')} className="panel--wide">
      <div className="table-scroll">
        <table className="table">
          <thead>
            <tr>
              <th>{t('weather.airport')}</th>
              {days.map((d) => (
                <th key={d}>{dayName(d)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <span className="mono">{r.code}</span> <span className="muted small">{r.city}</span>
                </td>
                {r.cells.map((items, d) => (
                  <td key={d}>{cell(items)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {notes.length > 0 && (
        <ul className="small">
          {notes.slice(0, 6).map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      {[...kinds].map((k) => (
        <p key={k} className="small">
          {t(`weather.effect.${k}`)}
        </p>
      ))}
      <Note>
        <RichText text={t('weather.forecastNote')} />
      </Note>
    </Panel>
  );
}
