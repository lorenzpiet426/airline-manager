import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * An explanation under a heading or a table (2026-12-31): longer ones show two lines and open with "more", so the
 * figures come first. Texts with a link or a button in them are always shown in full.
 */
export function Note({ children, className = '' }: { children: ReactNode; className?: string }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || open) return;
    const measure = () => {
      if (el.clientHeight === 0) return; // not on screen (a closed part of the page)
      const line = parseFloat(getComputedStyle(el).lineHeight) || 20;
      const fixed = el.querySelector('a, button:not(.term), input, select') !== null;
      // One line more than two isn't worth a button.
      setLong(!fixed && el.scrollHeight > line * 3.5);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [open, children]);

  return (
    <>
      <p ref={ref} className={`small muted note ${long && !open ? 'note--cut' : ''} ${className}`}>
        {children}
      </p>
      {long && (
        <button type="button" className="note__more" aria-expanded={open} onClick={() => setOpen(!open)}>
          {t(open ? 'common.less' : 'common.more')}
        </button>
      )}
    </>
  );
}
