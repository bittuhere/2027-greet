import { memo, useEffect, useMemo, useState, type RefObject } from "react";
import { mulberry32 } from "../lib/util";

const VW = 3200;
const VH = 260;
const TOWER = 1815;
const DOME = 1290;
const CLOCK_Y = 98;
const f = (n: number) => Math.round(n * 10) / 10;

/** Procedurally draws two depth layers of city as a handful of compact SVG paths. */
function generate() {
  const r = mulberry32(20270101);
  const R = (a: number, b: number) => a + (b - a) * r();

  // distant, hazy layer
  let far = "";
  let farWin = "";
  let x = -40;
  while (x < VW + 40) {
    const w = R(46, 116);
    const h = R(74, 182);
    const top = VH - h;
    const k = r();
    far += `M${f(x)} ${VH}V${f(top)}`;
    if (k < 0.24) {
      const inset = w * 0.2;
      const sh = R(12, 28);
      far += `H${f(x + inset)}V${f(top - sh)}H${f(x + w - inset)}V${f(top)}`;
    } else if (k < 0.36) {
      far += `L${f(x + w)} ${f(top - R(8, 24))}`;
    } else if (k < 0.5) {
      const cx = x + w * R(0.3, 0.7);
      far += `H${f(cx - 2)}V${f(top - R(22, 52))}h4V${f(top)}`;
    }
    far += `H${f(x + w)}V${VH}Z`;
    for (let wy = top + 10; wy < VH - 14; wy += 11) {
      for (let wx = x + 7; wx < x + w - 8; wx += 9) {
        if (r() < 0.15) farWin += `M${f(wx)} ${f(wy)}h3v4h-3z`;
      }
    }
    x += w + R(-4, 10);
  }

  // near layer
  let near = "";
  let winA = "";
  let winB = "";
  let winC = "";
  const beacons: [number, number][] = [[TOWER, 6]];
  x = -40;
  while (x < VW + 40) {
    if (x > TOWER - 46 && x < TOWER + 26) {
      x = TOWER + 28;
      continue;
    }
    if (x > DOME - 72 && x < DOME + 52) {
      x = DOME + 54;
      continue;
    }
    let w = R(58, 150);
    if (x <= TOWER - 46 && x + w > TOWER - 28) w = TOWER - 28 - x;
    if (x <= DOME - 72 && x + w > DOME - 54) w = DOME - 54 - x;
    const h = R(38, 132);
    const top = VH - h;
    const k = r();
    near += `M${f(x)} ${VH}V${f(top)}`;
    if (k < 0.2 && w > 40) {
      const inset = w * 0.16;
      const sh = R(8, 18);
      near += `H${f(x + inset)}V${f(top - sh)}H${f(x + w - inset)}V${f(top)}`;
    } else if (k < 0.34 && w > 50) {
      const tx = x + w * R(0.2, 0.55);
      near += `H${f(tx)}v-6h-2v-10h14v10h-2v6`;
    } else if (k < 0.5 && w > 30) {
      const ax = x + w * R(0.3, 0.7);
      const ah = R(18, 40);
      near += `H${f(ax - 1)}v${f(-ah)}h2v${f(ah)}`;
      if (h > 84) beacons.push([f(ax), f(top - ah)]);
    }
    near += `H${f(x + w)}V${VH}Z`;
    const lit = R(0.25, 0.62);
    for (let wy = top + 9; wy < VH - 12; wy += 13) {
      for (let wx = x + 7; wx < x + w - 10; wx += 11) {
        if (r() > lit) continue;
        const d = `M${f(wx)} ${f(wy)}h5v7h-5z`;
        const c = r();
        if (c < 0.58) winA += d;
        else if (c < 0.82) winB += d;
        else winC += d;
      }
    }
    x += w + (r() < 0.15 ? R(4, 14) : 0);
  }

  // clock tower
  const T = TOWER;
  near += `M${T - 22} ${VH}V74H${T - 26}V68H${T + 26}V74H${T + 22}V${VH}Z`;
  near += `M${T - 20} 68L${T} 22L${T + 20} 68Z`;
  near += `M${T - 1.2} 24V6h2.4V24Z`;
  winA += `M${T - 10} 126h5v13h-5zM${T + 5} 126h5v13h-5zM${T - 10} 152h5v13h-5zM${T + 5} 152h5v13h-5z`;

  // domed hall
  const D = DOME;
  near += `M${D - 52} ${VH}V172H${D + 52}V${VH}Z`;
  near += `M${D - 58} 172v-6H${D + 58}v6Z`;
  near += `M${D - 32} 166A32 32 0 0 1 ${D + 32} 166Z`;
  near += `M${D - 5} 136v-12h10v12Z`;
  near += `M${D - 1.2} 126v-16h2.4v16Z`;
  for (let i = 0; i < 7; i++) winA += `M${D - 44 + i * 13.6} 188h6v26h-6z`;
  beacons.push([D, 110]);

  // clock ticks
  let ticks = "";
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const r0 = i % 3 === 0 ? 10 : 11.4;
    ticks += `M${f(T + Math.sin(a) * r0)} ${f(CLOCK_Y - Math.cos(a) * r0)}L${f(T + Math.sin(a) * 12.8)} ${f(CLOCK_Y - Math.cos(a) * 12.8)}`;
  }

  // water ripples
  const rr = mulberry32(4242);
  let dark = "";
  let light = "";
  for (let i = 0; i < 90; i++) {
    const y = f(4 + Math.pow(rr(), 0.8) * 94);
    const len = 14 + rr() * 90 * (0.4 + y / 100);
    const sx = f(rr() * 1000 - len / 2);
    if (i % 5 === 0) light += `M${sx} ${y}h${f(len * 0.6)}`;
    else dark += `M${sx} ${y}h${f(len)}`;
  }

  return { far, farWin, near, winA, winB, winC, beacons, ticks, dark, light };
}

/** The tower clock shows the visitor's real local time. */
function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(id);
  }, []);
  const m = now.getMinutes() + now.getSeconds() / 60;
  const h = (now.getHours() % 12) + m / 60;
  return (
    <g stroke="#2a1a08" strokeLinecap="round">
      <line x1={TOWER} y1={CLOCK_Y + 2} x2={TOWER} y2={CLOCK_Y - 7} strokeWidth="2.1" transform={`rotate(${f(h * 30)} ${TOWER} ${CLOCK_Y})`} />
      <line x1={TOWER} y1={CLOCK_Y + 2.5} x2={TOWER} y2={CLOCK_Y - 11} strokeWidth="1.3" transform={`rotate(${f(m * 6)} ${TOWER} ${CLOCK_Y})`} />
      <circle cx={TOWER} cy={CLOCK_Y} r="1.5" fill="#2a1a08" stroke="none" />
    </g>
  );
}

export const Skyline = memo(function Skyline({ reflectionRef }: { reflectionRef: RefObject<HTMLCanvasElement | null> }) {
  const g = useMemo(generate, []);
  return (
    <div className="ground" aria-hidden="true">
      <div className="skyline">
        <svg className="city" data-depth="10" data-axis="x" viewBox={`0 0 ${VW} ${VH}`} preserveAspectRatio="xMidYMax slice">
          <path d={g.far} fill="#1a1846" />
          <path d={g.farWin} fill="#f4c684" opacity="0.5" />
        </svg>
        <div className="haze" />
        <svg className="city" data-depth="24" data-axis="x" viewBox={`0 0 ${VW} ${VH}`} preserveAspectRatio="xMidYMax slice">
          <defs>
            <radialGradient id="clockGlow">
              <stop offset="0.5" stopColor="#ffd98a" stopOpacity="0.55" />
              <stop offset="1" stopColor="#ffd98a" stopOpacity="0" />
            </radialGradient>
          </defs>
          <path d={g.near} fill="#060817" />
          <path d={g.winA} fill="#ffd78f" />
          <path className="win-flicker" d={g.winB} fill="#ffbf66" />
          <path d={g.winC} fill="#a9dcff" opacity="0.85" />
          {g.beacons.map(([bx, by], i) => (
            <circle key={i} className="beacon" cx={bx} cy={by} r="2.2" fill="#ff5a4a" style={{ animationDelay: `${-(i % 4) * 0.65}s` }} />
          ))}
          <circle cx={TOWER} cy={CLOCK_Y} r="27" fill="url(#clockGlow)" />
          <circle cx={TOWER} cy={CLOCK_Y} r="14.5" fill="#ffecbd" stroke="#a9772f" strokeWidth="1.2" />
          <path d={g.ticks} stroke="#6b4716" strokeWidth="0.9" fill="none" />
          <Clock />
        </svg>
      </div>
      <div className="water">
        <div className="city-reflect">
          <svg className="city" data-depth="24" data-axis="x" viewBox={`0 0 ${VW} ${VH}`} preserveAspectRatio="xMidYMax slice">
            <path d={g.winA + g.winB} fill="#ffd78f" />
            <path d={g.winC} fill="#a9dcff" />
            <circle cx={TOWER} cy={CLOCK_Y} r="14.5" fill="#ffecbd" />
          </svg>
        </div>
        <canvas ref={reflectionRef} className="reflection" />
        <svg className="ripples" viewBox="0 0 1000 100" preserveAspectRatio="none">
          <path d={g.dark} stroke="#03040d" strokeWidth="2" strokeOpacity="0.75" fill="none" vectorEffect="non-scaling-stroke" />
          <path d={g.light} stroke="#ffe2ad" strokeWidth="1" strokeOpacity="0.16" fill="none" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
    </div>
  );
});
