/**
 * The front of the binding: gold-tooled artwork in the room's own colours. A story rising out of an
 * open book, framed by an arch with climbing roses, a crescent moon and stars.
 */
const n = (v: number) => v.toFixed(1);

function Leaf({ x, y, turn, size = 1 }: { x: number; y: number; turn: number; size?: number }) {
  return (
    <g transform={`translate(${n(x)} ${n(y)}) rotate(${n(turn)}) scale(${size})`}>
      <path d="M0 0C3-5 9-5 13 0 9 5 3 5 0 0Z" fill="url(#foil)" stroke="none" />
      <path d="M2 0H10" stroke="var(--room-wall)" strokeWidth=".5" />
    </g>
  );
}

function Rose({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${r / 10})`}>
      {[0, 72, 144, 216, 288].map((a) => (
        <path key={a} d="M0 0C-9-3-8-12 0-11 8-12 9-3 0 0Z" transform={`rotate(${a})`} fill="var(--curtain)" strokeWidth="1" />
      ))}
      <circle r="5" fill="var(--curtain)" strokeWidth=".9" />
      <path d="M-2.5 0c0-3 5-3.5 5 0s-4 3.5-3.5 .5c.3-1.5 2-1.5 2-.3" strokeWidth=".8" />
    </g>
  );
}

const star = (x: number, y: number, r: number) =>
  `M${x} ${y - r}Q${x + r * 0.18} ${y - r * 0.18} ${x + r} ${y}Q${x + r * 0.18} ${y + r * 0.18} ${x} ${y + r}Q${x - r * 0.18} ${y + r * 0.18} ${x - r} ${y}Q${x - r * 0.18} ${y - r * 0.18} ${x} ${y - r}Z`;

/** Leaves along one side of the arch, turning with it. */
const VINE = [
  ...[238, 222, 206, 190, 174, 158, 142, 126].map((y, i) => ({ x: 31, y, turn: i % 2 ? -52 : -128 })),
  ...[192, 210, 228, 246, 264].map((deg, i) => {
    const a = (deg * Math.PI) / 180;
    return { x: 100 + 69 * Math.cos(a), y: 112 + 69 * Math.sin(a), turn: deg + 90 + (i % 2 ? 38 : -38) };
  }),
];

export function BookCoverDesign() {
  return (
    <svg className="book-swing-design" viewBox="0 0 200 320" preserveAspectRatio="xMidYMid meet" fill="none" stroke="url(#foil)" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round">
      <defs>
        <linearGradient id="foil" x1="0" y1="0" x2="200" y2="320" gradientUnits="userSpaceOnUse">
          {[55, 100, 45, 100, 60].map((strength, i) => (
            <stop key={i} offset={i / 4} style={{ stopColor: `color-mix(in srgb, var(--lamp-metal) ${strength}%, ${strength < 50 ? "#e8c67a" : "#94661f"})` }} />
          ))}
        </linearGradient>
      </defs>

      {/* borders: heavy rule, a run of beads, fine rule */}
      <rect x="4" y="4" width="192" height="312" rx="5" strokeWidth="2.6" />
      <rect x="10" y="10" width="180" height="300" rx="3" strokeWidth="2.2" strokeDasharray="0 5.2" />
      <rect x="16" y="16" width="168" height="288" rx="2" />
      {[
        [16, 16, 1, 1],
        [184, 16, -1, 1],
        [16, 304, 1, -1],
        [184, 304, -1, -1],
      ].map(([x, y, sx, sy]) => (
        <g key={`${x}-${y}`} transform={`translate(${x} ${y}) scale(${sx} ${sy})`}>
          <path d="M0 34C14 30 30 14 34 0M0 24C10 22 22 10 24 0M6 6c10-2 14 2 12 8s-9 5-8 0M6 6c-2 10 2 14 8 12" />
          <circle cx="6" cy="6" r="2.4" fill="url(#foil)" />
        </g>
      ))}

      {/* the arch */}
      <path d="M31 250V112a69 69 0 0 1 138 0v138Z" strokeWidth="1.8" />
      <path d="M38 244V112a62 62 0 0 1 124 0v132Z" strokeWidth=".7" />

      {/* light rising from the book */}
      {Array.from({ length: 17 }, (_, i) => {
        const a = Math.PI + (i * Math.PI) / 16;
        const far = i % 2 ? 46 : 58;
        return <path key={i} d={`M${n(100 + 24 * Math.cos(a))} ${n(190 + 24 * Math.sin(a))}L${n(100 + far * Math.cos(a))} ${n(190 + far * Math.sin(a))}`} strokeWidth=".7" opacity=".75" />;
      })}

      {/* night sky */}
      <path d="M107 66a19 19 0 1 0 13 30 15 15 0 0 1-13-30Z" fill="url(#foil)" />
      <path d={[star(70, 92, 7), star(134, 112, 6), star(64, 132, 4), star(121, 72, 3.5), star(84, 70, 3), star(139, 148, 3.5), star(100, 118, 5)].join("")} fill="url(#foil)" stroke="none" />
      {[[56, 108], [146, 92], [88, 104], [116, 132], [78, 146]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="1.1" fill="url(#foil)" stroke="none" />
      ))}

      {/* butterflies leaving the pages */}
      {[
        [68, 164, -20, 1],
        [133, 172, 24, 0.85],
      ].map(([x, y, turn, size]) => (
        <g key={x} transform={`translate(${x} ${y}) rotate(${turn}) scale(${size})`}>
          <path d="M0 0C-4-12-17-10-13-1-16 7-5 9 0 0ZM0 0C4-12 17-10 13-1 16 7 5 9 0 0Z" fill="var(--curtain)" />
          <path d="M0-4V6M0-4l-3-5M0-4l3-5" />
        </g>
      ))}

      {/* the open book */}
      <path d="M100 196c-14-12-33-13-50-7v34c17-6 36-5 50 7 14-12 33-13 50-7v-34c-17-6-36-5-50 7Z" fill="var(--room-wall)" strokeWidth="1.6" />
      <path d="M100 196v34M50 223l-4 2v5c19-5 39-3 54 5 15-8 35-10 54-5v-5l-4-2" />
      <path d="M59 197q17-4 32 4M59 205q17-4 32 4M59 213q17-4 32 4M141 197q-17-4-32 4M141 205q-17-4-32 4M141 213q-17-4-32 4" strokeWidth=".7" />

      {/* climbing roses, mirrored */}
      {[1, -1].map((side) => (
        <g key={side} transform={side === 1 ? undefined : "matrix(-1 0 0 1 200 0)"}>
          {VINE.map((leaf, i) => (
            <Leaf key={i} {...leaf} size={0.95} />
          ))}
          <Leaf x={38} y={250} turn={-170} size={1.3} />
          <Leaf x={46} y={256} turn={20} size={1.2} />
          <Rose x={33} y={249} r={13} />
          <Rose x={52} y={260} r={8} />
          <Rose x={31} y={150} r={7} />
          <Rose x={51} y={63} r={10} />
        </g>
      ))}
      <Rose x={100} y={43} r={11} />

      {/* ribbon */}
      <path d="M54 268h92l-7 10 7 10H54l7-10Z" fill="var(--room-wall)" strokeWidth="1.4" />
      <text x="100" y="281.5" textAnchor="middle" fill="url(#foil)" stroke="none" fontFamily='"Cormorant Garamond", Garamond, Georgia, serif' fontStyle="italic" fontWeight="700" fontSize="8.6">
        once upon a shelf
      </text>
      <path d={[star(100, 297, 4), star(88, 297, 2), star(112, 297, 2)].join("")} fill="url(#foil)" stroke="none" />
    </svg>
  );
}
