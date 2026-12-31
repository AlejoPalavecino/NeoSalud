"use client";

import { useEffect, useRef } from "react";

// Cartel flotante de los gráficos: con mouse, dedo o teclado, sobre cualquier marca con data-tip. El
// mismo texto está en su aria-label o en la tabla del gráfico.
export function ChartTips() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current!;
    const target = (e: Event) => (e.target instanceof Element ? e.target.closest("[data-tip]") : null);
    const hide = () => {
      el.hidden = true;
    };
    const show = (mark: Element, x?: number, y?: number) => {
      el.textContent = mark.getAttribute("data-tip");
      el.hidden = false;
      const r = mark.getBoundingClientRect();
      const left = (x ?? r.left + r.width / 2) - el.offsetWidth / 2;
      el.style.left = `${Math.max(8, Math.min(left, window.innerWidth - el.offsetWidth - 8))}px`;
      el.style.top = `${Math.max(8, (y ?? r.top) - el.offsetHeight - 12)}px`;
    };
    const onMove = (e: PointerEvent) => {
      const mark = target(e);
      if (mark) show(mark, e.clientX, e.clientY);
      else hide();
    };
    const onFocus = (e: FocusEvent) => {
      const mark = target(e);
      if (mark?.matches(":focus-visible")) show(mark);
      else hide();
    };
    document.addEventListener("pointermove", onMove);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("scroll", hide, true);
    return () => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("scroll", hide, true);
    };
  }, []);
  return <div id="db-tip" ref={box} hidden aria-hidden="true" />;
}
