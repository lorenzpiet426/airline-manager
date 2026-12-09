// How full the aircraft market is this month (2026-12-09): tight in shortages, plenty in downturns.
import { useTranslation } from 'react-i18next';
import { rentFactor } from '../../engine/marketCycle';
import type { GameState } from '../../engine/state';

export function MarketCycleNote({ game }: { game: GameState }) {
  const { t } = useTranslation();
  const avail = game.market.availability ?? 1;
  const pct = Math.round(Math.abs(rentFactor(avail) - 1) * 100);
  const level = avail < 0.8 ? 'tight' : avail > 1.25 ? 'plenty' : 'normal';
  return <p className={`small${level === 'tight' ? ' text--caution' : ''}`}>{t(`fleet.cycle.${level}`, { pct })}</p>;
}
