import { useMemo, useState } from 'react';
import { priceLevelAt } from '../../engine/era';
import { useTranslation } from 'react-i18next';
import { getAircraftType } from '../../data/aircraft';
import { refitQuote, validateCabin } from '../../engine/cabins';
import { convert, money } from '../../engine/money';
import type { Aircraft, Airline, CabinLayout, GameState } from '../../engine/state';
import { sendCommand } from '../../game/store';
import { formatMoney } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { unapprovedSeats } from '../../engine/cabinProgramme';
import { programmeHref } from '../product/Programmes';
import { CabinDesigner } from './CabinDesigner';

/**
 * Cabin editor for one aircraft: the seat-map designer (presets, classes, seat, legroom, rows); what the change costs (free before delivery, else a refit with days in the hangar).
 */
export function CabinEditor({ game, airline, aircraft, onDone }: { game: GameState; airline: Airline; aircraft: Aircraft; onDone: () => void }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const type = getAircraftType(aircraft.typeId);
  const [cabin, setCabin] = useState<CabinLayout>(aircraft.cabin);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const error = validateCabin(type, cabin);
  const level = priceLevelAt(game.time);
  const quote = useMemo(() => refitQuote(type, aircraft.cabin, cabin, level), [type, aircraft.cabin, cabin, level]);
  const unchanged = quote.costUsd === 0 && quote.days === 0;
  const delivering = aircraft.status === 'delivering';
  const cost = convert(money(quote.costUsd, 'USD'), airline.currency, game.fx);
  const needsProgramme = !delivering && !error && unapprovedSeats(game, airline, aircraft.typeId, cabin).length > 0;
  const tooExpensive = !delivering && cost.amount > airline.cash.amount;

  const apply = async () => {
    setBusy(true);
    const r = await sendCommand({ type: 'RefitCabin', airlineId: airline.id, payload: { aircraftId: aircraft.id, cabin } });
    setBusy(false);
    if (r.ok) onDone();
    else setResult(r.error);
  };

  return (
    <div className="cabin-editor">
      <CabinDesigner type={type} cabin={cabin} onChange={(c) => (setCabin(c), setResult(null))} />

      {error ? (
        <p className="notice notice--error">{t(`errors.${error}`)}</p>
      ) : unchanged ? null : delivering ? (
        <p className="notice notice--ok">{t('cabin.freeBeforeDelivery')}</p>
      ) : needsProgramme ? (
        <p className="notice notice--planned">
          {t('cabinProg.needs')} <a href={programmeHref('seats', aircraft.typeId)}>{t('cabinProg.plan')}</a>
        </p>
      ) : (
        <p className={`notice ${tooExpensive ? 'notice--error' : 'notice--planned'}`}>
          {t('cabin.quote', { cost: formatMoney(language, cost), days: quote.days, seats: quote.newSeats })}
        </p>
      )}
      {result && <p className="notice notice--error">{t(`errors.${result}`)}</p>}
      <div className="button-row">
        <button type="button" className="button button--primary" disabled={!!error || unchanged || needsProgramme || tooExpensive || busy} onClick={apply}>
          {delivering ? t('cabin.applyFree') : t('cabin.applyRefit')}
        </button>
        <button type="button" className="button" onClick={onDone}>
          {t('cabin.cancel')}
        </button>
      </div>
    </div>
  );
}
