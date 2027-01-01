import { memo, useMemo } from "react";
import skyUrl from "../assets/sky.jpg";
import { mulberry32 } from "../lib/util";

const VW = 1600;
const VH = 720;

const dot = (x: number, y: number, r: number) =>
  `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`;

const sparkle = (x: number, y: number, s: number) =>
  `M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z`;

function makeStars() {
  const r = mulberry32(7919);
  const layers = [0, 1, 2].map(() => ({ white: "", blue: "", gold: "", sparkles: "" }));
  for (let i = 0; i < 260; i++) {
    const layer = layers[i % 3];
    const x = r() * VW;
    const y = Math.pow(r(), 1.35) * VH;
    const rad = Math.round((0.45 + Math.pow(r(), 3) * 1.25) * 10) / 10;
    const tone = r();
    const d = dot(x, y, rad);
    if (tone < 0.62) layer.white += d;
    else if (tone < 0.84) layer.blue += d;
    else layer.gold += d;
  }
  for (let i = 0; i < 11; i++) {
    const layer = layers[1 + (i % 2)];
    layer.sparkles += sparkle(Math.round(r() * VW), Math.round(r() * VH * 0.8), Math.round(5 + r() * 6));
  }
  return layers;
}

/** Static night sky: photo texture, vector stars on independent twinkle layers, and a crescent moon. */
export const Sky = memo(function Sky() {
  const layers = useMemo(makeStars, []);
  const cls = ["stars", "stars stars-a", "stars stars-b"];
  const depth = [5, 9, 13];
  return (
    <div className="sky" aria-hidden="true">
      <img className="sky-img" src={skyUrl} alt="" decoding="async" data-depth="4" draggable={false} />
      <div className="sky-shade" />
      {layers.map((l, i) => (
        <svg
          key={i}
          className={cls[i]}
          data-depth={depth[i]}
          viewBox={`0 0 ${VW} ${VH}`}
          preserveAspectRatio="xMidYMin slice"
        >
          <path d={l.white} fill="#ffffff" />
          <path d={l.blue} fill="#bcd6ff" />
          <path d={l.gold} fill="#ffe2ad" />
          {l.sparkles && <path d={l.sparkles} fill="#fff4d6" />}
        </svg>
      ))}
      <div className="moon" data-depth="18">
        <svg viewBox="0 0 120 120">
          <defs>
            <radialGradient id="moonGlow">
              <stop offset="0.28" stopColor="#fff1cf" stopOpacity="0.34" />
              <stop offset="0.6" stopColor="#f7d488" stopOpacity="0.1" />
              <stop offset="1" stopColor="#f7d488" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="moonFill" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#fffaf0" />
              <stop offset="1" stopColor="#f3d79a" />
            </linearGradient>
            <mask id="moonMask">
              <rect width="120" height="120" fill="#000" />
              <circle cx="60" cy="60" r="28" fill="#fff" />
              <circle cx="72" cy="52" r="25" fill="#000" />
            </mask>
          </defs>
          <circle cx="60" cy="60" r="60" fill="url(#moonGlow)" />
          <circle cx="60" cy="60" r="28" fill="#fff1cf" opacity="0.06" />
          <circle cx="60" cy="60" r="28" fill="url(#moonFill)" mask="url(#moonMask)" />
        </svg>
      </div>
      <span className="shoot" />
      <span className="shoot shoot-2" />
    </div>
  );
});
