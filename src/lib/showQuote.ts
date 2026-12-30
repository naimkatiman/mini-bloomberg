/** On a phone the quote and chart sit in one column with the map, the watchlist and the wire, so a tap
 *  that changes the shown stock brings the quote card into view when it is out of sight. */
export function showQuote() {
  if (!matchMedia('(max-width: 900px)').matches) return;
  requestAnimationFrame(() => {
    const el = document.querySelector('.card');
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.top >= 52 && r.top < innerHeight * 0.6) return; // already in view, under the sticky top bar
    el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  });
}
