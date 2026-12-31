import { useTranslation } from 'react-i18next';
import { aircraftMarketValueUsd } from '../../engine/fleet';
import { convert, money } from '../../engine/money';
import type { Airline, GameState } from '../../engine/state';
import { formatMoney } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { familiesOf } from '../../engine/fleetMix';
import { RichText } from '../help/Term';
import { Note } from '../components/Note';

/** One line above the fleet: leased / owned / on order, what the owned aircraft are worth, what is still owed on orders. */
export function FleetSummary({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const fleet = Object.values(game.aircraft).filter((a) => a.airlineId === airline.id);
  const owned = fleet.filter((a) => a.owned);
  const ordered = fleet.filter((a) => a.order);
  const value = owned.reduce((s, a) => s + aircraftMarketValueUsd(a, game.time), 0);
  const owed = ordered.reduce((s, a) => s + a.order!.payments.filter((p) => p.paid === undefined).reduce((x, p) => x + p.usd, 0), 0);
  const local = (usd: number) => formatMoney(language, convert(money(usd, 'USD'), airline.currency, game.fx));
  return (
    <p className="muted small mono">
      {t('fleet.summary', { leased: fleet.filter((a) => a.lease).length, owned: owned.length, ordered: ordered.length })}
      {owned.length > 0 && ` · ${t('fleet.summaryValue', { value: local(value) })}`}
      {ordered.length > 0 && ` · ${t('fleet.summaryOwed', { owed: local(owed) })}`}
    </p>
  );
}

/** The aircraft families and what each extra one costs a year (fleet commonality, 2026-12-13). */
export function FleetFamilies({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const families = familiesOf(game, airline);
  if (families.length < 2) return null;
  const local = (usd: number) => formatMoney(language, convert(money(usd, 'USD'), airline.currency, game.fx));
  const extra = families.reduce((n, f) => n + f.usdYear, 0);
  return (
    <Note>
      <RichText text={t('fleetMix.line', { count: families.length, cost: local(extra) })} />{' '}
      <span className="mono">
        {families.map((f) => `${f.family} ×${f.count}${f.main ? '' : ` (${local(f.usdYear)})`}`).join(' · ')}
      </span>
    </Note>
  );
}
