import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { areaOf, hrefFor, listOf, navItem, useRouteParam, type Route } from '../navigation';

/**
 * The screens of the area you are in, as a strip at the top: the area's overview first, then each screen.
 * Not shown on the Ops screens, the map and the screens that belong to no area (saves, settings …).
 */
export function AreaStrip({ route }: { route: Route }) {
  const { t } = useTranslation();
  const param = useRouteParam('id');
  const area = areaOf(route, param);
  const ref = useRef<HTMLElement>(null);
  // On a phone the strip scrolls sideways: keep the screen you are on in view.
  useEffect(() => {
    const strip = ref.current;
    const current = strip?.querySelector<HTMLElement>('[aria-current="page"]');
    if (strip && current) strip.scrollLeft = current.offsetLeft - (strip.clientWidth - current.offsetWidth) / 2;
  }, [route, area?.id]);
  if (!area || area.id === 'ops') return null;
  const links: { key: string; href: string; label: string; current: boolean }[] = [
    { key: 'overview', href: hrefFor('area', { id: area.id }), label: t('nav.overview'), current: route === 'area' },
    ...area.screens.map((r) => ({ key: r, href: hrefFor(r), label: t(navItem(r).labelKey), current: r === listOf(route) })),
  ];
  return (
    <nav ref={ref} className="areastrip" aria-label={t(area.labelKey)}>
      <span className="areastrip__area">{t(area.labelKey)}</span>
      {links.map((l) => (
        <a key={l.key} href={l.href} className="areastrip__link" aria-current={l.current ? 'page' : undefined}>
          {l.label}
        </a>
      ))}
    </nav>
  );
}
