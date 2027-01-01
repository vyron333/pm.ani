import { useEffect, useRef } from "react";

// Each shape is drawn once to a small sprite, then stamped, which is much cheaper than redrawing paths.
function sprite(shape: string, color: string) {
  const c = document.createElement("canvas"); c.width = c.height = 32;
  const g = c.getContext("2d")!; g.fillStyle = g.strokeStyle = color; g.lineCap = "round";
  if (shape === "hearts") { g.beginPath(); g.moveTo(16, 28); g.bezierCurveTo(-8, 12, 6, -4, 16, 9); g.bezierCurveTo(26, -4, 40, 12, 16, 28); g.fill(); }
  else if (shape === "snowflakes") { g.lineWidth = 2; g.translate(16, 16); for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -14); g.moveTo(-4, -12); g.lineTo(0, -8); g.lineTo(4, -12); g.stroke(); g.rotate(Math.PI / 3); } }
  else if (shape === "stars") { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 6 : 15; g.lineTo(16 + r * Math.cos(a), 16 + r * Math.sin(a)); } g.fill(); }
  else if (shape === "rain") g.fillRect(0, 0, 32, 32);
  else { g.beginPath(); g.arc(16, 16, shape === "snow" ? 9 : 15, 0, 7); if (shape === "snow") { g.shadowColor = color; g.shadowBlur = 7; } g.fill(); }
  return c;
}
const SPEED: Record<string, number> = { stars: 22, dots: 28, snow: 40, snowflakes: 32, hearts: 30, rain: 650 };

export function Particles({ color, count, size: scale, speed, shape }: { color: string; count: number; size: number; speed: number; shape: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current, ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const image = sprite(shape, color), rain = shape === "rain", gap = rain ? 0 : 30;
    const dots = Array.from({ length: rain ? count * 2 : count }, () => ({ x: Math.random(), y: Math.random(), r: .8 + Math.random() * 2, v: .6 + Math.random() * .8, p: Math.random() * 6 }));
    let frame = 0, last = performance.now();
    const size = () => { canvas.width = innerWidth; canvas.height = innerHeight; };
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (now - last < gap || document.hidden) return;
      const dt = Math.min(now - last, 50) / 1000; last = now;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const d of dots) {
        const fall = (SPEED[shape] || 30) * d.v * speed * dt;
        d.y = (d.y + fall / canvas.height) % 1;
        if (rain) d.x = (d.x + fall * .12 / canvas.width) % 1;
        const x = d.x * canvas.width + (rain ? 0 : Math.sin(now / 1500 + d.p) * (shape === "dots" ? 8 : 18)), y = d.y * canvas.height, s = d.r * scale;
        ctx.globalAlpha = rain ? .35 : .2 + d.r / 6;
        ctx.setTransform(1, 0, rain ? .12 : 0, 1, x, y);
        if (rain) ctx.drawImage(image, 0, 0, Math.max(1, s * .6), s * 10);
        else {
          if (shape === "snowflakes" || shape === "stars") ctx.rotate(now / 2500 + d.p);
          const w = s * (shape === "dots" ? 3 : shape === "snow" ? 4.5 : 6);
          ctx.drawImage(image, -w / 2, -w / 2, w, w);
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      }
    };
    size(); addEventListener("resize", size); frame = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(frame); removeEventListener("resize", size); };
  }, [color, count, scale, speed, shape]);
  return <canvas ref={ref} className="particles" aria-hidden="true" />;
}
