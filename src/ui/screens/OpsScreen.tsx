import { OccPanel } from '../game/OccPanel';
import { ForecastPanel } from '../game/ForecastPanel';
import { GoalPanel } from '../game/GoalPanel';
import { GuidePanel } from '../help/GuidePanel';
import { groupIds } from '../../engine/group';
import type { GameState } from '../../engine/state';
import { Suspense, lazy, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlapBoard } from '../components/FlapBoard';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { KeyNumbers, OverviewTiles } from '../game/OpsOverview';
import { PinnedStrip } from '../pins/Pins';
import { TodoPanel } from '../game/TodoPanel';
import { Dashboard } from '../game/Dashboard';
import { ReputationPanel } from '../game/ReputationPanel';
import { ReviewsPanel } from '../passengers/Reviews';
import { WorldPanel } from '../game/WorldPanel';
import { DeparturesBoard } from '../game/DeparturesBoard';
import { WeekAheadPanel, WeekOpsPanel } from '../game/WeekOps';
import { useEngineWorld } from '../game/useEngineWorld';
import { AwayReportPanel } from '../game/AwayReport';
import { MessageLog } from '../game/MessageLog';
import { usePlayer } from '../game/usePlayer';
import { useBooting } from '../../game/store';
import { useGameWorld } from '../game/useEngineWorld';
import { useSettings } from '../../settings/settings';
import { useResolvedTheme } from '../hooks/useApplyTheme';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { hrefFor, useRouteParam } from '../navigation';

// The map code is big (MapLibre): loaded after the rest of the screen.
const HomeMap = lazy(() => import('../game/HomeMap'));

type Level = 'normal' | 'caution' | 'info';
// Below the start screen's map, numbers and to-dos: one thing at a time.
type OpsTab = 'overview' | 'kpi' | 'today' | 'messages' | 'world';
/** Tabs remembered from before the change. */
const OLD_TAB: Record<string, OpsTab> = { departures: 'today', occ: 'today', news: 'messages', airline: 'kpi' };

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

/** The device checklist (language, theme, offline play, installed): on Ops before a game, in Settings during one. */
export function DeviceStatus() {
  const { t } = useTranslation();
  const settings = useSettings();
  const theme = useResolvedTheme();
  const offline = useOfflineState();
  const installed = useMediaQuery('(display-mode: standalone)');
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
      value: t(offline === 'ready' ? 'ops.offlineReady' : offline === 'pending' ? 'ops.offlinePending' : 'ops.offlineUnsupported'),
      level: offline === 'ready' ? 'normal' : 'caution',
    },
    {
      label: t('ops.checkInstall'),
      value: installed ? t('ops.installed') : t('ops.notInstalled'),
      level: installed ? 'normal' : 'info',
    },
  ];
  return (
    <Panel title={t('ops.checksTitle')}>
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
}

export function OpsScreen() {
  const { t } = useTranslation();
  const isWide = useMediaQuery('(min-width: 768px)');
  const booting = useBooting();
  const { game, airline } = usePlayer();
  const world = useGameWorld();
  const engineWorld = useEngineWorld();
  // The long lists below the overview, one at a time (the choice is remembered on this device).
  const [tab, setTab] = useState<OpsTab>(() => {
    try {
      const saved = localStorage.getItem('am.opsTab') ?? 'overview';
      return OLD_TAB[saved] ?? (saved as OpsTab);
    } catch {
      return 'overview';
    }
  });
  // A link can open a tab (#/ops?tab=today, e.g. from a weather warning in the action list).
  const linkedTab = useRouteParam('tab') as OpsTab | null;
  useEffect(() => {
    if (linkedTab) setTab(linkedTab);
  }, [linkedTab]);
  const [messageKind, setMessageKind] = useState<'yours' | 'news'>('yours');
  const chooseTab = (v: OpsTab) => {
    setTab(v);
    try {
      localStorage.setItem('am.opsTab', v);
    } catch {
      /* private mode: not remembered */
    }
  };

  const statusPanel = <DeviceStatus />;

  if (!game || !airline) {
    return (
      <div className="screen">
        <h1 className="screen__title">{t('ops.title')}</h1>
        <FlapBoard lines={[t('ops.board'), 'VIE  LOWW  STBY']} width={isWide ? 20 : 17} />
        <div className="grid">
          <Panel title={t('ops.airlineTitle')}>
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
  const tabs: OpsTab[] = ['overview', 'kpi', 'today', 'messages', 'world'];
  const shown = tabs.includes(tab) ? tab : 'overview';
  // Turn-based games show the last seven days and the next seven in the "today" tab (2026-12-19).
  const weekly = game.options.timeMode === 'weekly';

  return (
    <div className="screen">
      <div className="home-head">
        <h1 className="screen__title">{t('ops.title')}</h1>
        {/* The split-flap board: a signature of the game, but the phone needs the room. */}
        {isWide && <FlapBoard lines={[`${airline.iata} ${airline.name.toUpperCase().slice(0, 20)}  ${hubCode}`]} width={28} />}
      </div>
      <div className="grid">
        <AwayReportPanel />

        {game.dismissed !== undefined && (
          <Panel title={t('directors.dismissedTitle')} className="panel--wide">
            <p className="text--warning">{t('directors.opsDismissed', { confidence: Math.round(airline.board?.confidence ?? 0) })}</p>
            <a href={hrefFor('board')} className="button">
              {t('directors.open')}
            </a>
          </Panel>
        )}

        {/* The start screen (2026-12-28): how it goes, where your aircraft are and what needs you, without scrolling. */}
        <PinnedStrip />
        <KeyNumbers game={game} airline={airline} />
        <GuidePanel game={game} airline={airline} />
        <div className="home panel--wide">
          <Suspense fallback={<div className="homemap mapview"><div className="mapview__loading">{t('map.loading')}</div></div>}>
            <HomeMap game={game} airline={airline} />
          </Suspense>
          <div className="home__todo">
            <TodoPanel key={airline.id} game={game} world={engineWorld} airline={airline} {...(isWide ? {} : { limit: 4 })} />
          </div>
        </div>
        <GoalPanel game={game} />

        <div className="panel--wide ops-tabs">
          <Segmented<OpsTab> look="tabs" label={t('overview.more')} value={shown} options={tabs.map((v) => ({ value: v, label: t(weekly && v === 'today' ? 'overview.tab.week' : `overview.tab.${v}`) }))} onChange={chooseTab} />
        </div>
        {shown === 'overview' && <OverviewTiles game={game} world={engineWorld} airline={airline} />}
        {shown === 'kpi' && (
          <Panel title={t('dashboard.title')} className="panel--wide">
            <Dashboard game={game} airline={airline} />
          </Panel>
        )}
        {shown === 'today' && engineWorld && (
          <>
            {weekly && <WeekOpsPanel game={game} world={engineWorld} airline={airline} />}
            {weekly && <WeekAheadPanel game={game} airline={airline} />}
            <Panel title={t('board.title')} className="panel--wide">
              <DeparturesBoard game={game} world={engineWorld} airline={airline} />
            </Panel>
            <ForecastPanel game={game} world={engineWorld} airline={airline} />
            <OccPanel game={game} world={engineWorld} airline={airline} />
          </>
        )}
        {shown === 'messages' && (
          <Panel title={t(messageKind === 'yours' ? 'ops.messagesTitle' : 'ops.newsTitle')} className="panel--wide">
            <Segmented<'yours' | 'news'>
              label={t('overview.tab.messages')}
              value={messageKind}
              options={[
                { value: 'yours', label: t('overview.messagesYours') },
                { value: 'news', label: t('overview.messagesNews') },
              ]}
              onChange={setMessageKind}
            />
            {messageKind === 'yours' ? (
              <GroupMessages game={game} airlineId={airline.id} world={world} />
            ) : (
              <MessageLog messages={game.messages.filter((m) => m.airlineId === null)} world={world} limit={12} grouped />
            )}
          </Panel>
        )}
        {shown === 'world' && engineWorld && game.world && (
          <Panel title={t('world.title')} className="panel--wide">
            <WorldPanel game={game} airline={airline} world={engineWorld} />
          </Panel>
        )}
        {shown === 'world' && game.reputation[airline.id] && (
          <Panel title={t('reputation.title')} className="panel--wide">
            <ReputationPanel rep={game.reputation[airline.id]!} />
          </Panel>
        )}
        {shown === 'world' && engineWorld && <ReviewsPanel game={game} world={engineWorld} airline={airline} />}
      </div>
    </div>
  );
}

/** The messages of the player's group (an own subsidiary's too, tagged with its code; Phase 11.3). */
function GroupMessages({ game, airlineId, world }: { game: GameState; airlineId: string; world: Parameters<typeof MessageLog>[0]['world'] }) {
  const ids = groupIds(game, airlineId);
  const set = new Set(ids);
  const tags = ids.length > 1 ? Object.fromEntries(ids.map((id) => [id, game.airlines[id]!.iata])) : undefined;
  return <MessageLog messages={game.messages.filter((m) => m.airlineId !== null && set.has(m.airlineId))} world={world} grouped {...(tags ? { tags } : {})} />;
}
