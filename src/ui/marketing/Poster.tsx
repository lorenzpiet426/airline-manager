// The campaign as people see it (2026-12-30): a poster with your own aircraft in your livery and your words on it.
import { useTranslation } from 'react-i18next';
import type { CampaignSpec } from '../../data/marketing';
import { bucketsOf } from '../../engine/bookings';
import { marketFareUsd } from '../../engine/economics';
import { currentLivery } from '../../engine/livery';
import type { Airline, GameState } from '../../engine/state';
import { toDate } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { conditionsOf } from '../../engine/worldEvents';
import { AircraftSide } from '../livery/AircraftSide';
import { useMoney } from '../management/ProposalCard';

/** The words on the poster: the player's own, else the game's. */
export function useSlogan(world: EngineWorld) {
  const { t } = useTranslation();
  return (c: CampaignSpec, game: GameState, airline: Airline) => {
    const id = c.routeIds?.[0];
    const city = id && game.routes[id] ? (world.airportById.get(game.routes[id]!.destinationId)?.city ?? '') : (world.airportById.get(c.stationId)?.city ?? '');
    return c.slogan?.trim() || t(`marketing.slogan.${c.kind === 'sponsor' ? `sponsor_${c.theme ?? 'football'}` : c.kind}`, { city, airline: airline.name });
  };
}

/** The cheapest ticket on a route now (US$, one way), with a sale's reduction. */
function fromFareUsd(game: GameState, world: EngineWorld, airline: Airline, c: CampaignSpec): number | null {
  const fares = (c.routeIds ?? []).flatMap((id) => {
    const r = game.routes[id];
    const a = r && world.airportById.get(r.originId);
    const b = r && world.airportById.get(r.destinationId);
    if (!r || !a || !b) return [];
    const cond = conditionsOf(game, world);
    const lowest = Math.min(...bucketsOf(airline, 'Y').map((x) => x.factor));
    return [marketFareUsd(world, a, b, toDate(game.time), cond.fuelSpot / (cond.levels?.prices ?? 1)) * (cond.levels?.fares ?? 1) * r.fareFactor * lowest * (1 - (c.kind === 'sale' ? (c.off ?? 0) : 0))];
  });
  return fares.length ? Math.min(...fares) : null;
}

export function Poster({ game, world, airline, campaign: c, small = false }: { game: GameState; world: EngineWorld; airline: Airline; campaign: CampaignSpec; small?: boolean }) {
  const { t } = useTranslation();
  const { fmt } = useMoney(game, airline);
  const slogan = useSlogan(world);
  const livery = currentLivery(airline);
  const code = (id: string) => world.airportById.get(id)?.city ?? id;
  const types = new Map<string, number>();
  for (const a of Object.values(game.aircraft)) if (a.airlineId === airline.id && a.status === 'active') types.set(a.typeId, (types.get(a.typeId) ?? 0) + 1);
  const typeId = [...types].sort((x, y) => y[1] - x[1])[0]?.[0] ?? 'A20N';
  const fare = c.kind === 'sponsor' || c.kind === 'brand' ? null : fromFareUsd(game, world, airline, c);
  const first = c.routeIds?.[0] ? game.routes[c.routeIds[0]] : undefined;
  return (
    <figure className={`poster poster--${c.kind}${small ? ' poster--small' : ''}`} style={{ '--poster': livery.colors[0], '--poster-2': livery.colors[1] } as React.CSSProperties} aria-label={t('marketing.poster')}>
      <div className="poster__words">
        {c.kind === 'sale' && <span className="poster__badge">−{Math.round((c.off ?? 0) * 100)} %</span>}
        <p className="poster__slogan">{slogan(c, game, airline)}</p>
        {!small && first && (
          <p className="poster__line">
            {code(first.originId)} – {(c.routeIds?.length ?? 0) > 1 ? t('marketing.places', { count: c.routeIds!.length }) : code(first.destinationId)}
            {fare !== null && ` · ${t('marketing.from', { price: fmt(fare) })}`}
          </p>
        )}
      </div>
      <AircraftSide livery={livery} typeId={typeId} className="poster__plane" />
      {!small && <figcaption className="poster__name">{airline.name}{c.kind === 'place' && <span> × {t('marketing.board', { city: first ? code(first.destinationId) : '' })}</span>}</figcaption>}
    </figure>
  );
}
