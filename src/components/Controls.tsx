import type { ReactNode } from "react";

const Icon = ({ children }: { children: ReactNode }) => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

const icons = {
  spark: <path d="M12 2v6M12 16v6M2 12h6M16 12h6M5 5l4 4M15 15l4 4M19 5l-4 4M9 15l-4 4" />,
  soundOn: (
    <>
      <path d="M4 9.5v5h3.5L12 18V6L7.5 9.5H4z" />
      <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" />
    </>
  ),
  soundOff: (
    <>
      <path d="M4 9.5v5h3.5L12 18V6L7.5 9.5H4z" />
      <path d="M16 9.5l5 5M21 9.5l-5 5" />
    </>
  ),
  replay: (
    <>
      <path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5" />
      <path d="M4.5 4.5v4.6h4.6" />
    </>
  ),
};

interface Props {
  soundOn: boolean;
  onSound: () => void;
  onFinale: () => void;
  onReplay: () => void;
}

export function Controls({ soundOn, onSound, onFinale, onReplay }: Props) {
  return (
    <div className="controls">
      <div className="control-row reveal" style={{ ["--d" as string]: "0.7s" }}>
        <button type="button" className="ctl ctl-primary" onClick={onFinale}>
          <Icon>{icons.spark}</Icon>
          <span className="label-short">Finale</span>
          <span className="label-long">Grand finale</span>
        </button>
        <button
          type="button"
          className="ctl"
          onClick={onSound}
          aria-pressed={soundOn}
          aria-label="Sound"
          title={soundOn ? "Sound on" : "Sound off"}
        >
          <Icon>{soundOn ? icons.soundOn : icons.soundOff}</Icon>
        </button>
        <button type="button" className="ctl" onClick={onReplay} aria-label="Replay the opening" title="Replay the opening">
          <Icon>{icons.replay}</Icon>
        </button>
      </div>
    </div>
  );
}
