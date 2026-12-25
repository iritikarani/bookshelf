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
  { kind: "tableclock", name: "Table clock", h: 0.72, viewBox: [64, 72] },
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
      <svg viewBox="0 0 64 72" className={`block h-full w-full ${className}`} aria-hidden>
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

/** A mantel clock that keeps the viewer's own time. Read only in the browser, like the calendar. */
function TableClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const s = now ? now.getSeconds() : 0;
  const m = now ? now.getMinutes() + s / 60 : 10;
  const h = now ? (now.getHours() % 12) + m / 60 : 10;
  const hand = (turn: number) => `rotate(${turn} 32 40)`;

  return (
    <>
      <ellipse cx="32" cy="70" rx="27" ry="2" fill="#000" opacity=".3" />
      <path d="M12 66l-3 5h8l1-5zM52 66l3 5h-8l-1-5z" fill="#a8772c" />
      <path d="M6 68V34C6 17 17 8 32 8s26 9 26 26v34z" fill="#7a4424" />
      <path d="M9 65V34C9 19 19 11 32 11s23 8 23 23v31z" fill="#96592f" />
      <path d="M13 33C14 21 21 15 30 14" fill="none" stroke="#d89a64" strokeWidth="2" strokeLinecap="round" opacity=".7" />
      <rect x="4" y="63" width="56" height="5" rx="1.5" fill="#5d3019" />
      <circle cx="32" cy="6" r="3" fill="#e0b556" />
      <circle cx="32" cy="40" r="21" fill="#8a611f" />
      <circle cx="32" cy="40" r="19.6" fill="#f0cf7a" />
      <circle cx="32" cy="40" r="17.4" fill="#fbf4e2" />
      {Array.from({ length: 12 }, (_, i) => (
        <path key={i} d={i % 3 ? "M32 24v2" : "M32 23.6v3.6"} stroke="#4a3020" strokeWidth={i % 3 ? 0.7 : 1.5} transform={hand(i * 30)} />
      ))}
      <path d="M32 43V31" stroke="#2f2018" strokeWidth="2.4" strokeLinecap="round" transform={hand(h * 30)} />
      <path d="M32 44V26" stroke="#2f2018" strokeWidth="1.4" strokeLinecap="round" transform={hand(m * 6)} />
      <path className="clock-seconds" d="M32 45V25" stroke="#c0392b" strokeWidth=".7" strokeLinecap="round" transform={hand(s * 6)} />
      <circle cx="32" cy="40" r="2" fill="#c99a3c" />
      <path d="M18 36C20 29 25 25 31 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" opacity=".8" />
    </>
  );
}
