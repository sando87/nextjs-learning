"use client";

import { workLogDurationHours, toHourTimestamp } from "@/lib/schedule/work-log-utils";
import { newTempId } from "@/lib/schedule/schedule-draft-diff";
import type { TaskStatus, WorkLog } from "@/lib/schedule/types";
import { useMemo, useState } from "react";

type WorkLogSectionProps = {
  taskId: string;
  workLogs: WorkLog[];
  onChange: (workLogs: WorkLog[]) => void;
  /** 진행중·완료만 편집 가능 */
  status: TaskStatus;
};

const HOURS = Array.from({ length: 24 }, (_, i) => i);

function localToday(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatLogLabel(log: WorkLog): string {
  const start = log.startedAt;
  const end = log.endedAt;
  const startDate = start.slice(0, 10);
  const endDate = end.slice(0, 10);
  const startH = start.slice(11, 16);
  const endH = end.slice(11, 16);
  const hours = workLogDurationHours(start, end);
  const dateLabel =
    startDate === endDate
      ? `${Number(startDate.slice(5, 7))}/${Number(startDate.slice(8, 10))}`
      : `${startDate.slice(5)} → ${endDate.slice(5)}`;
  return `${dateLabel} ${startH}–${endH} (${hours}h)`;
}

export default function WorkLogSection({
  taskId,
  workLogs,
  onChange,
  status,
}: WorkLogSectionProps) {
  const editable = status === "doing" || status === "done";
  const [error, setError] = useState<string | null>(null);
  const [startDate, setStartDate] = useState(localToday);
  const [endDate, setEndDate] = useState(localToday);
  const [startHour, setStartHour] = useState(9);
  const [endHour, setEndHour] = useState(11);

  const logs = useMemo(
    () =>
      [...workLogs].sort((a, b) => a.startedAt.localeCompare(b.startedAt)),
    [workLogs],
  );

  const total = logs.reduce(
    (sum, log) => sum + workLogDurationHours(log.startedAt, log.endedAt),
    0,
  );

  function handleAdd() {
    if (!editable) return;
    setError(null);
    try {
      const startedAt = toHourTimestamp(startDate, startHour);
      const endedAt = toHourTimestamp(endDate, endHour);
      if (endedAt <= startedAt) {
        setError("종료 시각은 시작 이후여야 합니다");
        return;
      }
      onChange([
        ...workLogs,
        {
          id: newTempId(),
          taskId,
          startedAt,
          endedAt,
          note: null,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "추가에 실패했습니다");
    }
  }

  function handleDelete(workLogId: string) {
    if (!editable) return;
    setError(null);
    onChange(workLogs.filter((log) => log.id !== workLogId));
  }

  return (
    <section className="rounded border border-zinc-200 p-3 text-sm dark:border-zinc-800">
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="font-medium">실제 작업시간</h3>
        <span className="text-xs text-zinc-500">합계 {total}h</span>
      </div>

      {!editable ? (
        <p className="mb-3 text-xs text-zinc-500">
          작업시간은 진행중·완료 상태에서만 추가·변경할 수 있습니다.
        </p>
      ) : null}

      {logs.length > 0 ? (
        <ul className="mb-3 max-h-36 space-y-1 overflow-y-auto">
          {logs.map((log) => (
            <li
              key={log.id}
              className="flex items-center justify-between gap-2 text-xs"
            >
              <span>{formatLogLabel(log)}</span>
              {editable ? (
                <button
                  type="button"
                  onClick={() => handleDelete(log.id)}
                  className="text-red-600 hover:underline"
                >
                  삭제
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-3 text-xs text-zinc-500">기록이 없습니다.</p>
      )}

      {editable ? (
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1 text-xs">
            <span>시작일</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded border border-zinc-300 px-2 py-1.5 dark:border-zinc-700 dark:bg-black"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span>시작 시</span>
            <select
              value={startHour}
              onChange={(e) => setStartHour(Number(e.target.value))}
              className="rounded border border-zinc-300 px-2 py-1.5 dark:border-zinc-700 dark:bg-black"
            >
              {HOURS.map((h) => (
                <option key={h} value={h}>
                  {String(h).padStart(2, "0")}:00
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span>종료일</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded border border-zinc-300 px-2 py-1.5 dark:border-zinc-700 dark:bg-black"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span>종료 시</span>
            <select
              value={endHour}
              onChange={(e) => setEndHour(Number(e.target.value))}
              className="rounded border border-zinc-300 px-2 py-1.5 dark:border-zinc-700 dark:bg-black"
            >
              {HOURS.map((h) => (
                <option key={h} value={h}>
                  {String(h).padStart(2, "0")}:00
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={handleAdd}
            className="col-span-2 rounded-full border border-zinc-300 px-3 py-1.5 text-xs dark:border-zinc-700"
          >
            작업시간 추가
          </button>
        </div>
      ) : null}

      {error ? <p className="mt-2 text-xs text-red-600">{error}</p> : null}
    </section>
  );
}
