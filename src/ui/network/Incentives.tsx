// Airport incentives (2026-12-13): the route planner's box (what each end gives, ask for a deal) and the list of offers
// and contracts (Network → Slots & rights → Incentives).
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Airport } from '../../data/types';
import { isBig, paybackUsd, pending, type IncentiveTerms } from '../../engine/incentives';
import { convert, money } from '../../engine/money';
import type { Airline, GameState } from '../../engine/state';
import { toDate } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { sendCommand } from '../../game/store';
import { formatGameDate, formatMoney } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { hrefFor } from '../navigation';
import { GrowthPanel, TalkBox, useSend } from './AirportTalks';

const pct = (x: number) => `${Math.round(x * 100)} %`;

function useFmt(game: GameState, airline: Airline) {
  const { language } = useSettings();
  return {
    money: (usd: number) => formatMoney(language, convert(money(usd, 'USD'), airline.currency, game.fx), false),
    date: (t: number) => formatGameDate(language, toDate(t), false),
  };
}

/** The terms in one line: "50 % → 30 % → 15 % off charges · $6.00 a departing passenger · at least 3 a week". */
function useTerms() {
  const { t } = useTranslation();
  const { language } = useSettings();
  return (x: IncentiveTerms) =>
    [
      t('incentives.off', { steps: x.off.map(pct).join(' → ') }),
      x.marketingUsd[0] ? t('incentives.marketing', { amount: formatMoney(language, money(x.marketingUsd[0], 'USD')), years: x.marketingUsd.filter((v) => v > 0).length }) : null,
      t('incentives.min', { count: x.minWeekly }),
      x.payback ? t('incentives.payback') : null,
    ]
      .filter(Boolean)
      .join(' · ');
}

/** Route planner: each end's incentive, or a button to ask a smaller airport for a deal. */
export function IncentivesNote({ game, world, airline, from, to }: { game: GameState; world: EngineWorld; airline: Airline; from: Airport; to: Airport }) {
  const { t } = useTranslation();
  const terms = useTerms();
  const f = useFmt(game, airline);
  const [error, setError] = useState<string | null>(null);
  const ends = [
    [from, to],
    [to, from],
  ] as const;
  const ask = async (a: Airport, b: Airport) => {
    const r = await sendCommand({ type: 'AskIncentive', airlineId: airline.id, payload: { airportId: a.id, otherId: b.id } });
    setError(r.ok ? null : t(`errors.${r.error}`));
  };
  return (
    <div className="small">
      <span className="field__label">{t('incentives.title')}</span>
      <ul className="plain-list">
        {ends.map(([a, b]) => {
          const code = a.iata ?? a.id;
          const p = pending(game, world, airline, a.id, b.id);
          const asked = airline.incentives?.offers.find((o) => o.airportId === a.id && o.otherId === b.id);
          let text: string;
          if (p) text = t(p.kind === 'scheme' ? 'incentives.scheme' : 'incentives.offer', { airport: code, terms: terms(p) });
          else if (asked?.status === 'asked') text = t('incentives.waiting', { airport: code, date: f.date(asked.answerAt) });
          else if (asked?.status === 'refused') text = t(`incentives.refused.${asked.reason ?? 'notInterested'}`, { airport: code });
          else if (isBig(world, a)) text = t('incentives.none', { airport: code });
          else text = t('incentives.canAsk', { airport: code });
          const canAsk = !p && !asked && !isBig(world, a);
          return (
            <li key={a.id}>
              {text}{' '}
              {p?.kind === 'deal' && <a href={hrefFor('rules', { tab: 'incentives' })}>{t('talks.negotiate')}</a>}
              {canAsk && (
                <button type="button" className="button button--small" onClick={() => void ask(a, b)}>
                  {t('incentives.ask', { airport: code })}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {error && <p className="notice notice--error">{error}</p>}
    </div>
  );
}

/** Network → Slots & rights → Incentives: contracts in force, open offers, answers waiting. */
export function IncentivesView({ game, world, airline }: { game: GameState; world: EngineWorld; airline: Airline }) {
  const { t } = useTranslation();
  const terms = useTerms();
  const f = useFmt(game, airline);
  const [send, error] = useSend();
  const code = (id: string) => world.airportById.get(id)?.iata ?? id;
  const inc = airline.incentives;
  const active = (inc?.contracts ?? []).filter((c) => c.status === 'active');
  const past = (inc?.contracts ?? []).filter((c) => c.status !== 'active').slice(-10);
  const offers = (inc?.offers ?? []).filter((o) => o.status === 'asked' || (o.status === 'offered' && (o.validUntil ?? 0) > game.time));
  return (
    <>
      <GrowthPanel game={game} world={world} airline={airline} />
      <p className="muted small">{t('incentives.intro')}</p>
      <Panel title={t('incentives.contracts')} code="INC">
        {active.length ? (
          <ul className="plain-list">
            {active.map((c) => {
              const yearNo = Math.floor((game.time - c.start) / (365 * 1440)) + 1;
              return (
                <li key={c.id} className="small">
                  <strong className="mono">
                    {code(c.airportId)} ({code(c.otherId)}–{code(c.airportId)})
                  </strong>{' '}
                  {t(c.kind === 'scheme' ? 'incentives.kind.scheme' : 'incentives.kind.deal')} · {t('incentives.year', { year: yearNo, years: c.years, until: f.date(c.until) })}
                  <br />
                  <span className="muted">{terms(c)}</span>
                  <br />
                  {t('incentives.received', { amount: f.money(c.receivedUsd) })}
                  {c.payback && <> · {t('incentives.leaveCost', { amount: f.money(paybackUsd(c, game.time)) })}</>}
                  {c.strikes > 0 && <span className="text--caution"> · {t('incentives.strikes', { count: c.strikes, min: c.minWeekly })}</span>}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="muted small">{t('incentives.noContracts')}</p>
        )}
      </Panel>
      <Panel title={t('incentives.offers')} code="OFR">
        {offers.length ? (
          <ul className="plain-list">
            {offers.map((o) => (
              <li key={o.id} className="small">
                <strong className="mono">
                  {code(o.airportId)} ({code(o.otherId)}–{code(o.airportId)})
                </strong>{' '}
                {o.status === 'asked' ? t('incentives.answerBy', { date: f.date(o.answerAt) }) : <>{t('incentives.openUntil', { date: f.date(o.validUntil!) })} · <span className="muted">{terms(o)}</span></>}
                {o.status === 'offered' && <TalkBox key={o.talk?.round} game={game} world={world} airline={airline} offer={o} send={send} />}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted small">{t('incentives.noOffers')}</p>
        )}
        {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
      </Panel>
      {past.length > 0 && (
        <Panel title={t('incentives.past')} code="END">
          <ul className="plain-list">
            {past.map((c) => (
              <li key={c.id} className="small">
                <span className="mono">{code(c.airportId)} ({code(c.otherId)}–{code(c.airportId)})</span> · {t(`incentives.status.${c.status}`)} · {t('incentives.received', { amount: f.money(c.receivedUsd) })}
                {c.paidBackUsd ? <> · {t('incentives.paidBack', { amount: f.money(c.paidBackUsd) })}</> : null}
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}
