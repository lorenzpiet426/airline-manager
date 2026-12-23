import { useTranslation } from 'react-i18next';
import { formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';

/** Who flies how often on a route (2026-12-22): one bar split by flights a week each way, yours first in cyan. */
export function FlightShare({ mine, mineLabel, others }: { mine: number; mineLabel: string; others: { id: string; label: string; weekly: number; color?: string }[] }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const all = [{ id: '_me', label: mineLabel, weekly: mine, color: 'var(--cyan)' }, ...[...others].sort((a, b) => b.weekly - a.weekly)];
  const total = all.reduce((n, x) => n + x.weekly, 0);
  if (total <= 0) return null;
  const pct = (n: number) => `${formatNumber(language, (n / total) * 100)} %`;
  return (
    <div className="flightshare">
      <span className="field__label">{t('charts.flightShare')}</span>
      <span className="flightshare__bar" role="img" aria-label={all.map((x) => `${x.label} ${pct(x.weekly)}`).join(', ')}>
        {all.map((x) => (
          <span key={x.id} style={{ width: `${(x.weekly / total) * 100}%`, background: x.color ?? 'var(--text-faint)' }} title={`${x.label}: ${t('network.perWeek', { count: Math.round(x.weekly) })} (${pct(x.weekly)})`} />
        ))}
      </span>
      <span className="small muted">
        {all.slice(0, 5).map((x, i) => (
          <span key={x.id}>
            {i > 0 && ' · '}
            <span className={x.id === '_me' ? 'text--selected' : undefined}>{x.label}</span> {pct(x.weekly)}
          </span>
        ))}
      </span>
    </div>
  );
}
