import { useEffect, useState, type CSSProperties, type RefObject } from "react";
import { YEAR_VIEW } from "../lib/util";

const GREETINGS: { label: string; lang: string; text: string }[] = [
  { label: "Hindi", lang: "hi", text: "नया साल मुबारक हो" },
  { label: "Spanish", lang: "es", text: "Feliz Año Nuevo" },
  { label: "French", lang: "fr", text: "Bonne Année" },
  { label: "Japanese", lang: "ja", text: "明けましておめでとう" },
  { label: "German", lang: "de", text: "Frohes neues Jahr" },
  { label: "Arabic", lang: "ar", text: "سنة جديدة سعيدة" },
  { label: "Portuguese", lang: "pt", text: "Feliz Ano Novo" },
  { label: "Chinese", lang: "zh", text: "新年快乐" },
  { label: "Bengali", lang: "bn", text: "শুভ নববর্ষ" },
  { label: "Italian", lang: "it", text: "Felice Anno Nuovo" },
  { label: "Russian", lang: "ru", text: "С Новым годом" },
  { label: "Korean", lang: "ko", text: "새해 복 많이 받으세요" },
  { label: "Swahili", lang: "sw", text: "Heri ya Mwaka Mpya" },
  { label: "Tamil", lang: "ta", text: "புத்தாண்டு வாழ்த்துகள்" },
  { label: "Turkish", lang: "tr", text: "Mutlu Yıllar" },
  { label: "Dutch", lang: "nl", text: "Gelukkig Nieuwjaar" },
];

const WORDS = ["Happy", "New", "Year"];
const v = (vars: Record<string, string | number>) => vars as CSSProperties;

interface Props {
  year: number;
  to: string;
  reduced: boolean;
  yearRef: RefObject<SVGTextElement | null>;
}

export function Greeting({ year, to, reduced, yearRef }: Props) {
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setIdx((i) => (i + 1) % GREETINGS.length), reduced ? 5200 : 2900);
    return () => window.clearInterval(id);
  }, [reduced]);

  const g = GREETINGS[idx];
  const digits = String(year).split("");
  let li = 0;

  return (
    <>
      <p className="kicker reveal" style={v({ "--d": "0.25s" })}>
        {to ? (
          <>
            For <span className="to-name">{to}</span>, and everyone, everywhere
          </>
        ) : (
          "To everyone, everywhere"
        )}
      </p>
      <svg className="ornament reveal" style={v({ "--d": "0.45s" })} viewBox="0 0 180 10" aria-hidden="true">
        <path d="M0 5H74M106 5H180" stroke="#f7d488" strokeWidth="0.8" strokeOpacity="0.7" />
        <path d="M90 0.5l4.5 4.5-4.5 4.5-4.5-4.5z" fill="#f7d488" />
        <circle cx="79" cy="5" r="1.1" fill="#f7d488" />
        <circle cx="101" cy="5" r="1.1" fill="#f7d488" />
      </svg>

      <h1 className="headline" aria-label={`Happy New Year ${year}`}>
        <span className="headline-line" aria-hidden="true">
          {WORDS.map((w, wi) => (
            <span key={w}>
              <span className="word">
                {w.split("").map((ch) => (
                  <span key={li} className="letter" style={v({ "--i": li++ })}>
                    {ch}
                  </span>
                ))}
              </span>
              {wi < WORDS.length - 1 ? " " : ""}
            </span>
          ))}
        </span>
        <span className="year-wrap" aria-hidden="true">
          <svg className="year-svg" viewBox={`0 0 ${YEAR_VIEW.w} ${YEAR_VIEW.h}`}>
            <defs>
              <linearGradient id="yearGold" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#fffaf0" />
                <stop offset="0.42" stopColor="#f9dc98" />
                <stop offset="0.78" stopColor="#e3a752" />
                <stop offset="1" stopColor="#b8722f" />
              </linearGradient>
            </defs>
            <text
              ref={yearRef}
              className="year-text"
              x={YEAR_VIEW.w / 2}
              y={YEAR_VIEW.baseline}
              textAnchor="middle"
              fill="url(#yearGold)"
              stroke="#fff1cf"
              strokeWidth="1.6"
            >
              {digits.map((d, i) => (
                <tspan key={i} className="year-digit" style={v({ "--i": i })}>
                  {d}
                </tspan>
              ))}
            </text>
          </svg>
        </span>
      </h1>

      <p className="greet reveal" style={v({ "--d": "4.1s" })} aria-hidden="true">
        <span className="greet-lang">{g.label}</span>
        <span className="greet-rule" />
        <span className="greet-text">
          <span key={idx} className="greet-swap" lang={g.lang} dir="auto">
            {g.text}
          </span>
        </span>
      </p>

      <p className="message reveal" style={v({ "--d": "4.5s" })}>
        May the year ahead bring you good health, steady joy, and the courage to begin again.
      </p>

      <div className="signoff">
        <span className="signoff-label reveal" style={v({ "--d": "4.8s" })}>
          With love,
        </span>
        <svg className="sig-svg" viewBox="0 0 400 150" role="img" aria-label="Anurag">
          <text className="sig-text" x="196" y="104" textAnchor="middle">
            Anurag
          </text>
          <path className="flourish" pathLength={1} d="M58 128C130 114 262 110 352 120C296 122 222 130 170 142" />
        </svg>
      </div>
    </>
  );
}
