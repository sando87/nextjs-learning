"use client";

import PlanGanttBar from "@/components/schedule/PlanGanttBar";
import { usePlanRangeSelection } from "@/components/schedule/plan-range-selection-context";
import { usePlanDrag } from "@/components/schedule/use-plan-drag";
import { useWorkLogDrag } from "@/components/schedule/use-work-log-drag";
import WorkLogGanttBar from "@/components/schedule/WorkLogGanttBar";
import type { DayColumnLayout } from "@/lib/schedule/day-workday-layout";
import {
  resolveBaseDayHours,
  totalDayLayoutsWidth,
} from "@/lib/schedule/day-workday-layout";
import { getPlanBarPlacement } from "@/lib/schedule/plan-bar-placements";
import {
  type DayHoursOptions,
  getWorkLogBarSegments,
  tightenCloseWorkLogBars,
} from "@/lib/schedule/work-log-bar-placements";
import {
  shouldDeleteWorkLog,
  slotsToTimestamps,
} from "@/lib/schedule/work-log-timeline-utils";
import {
  columnContainsDate,
  todayBandInColumn,
} from "@/lib/schedule/timeline-today";
import {
  getDayHourTickStep,
  getDayHourTicksVisible,
  getMonthTickMode,
  getMonthTicks,
  getWeekDayTickVisible,
} from "@/lib/schedule/timeline-utils";
import {
  DEFAULT_WORKDAY_END_HOUR,
  DEFAULT_WORKDAY_START_HOUR,
  type PlanRange,
  type Task,
  type TimelineColumn,
  type ViewMode,
  type WorkLog,
} from "@/lib/schedule/types";

import {
  timelineColumnBox,
  timelineColumnClass,
} from "@/components/schedule/timeline-column-box";
import { useWorkLogSelection } from "@/components/schedule/work-log-selection-context";
import { useCallback, useEffect, useMemo } from "react";

type TimelineCellsProps = {
  task: Task;
  columns: TimelineColumn[];
  columnWidth: number;
  viewMode: ViewMode;
  /** YYYY-MM-DD — 해당 일 포함 열 배경 강조 */
  today: string;
  dayLayouts?: DayColumnLayout[];
  dayHoursOptions?: DayHoursOptions;
  /** Replay 등: 드래그/생성 비활성 */
  readOnly?: boolean;
  onChangePlanRanges?: (taskId: string, planRanges: PlanRange[]) => void;
  onChangeWorkLogs?: (taskId: string, workLogs: WorkLog[]) => void;
};

const TODAY_COL_BG = "bg-rose-50/70 dark:bg-rose-950/35";
const TODAY_BAND_BG = "bg-rose-200/80 dark:bg-rose-800/45";

function DayColumnGuides({
  startHour,
  endHour,
  columnWidth,
}: {
  startHour: number;
  endHour: number;
  columnWidth: number;
}) {
  const span = Math.max(1, endHour - startHour);
  const step = getDayHourTickStep(columnWidth, startHour, endHour);
  const hours: number[] = [];
  for (let h = startHour + step; h < endHour; h += step) {
    hours.push(h);
  }

  return (
    <>
      {hours.map((hour) => (
        <div
          key={hour}
          className="pointer-events-none absolute inset-y-0 w-px bg-zinc-200 dark:bg-zinc-700"
          style={{ left: `${((hour - startHour) / span) * 100}%` }}
        />
      ))}
    </>
  );
}

/** 헤더 눈금과 같이 칸 안쪽 %에 둔다. px면 border 두께만큼 밀린다. */
function WeekColumnGuides() {
  return (
    <>
      {[1, 2, 3, 4, 5, 6].map((dayOffset) => (
        <div
          key={dayOffset}
          className="pointer-events-none absolute inset-y-0 w-px bg-zinc-200 dark:bg-zinc-700"
          style={{ left: `${(dayOffset / 7) * 100}%` }}
        />
      ))}
    </>
  );
}

function MonthColumnGuides({
  startDate,
  endDate,
  mode,
}: {
  startDate: string;
  endDate: string;
  mode: "week" | "day";
}) {
  const ticks = getMonthTicks(startDate, endDate, mode).filter(
    (t) => t.frac > 0,
  );

  return (
    <>
      {ticks.map((tick) => (
        <div
          key={tick.key}
          className="pointer-events-none absolute inset-y-0 w-px bg-zinc-200 dark:bg-zinc-700"
          style={{ left: `${tick.frac * 100}%` }}
        />
      ))}
    </>
  );
}

export default function TimelineCells({
  task,
  columns,
  columnWidth,
  viewMode,
  today,
  dayLayouts,
  dayHoursOptions,
  readOnly = false,
  onChangePlanRanges,
  onChangeWorkLogs,
}: TimelineCellsProps) {
  const isDayView = viewMode === "day";
  const totalWidth =
    isDayView && dayLayouts
      ? totalDayLayoutsWidth(dayLayouts)
      : columns.length * columnWidth;
  /** 작업시간: 진행중/완료. 일·주·월 모두 드래그로 기록 */
  const canEditWorkLogs =
    task.status === "doing" || task.status === "done";
  const isWorkLogEditable =
    !readOnly && canEditWorkLogs && !!onChangeWorkLogs;
  /** 메모 편집은 시 단위가 보이는 일 뷰만 */
  const isMemoView = isWorkLogEditable && isDayView;
  const dayHours = useMemo(
    () =>
      resolveBaseDayHours(
        dayHoursOptions?.workdayStartHour ?? DEFAULT_WORKDAY_START_HOUR,
        dayHoursOptions?.workdayEndHour ?? DEFAULT_WORKDAY_END_HOUR,
        dayHoursOptions?.showFullDayHours ?? false,
      ),
    [dayHoursOptions],
  );
  /** 예정시간: 좌우 조절은 유지하고, 빈 칸 우클릭 드래그로 추가 */
  const isPlanEditable = !readOnly && !!onChangePlanRanges;
  /** 일·주·월 모두 계획 바 표시 (편집은 isPlanEditable) */
  const showPlan =
    viewMode === "day" || viewMode === "week" || viewMode === "month";
  const planColumnWidths =
    isDayView && dayLayouts
      ? dayLayouts.map((l) => l.width)
      : undefined;
  const {
    selectedWorkLogId,
    editingNoteId,
    shouldDiscardNoteEdit,
    select: selectWorkLog,
    clear: clearWorkLogSelectionGlobal,
    startEdit,
    cancelEdit,
    endEditIf,
  } = useWorkLogSelection();

  const ownsSelection = useMemo(
    () => task.workLogs.some((l) => l.id === selectedWorkLogId),
    [selectedWorkLogId, task.workLogs],
  );

  const handleChangeWorkLogs = useCallback(
    (taskId: string, workLogs: WorkLog[]) => {
      onChangeWorkLogs?.(taskId, workLogs);
    },
    [onChangeWorkLogs],
  );

  const planSelection = usePlanRangeSelection();
  const clearPlanSelection = planSelection.clear;
  const selectPlanRange = planSelection.select;
  const selectedPlanRangeId =
    planSelection.taskId === task.id ? planSelection.rangeId : null;
  const hasPlanSelection = planSelection.rangeId != null;

  useEffect(() => {
    if (
      selectedPlanRangeId &&
      !task.planRanges.some((range) => range.id === selectedPlanRangeId)
    ) {
      planSelection.clear();
    }
  }, [planSelection, selectedPlanRangeId, task.planRanges]);

  const handleChangePlanRanges = useCallback(
    (ranges: PlanRange[]) => {
      onChangePlanRanges?.(task.id, ranges);
    },
    [onChangePlanRanges, task.id],
  );

  useEffect(() => {
    if (!isPlanEditable || !selectedPlanRangeId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Delete") return;
      const el = e.target as HTMLElement | null;
      if (el?.closest("[data-task-form]")) return;
      if (
        el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          el.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      const rangeId = selectedPlanRangeId;
      planSelection.clear();
      onChangePlanRanges?.(
        task.id,
        task.planRanges.filter((range) => range.id !== rangeId),
      );
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isPlanEditable,
    onChangePlanRanges,
    planSelection,
    selectedPlanRangeId,
    task.id,
    task.planRanges,
  ]);

  const {
    containerRef: workLogContainerRef,
    preview: workLogPreview,
    pending: workLogPending,
    draggingWorkLogId,
    startCreate: startWorkLogCreate,
    startBarPointerDown: startWorkLogBarPointerDown,
    cancelDrag: cancelWorkLogDrag,
  } = useWorkLogDrag({
    taskId: task.id,
    columns,
    columnWidth,
    viewMode,
    workLogs: task.workLogs,
    dayLayouts: isDayView ? dayLayouts : undefined,
    dayHours,
    onChangeWorkLogs: handleChangeWorkLogs,
    onBarClick: isMemoView
      ? (workLogId) => {
          startEdit(workLogId);
        }
      : undefined,
  });

  // 다른 업무 바 선택 시 이 행의 드래그/생성 중단
  useEffect(() => {
    if (!ownsSelection) cancelWorkLogDrag();
  }, [cancelWorkLogDrag, ownsSelection]);

  const clearWorkLogSelection = useCallback(() => {
    clearWorkLogSelectionGlobal();
    cancelWorkLogDrag();
  }, [cancelWorkLogDrag, clearWorkLogSelectionGlobal]);

  const handleBarSelect = useCallback(
    (workLogId: string) => {
      cancelWorkLogDrag();
      clearPlanSelection();
      selectWorkLog(workLogId);
    },
    [cancelWorkLogDrag, clearPlanSelection, selectWorkLog],
  );

  const handleEditNote = useCallback(
    (workLogId: string) => {
      clearPlanSelection();
      startEdit(workLogId);
    },
    [clearPlanSelection, startEdit],
  );

  const handleCancelNote = useCallback(() => {
    cancelEdit();
  }, [cancelEdit]);

  const handleCommitNote = useCallback(
    (workLogId: string, note: string) => {
      if (shouldDiscardNoteEdit()) return;
      if (!endEditIf(workLogId)) return;

      const log = task.workLogs.find((l) => l.id === workLogId);
      if (!log) return;
      const next = note.trim();
      const prev = (log.note ?? "").trim();
      if (next === prev) return;

      onChangeWorkLogs?.(
        task.id,
        task.workLogs.map((l) =>
          l.id === workLogId ? { ...l, note: next || null } : l,
        ),
      );
    },
    [endEditIf, onChangeWorkLogs, shouldDiscardNoteEdit, task.id, task.workLogs],
  );

  // 바 바깥 클릭 시 선택·편집·드래그 해제 (선택 소유 행만)
  useEffect(() => {
    if (!ownsSelection || !isWorkLogEditable) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target?.closest) return;
      if (target.closest(`[data-work-log-bar="${selectedWorkLogId}"]`)) return;
      if (target.closest("[data-work-log-note]")) return;
      // 같은 행 빈 곳은 container가 clear+생성대기 처리
      if (target.closest(`[data-task-timeline="${task.id}"]`)) return;
      clearWorkLogSelection();
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [
    clearWorkLogSelection,
    isWorkLogEditable,
    ownsSelection,
    selectedWorkLogId,
    task.id,
  ]);

  // Delete로 선택 바 삭제 (선택 소유 행만)
  useEffect(() => {
    if (!ownsSelection || !isWorkLogEditable || editingNoteId) return;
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
      if (!selectedWorkLogId) return;
      e.preventDefault();
      const workLogId = selectedWorkLogId;
      clearWorkLogSelection();
      onChangeWorkLogs?.(
        task.id,
        task.workLogs.filter((l) => l.id !== workLogId),
      );
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    clearWorkLogSelection,
    editingNoteId,
    isWorkLogEditable,
    onChangeWorkLogs,
    ownsSelection,
    selectedWorkLogId,
    task.id,
    task.workLogs,
  ]);

  // 목록에서 사라진 선택 정리
  useEffect(() => {
    if (!selectedWorkLogId || !ownsSelection) return;
    if (!task.workLogs.some((l) => l.id === selectedWorkLogId)) {
      clearWorkLogSelection();
    }
  }, [
    clearWorkLogSelection,
    ownsSelection,
    selectedWorkLogId,
    task.workLogs,
  ]);

  const {
    containerRef: planContainerRef,
    previewPlacement: planPreviewPlacement,
    draggingRangeId,
    startCreate: startPlanCreate,
    startBarPointerDown: startPlanBarPointerDown,
  } = usePlanDrag({
    columns,
    columnWidth,
    columnWidths: planColumnWidths,
    ranges: task.planRanges,
    enabled: isPlanEditable,
    onChangeRanges: handleChangePlanRanges,
    onSelect: (rangeId) => {
      if (rangeId) {
        clearWorkLogSelection();
        selectPlanRange(task.id, rangeId);
      } else {
        clearPlanSelection();
      }
    },
  });

  const setContainerRef = useCallback(
    (el: HTMLDivElement | null) => {
      (
        workLogContainerRef as React.MutableRefObject<HTMLDivElement | null>
      ).current = el;
      (
        planContainerRef as React.MutableRefObject<HTMLDivElement | null>
      ).current = el;
    },
    [workLogContainerRef, planContainerRef],
  );

  const pending = workLogPending;

  const rawWorkLogSegments = useMemo(
    () =>
      task.workLogs.flatMap((log) =>
        getWorkLogBarSegments(
          viewMode,
          log,
          columns,
          columnWidth,
          isDayView ? dayLayouts : undefined,
          dayHoursOptions,
        ),
      ),
    [
      task.workLogs,
      viewMode,
      columns,
      columnWidth,
      isDayView,
      dayLayouts,
      dayHoursOptions,
    ],
  );

  const planBars = useMemo(() => {
    if (!showPlan) return [];
    return task.planRanges.flatMap((range) => {
      const placement = getPlanBarPlacement(
        range.startDate,
        range.endDate,
        columns,
        columnWidth,
        planColumnWidths,
      );
      return placement ? [{ range, ...placement }] : [];
    });
  }, [showPlan, task.planRanges, columns, columnWidth, planColumnWidths]);

  const rawWorkLogPreview = useMemo(() => {
    if (!isWorkLogEditable || !workLogPreview) return null;
    const range = slotsToTimestamps(
      columns,
      workLogPreview.startSlot,
      workLogPreview.endExclusiveSlot,
      viewMode,
    );
    if (shouldDeleteWorkLog(range.startedAt, range.endedAt)) return null;
    const segments = getWorkLogBarSegments(
      viewMode,
      {
        id: "__preview__",
        taskId: task.id,
        startedAt: range.startedAt,
        endedAt: range.endedAt,
        note: null,
      },
      columns,
      columnWidth,
      isDayView ? dayLayouts : undefined,
      dayHoursOptions,
    );
    return segments[0] ?? null;
  }, [
    columnWidth,
    columns,
    dayHoursOptions,
    dayLayouts,
    isDayView,
    isWorkLogEditable,
    task.id,
    viewMode,
    workLogPreview,
  ]);

  // 줌아웃에서 가까운 작업시간 바는 틈 없이 잇는다. 드래그 중인 바는 미리보기로 대체.
  const { workLogSegments, workLogPreviewSegment } = useMemo(() => {
    const visible =
      draggingWorkLogId == null
        ? rawWorkLogSegments
        : rawWorkLogSegments.filter(
            (seg) => seg.workLogId !== draggingWorkLogId,
          );
    const laid = tightenCloseWorkLogBars(
      rawWorkLogPreview ? [...visible, rawWorkLogPreview] : visible,
      columnWidth,
    );
    return {
      workLogSegments: laid.filter((seg) => seg.workLogId !== "__preview__"),
      workLogPreviewSegment:
        laid.find((seg) => seg.workLogId === "__preview__") ?? null,
    };
  }, [columnWidth, draggingWorkLogId, rawWorkLogPreview, rawWorkLogSegments]);

  const needsContainerRef = isWorkLogEditable || isPlanEditable;

  return (
    <td
      colSpan={columns.length}
      data-timeline-zoom
      data-task-timeline={task.id}
      // z-0: 선택 링이 셀 밖으로 쌓여 왼쪽 sticky 틀 위에 그려지지 않게 함
      className="relative z-0 border border-zinc-300 p-0 dark:border-zinc-700"
      style={{ height: 36 }}
    >
      <div
        ref={needsContainerRef ? setContainerRef : undefined}
        className={`relative flex h-full select-none ${
          isWorkLogEditable || isPlanEditable ? "cursor-crosshair" : ""
        }`}
        style={{ width: totalWidth, minWidth: totalWidth }}
        onPointerDown={(e) => {
          if (pending) return;
          // 예정시간이 선택된 상태에서 빈 칸 좌클릭은 선택만 해제
          if (e.button === 0 && hasPlanSelection) {
            clearPlanSelection();
            clearWorkLogSelection();
            return;
          }
          // 좌클릭 드래그 = 작업시간. 작업시간을 넣을 수 없으면 예정시간.
          if (e.button === 0 && isWorkLogEditable) {
            clearWorkLogSelection();
            startWorkLogCreate(e.clientX, e.clientY);
            return;
          }
          if (e.button === 0 && isPlanEditable) {
            planSelection.clear();
            startPlanCreate(e.clientX);
            return;
          }
          // 우클릭 드래그 = 예정시간
          if (e.button === 2 && isPlanEditable) {
            e.preventDefault();
            planSelection.clear();
            startPlanCreate(e.clientX);
          }
        }}
        onContextMenu={(e) => {
          if (isPlanEditable) e.preventDefault();
        }}
      >
        {columns.map((col, index) => {
          const layout = dayLayouts?.[index];
          const width = isDayView && layout ? layout.width : columnWidth;
          const showDayGuides =
            isDayView && layout && getDayHourTicksVisible(columnWidth);
          const monthMode =
            viewMode === "month" ? getMonthTickMode(columnWidth) : "none";
          const isTodayCol = columnContainsDate(col, today);
          const todayBand =
            isTodayCol && !isDayView ? todayBandInColumn(col, today) : null;
          const dayTodayBg = isDayView && isTodayCol;
          return (
            <div
              key={col.key}
              className={`${timelineColumnClass(index === columns.length - 1)} h-full ${
                dayTodayBg ? TODAY_COL_BG : ""
              }`}
              style={timelineColumnBox(width)}
            >
              {todayBand ? (
                <div
                  aria-hidden
                  className={`pointer-events-none absolute inset-y-0 ${TODAY_BAND_BG}`}
                  style={{
                    left: `${todayBand.leftFrac * 100}%`,
                    width: `${todayBand.widthFrac * 100}%`,
                  }}
                />
              ) : null}
              {showDayGuides && layout ? (
                <DayColumnGuides
                  startHour={layout.startHour}
                  endHour={layout.endHour}
                  columnWidth={width}
                />
              ) : viewMode === "week" && getWeekDayTickVisible(columnWidth) ? (
                <WeekColumnGuides />
              ) : monthMode !== "none" ? (
                <MonthColumnGuides
                  startDate={col.startDate}
                  endDate={col.endDate}
                  mode={monthMode}
                />
              ) : null}
            </div>
          );
        })}

        {planBars.map((bar) =>
          draggingRangeId === bar.range.id ? null : (
            <PlanGanttBar
              key={bar.range.id}
              left={bar.left}
              width={bar.width}
              title={`Expected ${bar.range.startDate}–${bar.range.endDate}`}
              selected={selectedPlanRangeId === bar.range.id}
              interactive={isPlanEditable}
              disabled={pending}
              onBarPointerDown={
                isPlanEditable
                  ? (mode, clientX, clientY) =>
                      startPlanBarPointerDown(
                        bar.range.id,
                        mode,
                        clientX,
                        clientY,
                      )
                  : undefined
              }
            />
          ),
        )}

        {showPlan && planPreviewPlacement ? (
          <PlanGanttBar
            left={planPreviewPlacement.left}
            width={planPreviewPlacement.width}
            title="Plan preview"
            isPreview
            disabled
            interactive={false}
          />
        ) : null}

        {workLogSegments.map((seg) => {
          const log = task.workLogs.find((l) => l.id === seg.workLogId);
          if (!log) return null;
          const isSelected = selectedWorkLogId === seg.workLogId;
          const isEditingNote = editingNoteId === seg.workLogId;

          return (
            <WorkLogGanttBar
              key={seg.segmentKey}
              workLogId={seg.workLogId}
              status={task.status}
              left={seg.left}
              width={seg.width}
              flushLeft={seg.flushLeft}
              flushRight={seg.flushRight}
              note={log.note}
              selected={isSelected}
              editingNote={isEditingNote}
              interactive={isWorkLogEditable}
              disabled={pending}
              onSelect={isWorkLogEditable ? handleBarSelect : undefined}
              onEditNote={isMemoView ? handleEditNote : undefined}
              onCommitNote={isMemoView ? handleCommitNote : undefined}
              onCancelNote={isMemoView ? handleCancelNote : undefined}
              onBarPointerDown={
                isWorkLogEditable && isSelected && !isEditingNote
                  ? startWorkLogBarPointerDown
                  : undefined
              }
            />
          );
        })}

        {workLogPreviewSegment ? (
          <WorkLogGanttBar
            workLogId="__preview__"
            status={task.status}
            left={workLogPreviewSegment.left}
            width={workLogPreviewSegment.width}
            flushLeft={workLogPreviewSegment.flushLeft}
            flushRight={workLogPreviewSegment.flushRight}
            isPreview
            disabled
            interactive={false}
          />
        ) : null}
      </div>
    </td>
  );
}
