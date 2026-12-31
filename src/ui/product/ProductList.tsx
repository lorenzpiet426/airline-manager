// The airline's products as cards (2026-12-26); a card opens the passenger's journey. Own products can be made from any
// other one, named, flown on chosen routes and removed again.
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { KitLevel, MealLevel } from '../../data/onboard';
import type { Command, CommandError } from '../../engine/commands';
import { currentLivery } from '../../engine/livery';
import { MAX_OWN_PRODUCTS, journey, productOn, productsOf, type ProductView } from '../../engine/products';
import { pairsOfRoute } from '../../engine/schedule';
import type { Airline, GameState } from '../../engine/state';
import type { EngineWorld } from '../../engine/world';
import { sendCommand } from '../../game/store';
import { formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { hrefFor, useRouteParam } from '../navigation';
import { useEngineWorld } from '../game/useEngineWorld';
import { JourneyView } from './JourneyView';
import { KitPicture, MealPicture, ScreenPicture, SeatPicture, paintOf } from './Pictures';
import { RatingBar, useProductName } from './shared';
import { Note } from '../components/Note';

export function ProductList({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const world = useEngineWorld();
  const id = useRouteParam('id');
  const views = useMemo(() => productsOf(game, airline), [game, airline]);
  const view = views.find((v) => v.id === id);
  const go = (to?: string) => {
    window.location.hash = hrefFor('product', { tab: 'products', ...(to && { id: to }) }).replace(/^#/, '');
  };
  if (!world) return null;
  if (view) return <JourneyView key={view.id} game={game} world={world} airline={airline} view={view} onBack={() => go()} manage={<Manage game={game} airline={airline} view={view} world={world} own={airline.productBook?.own?.length ?? 0} onOpen={go} />} />;
  if (!views.length) return <p className="muted">{t('products.empty')}</p>;
  return (
    <>
      <Note>{t('products.intro')}</Note>
      <ul className="product-cards">
        {views.map((v) => (
          <li key={v.id}>
            <Card game={game} world={world} airline={airline} view={v} onOpen={() => go(v.id)} />
          </li>
        ))}
      </ul>
    </>
  );
}

function Card({ game, world, airline, view, onOpen }: { game: GameState; world: EngineWorld; airline: Airline; view: ProductView; onOpen: () => void }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const nameOf = useProductName();
  const j = useMemo(() => journey(game, world, airline, view, false), [game, world, airline, view]);
  if (!j) return null;
  const paint = paintOf(currentLivery(airline));
  const meals = j.steps.find((s) => s.id === 'food')?.choices.filter((c) => c.part.part === 'meal') ?? [];
  const kit = j.steps.find((s) => s.id === 'sleep')?.choices[0]?.now;
  const meal = (j.t > 0.6 ? meals.at(-1) : meals[0])?.now ?? 'snack';
  return (
    <button type="button" className={`product-card product-card--${view.cls}`} onClick={onOpen}>
      <SeatPicture product={j.seat?.product ?? 'economy'} pitch={j.seat?.pitch ?? 30} paint={paint} screen={j.hardware?.ife === 'seatback'} label={t('products.step.seat')} />
      <span className="product-card__thumbs">
        <MealPicture level={meal as MealLevel} first={view.cls === 'F'} paint={paint} label={t(`onboard.meal.${meal}`)} />
        <ScreenPicture wifi={j.hardware?.wifi ?? 'none'} ife={j.hardware?.ife ?? 'none'} paint={paint} label={t('products.step.screen')} />
        {kit && <KitPicture level={kit as KitLevel} paint={paint} label={t(`onboard.kit.${kit}`)} />}
      </span>
      <span className="product-card__body">
        <strong className="product-card__name">{nameOf(view)}</strong>
        <RatingBar rating={j.rating} />
        <span className="small muted">
          {view.routes.length ? `${t('products.routes', { count: view.routes.length })} · ${t('products.pax', { pax: formatNumber(language, view.pax) })}` : t('products.notFlown')}
        </span>
      </span>
    </button>
  );
}

/** Name, copy, routes, remove. */
function Manage({ game, airline, view, world, own, onOpen }: { game: GameState; airline: Airline; view: ProductView; world: EngineWorld; own: number; onOpen: (id?: string) => void }) {
  const { t } = useTranslation();
  const nameOf = useProductName();
  const [mode, setMode] = useState<'rename' | 'copy' | 'routes' | null>(view.own && !view.routes.length ? 'routes' : null);
  const [name, setName] = useState('');
  const [error, setError] = useState<CommandError | null>(null);
  const run = (c: Command, then?: (id?: string) => void) =>
    void sendCommand(c).then((r) => {
      setError(r.ok ? null : r.error);
      if (r.ok) then?.((r as { id?: string }).id);
    });
  const start = (m: 'rename' | 'copy') => {
    setName(m === 'rename' ? nameOf(view) : t('products.copyName', { name: nameOf(view) }).slice(0, 40));
    setMode(mode === m ? null : m);
  };
  const submit = () =>
    mode === 'rename'
      ? run({ type: 'RenameProduct', airlineId: airline.id, payload: { productId: view.id, name } }, () => setMode(null))
      : run({ type: 'CreateProduct', airlineId: airline.id, payload: { from: view.id, name } }, (id) => onOpen(id));
  return (
    <div className="product-manage">
      <div className="button-row">
        {view.own && (
          <button type="button" className={`button${view.routes.length ? '' : ' button--primary'}`} aria-expanded={mode === 'routes'} onClick={() => setMode(mode === 'routes' ? null : 'routes')}>
            {t('products.chooseRoutes')}
          </button>
        )}
        {own < MAX_OWN_PRODUCTS && (
          <button type="button" className="button" aria-expanded={mode === 'copy'} onClick={() => start('copy')}>
            {t('products.copy')}
          </button>
        )}
        <button type="button" className="button" aria-expanded={mode === 'rename'} onClick={() => start('rename')}>
          {t('products.rename')}
        </button>
        {view.own && (
          <button type="button" className="button" onClick={() => window.confirm(t('products.removeConfirm', { name: nameOf(view) })) && run({ type: 'RemoveProduct', airlineId: airline.id, payload: { productId: view.id } }, () => onOpen())}>
            {t('products.remove')}
          </button>
        )}
      </div>
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
      {(mode === 'rename' || mode === 'copy') && (
        <form
          className="toolbar-row"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <input className="input" value={name} maxLength={40} aria-label={t('products.name')} onChange={(e) => setName(e.target.value)} />
          <button type="submit" className="button button--primary" disabled={!name.trim()}>
            {t(mode === 'copy' ? 'products.create' : 'products.save')}
          </button>
          {mode === 'copy' && <span className="small muted">{t('products.copyHint')}</span>}
        </form>
      )}
      {mode === 'routes' && view.own && <RoutePicker game={game} airline={airline} view={view} world={world} onSave={(routeIds) => run({ type: 'AssignProduct', airlineId: airline.id, payload: { productId: view.id, routeIds } }, () => setMode(null))} />}
      {mode === null && view.routes.length > 0 && <RouteChips view={view} world={world} />}
    </div>
  );
}

function RouteChips({ view, world }: { view: ProductView; world: EngineWorld }) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  const code = (id: string) => world.airportById.get(id)?.iata ?? id;
  const list = all ? view.routes : view.routes.slice(0, 10);
  return (
    <p className="product-chips">
      {list.map((r) => (
        <a key={r.id} className="chip mono" href={hrefFor('route', { id: r.id })}>
          {code(r.originId)}–{code(r.destinationId)}
        </a>
      ))}
      {view.routes.length > list.length && (
        <button type="button" className="chip" onClick={() => setAll(true)}>
          {t('products.more', { count: view.routes.length - list.length })}
        </button>
      )}
    </p>
  );
}

function RoutePicker({ game, airline, view, world, onSave }: { game: GameState; airline: Airline; view: ProductView; world: EngineWorld; onSave: (ids: string[]) => void }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const last = game.finance[airline.id]?.history.at(-1);
  const pax = (id: string) => last?.routes[id]?.classes?.[view.cls]?.pax ?? 0;
  const [picked, setPicked] = useState(() => new Set(view.routes.map((r) => r.id)));
  const names = useProductName();
  const books = new Map(productsOf(game, airline).map((v) => [v.id, names(v)]));
  const routes = Object.values(game.routes)
    .filter((r) => r.airlineId === airline.id && !r.charter && !r.freight && pairsOfRoute(game, r.id).some((p) => game.aircraft[p.aircraftId]?.cabin.some((s) => s.cls === view.cls && s.seats > 0)))
    .sort((a, b) => pax(b.id) - pax(a.id));
  const code = (id: string) => world.airportById.get(id)?.iata ?? id;
  const all = (long: boolean) => setPicked(new Set([...picked, ...routes.filter((r) => r.distanceKm >= 4000 === long).map((r) => r.id)]));
  return (
    <div className="route-picker">
      <div className="button-row">
        <button type="button" className="button button--small" onClick={() => all(false)}>
          + {t('products.allNear')}
        </button>
        <button type="button" className="button button--small" onClick={() => all(true)}>
          + {t('products.allLong')}
        </button>
        <button type="button" className="button button--small" onClick={() => setPicked(new Set())}>
          {t('products.nonePicked')}
        </button>
      </div>
      <ul className="route-picker__list">
        {routes.map((r) => {
          const other = productOn(airline, r, view.cls);
          return (
            <li key={r.id}>
              <label>
                <input
                  type="checkbox"
                  checked={picked.has(r.id)}
                  onChange={() => {
                    const next = new Set(picked);
                    if (!next.delete(r.id)) next.add(r.id);
                    setPicked(next);
                  }}
                />
                <strong className="mono">
                  {code(r.originId)}–{code(r.destinationId)}
                </strong>
                <span className="small muted">
                  {formatNumber(language, pax(r.id))} · {other === view.id ? t('products.thisOne') : books.get(other)}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <button type="button" className="button button--primary" onClick={() => onSave([...picked])}>
        {t('products.saveRoutes', { count: picked.size })}
      </button>
    </div>
  );
}
