// No-shows and overbooking (2026-12-12): how much each cabin sells over its seats, airline-wide and per route, and the
// last four weeks' no-shows, upgrades, volunteers and denied boardings.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { OVERBOOK_LEVELS, OVERBOOK_SHARE, type OverbookLevel } from '../../data/fares';
import { overbookLevel } from '../../engine/bookings';
import type { CommandError } from '../../engine/commands';
import type { Airline, CabinClass, GameState, Route } from '../../engine/state';
import { sendCommand } from '../../game/store';
import { formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { RichText } from '../help/Term';

interface Counts {
  pax: number;
  noShows: number;
  upgrades: number;
  volunteers: number;
  denied: number;
}

function lastWeeks(game: GameState, airline: Airline, routeId?: string): Counts {
  const c: Counts = { pax: 0, noShows: 0, upgrades: 0, volunteers: 0, denied: 0 };
  for (const w of game.finance[airline.id]?.history.slice(-4) ?? []) {
    for (const [id, r] of Object.entries(w.routes)) {
      // Only weeks with boarding figures (games from before 2026-12-12 have none in their older weeks).
      if ((routeId && id !== routeId) || r.noShows === undefined) continue;
      c.pax += r.pax;
      c.noShows += r.noShows ?? 0;
      c.upgrades += r.upgrades ?? 0;
      c.volunteers += r.volunteers ?? 0;
      c.denied += r.denied ?? 0;
    }
  }
  return c;
}

export function OverbookingPanel({ game, airline, cls, code }: { game: GameState; airline: Airline; cls: CabinClass; code: (id: string) => string }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const [error, setError] = useState<CommandError | null>(null);
  const n = (v: number, d = 0) => formatNumber(language, v, d);
  const level = overbookLevel(airline, undefined, cls);
  const set = async (routeId: string | undefined, value: OverbookLevel | null) => {
    const r = await sendCommand({ type: 'SetOverbooking', airlineId: airline.id, payload: { ...(routeId ? { routeId } : {}), cls, level: value } });
    setError(r.ok ? null : r.error);
  };
  const levelName = (l: OverbookLevel) => t(`overbook.level.${l}`, { share: Math.round(OVERBOOK_SHARE[l] * 100) });
  const all = lastWeeks(game, airline);
  const routes = Object.values(game.routes).filter((r) => r.airlineId === airline.id && !r.charter && !r.freight);
  const rate = (c: Counts) => (c.pax + c.noShows > 0 ? (100 * c.noShows) / (c.pax + c.noShows) : 0);
  const per10k = (x: number, c: Counts) => (c.pax > 0 ? (1e4 * x) / c.pax : 0);
  const row = (r: Route) => {
    const c = lastWeeks(game, airline, r.id);
    const own = r.overbook?.[cls];
    return (
      <tr key={r.id}>
        <td className="mono">
          {code(r.originId)}–{code(r.destinationId)}
        </td>
        <td>
          <select className="input" value={own ?? ''} onChange={(e) => void set(r.id, (e.target.value || null) as OverbookLevel | null)} aria-label={t('overbook.routeLevel')}>
            <option value="">{t('overbook.airlines', { level: levelName(level) })}</option>
            {OVERBOOK_LEVELS.map((l) => (
              <option key={l} value={l}>
                {levelName(l)}
              </option>
            ))}
          </select>
        </td>
        <td className="num mono">{n(rate(c), 1)} %</td>
        <td className="num mono">{n(c.upgrades / 4)}</td>
        <td className="num mono">{n(c.volunteers / 4)}</td>
        <td className="num mono">{n(per10k(c.denied, c), 1)}</td>
      </tr>
    );
  };
  return (
    <Panel title={t('overbook.title')} code="OB">
      <p className="muted small">
        <RichText text={t('overbook.intro')} />
      </p>
      <Segmented label={t('overbook.airlineLevel')} value={level} options={OVERBOOK_LEVELS.map((l) => ({ value: l, label: t(`overbook.short.${l}`) }))} onChange={(l) => void set(undefined, l)} />
      <p className="small">{t(`overbook.explain.${level}`, { share: Math.round(OVERBOOK_SHARE[level] * 100) })}</p>
      <dl className="facts facts--compact">
        <dt>{t('overbook.lastWeeks')}</dt>
        <dd>
          {t('overbook.summary', {
            noShows: n(rate(all), 1),
            upgrades: n(all.upgrades / 4),
            volunteers: n(all.volunteers / 4),
            denied: n(per10k(all.denied, all), 1),
          })}
        </dd>
      </dl>
      {routes.length > 0 && (
        <div className="table-scroll">
          <table className="table table--compact">
            <thead>
              <tr>
                <th>{t('overbook.route')}</th>
                <th>{t('overbook.setting')}</th>
                <th className="num">{t('overbook.noShows')}</th>
                <th className="num">{t('overbook.upgrades')}</th>
                <th className="num">{t('overbook.volunteers')}</th>
                <th className="num">{t('overbook.denied')}</th>
              </tr>
            </thead>
            <tbody>{routes.map(row)}</tbody>
          </table>
        </div>
      )}
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
    </Panel>
  );
}
