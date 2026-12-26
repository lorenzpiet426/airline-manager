// A route's own onboard product (2026-12-22): meals per class and kits for premium classes, set apart from the
// airline's standard, e.g. a better meal on a busy business route or a simpler one on holiday routes.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KIT_LEVELS, KIT_COST_USD, MEAL_LEVELS, bandOf, mealCostUsd, type KitLevel, type MealLevel } from '../../data/onboard';
import { cpiOf } from '../../data/inflation';
import type { CommandError } from '../../engine/commands';
import { productOn, productsOf } from '../../engine/products';
import { useProductName } from '../product/shared';
import { hrefFor } from '../navigation';
import { onboardOf, withProducts } from '../../engine/onboard';
import { pairsOfRoute } from '../../engine/schedule';
import type { Airline, CabinClass, GameState, Route } from '../../engine/state';
import { toDate } from '../../engine/time';
import { sendCommand } from '../../game/store';
import { formatMoney } from '../../i18n/format';
import { useSettings } from '../../settings/settings';

const T = { short: 0, medium: 0.5, long: 1 } as const;

export function RouteService({ game, airline, route }: { game: GameState; airline: Airline; route: Route }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const [error, setError] = useState<CommandError | null>(null);
  const nameOf = useProductName();
  const base = onboardOf(game, airline).onboard;
  if (!base) return null;
  // The named products flown here (2026-12-26), and the route's own settings on top.
  const ctx = withProducts(base, airline, route);
  const band = bandOf(route.distanceKm);
  const haul = T[band];
  const classes = new Set<CabinClass>();
  for (const p of pairsOfRoute(game, route.id)) for (const s of game.aircraft[p.aircraftId]?.cabin ?? []) if (s.seats > 0) classes.add(s.cls);
  const shown = (['F', 'J', 'W', 'Y'] as const).filter((c) => classes.has(c));
  const history = game.finance[airline.id]?.history ?? [];
  const stats = history[history.length - 1]?.routes[route.id];
  const k = (game.fx[airline.currency] ?? 1) / (game.fx.USD ?? 1);
  const lv = cpiOf(toDate(game.time).getUTCFullYear()) / cpiOf(2025);
  const cost = (usd: number) => formatMoney(language, { amount: Math.round(usd * lv * k), currency: airline.currency });
  const run = (payload: { cls: CabinClass; meal?: MealLevel | null; kit?: KitLevel | null }) =>
    void sendCommand({ type: 'SetRouteService', airlineId: airline.id, payload: { routeId: route.id, ...payload } }).then((r) => setError(r.ok ? null : r.error));
  // The change in catering cost a week against the airline's standard, at last week's passengers.
  let weekly = 0;
  for (const cls of shown) {
    const own = route.service?.meals?.[cls];
    const pax = stats?.classes?.[cls]?.pax ?? 0;
    if (own) weekly += (mealCostUsd(cls, own, haul) - mealCostUsd(cls, ctx.meal(cls, band), haul)) * pax;
    if ((cls === 'J' || cls === 'F') && band === 'long') {
      const kit = route.service?.kits?.[cls];
      if (kit) weekly += (KIT_COST_USD[cls][kit] - KIT_COST_USD[cls][ctx.kit(cls)]) * pax;
    }
  }
  if (!shown.length) return <p className="small muted">{t('routeService.noFlights')}</p>;
  return (
    <div className="route-service">
      <p className="product-chips">
        {shown.map((cls) => {
          const v = productsOf(game, airline).find((x) => x.id === productOn(airline, route, cls));
          return v ? (
            <a key={cls} className="chip" href={hrefFor('product', { tab: 'products', id: v.id })}>
              {nameOf(v)} →
            </a>
          ) : null;
        })}
      </p>
      <p className="small muted">{t('routeService.intro', { band: t(`onboard.band.${band}`) })}</p>
      {ctx.cateringPaid && <p className="small">{t('onboard.paidCatering')}</p>}
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
      <div className="route-service__grid">
        {shown.map((cls) => {
          const own = route.service?.meals?.[cls];
          const std = ctx.meal(cls, band);
          const locked = cls === 'Y' && ctx.cateringPaid;
          return (
            <label key={cls} className="field">
              <span className="field__label">
                {t('routeService.meal', { cls: t(`cabin.class.${cls}`) })}
                {own && <span className="chip chip--planned"> {t('routeService.own')}</span>}
              </span>
              <select className="input" value={own ?? ''} disabled={locked} onChange={(e) => run({ cls, meal: e.target.value ? (e.target.value as MealLevel) : null })}>
                <option value="">
                  {t('routeService.standard', { level: t(`onboard.meal.${std}`) })} · {cost(mealCostUsd(cls, std, haul))}
                </option>
                {MEAL_LEVELS.filter((m) => cls === 'Y' || m !== 'bob').map((m) => (
                  <option key={m} value={m}>
                    {t(`onboard.meal.${m}`)} · {cost(mealCostUsd(cls, m, haul))}
                  </option>
                ))}
              </select>
            </label>
          );
        })}
        {band === 'long' &&
          (['J', 'F'] as const)
            .filter((c) => classes.has(c))
            .map((cls) => {
              const own = route.service?.kits?.[cls];
              return (
                <label key={`kit${cls}`} className="field">
                  <span className="field__label">
                    {t('onboard.kits', { cls: t(`cabin.class.${cls}`) })}
                    {own && <span className="chip chip--planned"> {t('routeService.own')}</span>}
                  </span>
                  <select className="input" value={own ?? ''} onChange={(e) => run({ cls, kit: e.target.value ? (e.target.value as KitLevel) : null })}>
                    <option value="">{t('routeService.standard', { level: t(`onboard.kit.${ctx.kit(cls)}`) })}</option>
                    {KIT_LEVELS.map((kit) => (
                      <option key={kit} value={kit}>
                        {t(`onboard.kit.${kit}`)}
                      </option>
                    ))}
                  </select>
                </label>
              );
            })}
      </div>
      {route.service && stats && (
        <p className="small mono">{t('routeService.weekly', { amount: cost(weekly) })}</p>
      )}
      <p className="small muted">{t('routeService.hint')}</p>
    </div>
  );
}
