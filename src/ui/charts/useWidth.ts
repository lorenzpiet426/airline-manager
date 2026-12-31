import { useLayoutEffect, useRef, useState } from 'react';

/** The width an element really has, so that a drawing in it is never stretched. */
export function useWidth<E extends HTMLElement>(first: number, least = 120) {
  const ref = useRef<E>(null);
  const [width, setWidth] = useState(first);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => el.clientWidth > 0 && setWidth(Math.max(least, el.clientWidth));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [least]);
  return [ref, width] as const;
}
