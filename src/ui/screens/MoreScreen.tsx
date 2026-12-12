import { useTranslation } from 'react-i18next';
import { Icon } from '../components/Icon';
import { AREAS, MOBILE_MORE_BOTTOM, areaHref, hrefFor, navItem } from '../navigation';

/** Phone only: the areas that don't fit into the five bottom tabs, each with its screens, then saves and settings. */
export function MoreScreen() {
  const { t } = useTranslation();
  const row = (key: string, href: string, icon: Parameters<typeof Icon>[0]['name'], label: string, strong = false) => (
    <li key={key}>
      <a className={`menu__item${strong ? ' menu__item--area' : ''}`} href={href}>
        <Icon name={icon} />
        <span>{label}</span>
        <span className="menu__chevron">
          <Icon name="chevron" size={18} />
        </span>
      </a>
    </li>
  );
  return (
    <div className="screen">
      {AREAS.filter((a) => a.id === 'commercial' || a.id === 'company' || a.id === 'world').map((a) => (
        <section key={a.id} className="menu-section">
          <h2 className="menu-section__title">{t(a.labelKey)}</h2>
          <ul className="menu">
            {row('overview', areaHref(a), a.icon, t('nav.overview'), true)}
            {a.screens.map((r) => row(r, hrefFor(r), navItem(r).icon, t(navItem(r).labelKey)))}
          </ul>
        </section>
      ))}
      <section className="menu-section">
        <h2 className="menu-section__title">{t('areas.game')}</h2>
        <ul className="menu">{MOBILE_MORE_BOTTOM.map((item) => row(item.route, hrefFor(item.route), item.icon, t(item.labelKey)))}</ul>
      </section>
    </div>
  );
}
