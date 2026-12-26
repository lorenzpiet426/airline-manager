// The product (2026-12-22, redrawn 2026-12-26): everything passengers see and buy, as named products like real airlines
// have them ("Long-haul Business"). A card opens the passenger's journey; cabins, Wi-Fi and lounges, which belong to
// aircraft and airports rather than to a product, have a tab each.
import { DivergingBars } from '../charts/Bars';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { stationsOf } from '../../engine/bases';
import { brandDrags } from '../../engine/product';
import type { Airline, GameState } from '../../engine/state';
import { formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { LayoutsTab } from '../fleet/Layouts';
import { FleetScreens } from '../fleet/Onboard';
import { ReputationPanel } from '../game/ReputationPanel';
import { useEngineWorld } from '../game/useEngineWorld';
import { usePlayer } from '../game/usePlayer';
import { hrefFor, useRouteParam } from '../navigation';
import { LoungePanel } from '../network/HubView';
import { Catering } from '../product/Catering';
import { Look } from '../product/Look';
import { ProductList } from '../product/ProductList';
import { Programmes } from '../product/Programmes';

type Tab = 'products' | 'catering' | 'cabins' | 'look' | 'wifi' | 'lounges' | 'brand';
const TABS: readonly Tab[] = ['products', 'catering', 'cabins', 'look', 'wifi', 'lounges', 'brand'];
/** Links from before the products. */
const OLD: Record<string, Tab> = { overview: 'products', onboard: 'products', routes: 'products', ground: 'lounges' };

export function ProductScreen() {
  const { t } = useTranslation();
  const { game, airline } = usePlayer();
  const wanted = useRouteParam('tab');
  const [tab, setTab] = useState<Tab>('products');
  useEffect(() => {
    const to = wanted ? (OLD[wanted] ?? wanted) : 'products';
    if ((TABS as readonly string[]).includes(to)) setTab(to as Tab);
  }, [wanted]);

  if (!game || !airline) {
    return (
      <div className="screen">
        <h1 className="screen__title">{t('nav.product')}</h1>
        <Panel title={t('nav.product')}>
          <p className="muted">{t('fleet.noGame')}</p>
          <a href={hrefFor('new')} className="button button--primary">
            {t('ops.newGame')}
          </a>
        </Panel>
      </div>
    );
  }
  return (
    <div className="screen">
      <h1 className="screen__title">{t('nav.product')}</h1>
      <Segmented<Tab> label={t('nav.product')} value={tab} options={TABS.map((v) => ({ value: v, label: t(`product.tab.${v}`) }))} onChange={(v) => (window.location.hash = hrefFor('product', { tab: v }).replace(/^#/, ''))} />
      {tab === 'products' ? (
        <ProductList game={game} airline={airline} />
      ) : tab === 'catering' ? (
        <Catering game={game} airline={airline} />
      ) : tab === 'look' ? (
        <Look game={game} airline={airline} />
      ) : tab === 'cabins' ? (
        <>
          <Programmes game={game} airline={airline} kind="seats" />
          <LayoutsTab game={game} airline={airline} />
        </>
      ) : tab === 'wifi' ? (
        <>
          <Programmes game={game} airline={airline} kind="wifi" />
          <FleetScreens game={game} airline={airline} />
        </>
      ) : tab === 'lounges' ? (
        <Lounges game={game} airline={airline} />
      ) : (
        <Brand game={game} airline={airline} />
      )}
    </div>
  );
}

function Lounges({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const world = useEngineWorld();
  return (
    <>
      <p className="small muted">{t('product.loungesIntro')}</p>
      {world && stationsOf(airline).map((id) => <LoungePanel key={id} game={game} world={world} airline={airline} airportId={id} />)}
    </>
  );
}

function Brand({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const rep = game.reputation[airline.id];
  const parts = [...brandDrags(game, airline)].sort((x, y) => y.points - x.points);
  const last = game.finance[airline.id]?.history.at(-1);
  const money = (n: number) => formatMoney(language, { amount: Math.round(n), currency: airline.currency });
  return (
    <>
      {rep && (
        <Panel title={t('product.brandTitle')} code="REP" className="panel--wide">
          <ReputationPanel rep={rep} />
          {parts.some((d) => d.points !== 0) && (
            <>
              <p className="small muted">{t('charts.brandParts')}</p>
              <DivergingBars
                label={t('charts.brandParts')}
                rows={parts.map((d) => ({ key: d.part, label: t(`mgmt.brandPart.${d.part}`), value: d.points, text: `${d.points > 0 ? '+' : d.points < 0 ? '−' : ''}${formatNumber(language, Math.abs(d.points), 1)}` }))}
              />
            </>
          )}
        </Panel>
      )}
      <Panel title={t('product.moneyTitle')} code="PROD">
        <dl className="facts facts--compact">
          <dt>{t('product.extrasWeek')}</dt>
          <dd className="mono">{last ? money(last.lines.ancillary ?? 0) : '—'}</dd>
          <dt>{t('product.serviceWeek')}</dt>
          <dd className="mono">{last ? money(last.lines.service ?? 0) : '—'}</dd>
        </dl>
      </Panel>
    </>
  );
}
