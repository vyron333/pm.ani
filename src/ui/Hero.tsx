import { useRef, useState, type ReactNode } from "react";

/** Slides the outgoing banner out as the next one slides in. */
export function Hero({ index, direction, slide, onSwipe }: { index: number; direction: number; slide: (i: number, current: boolean) => ReactNode; onSwipe: (step: 1 | -1) => void }) {
  const startX = useRef(0);
  const [state, setState] = useState({ index, previous: -1 });
  if (state.index !== index) setState({ index, previous: state.index });
  return <article className="featured-hero ob-hero" style={{ ["--dir" as string]: direction }}
    onTouchStart={e => { startX.current = e.touches[0].clientX; }}
    onTouchEnd={e => { const moved = e.changedTouches[0].clientX - startX.current; if (Math.abs(moved) > 50) onSwipe(moved < 0 ? 1 : -1); }}>
    {state.previous >= 0 && <div key={state.previous} className="ob-slide out" aria-hidden="true" inert onAnimationEnd={e => { if (e.target === e.currentTarget) setState(s => ({ ...s, previous: -1 })); }}>{slide(state.previous, false)}</div>}
    <div key={state.index} className={`ob-slide ${state.previous >= 0 ? "in" : ""}`}>{slide(state.index, true)}</div>
  </article>;
}
