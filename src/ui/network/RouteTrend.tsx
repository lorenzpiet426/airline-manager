// A route's last 13 weeks (2026-12-22), shared by the route cards and the map's route panel.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PnlWeek } from '../../engine/state';
import { toDate } from '../../engine/time';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Sparkline } from '../game/Dashboard';
import { lfClass } from './lfClass';

/** A route's last 13 weeks (2026-12-22): its result and load factor as two small trend lines. */
export function RouteTrend({ history, routeId, currency }: { history: PnlWeek[]; routeId: string; currency: string }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const [hover, setHover] = useState<number | null>(null);
  const weeks = history.slice(-13);
  const results = weeks.map((w) => (w.routes[routeId] ? w.routes[routeId]!.revenue - w.routes[routeId]!.directCosts : null));
  const lfs = weeks.map((w) => (w.routes[routeId] && w.routes[routeId]!.seats > 0 ? w.routes[routeId]!.pax / w.routes[routeId]!.seats : null));
  if (results.filter((v) => v !== null).length < 3) return null;
  const i = hover ?? weeks.length - 1;
  const week = weeks[i]!;
  return (
    <div className="route-trend">
      <div className="dept-figure">
        <span className="field__label">{t('charts.trendResult')}</span>
        <span className={`dept-figure__value mono ${(results[i] ?? 0) >= 0 ? 'text--normal' : 'text--warning'}`}>
          {results[i] === null ? '—' : formatMoney(language, { amount: Math.round(results[i]!), currency })}
        </span>
        <Sparkline values={results} hover={hover} onHover={setHover} />
      </div>
      <div className="dept-figure">
        <span className="field__label">{t('network.lfShort')}</span>
        <span className={`dept-figure__value mono ${lfs[i] === null ? '' : lfClass(lfs[i]!)}`}>{lfs[i] === null ? '—' : `${formatNumber(language, lfs[i]! * 100)} %`}</span>
        <Sparkline values={lfs} hover={hover} onHover={setHover} />
      </div>
      <span className="small muted route-trend__week">{t('charts.trendWeek', { date: formatGameDate(language, toDate(week.start), false) })}</span>
    </div>
  );
}
