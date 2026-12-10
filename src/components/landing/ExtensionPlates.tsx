import type { ReactElement } from "react";

const LINE = "#3d3a35";
const SOFT = "#2a2825";
const INK = "#5d5850";
const BONE = "rgba(237, 234, 228, 0.16)";

/** Clean placeholder plates in the neutral ramp until real screenshots exist. */
function StudioPlate() {
  const lanes = [
    [18, 70, 132, 38],
    [96, 44, 180, 54],
    [40, 120, 150, 70],
    [130, 60, 30, 96],
  ];
  return (
    <>
      {lanes.map(([a, b, c, d], i) => {
        const y = 26 + i * 36;
        return (
          <g key={i}>
            <line x1="24" y1={y + 12} x2="288" y2={y + 12} stroke={SOFT} />
            <rect x={24 + (a! % 60)} y={y} width={b! + 40} height="24" rx="5" fill={SOFT} stroke={LINE} />
            <rect x={150 + (d! % 40)} y={y} width={c! * 0.6 + 30} height="24" rx="5" fill={SOFT} stroke={LINE} />
            {Array.from({ length: 14 }, (_, k) => {
              const h = 4 + ((k * 7 + i * 5) % 13);
              return <rect key={k} x={34 + (a! % 60) + k * 6} y={y + 12 - h / 2} width="2" height={h} rx="1" fill={INK} />;
            })}
          </g>
        );
      })}
      <line x1="176" y1="16" x2="176" y2="168" stroke={BONE} />
    </>
  );
}

function CinemaPlate() {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(${24 + i * 90} 22)`}>
          <rect width="82" height="56" rx="6" fill={SOFT} stroke={LINE} />
          <polyline points="6,48 24,26 36,36 52,16 76,48" fill="none" stroke={INK} strokeWidth="1.5" />
        </g>
      ))}
      <rect x="24" y="100" width="264" height="18" rx="4" fill={SOFT} stroke={LINE} />
      <rect x="24" y="126" width="180" height="18" rx="4" fill={SOFT} stroke={LINE} />
      <rect x="210" y="126" width="78" height="18" rx="4" fill={SOFT} stroke={LINE} />
      <line x1="150" y1="92" x2="150" y2="156" stroke={BONE} strokeWidth="1.5" />
    </>
  );
}

function ResearchPlate() {
  return (
    <>
      <rect x="24" y="18" width="180" height="150" rx="8" fill={SOFT} stroke={LINE} />
      <rect x="40" y="34" width="110" height="8" rx="4" fill={INK} />
      {[56, 70, 84, 112, 126, 140].map((y, i) => (
        <rect key={y} x="40" y={y} width={i % 3 === 2 ? 96 : 148} height="5" rx="2.5" fill={LINE} />
      ))}
      <rect x="36" y="94" width="156" height="14" rx="3" fill={BONE} />
      <rect x="40" y="98" width="130" height="5" rx="2.5" fill={INK} />
      {[22, 66, 110].map((y) => (
        <g key={y} transform={`translate(216 ${y})`}>
          <rect width="72" height="36" rx="6" fill={SOFT} stroke={LINE} />
          <rect x="10" y="10" width="40" height="5" rx="2.5" fill={INK} />
          <rect x="10" y="21" width="28" height="4" rx="2" fill={LINE} />
        </g>
      ))}
    </>
  );
}

function OpticsPlate() {
  const blades = Array.from({ length: 6 }, (_, i) => (i * Math.PI) / 3);
  return (
    <>
      <circle cx="96" cy="88" r="56" fill={SOFT} stroke={LINE} />
      <circle cx="96" cy="88" r="22" fill="none" stroke={INK} />
      {blades.map((a, i) => (
        <line
          key={i}
          x1={96 + Math.cos(a) * 22}
          y1={88 + Math.sin(a) * 22}
          x2={96 + Math.cos(a + 0.9) * 56}
          y2={88 + Math.sin(a + 0.9) * 56}
          stroke={LINE}
        />
      ))}
      <rect x="176" y="40" width="112" height="96" rx="8" fill={SOFT} stroke={LINE} />
      <path d="M186 124 C 200 120, 206 70, 222 76 S 246 116, 258 92 S 274 60, 280 124 Z" fill={BONE} stroke={INK} />
    </>
  );
}

function StudyPlate() {
  return (
    <>
      <rect x="70" y="40" width="190" height="112" rx="10" fill={SOFT} stroke={LINE} transform="rotate(-4 165 96)" />
      <rect x="62" y="34" width="190" height="112" rx="10" fill={SOFT} stroke={LINE} transform="rotate(3 157 90)" />
      <rect x="56" y="30" width="190" height="112" rx="10" fill="#1d1c19" stroke={LINE} />
      <rect x="76" y="52" width="120" height="8" rx="4" fill={INK} />
      <rect x="76" y="72" width="150" height="5" rx="2.5" fill={LINE} />
      <rect x="76" y="84" width="96" height="5" rx="2.5" fill={LINE} />
      <rect x="76" y="114" width="60" height="16" rx="5" fill={BONE} />
    </>
  );
}

function LedgerPlate() {
  const rows = [0.82, 0.46, 0.64, 0.3, 0.55];
  return (
    <>
      {rows.map((v, i) => (
        <g key={i} transform={`translate(24 ${22 + i * 22})`}>
          <rect width="64" height="5" rx="2.5" y="6" fill={LINE} />
          <rect x="96" y="3" width={v * 100} height="11" rx="3" fill={i === 0 ? BONE : SOFT} stroke={LINE} />
          <rect x="224" y="6" width="40" height="5" rx="2.5" fill={INK} />
        </g>
      ))}
      <line x1="24" y1="140" x2="288" y2="140" stroke={SOFT} />
      <polyline points="24,160 70,150 116,154 162,138 208,142 254,128 288,132" fill="none" stroke={INK} strokeWidth="1.5" />
    </>
  );
}

export const EXTENSION_PLATES: Record<string, () => ReactElement> = {
  Studio: StudioPlate,
  Cinema: CinemaPlate,
  Research: ResearchPlate,
  Optics: OpticsPlate,
  Study: StudyPlate,
  Ledger: LedgerPlate,
};
