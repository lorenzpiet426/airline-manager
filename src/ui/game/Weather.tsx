// Weather symbols and words (detailed weather, 2026-12-12). Plain text symbols (forced text style, not emoji), coloured
// like the cockpit: amber for weather that slows the operation, red when it is severe.
import { useTranslation } from 'react-i18next';
import type { WxKind } from '../../data/weather';

const GLYPH: Record<WxKind, string> = { fog: '≡', snow: '❄︎', storm: '⚡︎', wind: '≋', rain: '☂︎' };

/** light < 0.4 ≤ moderate < 0.75 ≤ severe */
export const severityOf = (s: number): 'light' | 'moderate' | 'severe' => (s >= 0.75 ? 'severe' : s >= 0.4 ? 'moderate' : 'light');

export function WxSymbol({ kind, severity }: { kind: WxKind; severity: number }) {
  const { t } = useTranslation();
  const level = severityOf(severity);
  const label = t('weather.label', { kind: t(`weather.kind.${kind}`), level: t(`weather.level.${level}`) });
  return (
    <span className={`wx wx--${level === 'severe' ? 'warning' : level === 'moderate' ? 'caution' : 'info'}`} title={label} aria-label={label}>
      {GLYPH[kind]}
    </span>
  );
}

/** "fog (severe)" or "fine". */
export function useWxText() {
  const { t } = useTranslation();
  return (kind: WxKind | null | undefined, severity: number | undefined) =>
    kind && severity ? t('weather.label', { kind: t(`weather.kind.${kind}`), level: t(`weather.level.${severityOf(severity)}`) }) : t('weather.fine');
}
