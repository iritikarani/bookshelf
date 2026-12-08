"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * A reading timer that survives closing the dialog, reloading the page and phones putting the tab
 * to sleep: it stores when the current run started and what had built up before, and works out the
 * elapsed time from the clock each second rather than counting ticks. Saved per device.
 */
interface TimerState {
  bookId: string | null;
  /** When the current run began (ms since epoch), or null while paused or idle. */
  startedAt: number | null;
  /** Time from earlier runs, in ms. */
  banked: number;
}

const KEY = "exlibris:readingTimer";
const IDLE: TimerState = { bookId: null, startedAt: null, banked: 0 };

function load(): TimerState {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<TimerState> | null;
    if (!raw) return IDLE;
    const banked = typeof raw.banked === "number" && raw.banked >= 0 ? raw.banked : 0;
    const startedAt = typeof raw.startedAt === "number" && raw.startedAt <= Date.now() ? raw.startedAt : null;
    return { bookId: typeof raw.bookId === "string" ? raw.bookId : null, startedAt, banked };
  } catch {
    return IDLE;
  }
}

function save(s: TimerState) {
  try {
    if (s.startedAt === null && s.banked === 0 && !s.bookId) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage blocked: the timer still works until the page closes */
  }
}

export interface ReadingTimer {
  running: boolean;
  /** Running or holding time: something to finish or discard. */
  active: boolean;
  elapsedMs: number;
  bookId: string | null;
  start(bookId: string | null): void;
  pause(): void;
  resume(): void;
  /** Pause and keep the time (so it can be saved as a session). */
  stop(): void;
  reset(): void;
  setBook(bookId: string | null): void;
}

export function useReadingTimer(): ReadingTimer {
  const [state, setState] = useState<TimerState>(IDLE);
  const [now, setNow] = useState(() => Date.now());
  const loaded = useRef(false);

  // Read the saved timer after mount (localStorage doesn't exist while the page is built).
  useEffect(() => {
    setState(load());
    loaded.current = true;
  }, []);

  const running = state.startedAt !== null;
  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    // Coming back to the tab: catch up at once instead of waiting for the next tick.
    const onVisible = () => setNow(Date.now());
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [running]);

  const update = useCallback((fn: (s: TimerState) => TimerState) => {
    setState((s) => {
      const next = fn(s);
      if (loaded.current) save(next);
      return next;
    });
  }, []);

  const bank = (s: TimerState): TimerState => (s.startedAt === null ? s : { ...s, banked: s.banked + Math.max(0, Date.now() - s.startedAt), startedAt: null });

  const elapsedMs = state.banked + (state.startedAt !== null ? Math.max(0, now - state.startedAt) : 0);
  return {
    running,
    active: running || state.banked > 0,
    elapsedMs,
    bookId: state.bookId,
    start: (bookId) => update(() => ({ bookId, startedAt: Date.now(), banked: 0 })),
    pause: () => update(bank),
    resume: () => update((s) => (s.startedAt === null ? { ...s, startedAt: Date.now() } : s)),
    stop: () => update(bank),
    reset: () => update(() => IDLE),
    setBook: (bookId) => update((s) => ({ ...s, bookId })),
  };
}

/** 83000 → "1:23"; an hour or more → "1:02:03". */
export function clockText(ms: number): string {
  const total = Math.floor(Math.max(0, ms) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** Whole minutes for a session: rounded, but a real stretch of reading never rounds down to nothing. */
export function minutesFromMs(ms: number): number {
  if (ms < 30_000) return 0;
  return Math.max(1, Math.round(ms / 60_000));
}
