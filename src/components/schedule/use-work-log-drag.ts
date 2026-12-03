"use client";

import type { DayColumnLayout } from "@/lib/schedule/day-workday-layout";
import { newTempId } from "@/lib/schedule/schedule-draft-diff";
import {
  computeVisibleMoveRange,
  getSlotCount,
  listTimelineDates,
  shouldDeleteWorkLog,
  slotsToTimestamps,
  snapSlotsToFullDays,
  splitSlotsByDayWorkHours,
  workLogToSlotRange,
  xToSlotIndex,
  type DayHourRange,
} from "@/lib/schedule/work-log-timeline-utils";
import type { TimelineColumn, ViewMode, WorkLog } from "@/lib/schedule/types";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export type WorkLogDragMode =
  | "create"
  | "resize-start"
  | "resize-end"
  | "move";

type DragState = {
  mode: WorkLogDragMode;
  workLogId?: string;
  anchorSlot: number;
  currentSlot: number;
  origStart: number;
  origEndExclusive: number;
};

export type WorkLogPreview = {
  startSlot: number;
  endExclusiveSlot: number;
  isNew: boolean;
};

type PendingBar = {
  mode: Exclude<WorkLogDragMode, "create">;
  workLogId: string;
  anchorSlot: number;
  origStart: number;
  origEndExclusive: number;
  startX: number;
  startY: number;
};

type PendingCreate = {
  anchorSlot: number;
  startX: number;
  startY: number;
};

const DRAG_THRESHOLD_PX = 5;
const FULL_DAY_HOURS: DayHourRange = { startHour: 0, endHour: 24 };

type UseWorkLogDragOptions = {
  taskId: string;
  columns: TimelineColumn[];
  columnWidth: number;
  viewMode: ViewMode;
  workLogs: WorkLog[];
  dayLayouts?: DayColumnLayout[];
  /** 주·월에서 칸 안 시각을 표시 시간대에 맞출 때 사용 */
  dayHours?: DayHourRange;
  onBarClick?: (workLogId: string, anchor: { x: number; y: number }) => void;
  /** draft: 해당 업무 workLogs 전체 교체 */
  onChangeWorkLogs: (taskId: string, workLogs: WorkLog[]) => void;
};

type PreviewContext = {
  slotCount: number;
  dayLayouts?: DayColumnLayout[];
  /** 주 뷰: 야간을 건너뛰고 길이를 유지할 때 쓰는 날짜별 표시 시 */
  moveLayouts?: DayColumnLayout[];
  viewMode: ViewMode;
  dayHours: DayHourRange;
};

/** 날짜 경계 클램프 없이 미리보기 범위 계산 (저장 시 근무시 단위로 분할) */
function computePreview(state: DragState, ctx: PreviewContext): WorkLogPreview {
  const { slotCount, dayLayouts, moveLayouts, viewMode, dayHours } = ctx;
  const { mode, anchorSlot, currentSlot, origStart, origEndExclusive } = state;

  let preview: WorkLogPreview;

  if (mode === "create") {
    const start = Math.max(0, Math.min(anchorSlot, currentSlot));
    const end = Math.min(slotCount, Math.max(anchorSlot, currentSlot) + 1);
    preview = { startSlot: start, endExclusiveSlot: end, isNew: true };
  } else if (mode === "resize-start") {
    const endCap = Math.min(origEndExclusive, slotCount);
    const start = Math.max(0, Math.min(currentSlot, endCap));
    preview = {
      startSlot: start,
      endExclusiveSlot: endCap,
      isNew: false,
    };
  } else if (mode === "resize-end") {
    const startCap = Math.max(0, origStart);
    const endEx = Math.max(startCap, Math.min(slotCount, currentSlot + 1));
    preview = {
      startSlot: startCap,
      endExclusiveSlot: endEx,
      isNew: false,
    };
  } else {
    // move: 표시 근무시만 이어 붙여 길이를 유지 (야간 공백은 건너뜀)
    const layouts =
      dayLayouts && dayLayouts.length > 0 ? dayLayouts : moveLayouts;
    const moved =
      layouts && layouts.length > 0
        ? computeVisibleMoveRange(
            origStart,
            origEndExclusive,
            anchorSlot,
            currentSlot,
            layouts,
          )
        : null;
    if (moved) {
      preview = { ...moved, isNew: false };
    } else {
      const span = Math.max(1, origEndExclusive - origStart);
      const delta = currentSlot - anchorSlot;
      let start = origStart + delta;
      start = Math.max(0, Math.min(Math.max(0, slotCount - span), start));
      preview = {
        startSlot: start,
        endExclusiveSlot: start + span,
        isNew: false,
      };
    }
  }

  // 월: 드래그한 날은 시각과 무관하게 그날 전체
  if (viewMode === "month" && preview.endExclusiveSlot > preview.startSlot) {
    const snapped = snapSlotsToFullDays(
      preview.startSlot,
      preview.endExclusiveSlot,
      dayHours,
    );
    return { ...preview, ...snapped };
  }

  return preview;
}

export function useWorkLogDrag({
  taskId,
  columns,
  columnWidth,
  viewMode,
  workLogs,
  dayLayouts,
  dayHours: dayHoursProp,
  onBarClick,
  onChangeWorkLogs,
}: UseWorkLogDragOptions) {
  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const pendingBarRef = useRef<PendingBar | null>(null);
  const pendingCreateRef = useRef<PendingCreate | null>(null);
  const onBarClickRef = useRef(onBarClick);
  onBarClickRef.current = onBarClick;
  const onChangeWorkLogsRef = useRef(onChangeWorkLogs);
  onChangeWorkLogsRef.current = onChangeWorkLogs;
  const workLogsRef = useRef(workLogs);
  workLogsRef.current = workLogs;

  const [preview, setPreview] = useState<WorkLogPreview | null>(null);
  const [draggingWorkLogId, setDraggingWorkLogId] = useState<string | null>(
    null,
  );

  const slotCount = getSlotCount(columns, viewMode);
  const dayHours = dayHoursProp ?? FULL_DAY_HOURS;

  // 주 뷰는 열 너비가 균일해서 일 뷰 레이아웃이 없다. 표시 시만 이어 붙인다.
  const moveLayouts = useMemo(() => {
    if (viewMode !== "week" || (dayLayouts && dayLayouts.length > 0)) {
      return undefined;
    }
    return listTimelineDates(columns).map((date) => ({
      date,
      startHour: dayHours.startHour,
      endHour: dayHours.endHour,
      width: 0,
      offset: 0,
    }));
  }, [columns, dayHours.endHour, dayHours.startHour, dayLayouts, viewMode]);

  const previewCtx = useMemo<PreviewContext>(
    () => ({
      slotCount,
      dayLayouts,
      moveLayouts,
      viewMode,
      dayHours,
    }),
    [dayHours, dayLayouts, moveLayouts, slotCount, viewMode],
  );

  const slotAt = useCallback(
    (clientX: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return 0;
      return xToSlotIndex(
        clientX,
        rect.left,
        columnWidth,
        columns,
        viewMode,
        dayLayouts,
        dayHours,
      );
    },
    [columnWidth, columns, dayHours, dayLayouts, viewMode],
  );

  const activateBarDrag = useCallback((pendingBar: PendingBar) => {
    pendingCreateRef.current = null;
    dragRef.current = {
      mode: pendingBar.mode,
      workLogId: pendingBar.workLogId,
      anchorSlot: pendingBar.anchorSlot,
      currentSlot: pendingBar.anchorSlot,
      origStart: pendingBar.origStart,
      origEndExclusive: pendingBar.origEndExclusive,
    };
    setDraggingWorkLogId(pendingBar.workLogId);
    setPreview({
      startSlot: pendingBar.origStart,
      endExclusiveSlot: pendingBar.origEndExclusive,
      isNew: false,
    });
  }, []);

  const activateCreateDrag = useCallback(
    (pendingCreate: PendingCreate, currentSlot?: number) => {
      pendingBarRef.current = null;
      const slot = currentSlot ?? pendingCreate.anchorSlot;
      dragRef.current = {
        mode: "create",
        anchorSlot: pendingCreate.anchorSlot,
        currentSlot: slot,
        origStart: pendingCreate.anchorSlot,
        origEndExclusive: pendingCreate.anchorSlot + 1,
      };
      setDraggingWorkLogId(null);
      setPreview(
        computePreview(
          {
            mode: "create",
            anchorSlot: pendingCreate.anchorSlot,
            currentSlot: slot,
            origStart: pendingCreate.anchorSlot,
            origEndExclusive: pendingCreate.anchorSlot + 1,
          },
          previewCtx,
        ),
      );
    },
    [previewCtx],
  );

  /** 진행 중 드래그/생성을 저장 없이 중단 */
  const cancelDrag = useCallback(() => {
    pendingBarRef.current = null;
    pendingCreateRef.current = null;
    dragRef.current = null;
    setPreview(null);
    setDraggingWorkLogId(null);
  }, []);

  const persist = useCallback(
    (state: DragState, range: WorkLogPreview) => {
      // 날짜를 넘기면 헤더 근무시 단위로 잘라 여러 로그로 저장
      const segments = splitSlotsByDayWorkHours(
        range.startSlot,
        range.endExclusiveSlot,
        dayLayouts,
        listTimelineDates(columns).length,
        dayHours,
      );

      const current = workLogsRef.current;

      if (segments.length === 0) {
        if (state.mode !== "create" && state.workLogId) {
          onChangeWorkLogsRef.current(
            taskId,
            current.filter((l) => l.id !== state.workLogId),
          );
        }
        return;
      }

      const timestamped = segments.map((seg) =>
        slotsToTimestamps(
          columns,
          seg.startSlot,
          seg.endExclusiveSlot,
          viewMode,
        ),
      );

      const valid = timestamped.filter(
        (t) => !shouldDeleteWorkLog(t.startedAt, t.endedAt),
      );
      if (valid.length === 0) {
        if (state.mode !== "create" && state.workLogId) {
          onChangeWorkLogsRef.current(
            taskId,
            current.filter((l) => l.id !== state.workLogId),
          );
        }
        return;
      }

      if (state.mode === "create") {
        const created: WorkLog[] = valid.map(({ startedAt, endedAt }) => ({
          id: newTempId(),
          taskId,
          startedAt,
          endedAt,
          note: null,
        }));
        onChangeWorkLogsRef.current(taskId, [...current, ...created]);
        return;
      }

      if (!state.workLogId) return;
      const log = current.find((l) => l.id === state.workLogId);
      const note = log?.note ?? null;

      const [first, ...rest] = valid;
      let next = current.map((l) =>
        l.id === state.workLogId
          ? {
              ...l,
              startedAt: first.startedAt,
              endedAt: first.endedAt,
              note,
            }
          : l,
      );

      for (const { startedAt, endedAt } of rest) {
        next = [
          ...next,
          {
            id: newTempId(),
            taskId,
            startedAt,
            endedAt,
            note,
          },
        ];
      }
      onChangeWorkLogsRef.current(taskId, next);
    },
    [columns, dayHours, dayLayouts, taskId, viewMode],
  );

  const endDrag = useCallback(() => {
    const state = dragRef.current;
    dragRef.current = null;
    setPreview(null);
    setDraggingWorkLogId(null);
    if (!state) return;
    const range = computePreview(state, previewCtx);
    persist(state, range);
  }, [persist, previewCtx]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const pendingCreate = pendingCreateRef.current;
      if (pendingCreate && !dragRef.current) {
        const dx = e.clientX - pendingCreate.startX;
        const dy = e.clientY - pendingCreate.startY;
        if (Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
          pendingCreateRef.current = null;
          activateCreateDrag(pendingCreate, slotAt(e.clientX));
        }
        return;
      }

      const pendingBar = pendingBarRef.current;
      if (pendingBar && !dragRef.current) {
        const dx = e.clientX - pendingBar.startX;
        const dy = e.clientY - pendingBar.startY;
        if (Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
          pendingBarRef.current = null;
          activateBarDrag(pendingBar);
        } else {
          return;
        }
      }

      const state = dragRef.current;
      if (!state) return;
      state.currentSlot = slotAt(e.clientX);
      setPreview(computePreview(state, previewCtx));
    };

    const onUp = () => {
      // 클릭만으로는 생성하지 않음
      if (pendingCreateRef.current && !dragRef.current) {
        pendingCreateRef.current = null;
        return;
      }

      const pendingBar = pendingBarRef.current;
      if (pendingBar && !dragRef.current) {
        pendingBarRef.current = null;
        onBarClickRef.current?.(pendingBar.workLogId, {
          x: pendingBar.startX,
          y: pendingBar.startY,
        });
        return;
      }
      endDrag();
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [
    activateBarDrag,
    activateCreateDrag,
    endDrag,
    previewCtx,
    slotAt,
  ]);

  const startCreate = useCallback(
    (clientX: number, clientY: number) => {
      if (pendingBarRef.current || dragRef.current) return;
      pendingCreateRef.current = {
        anchorSlot: slotAt(clientX),
        startX: clientX,
        startY: clientY,
      };
    },
    [slotAt],
  );

  const startBarPointerDown = useCallback(
    (
      mode: Exclude<WorkLogDragMode, "create">,
      workLogId: string,
      clientX: number,
      clientY: number,
    ) => {
      const log = workLogs.find((l) => l.id === workLogId);
      if (!log) return;
      const range = workLogToSlotRange(
        log.startedAt,
        log.endedAt,
        columns,
        viewMode,
      );
      if (!range) return;

      pendingCreateRef.current = null;
      pendingBarRef.current = {
        mode,
        workLogId,
        anchorSlot: slotAt(clientX),
        origStart: range.startSlot,
        origEndExclusive: range.endExclusiveSlot,
        startX: clientX,
        startY: clientY,
      };
    },
    [columns, slotAt, viewMode, workLogs],
  );

  return {
    containerRef,
    preview,
    pending: false,
    draggingWorkLogId,
    startCreate,
    startBarPointerDown,
    cancelDrag,
  };
}

export function getBarDragMode(
  clientX: number,
  rect: DOMRect,
): Exclude<WorkLogDragMode, "create"> {
  const HANDLE = 6;
  const x = clientX - rect.left;
  if (x <= HANDLE) return "resize-start";
  if (x >= rect.width - HANDLE) return "resize-end";
  return "move";
}
