import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Controls } from "./components/Controls";
import { Countdown } from "./components/Countdown";
import { Greeting } from "./components/Greeting";
import { Sky } from "./components/Sky";
import { Skyline } from "./components/Skyline";
import { C, Engine } from "./fireworks/engine";
import { Sound } from "./fireworks/sound";
import { getNewYear, readRecipient, YEAR_VIEW } from "./lib/util";

const FONTS = ['700 64px "Bodoni Moda"', 'italic 500 64px "Bodoni Moda"', '400 64px "Pinyon Script"', '500 16px "Jost"'];

export default function App() {
  const info = useMemo(() => getNewYear(), []);
  const to = useMemo(() => readRecipient(), []);
  const reduced = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const coarse = useMemo(() => window.matchMedia("(pointer: coarse)").matches, []);

  const sceneRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reflRef = useRef<HTMLCanvasElement>(null);
  const yearRef = useRef<SVGTextElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const soundRef = useRef<Sound | null>(null);
  const touched = useRef(false);

  const [run, setRun] = useState(0);
  const [started, setStarted] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [hint, setHint] = useState(false);

  /** Burst a shell whose sparks settle exactly over the SVG numerals. */
  const fireYear = useCallback(
    (rocket: boolean) => {
      const eng = engineRef.current;
      const svg = yearRef.current?.ownerSVGElement;
      if (!eng || !svg) return;
      const r = svg.getBoundingClientRect();
      if (!r.width) return;
      const s = r.width / YEAR_VIEW.w;
      eng.textShell(String(info.year), r.left + (YEAR_VIEW.w / 2) * s, r.top + YEAR_VIEW.baseline * s, YEAR_VIEW.font * s, rocket);
    },
    [info.year],
  );

  const playIntro = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.reset();
    eng.auto = false;
    eng.after(0.2, () => {
      eng.launchAt(0.15, 0.3, "peony", C.GOLD, C.CHAMP, 0.9);
      eng.launchAt(0.85, 0.26, "peony", C.GOLD, C.CHAMP, 0.9);
    });
    eng.after(0.75, () => fireYear(true));
    eng.after(3.2, () => eng.volley());
    eng.after(4.4, () => {
      eng.auto = true;
    });
  }, [fireYear]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const scene = sceneRef.current;
    if (!canvas || !scene) return;

    const sound = new Sound();
    const eng = new Engine(canvas, reflRef.current, {
      onBurst: (pan, power, crackle) => {
        sound.boom(pan, power);
        if (crackle) sound.crackle(pan);
      },
      onLaunch: (pan) => sound.launch(pan),
      onUser: () => {
        if (!touched.current) {
          touched.current = true;
          setHint(false);
        }
      },
    });
    soundRef.current = sound;
    engineRef.current = eng;
    eng.wishes = ["JOY", "HOPE", "PEACE", "LOVE", "HEALTH", "LUCK", "WONDER"];
    eng.setParallax(scene.querySelectorAll("[data-depth]"), !reduced && window.matchMedia("(pointer: fine)").matches);
    eng.start();

    let cancelled = false;
    const fonts = document.fonts
      ? Promise.all(FONTS.map((f) => document.fonts.load(f, "Happy New Year Anurag 0123456789"))).catch(() => undefined)
      : Promise.resolve();
    const timeout = new Promise((res) => window.setTimeout(res, 2500));
    void Promise.race([fonts, timeout]).then(() => {
      if (cancelled) return;
      setStarted(true);
      if (!reduced) playIntro();
    });

    return () => {
      cancelled = true;
      eng.destroy();
      sound.dispose();
      engineRef.current = null;
      soundRef.current = null;
    };
  }, [playIntro, reduced]);

  // gentle nudge to interact, shown once the opening has played
  useEffect(() => {
    if (!started) return;
    const show = window.setTimeout(() => {
      if (!touched.current) setHint(true);
    }, reduced ? 1200 : 7600);
    const hide = window.setTimeout(() => setHint(false), reduced ? 9000 : 16500);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(hide);
    };
  }, [started, reduced]);

  useEffect(() => {
    document.title = `Happy New Year ${info.year} from Anurag`;
  }, [info.year]);

  const markTouched = () => {
    touched.current = true;
    setHint(false);
  };

  const onFinale = useCallback(() => {
    markTouched();
    engineRef.current?.finale(() => fireYear(false));
  }, [fireYear]);

  const onReplay = useCallback(() => {
    markTouched();
    setRun((r) => r + 1);
    playIntro();
  }, [playIntro]);

  const onSound = useCallback(() => {
    const sound = soundRef.current;
    if (!sound) return;
    if (sound.enabled) {
      sound.disable();
      setSoundOn(false);
    } else if (sound.enable()) {
      setSoundOn(true);
      engineRef.current?.launchRandom();
    }
  }, []);

  const onArrive = useCallback(() => {
    setRun((r) => r + 1);
    playIntro();
    engineRef.current?.after(5, () => engineRef.current?.finale(() => fireYear(false)));
  }, [playIntro, fireYear]);

  // Space bar: a volley across the sky
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|BUTTON|A|SELECT)$/.test(t.tagName)) return;
      e.preventDefault();
      markTouched();
      engineRef.current?.volley();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const mode = reduced ? "still" : started ? "play" : "";

  return (
    <div ref={sceneRef} className={`scene ${mode}`}>
      <Sky />
      <canvas ref={canvasRef} className="fx" aria-label="Fireworks. Click or tap anywhere in the sky to launch one." role="img" />
      <div className="scrim" />
      <Skyline reflectionRef={reflRef} />

      <header className="topbar">
        <div className="brand reveal" style={{ ["--d" as string]: "0.5s" }}>
          <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
            <circle cx="20" cy="20" r="18.5" fill="rgba(8,10,28,0.7)" stroke="#f7d488" strokeWidth="1" />
            <circle cx="20" cy="20" r="15.5" fill="none" stroke="#f7d488" strokeWidth="0.5" strokeOpacity="0.55" />
            <text
              x="19.4"
              y="27"
              textAnchor="middle"
              fontFamily='"Bodoni Moda", Didot, Georgia, serif'
              fontStyle="italic"
              fontWeight="500"
              fontSize="20"
              fill="#fff1cf"
            >
              A
            </text>
          </svg>
          <div>
            <span className="brand-name">Anurag</span>
            <span className="brand-sub">New Year greeting</span>
          </div>
        </div>
        <Countdown info={info} onArrive={onArrive} />
      </header>

      <main className="stage" key={run}>
        <Greeting year={info.year} to={to} reduced={reduced} yearRef={yearRef} />
      </main>

      <p className={`hint ${hint ? "on" : ""}`} aria-hidden={!hint}>
        {coarse ? "Tap the sky to launch fireworks" : "Click anywhere in the sky to launch fireworks"}
      </p>

      <Controls soundOn={soundOn} onSound={onSound} onFinale={onFinale} onReplay={onReplay} />
    </div>
  );
}
