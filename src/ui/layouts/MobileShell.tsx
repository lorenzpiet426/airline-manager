import type { ReactNode } from 'react';
import { DecidedBy } from '../management/DecidedBy';
import { useTranslation } from 'react-i18next';
import { Icon } from '../components/Icon';
import { Clocks, GameClock } from '../components/StatusBar';
import { SimControls } from '../components/SimControls';
import { AirlineSwitcher } from '../components/AirlineSwitcher';
import { AreaStrip } from '../components/AreaStrip';
import { PinButton } from '../pins/Pins';
import { SearchButton } from '../search/SearchDialog';
import { ScreenHelpButton } from '../help/ScreenHelp';
import { useGame } from '../../game/store';
import { areaById, areaHref, areaOf, hrefFor, navItem, useRouteParam, type Route } from '../navigation';
import { CatchUpBanner } from '../game/AwayReport';
import { TodoBadge } from '../game/TodoBadge';

type Tab = 'ops' | 'map' | 'network' | 'fleet' | 'more';

// Phone layout: compact header on top, content in the middle, tab bar at the bottom
// where your thumb reaches it. Respects the iPhone notch and home indicator (safe areas).
// Tabs: Ops, Map, the Network and Fleet areas, and More (the other areas, saves, settings).
export function MobileShell({ route, children }: { route: Route; children: ReactNode }) {
  const { t } = useTranslation();
  const area = areaOf(route, useRouteParam('id'));
  const game = useGame();
  const active: Tab = route === 'map' ? 'map' : area?.id === 'ops' || area?.id === 'network' || area?.id === 'fleet' ? area.id : route === 'new' ? 'ops' : 'more';
  const title = route === 'area' && area ? t(area.labelKey) : t(navItem(route).labelKey);
  const tabs: { id: Tab; href: string; icon: Parameters<typeof Icon>[0]['name']; label: string }[] = [
    { id: 'ops', href: hrefFor('ops'), icon: 'ops', label: t('nav.ops') },
    { id: 'map', href: hrefFor('map'), icon: 'map', label: t('nav.map') },
    { id: 'network', href: areaHref(areaById('network')!), icon: 'network', label: t('nav.network') },
    { id: 'fleet', href: areaHref(areaById('fleet')!), icon: 'fleet', label: t('nav.fleet') },
    { id: 'more', href: hrefFor('more'), icon: 'more', label: t('nav.more') },
  ];

  return (
    <div className="mobile">
      <header className="mobile__header">
        <span className="mobile__title">{title}</span>
        {game ? <GameClock compact /> : <Clocks compact />}
        <SearchButton compact />
        <PinButton />
        <ScreenHelpButton />
      </header>
      <AirlineSwitcher compact />
      <AreaStrip route={route} />
      <main className="mobile__content">
        <CatchUpBanner />
        <DecidedBy route={route} />
          {children}
      </main>
      {/* "End week" (or the speed buttons) always in reach of the thumb (2026-12-28). */}
      {game && route !== 'new' && game.options.timeMode !== 'realclock' && (
        <div className="timebar">
          <SimControls compact />
        </div>
      )}
      <nav className="tabbar" aria-label={t('nav.main')}>
        {tabs.map((tab) => (
          <a key={tab.id} href={tab.href} className="tabbar__tab" aria-current={tab.id === active ? 'page' : undefined}>
            <Icon name={tab.icon} />
            <span>{tab.label}</span>
            {tab.id === 'ops' && <TodoBadge />}
          </a>
        ))}
      </nav>
    </div>
  );
}
