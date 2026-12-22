// Tabs release the page at either end. Carousels keep wheel movement in the
// row while it overflows, including the vertical part of diagonal gestures.
const attached = new WeakMap();
export function tabWheelScroll(list, { contain = false } = {}) {
  if (attached.has(list)) return attached.get(list);
  const wheel = (event) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || !event.deltaY) return;
    const horizontal = Math.abs(event.deltaX) >= Math.abs(event.deltaY);
    if (horizontal && !contain) return;
    const max = list.scrollWidth - list.clientWidth;
    if (max <= (contain ? 1 : 0)) return;
    if (contain) event.preventDefault();
    const style = getComputedStyle(list);
    const rtl = style.direction === 'rtl';
    const unit = event.deltaMode === 1 ? (parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.2 || 16) : event.deltaMode === 2 ? list.clientWidth : 1;
    const before = list.scrollLeft;
    // Horizontal input already has a physical direction, even in RTL.
    const delta = (horizontal ? event.deltaX : event.deltaY * (rtl ? -1 : 1)) * unit;
    const next = Math.max(rtl ? -max : 0, Math.min(rtl ? 0 : max, before + delta));
    if (Math.abs(next - before) < 0.01) return;
    list.scrollLeft = next;
    // Browsers may clamp to a fractional endpoint despite integer scrollWidth.
    if (!contain && Math.abs(list.scrollLeft - before) >= 0.01) event.preventDefault();
  };
  list.addEventListener('wheel', wheel, { passive: false });
  const action = { destroy() { list.removeEventListener('wheel', wheel); attached.delete(list); } };
  attached.set(list, action);
  return action;
}
