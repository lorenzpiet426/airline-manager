// Gate contracts and own piers at a station (2026-12-29, engine/gates.ts): what they cost, what they bring, and the
// building sites.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GATE_DEAL, GATE_DEAL_YEARS, PIER, PIER_RULES, PIER_STYLES, type GateDealYears, type PierStyle } from '../../data/gates';
import type { Command, CommandError } from '../../engine/commands';
import { priceLevelAt } from '../../engine/era';
import { dealExitUsd, dealRentUsd, departuresPerDay, mostDealGates, mostPierGates, pierForecast, pierProblem, pierQuote, pierValue, type PierPlan } from '../../engine/gates';
import { CONTACT_GATE_USD_YEAR, gateDealOf, gatesOf, hubGatesCached, isPierOpen } from '../../engine/hub';
import type { PierValue } from '../../engine/hubMgmt';
import { convert, money } from '../../engine/money';
import type { Airline, GameState, Pier } from '../../engine/state';
import { toDate } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { pierEffect, sendCommand } from '../../game/store';
import { Worth } from './Worth';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';

export interface Props {
  game: GameState;
  world: EngineWorld;
  airline: Airline;
  airportId: string;
}

export function useTools(game: GameState, airline: Airline) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const [error, setError] = useState<CommandError | null>(null);
  return {
    t,
    language,
    error,
    book: (usd: number) => formatMoney(language, convert(money(usd, 'USD'), airline.currency, game.fx)),
    date: (at: number) => formatGameDate(language, toDate(at), false),
    run: (c: Command) => void sendCommand(c).then((r) => setError(r.ok ? null : r.error)),
  };
}

export function GateContract({ game, world, airline, airportId }: Props) {
  const { t, language, error, book, date, run } = useTools(game, airline);
  const deal = gateDealOf(airline, airportId);
  const rented = gatesOf(airline, airportId)?.contact ?? 0;
  const most = mostDealGates(game, world, airline, airportId);
  const [years, setYears] = useState<GateDealYears>(5);
  const [wanted, setWanted] = useState<number | null>(null);
  const [leaving, setLeaving] = useState(false);
  const n = Math.min(most, Math.max(deal?.contact ?? 1, wanted ?? Math.floor(most * 0.8)));
  const now = CONTACT_GATE_USD_YEAR * priceLevelAt(game.time);
  const rent = dealRentUsd(years, game.time);
  const turns = departuresPerDay(game, world, airline.id, airportId).contact / Math.max(1, rented);
  return (
    <Panel title={t('gates.dealTitle')} code="GATE">
      {deal && (
        <>
          <p>
            <strong>{t('gates.dealNow', { count: deal.contact, date: date(deal.until) })}</strong>
          </p>
          <p className="small muted">{t('gates.dealRent', { rent: book(deal.rentUsd), now: book(now) })}</p>
          {leaving ? (
            <div className="button-row">
              <button type="button" className="button button--small button--danger" onClick={() => { run({ type: 'EndGateDeal', airlineId: airline.id, payload: { airportId } }); setLeaving(false); }}>
                {t('gates.leaveFor', { fee: book(dealExitUsd(deal, game.time)) })}
              </button>
              <button type="button" className="button button--small" onClick={() => setLeaving(false)}>
                {t('gates.keep')}
              </button>
            </div>
          ) : (
            <button type="button" className="button button--small" onClick={() => setLeaving(true)}>
              {t('gates.leave')}
            </button>
          )}
        </>
      )}
      <p className="small muted">{t('gates.dealIntro', { turns: formatNumber(language, GATE_DEAL.minTurns, 1) })}</p>
      {most < 1 ? (
        <p className="small">{t('gates.dealTooFew', { turns: formatNumber(language, turns, 1) })}</p>
      ) : (
        <>
          <Segmented label={t('gates.years')} value={String(years)} options={GATE_DEAL_YEARS.map((y) => ({ value: String(y), label: t('gates.yearsValue', { count: y }) }))} onChange={(y) => setYears(Number(y) as GateDealYears)} />
          <label className="field">
            <span className="field__label">{t('gates.howMany', { most })}</span>
            <input type="range" min={Math.max(1, Math.min(most, deal?.contact ?? 1))} max={most} value={n} onChange={(e) => setWanted(Number(e.target.value))} />
          </label>
          <p>
            {t('gates.dealOffer', { count: n, rent: book(rent), saved: book((now - rent) * n) })} <span className="small muted">{t('gates.dealUse', { turns: formatNumber(language, turns, 1) })}</span>
          </p>
          <button type="button" className="button button--primary" onClick={() => run({ type: 'SignGateDeal', airlineId: airline.id, payload: { airportId, contact: n, years } })}>
            {t(deal ? 'gates.renew' : 'gates.sign')}
          </button>
        </>
      )}
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
    </Panel>
  );
}

function PierCard({ game, airline, pier, tools }: { game: GameState; airline: Airline; pier: Pier; tools: ReturnType<typeof useTools> }) {
  const { t, language, book, date, run } = tools;
  const [sure, setSure] = useState(false);
  const f = pierForecast(pier);
  const open = isPierOpen(pier);
  const share = Math.min(1, (game.time - pier.startedAt) / Math.max(1, f.opensAt - pier.startedAt));
  const own = (amount: number) => formatMoney(language, { amount: Math.round(amount), currency: airline.currency });
  return (
    <div className="pier">
      <strong>
        {t('gates.pierName', { style: t(`gates.style.${pier.style}`), count: pier.gates })}
        {pier.share < 1 ? ` · ${t('gates.with', { share: Math.round(pier.share * 100) })}` : ''}
      </strong>
      {open ? (
        <>
          <p className="small muted">{t('gates.pierOpen', { date: date(pier.opensAt), value: own(pierValue(pier, game.time)) })}</p>
          <Worth airlineId={airline.id} id={pier.id} week={game.finance[airline.id]?.history.length ?? 0} book={book} />
        </>
      ) : (
        <>
          <div className="pier__bar" role="img" aria-label={t('gates.progress', { percent: Math.round(share * 100) })}>
            <span style={{ width: `${share * 100}%` }} />
          </div>
          <p className="small muted">
            {t(game.time < pier.startedAt + (f.opensAt - pier.startedAt) * 0.45 ? 'gates.planning' : 'gates.building', { date: date(f.opensAt), paid: book(pier.paidUsd), total: book(f.usd) })}
            {pier.known && pier.opensAt > pier.plannedAt ? ` ${t('gates.late', { date: date(pier.plannedAt) })}` : ''}
          </p>
        </>
      )}
      {sure ? (
        <div className="button-row">
          <button type="button" className="button button--small button--danger" onClick={() => run({ type: 'GivePierUp', airlineId: airline.id, payload: { pierId: pier.id } })}>
            {open ? t('gates.sellFor', { price: own(pierValue(pier, game.time) * PIER_RULES.resale) }) : t('gates.stopLose', { paid: own(pier.price) })}
          </button>
          <button type="button" className="button button--small" onClick={() => setSure(false)}>
            {t('gates.keepPier')}
          </button>
        </div>
      ) : (
        <button type="button" className="button button--small" onClick={() => setSure(true)}>
          {t(open ? 'gates.sell' : 'gates.stopIt')}
        </button>
      )}
    </div>
  );
}

export function OwnPier({ game, world, airline, airportId }: Props) {
  const tools = useTools(game, airline);
  const { t, language, error, book, date, run } = tools;
  const mine = (airline.piers ?? []).filter((p) => p.airportId === airportId);
  const most = mostPierGates(airline, world, airportId, game);
  const peak = hubGatesCached(game, world, airline.id, airportId).peak;
  const [style, setStyle] = useState<PierStyle>('modern');
  const [joint, setJoint] = useState(false);
  const [wanted, setWanted] = useState<number | null>(null);
  const min = joint ? PIER_RULES.jointMinGates : PIER_RULES.minGates;
  const gates = Math.min(Math.max(min, most), Math.max(min, wanted ?? Math.round(peak * 0.5)));
  const plan: PierPlan = { gates, style, joint };
  const problem = pierProblem(game, world, airline.id, airportId, plan);
  const q = pierQuote(plan, game.time);
  const [effect, setEffect] = useState<PierValue | null>(null);
  const weeks = game.finance[airline.id]?.history.length ?? 0;
  useEffect(() => {
    let live = true;
    setEffect(null);
    if (problem) return;
    // (A moment after the last change: the forecast tries the whole station.)
    const timer = setTimeout(() => void pierEffect(airline.id, airportId, { gates, style, joint }).then((e) => live && setEffect(e)), 400);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [airline.id, airportId, gates, style, joint, problem, weeks]);
  const building = mine.some((p) => !isPierOpen(p));
  const lines: [string, number][] = effect
    ? [
        [t('gates.gain'), effect.gain],
        [t('gates.rentSaved'), effect.rentSaved],
        [t('gates.run'), -effect.run],
        [t('gates.writeOff'), -effect.writeOff],
        [t('gates.interest'), -effect.interest],
      ]
    : [];
  return (
    <Panel title={t('gates.pierTitle')} code="PIER">
      {mine.map((p) => (
        <PierCard key={p.id} game={game} airline={airline} pier={p} tools={tools} />
      ))}
      <p className="small muted">{t('gates.pierIntro')}</p>
      {!building && (problem === 'pierTraffic' || problem === 'pierTooBig') && <p className="small">{t(`errors.${problem}`)}</p>}
      {!building && most >= PIER_RULES.minGates && (
        <>
          <Segmented label={t('gates.styleLabel')} value={style} options={PIER_STYLES.map((s) => ({ value: s, label: t(`gates.style.${s}`) }))} onChange={setStyle} />
          <p className="small muted">{t(`gates.styleHint.${style}`)}</p>
          <Segmented label={t('gates.who')} value={joint ? 'joint' : 'alone'} options={(['alone', 'joint'] as const).map((s) => ({ value: s, label: t(`gates.${s}`) }))} onChange={(s) => setJoint(s === 'joint')} />
          <p className="small muted">{t(joint ? 'gates.jointHint' : 'gates.aloneHint', { share: Math.round(PIER_RULES.jointShare * 100) })}</p>
          <label className="field">
            <span className="field__label">{t('gates.pierGates', { count: gates })}</span>
            <input type="range" min={min} max={Math.max(min, most)} value={gates} onChange={(e) => setWanted(Number(e.target.value))} />
          </label>
          <dl className="facts facts--compact">
            <dt>{t('gates.cost')}</dt>
            <dd className="mono">{book(q.usd)}</dd>
            <dt>{t('gates.payNow')}</dt>
            <dd className="mono">{book(q.usd * PIER_RULES.firstPayment)}</dd>
            <dt>{t('gates.opens')}</dt>
            <dd className="mono">{date(q.opensAt)}</dd>
          </dl>
          {!problem && (
            <>
              <h3 className="choice__title">{t('gates.weekTitle')}</h3>
              {effect ? (
                <dl className="facts facts--compact">
                  {lines.map(([label, usd]) => (
                    <div key={label} className="facts__pair">
                      <dt>{label}</dt>
                      <dd className="mono">{book(usd)}</dd>
                    </div>
                  ))}
                  <dt>
                    <strong>{t('gates.net')}</strong>
                  </dt>
                  <dd className={`mono ${effect.net >= 0 ? 'text--normal' : 'text--warning'}`}>
                    <strong>{book(effect.net)}</strong>
                  </dd>
                </dl>
              ) : (
                <p className="small muted">…</p>
              )}
              <p className="small muted">{t('gates.weekNote', { points: formatNumber(language, PIER[style].points, 1) })}</p>
            </>
          )}
          <button type="button" className="button button--primary" disabled={!!problem} onClick={() => run({ type: 'BuildPier', airlineId: airline.id, payload: { airportId, ...plan } })}>
            {t('gates.build')}
          </button>
        </>
      )}
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
    </Panel>
  );
}
