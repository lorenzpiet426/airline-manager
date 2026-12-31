import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CARGO_CONTRACTS } from '../../data/cargo';
import { cargoChannel } from '../../engine/cargo';
import { CARGO_KINDS, openTenders } from '../../engine/charter';
import type { Airline, CharterKind, GameState } from '../../engine/state';
import type { EngineWorld } from '../../engine/world';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { ContractsPanel, ResultsPanel, TenderCard, TrustPanel } from '../screens/CharterScreen';
import { Note } from '../components/Note';

type Filter = 'all' | CharterKind;

/** Cargo contracts (Phase 11.5c): block space for forwarders, freighters and crews for integrators — won in tenders. */
export function CargoContractsPanels({ game, world, airline }: { game: GameState; world: EngineWorld; airline: Airline }) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<Filter>('all');
  const tenders = openTenders(game, airline.id).filter((x) => CARGO_KINDS.includes(x.kind) && (filter === 'all' || x.kind === filter));
  const channel = cargoChannel(game, airline);
  return (
    <>
      <Panel title={t('cargo.contracts.title')} className="panel--wide">
        <p className="small">{t('cargo.contracts.intro', { discount: Math.round((1 - CARGO_CONTRACTS.blockRate) * 100) })}</p>
        <Note>{t(`cargo.contracts.autoBid.${channel.kind}`, { name: channel.name })}</Note>
        <Segmented
          label={t('charter.filter')}
          value={filter}
          options={(['all', ...CARGO_KINDS] as Filter[]).map((v) => ({ value: v, label: t(`charter.kind.${v}`) }))}
          onChange={setFilter}
        />
        {tenders.length ? (
          <ul className="cards charter-cards">
            {tenders.map((x) => (
              <TenderCard key={x.id} game={game} world={world} airline={airline} tender={x} />
            ))}
          </ul>
        ) : (
          <p className="muted">{t('cargo.contracts.none')}</p>
        )}
      </Panel>
      <ContractsPanel game={game} world={world} airline={airline} kinds={CARGO_KINDS} title={t('cargo.contracts.signed')} />
      <ResultsPanel game={game} world={world} airline={airline} kinds={CARGO_KINDS} />
      <TrustPanel game={game} airline={airline} kinds={CARGO_KINDS} />
    </>
  );
}
