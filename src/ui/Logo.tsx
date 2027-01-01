/** The ORBIT mark and wordmark, painted with the current theme's accent. */
const tint = (amount: number, other: string) => `color-mix(in srgb, var(--ob-accent, #9b78f5) ${amount}%, ${other})`;
const accent = "var(--ob-accent, #9b78f5)";

export function Logo({ mark, className }: { mark?: boolean; className?: string }) {
  const id = mark ? "obm" : "obw";
  return <svg className={className} viewBox={mark ? "0 0 120 120" : "0 0 420 120"} role="img" aria-label="ORBIT">
    <defs>
      <linearGradient id={`${id}p`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff" /><stop offset=".48" style={{ stopColor: tint(40, "white") }} /><stop offset="1" style={{ stopColor: accent }} /></linearGradient>
      <clipPath id={`${id}c`}><circle cx="58" cy="59" r="27" /></clipPath>
    </defs>
    <g transform="translate(4 1)" fill="none">
      <ellipse cx="58" cy="59" rx="53" ry="17" transform="rotate(-24 58 59)" style={{ stroke: tint(70, "black") }} strokeWidth="8" opacity=".5" />
      <path d="M7 72c10 12 28 18 49 18 24 0 47-9 58-22" style={{ stroke: tint(75, "white") }} strokeWidth="7" strokeLinecap="round" />
      <circle cx="58" cy="59" r="27" fill={`url(#${id}p)`} />
      <path clipPath={`url(#${id}c)`} d="M28 48c16 9 39 9 61-2M27 62c18 9 41 8 63-4M33 76c15 4 32 2 48-6" style={{ stroke: tint(80, "black") }} strokeWidth="3" opacity=".6" />
      <path d="M13 45c15-12 38-19 61-16" stroke="#fff" strokeWidth="2" opacity=".75" />
      <path d="M8 69c-4-9-2-19 4-27" style={{ stroke: tint(60, "white") }} strokeWidth="6" strokeLinecap="round" />
    </g>
    {!mark && <><text x="132" y="78" style={{ fill: "var(--ob-text, #fff)" }} fontFamily="Arial,Helvetica,sans-serif" fontSize="56" fontWeight="800" letterSpacing="7">ORBIT</text>
      <path d="M136 91h179" style={{ stroke: accent }} strokeWidth="3" strokeLinecap="round" /></>}
  </svg>;
}
