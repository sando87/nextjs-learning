"use client";

import ColumnVisibilityMenu from "@/components/schedule/ColumnVisibilityMenu";
import FilterPanel from "@/components/schedule/FilterPanel";
import type {
  BoardFilters,
  BoardLayout,
  ColumnKey,
  SortKey,
} from "@/components/schedule/schedule-board-state";
import { useChartControlsVisible } from "@/components/schedule/chart-controls-visibility";
import type { ProjectMember, Tag, ViewMode } from "@/lib/schedule/types";

type ScheduleToolbarProps = {
  viewMode: ViewMode;
  boardLayout: BoardLayout;
  sortKey: SortKey;
  visibleColumns: Record<ColumnKey, boolean>;
  filters: BoardFilters;
  members: ProjectMember[];
  tags: Tag[];
  isReplayMode: boolean;
  showFullDayHours: boolean;
  /** draft에 미저장 변경이 있을 때 */
  isDirty?: boolean;
  isApplying?: boolean;
  onViewModeChange: (mode: ViewMode) => void;
  onBoardLayoutChange: (layout: BoardLayout) => void;
  onSortChange: (key: SortKey) => void;
  onColumnToggle: (key: ColumnKey) => void;
  onFilterChange: (filters: BoardFilters) => void;
  onAddTask: () => void;
  onApplyDraft?: () => void;
  onDiscardDraft?: () => void;
  onReplayModeChange: (enabled: boolean) => void;
  onShowFullDayHoursChange: (enabled: boolean) => void;
  /** 오늘을 보이는 간트 너비의 1/5 지점으로 스크롤 */
  onScrollToToday?: () => void;
  /** 과거 날짜 컬럼 7칸 추가 */
  onExtendPast?: () => void;
  /** 미래 날짜 컬럼 7칸 추가 */
  onExtendFuture?: () => void;
};

const VIEW_OPTIONS: { value: ViewMode; label: string }[] = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
];

const LAYOUT_OPTIONS: { value: BoardLayout; label: string }[] = [
  { value: "board", label: "Board" },
  { value: "hierarchy", label: "Hierarchy" },
];

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "sortOrder", label: "Custom" },
  { value: "priority", label: "Priority" },
  { value: "startDate", label: "Expected date" },
  { value: "status", label: "Status" },
  { value: "title", label: "Name" },
];

const selectClass =
  "rounded border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-950 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50";

export default function ScheduleToolbar({
  viewMode,
  boardLayout,
  sortKey,
  visibleColumns,
  filters,
  members,
  tags,
  isReplayMode,
  showFullDayHours,
  isDirty = false,
  isApplying = false,
  onViewModeChange,
  onBoardLayoutChange,
  onSortChange,
  onColumnToggle,
  onFilterChange,
  onAddTask,
  onApplyDraft,
  onDiscardDraft,
  onReplayModeChange,
  onShowFullDayHoursChange,
  onScrollToToday,
  onExtendPast,
  onExtendFuture,
}: ScheduleToolbarProps) {
  const { visible: controlsVisible } = useChartControlsVisible();
  const isHierarchy = boardLayout === "hierarchy";
  const extendUnit =
    viewMode === "day" ? "days" : viewMode === "week" ? "weeks" : "months";

  if (!controlsVisible) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 pb-3 dark:border-zinc-800">
      <div className="flex rounded border border-zinc-300 dark:border-zinc-700">
        {LAYOUT_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            disabled={isReplayMode}
            onClick={() => onBoardLayoutChange(opt.value)}
            className={`px-3 py-1.5 text-sm disabled:opacity-40 ${
              boardLayout === opt.value
                ? "bg-zinc-950 text-white dark:bg-zinc-50 dark:text-zinc-950"
                : "text-zinc-600 dark:text-zinc-400"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <div className="flex rounded border border-zinc-300 dark:border-zinc-700">
        {VIEW_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            disabled={isReplayMode}
            onClick={() => onViewModeChange(opt.value)}
            className={`px-3 py-1.5 text-sm disabled:opacity-40 ${
              viewMode === opt.value
                ? "bg-zinc-950 text-white dark:bg-zinc-50 dark:text-zinc-950"
                : "text-zinc-600 dark:text-zinc-400"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {onScrollToToday ? (
        <button
          type="button"
          onClick={onScrollToToday}
          title="Scroll to today"
          className="rounded border border-rose-300 px-3 py-1.5 text-sm text-rose-700 dark:border-rose-800 dark:text-rose-300"
        >
          Today
        </button>
      ) : null}

      {onExtendPast || onExtendFuture ? (
        <div className="flex rounded border border-zinc-300 dark:border-zinc-700">
          {onExtendPast ? (
            <button
              type="button"
              onClick={onExtendPast}
              title={`Add 7 past ${extendUnit}`}
              className="px-3 py-1.5 text-sm text-zinc-600 dark:text-zinc-400"
            >
              ← Past +7
            </button>
          ) : null}
          {onExtendPast && onExtendFuture ? (
            <span className="w-px self-stretch bg-zinc-300 dark:bg-zinc-700" />
          ) : null}
          {onExtendFuture ? (
            <button
              type="button"
              onClick={onExtendFuture}
              title={`Add 7 future ${extendUnit}`}
              className="px-3 py-1.5 text-sm text-zinc-600 dark:text-zinc-400"
            >
              Future +7 →
            </button>
          ) : null}
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => onShowFullDayHoursChange(!showFullDayHours)}
        title={
          showFullDayHours
            ? "Showing the full day (00:00–24:00). Click to use project work hours."
            : "Showing project work hours. Click to show the full day (00:00–24:00)."
        }
        className={`rounded border px-3 py-1.5 text-sm ${
          showFullDayHours
            ? "border-zinc-950 bg-zinc-950 text-white dark:border-zinc-50 dark:bg-zinc-50 dark:text-zinc-950"
            : "border-zinc-300 text-zinc-600 dark:border-zinc-700 dark:text-zinc-400"
        }`}
      >
        Full day
      </button>

      <button
        type="button"
        onClick={() => onReplayModeChange(!isReplayMode)}
        className={`rounded border px-3 py-1.5 text-sm ${
          isReplayMode
            ? "border-rose-500 bg-rose-500 text-white"
            : "border-zinc-300 text-zinc-600 dark:border-zinc-700 dark:text-zinc-400"
        }`}
      >
        Replay
      </button>
      <FilterPanel
        filters={filters}
        members={members}
        tags={tags}
        onChange={onFilterChange}
      />

      <ColumnVisibilityMenu
        visibleColumns={visibleColumns}
        onToggle={onColumnToggle}
      />

      {!isHierarchy && !isReplayMode ? (
        <select
          value={sortKey}
          onChange={(e) => onSortChange(e.target.value as SortKey)}
          className={selectClass}
        >
          {SORT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              Sort: {opt.label}
            </option>
          ))}
        </select>
      ) : null}

      {!isReplayMode ? (
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {isDirty ? (
            <>
              <button
                type="button"
                disabled={isApplying}
                onClick={onDiscardDraft}
                className="rounded-full border border-zinc-300 px-4 py-1.5 text-sm disabled:opacity-50 dark:border-zinc-700"
              >
                Revert
              </button>
              <button
                type="button"
                disabled={isApplying}
                onClick={onApplyDraft}
                className="rounded-full bg-sky-600 px-4 py-1.5 text-sm text-white disabled:opacity-50"
              >
                {isApplying ? "Applying…" : "Apply"}
              </button>
            </>
          ) : null}
          <button
            type="button"
            disabled={isApplying}
            onClick={onAddTask}
            className="rounded-full bg-zinc-950 px-4 py-1.5 text-sm text-white disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-950"
          >
            + Add task
          </button>
        </div>
      ) : (
        <span className="ml-auto text-xs text-zinc-500">
          Replaying weekly history · editing locked
        </span>
      )}
    </div>
  );
}
