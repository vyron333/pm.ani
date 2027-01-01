import { useEffect, useRef, useState, type ReactNode } from "react";

/** A titled horizontal carousel with arrow buttons that appear only when there is somewhere to go. */
export function Shelf({ title, note, action, children, wide }: { title: string; note?: string; action?: ReactNode; children: ReactNode; wide?: boolean }) {
  const row = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ left: false, right: false });
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const update = () => setEdge({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
    update();
    el.addEventListener("scroll", update, { passive: true });
    const size = new ResizeObserver(update); size.observe(el);
    const content = new MutationObserver(update); content.observe(el, { childList: true, subtree: true });
    return () => { el.removeEventListener("scroll", update); size.disconnect(); content.disconnect(); };
  }, []);
  const move = (dir: number) => row.current?.scrollBy({ left: dir * row.current.clientWidth * .85, behavior: "smooth" });
  return <section className="ob-shelf">
    <header><div><h2>{title}</h2>{note && <p>{note}</p>}</div>
      <div className="ob-shelf-tools">{action}
        <button aria-label={`Scroll ${title} back`} disabled={!edge.left} onClick={() => move(-1)}>‹</button>
        <button aria-label={`Scroll ${title} forward`} disabled={!edge.right} onClick={() => move(1)}>›</button>
      </div></header>
    <div ref={row} className={`ob-shelf-row ${wide ? "wide" : ""}`}>{children}</div>
  </section>;
}
