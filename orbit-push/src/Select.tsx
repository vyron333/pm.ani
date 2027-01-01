import { Children, isValidElement, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";

type Props = { value?: string | number; onChange: (e: { target: { value: string } }) => void; children: ReactNode; className?: string; disabled?: boolean; id?: string; "aria-label"?: string };

export function Select({ value, onChange, children, className = "", ...rest }: Props) {
  const options = Children.toArray(children).filter(isValidElement).map((c: any) => ({ value: String(c.props.value ?? c.props.children), label: c.props.children as ReactNode, text: [c.props.children].flat().join("") }));
  const selected = Math.max(0, options.findIndex(o => o.value === String(value)));
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [spot, setSpot] = useState({});
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const id = useId();

  const show = () => {
    const r = button.current!.getBoundingClientRect(), below = innerHeight - r.bottom - 12, up = below < 220 && r.top > below;
    setSpot({ left: Math.max(8, Math.min(r.left, innerWidth - Math.max(r.width, 180) - 8)), minWidth: Math.max(r.width, 180), maxHeight: Math.min(320, up ? r.top - 12 : below), ...(up ? { bottom: innerHeight - r.top + 6 } : { top: r.bottom + 6 }) });
    setActive(selected); setOpen(true); button.current!.focus();
  };
  const pick = (i: number) => { setOpen(false); if (options[i] && options[i].value !== String(value)) onChange({ target: { value: options[i].value } }); };

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => { if (!list.current?.contains(e.target as Node)) setOpen(false); };
    addEventListener("scroll", close, true); addEventListener("resize", close);
    return () => { removeEventListener("scroll", close, true); removeEventListener("resize", close); };
  }, [open]);
  useEffect(() => { if (open) list.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView?.({ block: "nearest" }); }, [open, active]);

  const key = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const moves: Record<string, number> = { ArrowDown: active + 1, ArrowUp: active - 1, Home: 0, End: options.length - 1 };
    if (e.key === "Tab") return setOpen(false);
    if (e.key === "Escape") { if (open) { e.stopPropagation(); setOpen(false); } return; }
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); return open ? pick(active) : show(); }
    if (e.key in moves) { e.preventDefault(); return open ? setActive(Math.max(0, Math.min(options.length - 1, moves[e.key]))) : show(); }
    if (e.key.length === 1) {
      e.stopPropagation(); e.preventDefault();
      typed.current = { text: (Date.now() - typed.current.at < 600 ? typed.current.text : "") + e.key.toLowerCase(), at: Date.now() };
      const found = options.findIndex(o => o.text.toLowerCase().startsWith(typed.current.text));
      if (found >= 0) open ? setActive(found) : pick(found);
    }
  };

  return <>
    <button {...rest} ref={button} type="button" className={`select-btn ${className}`} role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={id} aria-activedescendant={open ? `${id}-${active}` : undefined}
      onClick={() => open ? setOpen(false) : show()} onKeyDown={key} onBlur={() => setOpen(false)}>
      <span>{options[selected]?.label}</span><i aria-hidden="true">▾</i>
    </button>
    {open && createPortal(<div ref={list} id={id} role="listbox" className="select-list" style={spot} onMouseDown={e => e.preventDefault()}>
      {options.map((o, i) => <div key={o.value} id={`${id}-${i}`} data-i={i} role="option" aria-selected={i === selected} className={i === active ? "active" : ""} onMouseEnter={() => setActive(i)} onClick={e => { e.stopPropagation(); pick(i); }}><span>{o.label}</span>{i === selected && <b>✓</b>}</div>)}
    </div>, document.querySelector(".app") || document.body)}
  </>;
}
