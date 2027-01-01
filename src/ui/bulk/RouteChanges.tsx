import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { OVERBOOK_LEVELS, OVERBOOK_SHARE, type OverbookLevel } from '../../data/fares';
import { fareChange, fareNow, type BulkItem } from '../../engine/bulk';
import { CLASSES } from '../../engine/cabins';
import type { Airline, CabinClass, GameState, Route } from '../../engine/state';
import type { EngineWorld } from '../../engine/world';
import { Segmented } from '../components/Segmented';
import { BulkRun } from './PickBar';

type What = 'fares' | 'overbooking' | 'product';
const STEPS = ['0.9', '0.95', '1.05', '1.1', 'market'] as const;

/** What several routes can be changed in at once (2027-01-01): fares, overbooking, an own product. */
export function RouteChanges({ game, world, airline, routes, name }: { game: GameState; world: EngineWorld; airline: Airline; routes: Route[]; name: (id: string) => string }) {
  const { t } = useTranslation();
  const own = airline.productBook?.own ?? [];
  const [what, setWhat] = useState<What>('fares');
  const [step, setStep] = useState<(typeof STEPS)[number]>('1.05');
  const [cls, setCls] = useState<CabinClass>('Y');
  const [level, setLevel] = useState<OverbookLevel | 'airline'>('normal');
  const [product, setProduct] = useState(own[0]?.id ?? '');
  const items = useMemo((): BulkItem[] => {
    if (what === 'fares') return routes.map((r) => fareChange(game, world, r, step === 'market' ? 'market' : Number(step)));
    if (what === 'overbooking')
      return routes.map((r) => {
        const next = level === 'airline' ? null : level;
        return { id: r.id, command: (r.overbook?.[cls] ?? null) === next ? null : { type: 'SetOverbooking', airlineId: airline.id, payload: { routeId: r.id, cls, level: next } } };
      });
    const p = own.find((x) => x.id === product);
    if (!p) return [];
    // The command names every route of a product, so each step keeps the ones before it.
    const flying = Object.values(game.routes).filter((r) => r.airlineId === airline.id && r.products?.[p.cls] === p.id).map((r) => r.id);
    return routes.map((r) => {
      if (flying.includes(r.id)) return { id: r.id, command: null };
      flying.push(r.id);
      return { id: r.id, command: { type: 'AssignProduct', airlineId: airline.id, payload: { productId: p.id, routeIds: [...flying] } } };
    });
  }, [what, step, cls, level, product, routes, game, world, airline, own]);
  return (
    <>
      <div className="bulkpick">
        <Segmented<What> label={t('bulk.change')} value={what} options={[{ value: 'fares', label: t('bulk.fares') }, { value: 'overbooking', label: t('overbook.title') }, ...(own.length ? [{ value: 'product' as const, label: t('bulk.product') }] : [])]} onChange={setWhat} />
        {what === 'fares' && <Segmented<(typeof STEPS)[number]> label={t('bulk.fares')} value={step} options={STEPS.map((s) => ({ value: s, label: s === 'market' ? t('bulk.market') : `${Number(s) > 1 ? '+' : '−'}${Math.round(Math.abs(Number(s) - 1) * 100)} %` }))} onChange={setStep} />}
        {what === 'overbooking' && (
          <>
            <select className="input" aria-label={t('fleet.cabin')} value={cls} onChange={(e) => setCls(e.target.value as CabinClass)}>
              {CLASSES.map((c) => <option key={c} value={c}>{t(`cabin.class.${c}`)}</option>)}
            </select>
            <select className="input" aria-label={t('overbook.title')} value={level} onChange={(e) => setLevel(e.target.value as typeof level)}>
              <option value="airline">{t('bulk.asAirline')}</option>
              {OVERBOOK_LEVELS.map((l) => <option key={l} value={l}>{t(`overbook.level.${l}`, { share: Math.round(OVERBOOK_SHARE[l] * 100) })}</option>)}
            </select>
          </>
        )}
        {what === 'product' && (
          <select className="input" aria-label={t('bulk.product')} value={product} onChange={(e) => setProduct(e.target.value)}>
            {own.map((p) => <option key={p.id} value={p.id}>{p.name} · {t(`cabin.class.${p.cls}`)}</option>)}
          </select>
        )}
      </div>
      <BulkRun
        key={what}
        kind="route"
        airline={airline}
        items={items}
        of={name}
        note={what === 'fares' ? t('bulk.faresNote') : undefined}
        back={what === 'fares' ? (ids) => ids.map((id) => fareNow(game.routes[id]!)) : undefined}
      />
    </>
  );
}
