"use client";

import { newPlanRangeId } from "@/lib/schedule/plan-ranges";
import type { PlanRange } from "@/lib/schedule/types";
import { useEffect, useState } from "react";

type ExpectedDatesFieldProps = {
  ranges: PlanRange[];
  onChange: (ranges: PlanRange[]) => void;
};

/** 예상일정은 시작·종료 한 세트. 세트를 고른 뒤 Delete 키로 지운다 */
export default function ExpectedDatesField({
  ranges,
  onChange,
}: ExpectedDatesFieldProps) {
  const [startDraft, setStartDraft] = useState("");
  const [endDraft, setEndDraft] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedExists = ranges.some((range) => range.id === selectedId);

  function addRange() {
    if (!startDraft) return;
    const end = endDraft || startDraft;
    const startDate = startDraft <= end ? startDraft : end;
    const endDate = startDraft <= end ? end : startDraft;
    const id = newPlanRangeId();
    onChange([...ranges, { id, startDate, endDate }]);
    setSelectedId(id);
    setStartDraft("");
    setEndDraft("");
  }

  useEffect(() => {
    if (selectedId && !ranges.some((range) => range.id === selectedId)) {
      setSelectedId(null);
    }
  }, [ranges, selectedId]);

  useEffect(() => {
    if (!selectedExists || !selectedId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Delete") return;
      const el = e.target as HTMLElement | null;
      if (
        el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          el.isContentEditable)
      ) {
        return;
      }
      if (!el?.closest("[data-task-form]")) return;
      e.preventDefault();
      onChange(ranges.filter((range) => range.id !== selectedId));
      setSelectedId(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onChange, ranges, selectedExists, selectedId]);

  return (
    <fieldset className="text-sm">
      <legend className="mb-1">Expected schedules</legend>
      <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
        <input
          type="date"
          value={startDraft}
          onChange={(e) => setStartDraft(e.target.value)}
          aria-label="Schedule start"
          className="min-w-0 rounded border border-zinc-300 bg-white px-3 py-2 font-medium text-zinc-950 dark:border-zinc-700 dark:bg-black dark:text-zinc-50"
        />
        <input
          type="date"
          value={endDraft}
          onChange={(e) => setEndDraft(e.target.value)}
          aria-label="Schedule end"
          className="min-w-0 rounded border border-zinc-300 bg-white px-3 py-2 font-medium text-zinc-950 dark:border-zinc-700 dark:bg-black dark:text-zinc-50"
        />
        <button
          type="button"
          onClick={addRange}
          className="rounded border border-zinc-300 px-3 py-2 dark:border-zinc-700"
        >
          Add
        </button>
      </div>

      {ranges.length > 0 ? (
        <ul className="mt-2 flex flex-col gap-1">
          {ranges.map((range) => {
            const isSelected = selectedId === range.id;
            return (
              <li key={range.id}>
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedId(range.id)}
                  className={`w-full rounded border px-3 py-1 text-left text-xs ${
                    isSelected
                      ? "border-sky-600 bg-sky-100 text-sky-950 dark:bg-sky-950 dark:text-sky-50"
                      : "border-zinc-300 dark:border-zinc-700"
                  }`}
                >
                  {range.startDate} – {range.endDate}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-zinc-500">No expected schedules yet.</p>
      )}
      <p className="mt-2 text-xs text-zinc-500">
        Select a schedule and press Delete to remove it.
      </p>
    </fieldset>
  );
}
