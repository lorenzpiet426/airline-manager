// Putting an offer to a union together (2026-12-27): the raise and what comes with it, what it costs a year and how the
// head of HR thinks the union will take it.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PAY_TALKS } from '../../data/unions';
import { noiseOf } from '../../engine/managers';
import { convert, money } from '../../engine/money';
import { aircraftIn, bonusShare, guaranteedFleet, lastYearMargin, offerCost, partValue, readOffer, termsInvalid, wantsOf, type WagePart } from '../../engine/payTalks';
import { headAt } from '../../engine/posts';
import type { Agreement, Airline, GameState, WageTalks as Talks, WageTerms } from '../../engine/state';
import type { EngineWorld } from '../../engine/world';
import { formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { hrefFor } from '../navigation';
import { Note } from '../components/Note';

/** What an offer or agreement holds besides the raise, in words ("…, plus a one-off payment of 3 % and …"). */
export function useTermsText() {
  const { t } = useTranslation();
  const { language } = useSettings();
  return (p: Record<string, unknown>) => {
    const parts = [
      p.years ? t('pay.with.years', { count: Number(p.years) }) : '',
      p.oneOff ? t('pay.with.oneOff', { pct: formatNumber(language, Number(p.oneOff)) }) : '',
      Number(p.roster) > 0 ? t('pay.with.rosterBetter') : Number(p.roster) < 0 ? t('pay.with.rosterFlexible') : '',
      p.guarantee ? (Number(p.guarantee) > 1 ? t('pay.with.guaranteeCount', { count: Number(p.guarantee) }) : t('pay.with.guarantee')) : '',
      p.bonus ? t('pay.with.bonus') : '',
    ].filter(Boolean);
    return parts.length ? ` ${t('pay.with.start', { list: new Intl.ListFormat(language, { type: 'conjunction' }).format(parts) })}` : '';
  };
}

export function OfferBuilder({ game, world, airline, agreement: a, talks, onSend }: { game: GameState; world: EngineWorld; airline: Airline; agreement: Agreement; talks: Talks; onSend: (o: WageTerms) => void }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const last = talks.terms;
  const [raise, setRaise] = useState(String(Math.round((last?.raise ?? talks.inflation) * 1000) / 10));
  const [years, setYears] = useState(last?.years ?? PAY_TALKS.usualYears);
  const [oneOff, setOneOff] = useState(last?.oneOff ?? 0);
  const [roster, setRoster] = useState(last?.roster ?? 0);
  const [guarantee, setGuarantee] = useState(last ? !!last.guarantee : a.guarantee !== undefined);
  const [bonus, setBonus] = useState(last ? !!last.bonus : !!a.bonus);
  const head = headAt(airline, 'hr');
  const o: WageTerms = { raise: Math.round(Number(raise) * 10) / 1000, years, oneOff, roster, guarantee, bonus };
  const valid = raise !== '' && !termsInvalid(a, o);
  const cost = offerCost(game, world, airline, a, valid ? o : { ...o, raise: 0 });
  const pct = (x: number) => `${formatNumber(language, x * 100, 1)} %`;
  const usd = (v: number) => formatMoney(language, convert(money(Math.round(v), 'USD'), airline.currency, game.fx));
  const wants = wantsOf(game, airline, a);
  const read = head && valid ? readOffer(game, airline, a, talks, o, noiseOf(head, head.specialty === 'negotiation'), airline.id) : null;
  // A good head of HR knows what each part is worth to the members.
  const worth = (part: WagePart, full: Partial<WageTerms>) => (head ? <span className="muted"> {t('pay.worth', { value: pct(partValue(game, airline, a, { raise: 0, years, ...full }, part, wants)) })}</span> : null);
  const here = aircraftIn(game, world, airline, a.country);
  const rosterNow = a.roster ?? 0;
  const top = (Object.entries(wants) as [keyof typeof wants, number][]).sort((x, y) => y[1] - x[1])[0]![0];
  return (
    <fieldset className="deal__ask">
      <legend className="small">{t('pay.title', { round: talks.round + 1 })}</legend>
      {head && <p className="small">{t(`pay.wants.${top}`, { name: head.name })}</p>}
      <div className="field-row">
        <label className="field">
          <span className="field__label">{t('unions.offerLabel')}</span>
          <input className="input mono" type="number" min={0} max={25} step={0.1} value={raise} onChange={(e) => setRaise(e.target.value)} />
        </label>
        <label className="field">
          <span className="field__label">{t('pay.years')}</span>
          <select className="input" value={years} onChange={(e) => setYears(Number(e.target.value))}>
            {PAY_TALKS.years.map((y) => (
              <option key={y} value={y}>
                {t('pay.yearsValue', { count: y })}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field__label">{t('pay.oneOff')}</span>
          <select className="input" value={oneOff} onChange={(e) => setOneOff(Number(e.target.value))}>
            <option value={0}>{t('pay.none')}</option>
            {PAY_TALKS.oneOffs.map((x) => (
              <option key={x} value={x}>
                {t('pay.oneOffValue', { pct: Math.round(x * 100), amount: usd(cost.payUsd * x) })}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field__label">{t('pay.roster')}</span>
          <select className="input" value={roster} onChange={(e) => setRoster(Number(e.target.value))}>
            <option value={0}>{t('pay.rosterSame')}</option>
            {rosterNow < PAY_TALKS.rosterMax && <option value={1}>{t('pay.rosterBetter')}</option>}
            {rosterNow > -PAY_TALKS.rosterMax && <option value={-1}>{t('pay.rosterFlexible')}</option>}
          </select>
        </label>
      </div>
      {here > 0 && (
        <label className="small">
          <input type="checkbox" checked={guarantee} onChange={(e) => setGuarantee(e.target.checked)} /> {t('pay.guarantee', { count: guaranteedFleet(game, world, airline, a.country), now: here })}
          {worth('guarantee', { guarantee: true })}
        </label>
      )}
      <label className="small">
        <input type="checkbox" checked={bonus} onChange={(e) => setBonus(e.target.checked)} /> {t('pay.bonus', { pct: pct(bonusShare(lastYearMargin(game, airline.id))) })}
        {worth('bonus', { bonus: true })}
      </label>
      {head && (
        <Note>
          {t('pay.worthOthers', { oneOff: pct(partValue(game, airline, a, { raise: 0, years, oneOff: oneOff || PAY_TALKS.oneOffs[0] }, 'oneOff', wants)), pct: Math.round((oneOff || PAY_TALKS.oneOffs[0]) * 100), roster: pct(partValue(game, airline, a, { raise: 0, years, roster: 1 }, 'roster', wants)) })}
        </Note>
      )}
      <p className="small">
        {t('pay.cost', { total: usd(cost.total), inflation: usd(offerCost(game, world, airline, a, { raise: talks.inflation, years }).total), pct: pct(talks.inflation) })}
        {cost.roster !== 0 && <span className="muted"> {t(cost.roster > 0 ? 'pay.costRoster' : 'pay.saveRoster', { amount: usd(Math.abs(cost.roster)) })}</span>}
      </p>
      {read && head ? (
        <p className={`small ${read.verdict === 'sign' ? 'text--normal' : read.verdict === 'close' ? 'text--caution' : 'text--warning'}`}>{t(`pay.read.${read.verdict}`, { name: head.name, value: pct(read.value) })}</p>
      ) : (
        !head && (
          <Note>
            {t('pay.noHead')} <a href={hrefFor('management', { dept: 'hr' })}>{t('deals.hire')}</a>
          </Note>
        )
      )}
      <button type="button" className="button button--primary" disabled={!valid} onClick={() => onSend(o)}>
        {t('unions.makeOffer')}
      </button>
    </fieldset>
  );
}
