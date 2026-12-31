// "Destinations worth a look" in the route planner (2026-12-25): shown until the player has picked a destination.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { convert, money } from '../../engine/money';
import { routeIdeas, type RouteIdea } from '../../engine/routeIdeas';
import type { Aircraft, Airline, GameState } from '../../engine/state';
import type { EngineWorld } from '../../engine/world';
import { formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Note } from '../components/Note';

export function RouteIdeas({ game, world, airline, aircraft, originId, onPick }: { game: GameState; world: EngineWorld; airline: Airline; aircraft: Aircraft; originId: string; onPick: (idea: RouteIdea) => void }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const [ideas, setIdeas] = useState<RouteIdea[] | null>(null);
  // Worked out after the planner is on the screen (a fraction of a second).
  useEffect(() => {
    setIdeas(null);
    const timer = setTimeout(() => setIdeas(routeIdeas(game, world, airline, aircraft, originId)), 30);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, world, airline.id, aircraft.id, originId]);
  if (ideas && !ideas.length) return null;
  return (
    <div className="ideas">
      <span className="field__label">{t('ideas.title', { registration: aircraft.registration })}</span>
      {!ideas ? (
        <Note>{t('ideas.working')}</Note>
      ) : (
        <div className="choices choices--list">
          {ideas.map((x) => (
            <button key={x.airport.id} type="button" className="choice" onClick={() => onPick(x)}>
              <span className="choice__title">
                <span className="mono">{x.airport.iata ?? x.airport.id}</span> {x.airport.city}
                {x.plan && (
                  <span className={`ideas__value mono ${x.plan.resultUsd >= 0 ? 'text--normal' : 'text--warning'}`}>
                    {x.plan.resultUsd >= 0 ? '+' : ''}
                    {formatMoney(language, convert(money(x.plan.resultUsd, 'USD'), airline.currency, game.fx), false)}
                  </span>
                )}
              </span>
              <span className="muted small">
                {formatNumber(language, x.km)} km{x.travellers ? ` · ${t('ideas.travellers', { value: formatNumber(language, Math.round(x.travellers / 50) * 50) })}` : ''} ·{' '}
                {x.rivals ? t('ideas.rivals', { count: x.rivals }) : t('ideas.noRivals')}
                {x.plan ? ` · ${t(`ideas.plan${x.plan.season ? `.${x.plan.season}` : '.all'}`, { frequency: x.plan.frequency, fare: Math.round(x.plan.fare * 100) })}` : ''}
              </span>
            </button>
          ))}
        </div>
      )}
      {ideas && <Note>{t(ideas.some((x) => x.plan) ? 'ideas.note' : 'ideas.noHours')}</Note>}
    </div>
  );
}
