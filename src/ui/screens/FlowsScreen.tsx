// Passenger flows (2026-12-30): who flies where, with whom, and why.
import { useTranslation } from 'react-i18next';
import { Tabs, useTab } from '../components/Tabs';
import { HubFlowView } from '../flows/HubFlowView';
import { MarketFlowView } from '../flows/MarketFlowView';
import { useEngineWorld } from '../game/useEngineWorld';
import { usePlayer } from '../game/usePlayer';

const TABS = ['route', 'hub'] as const;

export function FlowsScreen() {
  const { t } = useTranslation();
  const { game, airline } = usePlayer();
  const world = useEngineWorld();
  const tab = useTab(TABS);
  if (!game || !airline || !world) return null;
  return (
    <div className="screen">
      <h1 className="screen__title">{t('nav.flows')}</h1>
      <Tabs route="flows" value={tab} options={TABS.map((x) => ({ value: x, label: t(`flows.tab.${x}`) }))} />
      {tab === 'hub' ? <HubFlowView key={airline.id} game={game} world={world} airline={airline} /> : <MarketFlowView key={airline.id} game={game} world={world} airline={airline} />}
    </div>
  );
}
