import { useEffect, useRef } from 'react';

/** Ends a scrolling list on a whole row: the list is made as tall as the rows that fit, never half a row more. */
export function useWholeRows<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current, panel = el?.parentElement;
    if (!el || !panel) return;
    const fit = () => {
      el.style.maxHeight = ''; // back to the space the panel gives it
      const top = el.scrollTop, room = el.clientHeight;
      if (el.scrollHeight <= room + 1) return;
      const ends = [...el.children].map((c) => (c as HTMLElement).offsetTop - el.offsetTop + (c as HTMLElement).offsetHeight - top);
      const last = Math.max(0, ...ends.filter((e) => e <= room + 1));
      if (last) el.style.maxHeight = `${last}px`;
      el.scrollTop = top;
    };
    fit();
    const size = new ResizeObserver(fit), rows = new MutationObserver(fit);
    size.observe(panel); rows.observe(panel, { childList: true, subtree: true });
    el.addEventListener('scrollend', fit);
    document.fonts?.ready.then(fit);
    return () => { size.disconnect(); rows.disconnect(); el.removeEventListener('scrollend', fit); };
  }, []);
  return ref;
}
