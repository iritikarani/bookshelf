"use client";

import { useEffect, useState } from "react";
import { valueInRange, periodRange } from "@/lib/tracker";
import type { Book, GoalMetric, GoalPeriod, ReadingGoal, ReadingSession } from "@/lib/types";
import { ProgressBar } from "./ReadingProgress";

export interface GoalDef {
  period: GoalPeriod | "year";
  metric: GoalMetric;
  title: string;
  /** What the number counts, e.g. "books". */
  unit: string;
  hint: string;
}

/** The goals a reader can set. Yearly books lives on the profile; the rest are saved as reading goals. */
export const GOAL_DEFS: GoalDef[] = [
  { period: "year", metric: "books", title: "Books this year", unit: "books", hint: "Counts books you mark as finished this calendar year." },
  { period: "month", metric: "books", title: "Books this month", unit: "books", hint: "Counts books finished this month." },
  { period: "week", metric: "pages", title: "Pages this week", unit: "pages", hint: "Pages from your logged sessions, Monday to Sunday." },
  { period: "week", metric: "minutes", title: "Reading time this week", unit: "minutes", hint: "Minutes from sessions where you entered a time." },
  { period: "day", metric: "pages", title: "Pages each day", unit: "pages", hint: "Pages from today’s logged sessions." },
  { period: "day", metric: "minutes", title: "Minutes each day", unit: "minutes", hint: "Minutes from today’s logged sessions." },
];

function GoalRow({
  def,
  target,
  enabled,
  value,
  onSave,
}: {
  def: GoalDef;
  target: number | null;
  enabled: boolean;
  value: number;
  onSave: (target: number, enabled: boolean) => Promise<string | null>;
}) {
  const [draft, setDraft] = useState(target ? String(target) : "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => setDraft(target ? String(target) : ""), [target]);
  const id = `goal-${def.period}-${def.metric}`;
  const goal = enabled && target ? target : null;

  const save = async (nextEnabled: boolean) => {
    const n = Number(draft);
    if (!draft.trim() || !Number.isInteger(n) || n < 1) return setMsg("Enter a whole number from 1 up.");
    setBusy(true);
    setMsg(null);
    setMsg(await onSave(n, nextEnabled));
    setBusy(false);
  };

  return (
    <li className="py-4">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <label htmlFor={id} className="font-medium">
            {def.title}
          </label>
          <p className="text-sm text-ink-soft">{def.hint}</p>
        </div>
        <div className="flex items-center gap-2">
          <input id={id} className="field num !w-24 text-center" inputMode="numeric" placeholder={def.unit} value={draft} onChange={(e) => setDraft(e.target.value.replace(/\D/g, "").slice(0, 6))} />
          <button type="button" className="btn-primary px-3 py-1.5" disabled={busy} onClick={() => save(true)}>
            {goal ? "Update" : "Set goal"}
          </button>
          {goal && (
            <button type="button" className="btn-ghost px-3 py-1.5" disabled={busy} onClick={() => onSave(target as number, false).then(setMsg)}>
              Turn off
            </button>
          )}
        </div>
      </div>
      {goal ? (
        <div className="mt-3 flex items-center gap-3">
          <ProgressBar percent={Math.min(100, Math.round((value / goal) * 100))} color="rgb(var(--chart-1))" className="flex-1" />
          <span className="num w-28 text-right text-sm text-ink-soft">
            {value} / {goal}
          </span>
        </div>
      ) : (
        <p className="mt-2 text-sm text-ink-soft">{target ? "Turned off. Your number is kept if you turn it back on." : "Not set."}</p>
      )}
      {msg && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {msg}
        </p>
      )}
    </li>
  );
}

/** Set, change or turn off each goal, with progress for the current day, week, month or year. */
export function TrackerGoals({
  goals,
  yearly,
  books,
  sessions,
  today,
  disabled,
  onSaveGoal,
  onSaveYearly,
}: {
  goals: ReadingGoal[];
  yearly: number | null | undefined;
  books: Book[];
  sessions: ReadingSession[];
  today: string;
  disabled: boolean;
  onSaveGoal: (period: GoalPeriod, metric: GoalMetric, target: number, enabled: boolean) => Promise<string | null>;
  onSaveYearly: (target: number | null) => Promise<string | null>;
}) {
  return (
    <section aria-label="Reading goals" className="card p-4 md:p-6">
      <h2 className="font-serif text-2xl">Reading goals</h2>
      <p className="mt-1 text-sm text-ink-soft">Set only the goals that help you. Every one is optional and can be turned off.</p>
      {disabled && <p className="mt-3 rounded-lg border border-line bg-wall px-3 py-2 text-sm">Goals other than the yearly one need migration 0014 in Supabase first.</p>}
      <ul className="mt-2 divide-y divide-line">
        {GOAL_DEFS.map((def) => {
          const value = valueInRange(def.metric, periodRange(def.period, today), sessions, books);
          if (def.period === "year") {
            return <GoalRow key="year" def={def} target={yearly ?? null} enabled={Boolean(yearly)} value={value} onSave={(n, on) => onSaveYearly(on ? n : null)} />;
          }
          const g = goals.find((x) => x.period === def.period && x.metric === def.metric);
          return <GoalRow key={`${def.period}-${def.metric}`} def={def} target={g?.target ?? null} enabled={g?.enabled ?? false} value={value} onSave={(n, on) => (disabled ? Promise.resolve("Needs migration 0014 first.") : onSaveGoal(def.period as GoalPeriod, def.metric, n, on))} />;
        })}
      </ul>
    </section>
  );
}
