import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { areaOf, hrefFor, navItem, useRoute, useRouteParam, type Route } from '../navigation';
import { RichText } from './Term';

/** Which guide a screen uses (texts under `help.screen.<key>`). */
function guideKey(route: Route): string {
  if (route === 'flights') return 'flight';
  return route;
}

const SECTIONS = ['what', 'read', 'good', 'next'] as const;

/**
 * The "?" button in the top bar: a short guide to the screen you are on (what it is for, how to read it, what good
 * looks like, the usual next step), opened as a panel you can close.
 */
export function ScreenHelpButton() {
  const { t, i18n } = useTranslation();
  const route = useRoute();
  const area = areaOf(route, useRouteParam('id'));
  const [open, setOpen] = useState(false);
  const key = guideKey(route);
  const has = i18n.exists(`help.screen.${key}.what`);

  // Close when the screen changes or Escape is pressed.
  useEffect(() => setOpen(false), [route]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [open]);

  if (!has) return null;
  const title = route === 'area' && area ? t(area.labelKey) : t(navItem(route).labelKey);
  return (
    <>
      <button type="button" className="helpbutton" onClick={() => setOpen(!open)} aria-expanded={open} title={t('help.button')} aria-label={t('help.button')}>
        ?
      </button>
      {open && (
        <div className="helpsheet" role="presentation" onClick={() => setOpen(false)}>
          <aside className="helpsheet__panel" role="dialog" aria-label={t('help.guideTitle', { screen: title })} onClick={(e) => e.stopPropagation()}>
            <div className="helpsheet__head">
              <h2>{t('help.guideTitle', { screen: title })}</h2>
              <button type="button" className="button button--small" onClick={() => setOpen(false)}>
                {t('help.close')}
              </button>
            </div>
            {SECTIONS.map((s) => {
              const k = `help.screen.${key}.${s}`;
              if (!i18n.exists(k)) return null;
              return (
                <section key={s} className="helpsheet__section">
                  <h3>{t(`help.section.${s}`)}</h3>
                  <p>
                    <RichText text={t(k)} />
                  </p>
                </section>
              );
            })}
            <a className="helpsheet__glossary" href={hrefFor('help')} onClick={() => setOpen(false)}>
              {t('help.allTerms')}
            </a>
          </aside>
        </div>
      )}
    </>
  );
}
