// Who flies (2026-12-22): one bar split into business travellers, holidaymakers and connecting passengers, each with
// its count, share and average fare, plus a one-line hint about what matters on a route like this.
import { useTranslation } from 'react-i18next';
import type { TravellerMix } from '../../engine/state';
import { TRAVELLER_KINDS, mixFares, mixShares, routeCharacter } from '../../engine/travellerMix';
import { formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { RichText } from '../help/Term';

export function TravellerMixBar({
  mix,
  money,
  hint = true,
  perFlight,
}: {
  mix: TravellerMix | undefined;
  /** Formats a revenue figure of the mix (the caller knows its currency). */
  money: (amount: number) => string;
  hint?: boolean;
  /** Divide the passenger counts by this many flights (for averages); shares and fares stay. */
  perFlight?: number;
}) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const shares = mixShares(mix);
  if (!mix || !shares) return null;
  const fares = mixFares(mix);
  const kinds = TRAVELLER_KINDS.filter((k) => mix.pax[k] > 0.5);
  const character = hint ? routeCharacter(mix) : null;
  const n = (v: number) => formatNumber(language, Math.round(perFlight ? v / perFlight : v));
  return (
    <div className="tmix">
      <div className="tmix__bar" role="img" aria-label={kinds.map((k) => `${t(`mix.kind.${k}`)} ${Math.round(shares[k] * 100)} %`).join(', ')}>
        {kinds.map((k) => (
          <span key={k} className={`tmix__seg tmix__seg--${k}`} style={{ flexGrow: shares[k] }} title={`${t(`mix.kind.${k}`)} ${Math.round(shares[k] * 100)} %`} />
        ))}
      </div>
      <ul className="tmix__legend">
        {kinds.map((k) => (
          <li key={k}>
            <span className={`tmix__dot tmix__seg--${k}`} aria-hidden />
            <span>{t(`mix.kind.${k}`)}</span>{' '}
            <span className="mono">
              {n(mix.pax[k])} · {formatNumber(language, Math.round(shares[k] * 100))} %
              {fares[k] !== null && <span className="muted"> · {t('mix.avgFare', { fare: money(fares[k]!) })}</span>}
            </span>
          </li>
        ))}
      </ul>
      {character && (
        <p className="tmix__hint small muted">
          <RichText text={t(`mix.hint.${character}`)} />
        </p>
      )}
    </div>
  );
}
