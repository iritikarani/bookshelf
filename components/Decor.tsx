"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { BASE_PATH } from "@/lib/basePath";
import { DECOR_ART } from "@/lib/decorArt";
import type { DecorKind } from "@/lib/types";

interface DecorSpec {
  kind: DecorKind;
  name: string;
  /** Height as a fraction of the cover height, so decor scales with the shelf. */
  h: number;
  viewBox: [number, number];
}

/** The flip calendar is drawn live (it shows today), everything else is a file in public/decor. */
const CALENDAR: [number, number] = [56, 56];

const spec = (kind: DecorKind, name: string, h: number): DecorSpec => ({ kind, name, h, viewBox: DECOR_ART[kind] ?? CALENDAR });

export const DECOR: DecorSpec[] = [
  spec("plant", "Trailing plant", 0.95),
  spec("succulent", "Succulent", 0.55),
  spec("pampas", "Pampas vase", 1.05),
  spec("candles", "Candles", 0.62),
  spec("frame", "Bibliophile frame", 0.66),
  spec("globe", "Globe", 0.82),
  spec("calendar", "Flip calendar", 0.5),
  { kind: "tableclock", name: "Digital clock", h: 0.56, viewBox: [96, 62] },
  spec("camera", "Vintage camera", 0.5),
  spec("chai", "Kulhad chai", 0.62),
  spec("glasses", "Reading glasses", 0.3),
  spec("hourglass", "Hourglass", 0.62),
  spec("diya", "Brass diya", 0.48),
  spec("typewriter", "Typewriter", 0.55),
  spec("cat", "Sleeping cat", 0.46),
  spec("quill", "Quill & ink", 0.74),
  spec("fairyjar", "Fairy-light jar", 0.66),
  spec("teddy", "Teddy bear", 0.7),
  spec("snowglobe", "Snow globe", 0.6),
  spec("recordplayer", "Record player", 0.56),
  spec("fishbowl", "Goldfish bowl", 0.6),
  spec("cactus", "Little cactus", 0.6),
  spec("monstera", "Monstera", 1.05),
  spec("brasslamp", "Brass reading lamp", 0.8),
  spec("goldenbook", "The golden book", 0.7),
];

export const decorSpec = (kind: DecorKind) => DECOR.find((d) => d.kind === kind) ?? DECOR[0];

/** Size in shelf units: height follows the cover height so decor scales on phones. */
export function decorSize(kind: DecorKind): CSSProperties {
  const d = decorSpec(kind);
  return { height: `calc(var(--cover-h) * ${d.h})`, aspectRatio: `${d.viewBox[0]} / ${d.viewBox[1]}` };
}

export function DecorArt({ kind, className = "" }: { kind: DecorKind; className?: string }) {
  if (kind === "tableclock") {
    return (
      <svg viewBox="0 0 96 62" className={`block h-full w-full ${className}`} aria-hidden>
        <TableClock />
      </svg>
    );
  }
  if (kind === "calendar") {
    return (
      <svg viewBox="0 0 56 56" className={`block h-full w-full ${className}`} aria-hidden>
        <TodayCalendar />
      </svg>
    );
  }
  // The hourglass runs on its own; with motion turned down in settings, a still one is shown.
  if (kind === "hourglass") {
    return (
      <>
        {["hourglass", "hourglass-still"].map((file) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={file} src={`${BASE_PATH}/decor/${file}.svg`} alt="" draggable={false} className={`${file} h-full w-full object-contain object-bottom ${className}`} />
        ))}
      </>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`${BASE_PATH}/decor/${decorSpec(kind).kind}.svg`} alt="" draggable={false} className={`block h-full w-full object-contain object-bottom ${className}`} />;
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

/**
 * The flip calendar shows today's date in the viewer's own time zone, and turns over at their
 * midnight. The date is only read in the browser (pages are built ahead of time on a server in
 * another time zone, so a date baked into the page could be a day off).
 */
function TodayCalendar() {
  const [today, setToday] = useState<Date | null>(null);
  useEffect(() => {
    setToday(new Date());
    let timer: number;
    const schedule = () => {
      const now = new Date();
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = window.setTimeout(() => {
        setToday(new Date());
        schedule();
      }, midnight.getTime() - now.getTime() + 1000);
    };
    schedule();
    // Coming back to the tab after a while (phones pause timers): check the date again.
    const onVisible = () => document.visibilityState === "visible" && setToday(new Date());
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return (
    <>
      <rect x="3" y="8" width="50" height="46" rx="4" fill="#f7f3ec" stroke="#d6cdc0" />
      <rect x="3" y="8" width="50" height="12" rx="4" fill="#d9483f" />
      <text x="28" y="17.5" textAnchor="middle" fontSize="8" fill="#f7f3ec" fontFamily="JetBrains Mono, monospace">
        {today ? MONTHS[today.getMonth()] : ""}
      </text>
      <text x="28" y="46" textAnchor="middle" fontSize="24" fill="#2f2b28" fontFamily="JetBrains Mono, monospace" fontWeight="600">
        {today ? String(today.getDate()).padStart(2, "0") : ""}
      </text>
      <path d="M3 33h50" stroke="#e3dbcf" />
      <path d="M16 4v8M40 4v8" stroke="#8a8178" strokeWidth="2.5" strokeLinecap="round" />
    </>
  );
}

/** Which of the seven segments light up for each digit: top, top right, bottom right, bottom, bottom left, top left, middle. */
const SEGMENTS = ["1111110", "0110000", "1101101", "1111001", "0110011", "1011011", "1011111", "1110000", "1111111", "1111011"];
const SEGMENT_PATHS = ["M2 0h8l-2 2.6H4z", "M12 1v9l-1.3 1L9.4 9.6V3.4z", "M12 21v-9l-1.3-1-1.3 1.4v6.2z", "M2 22h8l-2-2.6H4z", "M0 21v-9l1.3-1 1.3 1.4v6.2z", "M0 1v9l1.3 1 1.3-1.4V3.4z", "M2 11l1.6-1.3h4.8L10 11l-1.6 1.3H3.6z"];

function Digit({ value, x }: { value: number | null; x: number }) {
  return (
    <g transform={`translate(${x} 19)`}>
      {SEGMENT_PATHS.map((d, i) => (
        <path key={i} d={d} fill="#1d2420" opacity={value !== null && SEGMENTS[value][i] === "1" ? 1 : 0.07} />
      ))}
    </g>
  );
}

const DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

/** A digital table clock showing the viewer's own time and date. Read only in the browser, like the calendar. */
function TableClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const hour = now ? now.getHours() % 12 || 12 : null;
  const min = now ? now.getMinutes() : null;
  const small = { fontFamily: "JetBrains Mono, monospace", fontWeight: 700, fill: "#1d2420" };

  return (
    <>
      <ellipse cx="48" cy="60" rx="44" ry="2" fill="#000" opacity=".3" />
      <rect x="28" y="1" width="40" height="7" rx="2.5" fill="#15161a" />
      <rect x="2" y="5" width="92" height="55" rx="12" fill="#25272c" />
      <path d="M8 14q2-6 10-6.5h58" fill="none" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" opacity=".25" />
      <rect x="8" y="12" width="80" height="41" rx="4" fill="#c9d3c4" stroke="#0e0f12" strokeWidth="1.5" />
      <text x="11" y="23" fontSize="5" {...small}>
        {now ? (now.getHours() < 12 ? "AM" : "PM") : ""}
      </text>
      <Digit value={hour !== null && hour >= 10 ? 1 : null} x={14} />
      <Digit value={hour === null ? null : hour % 10} x={29} />
      <g className="clock-colon" opacity={now && now.getSeconds() % 2 ? 0.2 : 1}>
        <rect x="45" y="24" width="3" height="3" fill="#1d2420" />
        <rect x="45" y="33" width="3" height="3" fill="#1d2420" />
      </g>
      <Digit value={min === null ? null : Math.floor(min / 10)} x={52} />
      <Digit value={min === null ? null : min % 10} x={67} />
      <path d="M11 44h74" stroke="#1d2420" strokeWidth=".5" opacity=".5" />
      <text x="13" y="50.5" fontSize="6" {...small}>
        {now ? DAYS[now.getDay()] : ""}
      </text>
      <text x="83" y="50.5" fontSize="6" textAnchor="end" {...small}>
        {now ? `${now.getDate()} ${MONTHS[now.getMonth()]}` : ""}
      </text>
    </>
  );
}
