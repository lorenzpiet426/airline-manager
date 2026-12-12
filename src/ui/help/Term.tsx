import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { hrefFor } from '../navigation';
import { isTerm } from './glossary';

/**
 * An airline term with a dotted underline: tap (or hover on a computer) shows what it means in plain words and how
 * real airlines use it, with a link to the glossary.
 */
export function Term({ id, children }: { id: string; children?: ReactNode }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number; above: boolean } | null>(null);
  const ref = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLSpanElement>(null);
  const hoverTimer = useRef<number | undefined>(undefined);

  const place = () => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const width = Math.min(320, window.innerWidth - 24);
    const left = Math.max(12, Math.min(r.left, window.innerWidth - width - 12));
    const above = r.bottom > window.innerHeight * 0.6;
    setPos({ left, top: above ? r.top - 8 : r.bottom + 8, above });
  };

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      const target = e.target as Node;
      if (ref.current?.contains(target) || pop.current?.contains(target)) return;
      setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const hide = () => setOpen(false);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', esc);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, [open]);

  if (!isTerm(id)) return <>{children}</>;
  const show = () => {
    place();
    setOpen(true);
  };
  const hoverable = () => window.matchMedia('(hover: hover)').matches;

  return (
    <>
      <button
        ref={ref}
        type="button"
        className="term"
        aria-expanded={open}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (open) setOpen(false);
          else show();
        }}
        onMouseEnter={() => {
          if (!hoverable()) return;
          window.clearTimeout(hoverTimer.current);
          hoverTimer.current = window.setTimeout(show, 350);
        }}
        onMouseLeave={() => window.clearTimeout(hoverTimer.current)}
      >
        {children ?? t(`help.terms.${id}.name`)}
      </button>
      {open && pos && (
        <span
          ref={pop}
          role="dialog"
          aria-label={t(`help.terms.${id}.name`)}
          className={`term-pop${pos.above ? ' term-pop--above' : ''}`}
          style={{ left: pos.left, top: pos.top }}
        >
          <span className="term-pop__name">{t(`help.terms.${id}.name`)}</span>
          <span className="term-pop__text">{t(`help.terms.${id}.short`)}</span>
          <span className="term-pop__real">{t(`help.terms.${id}.real`)}</span>
          <a className="term-pop__more" href={hrefFor('help', { term: id })} onClick={() => setOpen(false)}>
            {t('help.inGlossary')}
          </a>
        </span>
      )}
    </>
  );
}

/**
 * Text with marked terms: `[[loadFactor]]` shows the term's name, `[[loadFactor|full]]` shows "full"; both open the
 * explanation. Used for help texts and card texts so terms can be explained anywhere.
 */
export function RichText({ text }: { text: string }) {
  const parts = text.split(/(\[\[[^\]]+\]\])/g);
  return (
    <>
      {parts.map((part, i) => {
        const m = /^\[\[([^\]|]+)(?:\|([^\]]+))?\]\]$/.exec(part);
        if (!m) return <Fragment key={i}>{part}</Fragment>;
        return (
          <Term key={i} id={m[1]!}>
            {m[2]}
          </Term>
        );
      })}
    </>
  );
}
