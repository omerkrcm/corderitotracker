"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useProfile } from "@/lib/profile-context";
import { toDateString, addDays, formatDateLabel, formatTime } from "@/lib/date";
import {
  resolveEntryTotals,
  MEAL_OPTIONS,
  MEAL_LABELS,
  MEAL_ICONS,
  type LogEntry,
  type Target,
} from "@/lib/types";
import { ProgressBar } from "@/components/ProgressBar";
import { WeeklySummary } from "@/components/WeeklySummary";
import { getUserColorClass, getInitial } from "@/lib/user-color";
import { fetchJSON } from "@/lib/fetch-json";

export default function DashboardPage() {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
      <DashboardContent />
    </Suspense>
  );
}

function DashboardContent() {
  const { activeUser, loading: profileLoading } = useProfile();
  const searchParams = useSearchParams();
  const [selectedDate, setSelectedDate] = useState(
    () => searchParams.get("date") || toDateString()
  );
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [target, setTarget] = useState<Target | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const isToday = selectedDate === toDateString();

  const load = useCallback(() => {
    if (!activeUser) return;
    Promise.all([
      fetchJSON<LogEntry[]>(
        `/api/log-entries?user_id=${activeUser.id}&date=${selectedDate}`
      ),
      fetchJSON<Target>(`/api/targets?user_id=${activeUser.id}`),
    ])
      .then(([entriesData, targetData]) => {
        setEntries(entriesData);
        setTarget(targetData);
        setError(null);
        setLoading(false);
      })
      .catch((err: Error) => {
        setError(err.message);
        setLoading(false);
      });
  }, [activeUser, selectedDate]);

  useEffect(() => {
    load();
  }, [load]);

  async function deleteEntry(id: string) {
    setDeletingId(id);
    const res = await fetch(`/api/log-entries/${id}`, { method: "DELETE" });
    if (res.ok) {
      setEntries((prev) => prev.filter((e) => e.id !== id));
    }
    setDeletingId(null);
  }

  if (profileLoading || !activeUser) {
    return <p className="text-muted-foreground">Loading…</p>;
  }

  if (error) {
    return (
      <div className="flex flex-col gap-3 rounded-3xl border border-border bg-surface p-4 shadow-sm">
        <p className="text-sm font-medium text-danger">Couldn&apos;t load today&apos;s data</p>
        <p className="text-sm text-muted-foreground">{error}</p>
        <button
          onClick={load}
          className="self-start rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground shadow-sm transition-colors hover:bg-accent-hover"
        >
          Try again
        </button>
      </div>
    );
  }

  const totals = entries.reduce(
    (acc, e) => {
      const { kcal, protein } = resolveEntryTotals(e);
      return { kcal: acc.kcal + kcal, protein: acc.protein + protein };
    },
    { kcal: 0, protein: 0 }
  );

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-4 rounded-3xl border border-border bg-surface p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={() => setSelectedDate((d) => addDays(d, -1))}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-lg text-muted-foreground hover:bg-surface-muted"
            aria-label="Previous day"
          >
            ‹
          </button>
          <h2 className="flex min-w-0 items-center justify-center gap-2 text-sm font-medium text-muted-foreground">
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${getUserColorClass(
                activeUser.id
              )}`}
            >
              {getInitial(activeUser.name)}
            </span>
            <span className="truncate">
              {formatDateLabel(selectedDate)} · {activeUser.name}
            </span>
          </h2>
          <button
            onClick={() => setSelectedDate((d) => addDays(d, 1))}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-lg text-muted-foreground hover:bg-surface-muted"
            aria-label="Next day"
          >
            ›
          </button>
        </div>
        <ProgressBar
          label="Calories"
          value={totals.kcal}
          target={target?.target_kcal ?? 0}
          unit="kcal"
          tone="accent"
        />
        <ProgressBar
          label="Protein"
          value={totals.protein}
          target={target?.target_protein ?? 0}
          unit="g"
          tone="protein"
        />
      </section>

      <div className="grid grid-cols-2 gap-3">
        <Link
          href={`/log?date=${selectedDate}`}
          className="rounded-2xl bg-accent px-4 py-3 text-center text-sm font-semibold text-accent-foreground shadow-sm transition-colors hover:bg-accent-hover"
        >
          + Log food
        </Link>
        <Link
          href="/weight"
          className="rounded-2xl border border-border bg-surface px-4 py-3 text-center text-sm font-semibold shadow-sm"
        >
          ⚖️ Log weight
        </Link>
      </div>

      {!loading && target && (
        <WeeklySummary
          userId={activeUser.id}
          targetKcal={target.target_kcal}
          targetProtein={target.target_protein}
        />
      )}

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted-foreground">Entries</h2>
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {isToday
              ? "Nothing logged yet today."
              : selectedDate > toDateString()
                ? `Nothing planned for ${formatDateLabel(selectedDate)} yet.`
                : `Nothing logged on ${formatDateLabel(selectedDate)}.`}
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            {MEAL_OPTIONS.map((meal) => {
              const mealEntries = entries.filter((e) => e.meal === meal);
              if (mealEntries.length === 0) return null;

              const mealTotals = mealEntries.reduce(
                (acc, e) => {
                  const { kcal, protein } = resolveEntryTotals(e);
                  return { kcal: acc.kcal + kcal, protein: acc.protein + protein };
                },
                { kcal: 0, protein: 0 }
              );

              return (
                <div key={meal} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                      <span>{MEAL_ICONS[meal]}</span>
                      {MEAL_LABELS[meal]}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {Math.round(mealTotals.kcal)} kcal ·{" "}
                      {Math.round(mealTotals.protein)}g protein
                    </span>
                  </div>
                  <ul className="flex flex-col divide-y divide-border rounded-3xl border border-border bg-surface shadow-sm">
                    {mealEntries.map((entry) => {
                      const { kcal, protein } = resolveEntryTotals(entry);
                      const name = entry.food?.name ?? "Quick log";
                      return (
                        <li
                          key={entry.id}
                          className="flex items-center justify-between gap-3 px-4 py-3"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">
                              {name}
                              {entry.quantity != null && entry.quantity !== 1 && (
                                <span className="text-muted-foreground">
                                  {" "}
                                  ×{entry.quantity}
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {formatTime(entry.time)} · {Math.round(kcal)} kcal ·{" "}
                              {Math.round(protein)}g protein
                            </p>
                          </div>
                          <button
                            onClick={() => deleteEntry(entry.id)}
                            disabled={deletingId === entry.id}
                            className="shrink-0 rounded-full px-2 py-1 text-xs text-muted-foreground hover:bg-surface-muted hover:text-danger"
                            aria-label={`Delete ${name}`}
                          >
                            ✕
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
