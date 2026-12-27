import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { zoomAt, type Size, type View } from './view';

/** Keeps a canvas measured, and pans and zooms it with the wheel or trackpad. */
export function useViewport(
  host: RefObject<HTMLElement | null>,
  view: View,
  onView: (view: View) => void,
  onSize: (size: Size) => void,
): void {
  const latest = useRef({ view, onView, onSize });
  useLayoutEffect(() => {
    latest.current = { view, onView, onSize };
  });

  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    const measure = () =>
      latest.current.onSize({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [host]);

  // React attaches wheel listeners as passive, which can't stop the page from zooming.
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const { view: v, onView: change } = latest.current;
      const box = el.getBoundingClientRect();
      const unit = e.deltaMode === 1 ? 16 : 1;
      const at = { x: e.clientX - box.left, y: e.clientY - box.top };
      const next =
        e.ctrlKey || e.metaKey
          ? zoomAt(v, at, Math.exp(-e.deltaY * unit * 0.01))
          : {
              ...v,
              x: v.x - (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * unit,
              y: v.y - (e.shiftKey && !e.deltaX ? 0 : e.deltaY) * unit,
            };
      latest.current.view = next;
      change(next);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [host]);
}
