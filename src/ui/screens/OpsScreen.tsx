import { OccPanel } from '../game/OccPanel';
import { GoalPanel } from '../game/GoalPanel';
import { GuidePanel } from '../help/GuidePanel';
import { groupIds } from '../../engine/group';
import type { GameState } from '../../engine/state';
import { useEffect, useState } from 'react';
import { AircraftSide } from '../livery/AircraftSide';
import { currentLivery } from '../../engine/livery';
import { useTranslation } from 'react-i18next';
import { FlapBoard } from '../components/FlapBoard';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { ActionPanel, KeyNumbers, OverviewTiles } from '../game/OpsOverview';
import { SimControls } from '../components/SimControls';
import { GameClock } from '../components/StatusBar';
import { Dashboard } from '../game/Dashboard';
import { ReputationPanel } from '../game/ReputationPanel';
import { WorldPanel } from '../game/WorldPanel';
import { DeparturesBoard } from '../game/DeparturesBoard';
import { useEngineWorld } from '../game/useEngineWorld';
import { AwayReportPanel } from '../game/AwayReport';
import { MessageLog } from '../game/MessageLog';
import { usePlayer } from '../game/usePlayer';
import { useBooting } from '../../game/store';
import { useGameWorld } from '../game/useEngineWorld';
import { useSettings } from '../../settings/settings';
import { formatMoney } from '../../i18n/format';
import { useResolvedTheme } from '../hooks/useApplyTheme';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { hrefFor } from '../navigation';

type Level = 'normal' | 'caution' | 'info';
type OpsTab = 'overview' | 'kpi' | 'departures' | 'occ' | 'messages' | 'news' | 'world' | 'airline';

/** Offline readiness = a service worker controls the page (it caches the game files). */
function useOfflineState(): 'ready' | 'pending' | 'unsupported' {
  const supported = 'serviceWorker' in navigator;
  const [ready, setReady] = useState(supported && !!navigator.serviceWorker.controller);
  useEffect(() => {
    if (!supported) return;
    const onChange = () => setReady(!!navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', onChange);
    return () => navigator.serviceWorker.removeEventListener('controllerchange', onChange);
  }, [supported]);
  if (!supported) return 'unsupported';
  return ready ? 'ready' : 'pending';
}

export function OpsScreen() {
  const { t } = useTranslation();
  const settings = useSettings();
  const theme = useResolvedTheme();
  const offline = useOfflineState();
  const installed = useMediaQuery('(display-mode: standalone)');
  const isWide = useMediaQuery('(min-width: 768px)');
  const booting = useBooting();
  const { game, airline } = usePlayer();
  const world = useGameWorld();
  const engineWorld = useEngineWorld();
  // The long lists below the overview, one at a time (the choice is remembered on this device).
  const [tab, setTab] = useState<OpsTab>(() => {
    try {
      return (localStorage.getItem('am.opsTab') as OpsTab | null) ?? 'kpi';
    } catch {
      return 'kpi';
    }
  });
  const chooseTab = (v: OpsTab) => {
    setTab(v);
    try {
      localStorage.setItem('am.opsTab', v);
    } catch {
      /* private mode: not remembered */
    }
  };

  // Status lines use cockpit (ECAM) colours: green = normal, amber = caution, cyan = info.
  const checks: { label: string; value: string; level: Level }[] = [
    { label: t('ops.checkLanguage'), value: t(`lang.${settings.language}`), level: 'normal' },
    {
      label: t('ops.checkTheme'),
      value: theme === 'dark' ? t('settings.themeDark') : t('settings.themeLight'),
      level: 'info',
    },
    {
      label: t('ops.checkOffline'),
      value: t(
        offline === 'ready'
          ? 'ops.offlineReady'
          : offline === 'pending'
            ? 'ops.offlinePending'
            : 'ops.offlineUnsupported',
      ),
      level: offline === 'ready' ? 'normal' : 'caution',
    },
    {
      label: t('ops.checkInstall'),
      value: installed ? t('ops.installed') : t('ops.notInstalled'),
      level: installed ? 'normal' : 'info',
    },
  ];

  const statusPanel = (
    <Panel title={t('ops.checksTitle')} code="STS">
      <ul className="checklist">
        {checks.map((check) => (
          <li key={check.label} className="checklist__item">
            <span className={`dot dot--${check.level}`} aria-hidden="true" />
            <span className="checklist__label">{check.label}</span>
            <span className={`checklist__value text--${check.level}`}>{check.value}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );

  if (!game || !airline) {
    return (
      <div className="screen">
        <h1 className="screen__title">{t('ops.title')}</h1>
        <FlapBoard lines={[t('ops.board'), 'VIE  LOWW  STBY']} width={isWide ? 20 : 17} />
        <div className="grid">
          <Panel title={t('ops.airlineTitle')} code="—">
            <p className="lead">{t('ops.noAirline')}</p>
            <p className="muted">{t('ops.noAirlineHint')}</p>
            <a href={hrefFor('new')} className={`button button--primary${booting ? ' button--disabled' : ''}`}>
              {t('ops.newGame')}
            </a>
          </Panel>
          {statusPanel}
        </div>
      </div>
    );
  }

  const hub = world?.airportById.get(airline.hubId);
  const hubCode = hub?.iata ?? airline.hubId;
  const fleet = Object.values(game.aircraft).filter((a) => a.airlineId === airline.id);
  const active = fleet.filter((a) => a.status === 'active').length;
  const delivering = fleet.length - active;
  const negative = airline.cash.amount < 0;
  // On the phone the tiles are a tab of their own (key numbers and the action list come first).
  const tabs: OpsTab[] = [...(isWide ? [] : (['overview'] as OpsTab[])), 'kpi', 'departures', 'occ', 'messages', 'news', 'world', 'airline'];
  const shown = tabs.includes(tab) ? tab : 'kpi';

  return (
    <div className="screen">
      <h1 className="screen__title">{t('ops.title')}</h1>
      <FlapBoard
        lines={[airline.name.toUpperCase().slice(0, isWide ? 20 : 17), `${airline.icao}  ${hubCode}  OPS`]}
        width={isWide ? 20 : 17}
      />

      <div className="grid">
        <AwayReportPanel />

        {(game.dismissed !== undefined || airline.board?.warnedAt !== undefined) && (
          <Panel title={t(game.dismissed !== undefined ? 'directors.dismissedTitle' : 'directors.warningTitle')} code="!" className="panel--wide">
            <p className="text--warning">{t(game.dismissed !== undefined ? 'directors.opsDismissed' : 'directors.opsWarned', { confidence: Math.round(airline.board?.confidence ?? 0) })}</p>
            <a href={hrefFor('board')} className="button">
              {t('directors.open')}
            </a>
          </Panel>
        )}

        {/* What needs you, then the key numbers (phone) or the four tiles (computer); long lists in tabs below. */}
        <GuidePanel game={game} world={engineWorld} airline={airline} />
        <ActionPanel game={game} world={engineWorld} airline={airline} />
        <GoalPanel game={game} />
        {isWide ? (
          <OverviewTiles game={game} world={engineWorld} airline={airline} />
        ) : (
          <>
            <KeyNumbers game={game} airline={airline} />
            <Panel title={t('ops.clockTitle')} code={t(`ops.mode.${game.options.timeMode}`)} className="panel--wide">
              <GameClock />
              <SimControls />
            </Panel>
          </>
        )}

        <div className="panel--wide ops-tabs">
          <Segmented<OpsTab> label={t('overview.more')} value={shown} options={tabs.map((v) => ({ value: v, label: t(`overview.tab.${v}`) }))} onChange={chooseTab} />
        </div>
        {shown === 'overview' && <OverviewTiles game={game} world={engineWorld} airline={airline} />}
        {shown === 'kpi' && (
          <Panel title={t('dashboard.title')} code="KPI" className="panel--wide">
            <Dashboard game={game} airline={airline} />
          </Panel>
        )}
        {shown === 'departures' && engineWorld && (
          <Panel title={t('board.title')} code="FIDS" className="panel--wide">
            <DeparturesBoard game={game} world={engineWorld} airline={airline} />
          </Panel>
        )}
        {shown === 'occ' && engineWorld && <OccPanel game={game} world={engineWorld} airline={airline} />}
        {shown === 'messages' && (
          <Panel title={t('ops.messagesTitle')} code="ACARS" className="panel--wide">
            <GroupMessages game={game} airlineId={airline.id} world={world} />
          </Panel>
        )}
        {shown === 'news' && (
          <Panel title={t('ops.newsTitle')} code="NEWS" className="panel--wide">
            <MessageLog messages={game.messages.filter((m) => m.airlineId === null)} world={world} limit={12} />
          </Panel>
        )}
        {shown === 'world' && engineWorld && game.world && (
          <Panel title={t('world.title')} code="WX" className="panel--wide">
            <WorldPanel game={game} airline={airline} world={engineWorld} />
          </Panel>
        )}
        {shown === 'world' && game.reputation[airline.id] && (
          <Panel title={t('reputation.title')} code="REP" className="panel--wide">
            <ReputationPanel rep={game.reputation[airline.id]!} />
          </Panel>
        )}
        {shown === 'airline' && (
          <>
            <Panel title={t('ops.airlineTitle')} code={`${airline.iata} / ${airline.icao}`}>
              <div className="airline-card">
                <a href={hrefFor('livery')} className="airline-card__tail" aria-label={t('livery.design')}>
                  <AircraftSide livery={currentLivery(airline)} typeId="A20N" crop="tail" className="fleet-tail" />
                </a>
                <div className="airline-card__text">
                  <span className="airline-card__name">{airline.name}</span>
                  <span className="muted">
                    {t('ops.hub')}: <span className="mono">{hubCode}</span> {hub ? `· ${hub.city}` : ''}
                  </span>
                </div>
              </div>
              <dl className="facts">
                <dt>{t('ops.cash')}</dt>
                <dd className={`mono ${negative ? 'text--warning' : 'text--normal'}`}>{formatMoney(settings.language, airline.cash, false)}</dd>
                <dt>{t('ops.fleet')}</dt>
                <dd>{t('ops.fleetCount', { active, delivering })}</dd>
              </dl>
              <a href={hrefFor('fleet')} className="button button--primary">
                {fleet.length ? t('ops.toFleet') : t('ops.leaseFirst')}
              </a>
            </Panel>
            <Panel title={t('ops.clockTitle')} code={t(`ops.mode.${game.options.timeMode}`)}>
              <GameClock />
              <SimControls />
              <p className="muted small">{t(`ops.modeHint.${game.options.timeMode}`)}</p>
            </Panel>
            {statusPanel}
          </>
        )}
      </div>
    </div>
  );
}

/** The messages of the player's group (an own subsidiary's too, tagged with its code; Phase 11.3). */
function GroupMessages({ game, airlineId, world }: { game: GameState; airlineId: string; world: Parameters<typeof MessageLog>[0]['world'] }) {
  const ids = groupIds(game, airlineId);
  const set = new Set(ids);
  const tags = ids.length > 1 ? Object.fromEntries(ids.map((id) => [id, game.airlines[id]!.iata])) : undefined;
  return <MessageLog messages={game.messages.filter((m) => m.airlineId !== null && set.has(m.airlineId))} world={world} {...(tags ? { tags } : {})} />;
}
