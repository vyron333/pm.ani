import { useEffect, useRef } from "react";

export function Particles({ color, count, size: scale, speed }: { color: string; count: number; size: number; speed: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current, ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const dots = Array.from({ length: count }, () => ({ x: Math.random(), y: Math.random(), r: .8 + Math.random() * 2, v: 12 + Math.random() * 28, p: Math.random() * 6 }));
    let frame = 0, last = performance.now();
    const size = () => { canvas.width = innerWidth; canvas.height = innerHeight; };
    const draw = (now: number) => {
      const dt = Math.min(now - last, 50) / 1000; last = now;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = color;
      for (const d of dots) {
        d.y = (d.y + d.v * speed * dt / canvas.height) % 1;
        ctx.globalAlpha = .15 + d.r / 7;
        ctx.beginPath(); ctx.arc(d.x * canvas.width + Math.sin(now / 1800 + d.p) * 14, d.y * canvas.height, d.r * scale, 0, 7); ctx.fill();
      }
      frame = requestAnimationFrame(draw);
    };
    size(); addEventListener("resize", size); frame = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(frame); removeEventListener("resize", size); };
  }, [color, count, scale, speed]);
  return <canvas ref={ref} className="particles" aria-hidden="true" />;
}
