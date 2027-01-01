import type { ReactNode } from 'react';
import { DecidedBy } from '../management/DecidedBy';
import { useTranslation } from 'react-i18next';
import { Icon } from '../components/Icon';
import { StatusBar } from '../components/StatusBar';
import { PinnedRail } from '../pins/Pins';
import { AreaStrip } from '../components/AreaStrip';
import { AREAS, DESKTOP_NAV_BOTTOM, areaHref, areaOf, hrefFor, navItem, useRouteParam, type NavItem, type Route } from '../navigation';
import { CatchUpBanner } from '../game/AwayReport';
import { TodoBadge } from '../game/TodoBadge';

// Computer / tablet layout: an ops console with a navigation rail on the left
// (icon-only on narrow screens, see CSS), a status bar on top and the screen in the middle.
// The rail lists the areas of the game (plus the map); the screens of an area are in a strip above the screen.
export function DesktopShell({ route, children }: { route: Route; children: ReactNode }) {
  const { t } = useTranslation();
  const current = areaOf(route, useRouteParam('id'));
  const link = (key: string, href: string, icon: NavItem['icon'], label: string, active: boolean) => (
    <a key={key} href={href} className="rail__link" aria-current={active ? 'page' : undefined} title={label}>
      <Icon name={icon} />
      <span className="rail__label">{label}</span>
      {key === 'ops' && <TodoBadge />}
    </a>
  );
  const map = navItem('map');
  const areaLinks = AREAS.map((a) => link(a.id, areaHref(a), a.icon, t(a.labelKey), current?.id === a.id));
  // The map sits right under Ops: it is the screen people open most besides it.
  areaLinks.splice(1, 0, link('map', hrefFor('map'), map.icon, t(map.labelKey), route === 'map'));

  return (
    <div className="desktop">
      <nav className="rail" aria-label={t('nav.main')}>
        <div className="brand">
          <span className="brand__mark">
            <Icon name="fleet" size={20} />
          </span>
          <span className="brand__text">
            <span className="brand__name">{t('app.name')}</span>
            <span className="brand__tagline">{t('app.tagline')}</span>
          </span>
        </div>
        <div className="rail__group">{areaLinks}</div>
        <PinnedRail />
        <div className="rail__group rail__group--bottom">
          {DESKTOP_NAV_BOTTOM.map((item) => link(item.route, hrefFor(item.route), item.icon, t(item.labelKey), item.route === route))}
        </div>
      </nav>
      <div className="desktop__main">
        <StatusBar />
        <div className="subbar">
          <AreaStrip route={route} />
          <DecidedBy route={route} />
        </div>
        <main className="desktop__content">
          <CatchUpBanner />
          {children}
        </main>
      </div>
    </div>
  );
}
