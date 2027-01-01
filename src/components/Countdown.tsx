import { useEffect, useRef, useState } from "react";
import type { NewYearInfo } from "../lib/util";

const pad = (n: number) => String(n).padStart(2, "0");

/** Live countdown to local midnight on 1 January. Fires `onArrive` exactly once when it lands. */
export function Countdown({ info, onArrive }: { info: NewYearInfo; onArrive: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  const fired = useRef(info.arrived);
  const cb = useRef(onArrive);
  cb.current = onArrive;

  useEffect(() => {
    if (info.arrived) return;
    let id = 0;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      if (t >= info.target) {
        if (!fired.current) {
          fired.current = true;
          cb.current();
        }
        return;
      }
      id = window.setTimeout(tick, 1000 - (t % 1000) + 4);
    };
    id = window.setTimeout(tick, 1000 - (Date.now() % 1000) + 4);
    return () => window.clearTimeout(id);
  }, [info]);

  const left = Math.max(0, info.target - now);
  if (info.arrived || left <= 0) {
    return (
      <p className="cd-here reveal" style={{ ["--d" as string]: "0.7s" }}>
        <span className="cd-dot" aria-hidden="true" />
        {info.year} is here
      </p>
    );
  }

  const s = Math.floor(left / 1000);
  const days = Math.floor(s / 86400);
  const cells: [string, string][] = [
    [String(days), "d"],
    [pad(Math.floor((s % 86400) / 3600)), "h"],
    [pad(Math.floor((s % 3600) / 60)), "m"],
    [pad(s % 60), "s"],
  ];

  return (
    <div
      className="countdown reveal"
      style={{ ["--d" as string]: "0.7s" }}
      role="timer"
      aria-label={`${days} days until ${info.year}`}
    >
      <span className="cd-label">{info.year} arrives in</span>
      <span className="cd-cells" aria-hidden="true">
        {cells.map(([n, u]) => (
          <span key={u} className="cd-cell">
            <span className="cd-num">{n}</span>
            <span className="cd-unit">{u}</span>
          </span>
        ))}
      </span>
    </div>
  );
}
