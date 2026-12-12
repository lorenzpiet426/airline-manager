import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TERMS, TERM_GROUPS } from '../help/glossary';
import { RichText } from '../help/Term';
import { useRouteParam } from '../navigation';

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** The glossary: every airline term in plain words, grouped, searchable; `?term=` jumps to one. */
export function HelpScreen() {
  const { t } = useTranslation();
  const wanted = useRouteParam('term');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!wanted) return;
    setQuery('');
    // Wait for the list to render, then bring the term into view.
    const timer = window.setTimeout(() => document.getElementById(`term-${wanted}`)?.scrollIntoView({ block: 'start' }), 50);
    return () => window.clearTimeout(timer);
  }, [wanted]);

  const ids = useMemo(() => {
    const q = fold(query.trim());
    return Object.keys(TERMS).filter((id) => {
      if (!q) return true;
      const text = ['name', 'short', 'real'].map((f) => t(`help.terms.${id}.${f}`)).join(' ');
      return fold(text).includes(q);
    });
  }, [query, t]);

  return (
    <div className="screen screen--narrow">
      <div>
        <h1 className="screen__title">{t('help.title')}</h1>
        <p className="area__intro">{t('help.intro')}</p>
      </div>
      <input className="input" type="search" value={query} placeholder={t('help.search')} onChange={(e) => setQuery(e.target.value)} aria-label={t('help.search')} />
      {ids.length === 0 && <p>{t('help.noMatch')}</p>}
      {TERM_GROUPS.map((group) => {
        const list = ids.filter((id) => TERMS[id] === group).sort((a, b) => t(`help.terms.${a}.name`).localeCompare(t(`help.terms.${b}.name`)));
        if (!list.length) return null;
        return (
          <section key={group} className="glossary">
            <h2 className="area__heading">{t(`help.group.${group}`)}</h2>
            <dl className="glossary__list">
              {list.map((id) => (
                <div key={id} id={`term-${id}`} className={`glossary__item${id === wanted ? ' glossary__item--wanted' : ''}`}>
                  <dt>{t(`help.terms.${id}.name`)}</dt>
                  <dd>
                    <p>
                      <RichText text={t(`help.terms.${id}.short`)} />
                    </p>
                    <p className="glossary__real">
                      <RichText text={t(`help.terms.${id}.real`)} />
                    </p>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        );
      })}
    </div>
  );
}
