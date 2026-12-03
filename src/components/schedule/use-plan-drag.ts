"use client";

import { getPlanBarPlacement } from "@/lib/schedule/plan-bar-placements";
import type { PlanBarPlacement } from "@/lib/schedule/plan-bar-placements";
import { newPlanRangeId } from "@/lib/schedule/plan-ranges";
import {
  datesToPlanSlotRange,
  getPlanDaySlotCount,
  planSlotsToDates,
  xToPlanDaySlot,
} from "@/lib/schedule/plan-timeline-utils";
import type { PlanRange, TimelineColumn } from "@/lib/schedule/types";
import { useCallback, useEffect, useRef, useState } from "react";

export type PlanDragMode = "create" | "resize-start" | "resize-end" | "move";

type DragState = {
  mode: PlanDragMode;
  rangeId: string;
  anchorSlot: number;
  currentSlot: number;
  origStart: number;
  origEndExclusive: number;
};

type PendingBar = {
  mode: Exclude<PlanDragMode, "create">;
  rangeId: string;
  anchorSlot: number;
  origStart: number;
  origEndExclusive: number;
  startX: number;
  startY: number;
};

const DRAG_THRESHOLD_PX = 5;

type UsePlanDragOptions = {
  columns: TimelineColumn[];
  columnWidth: number;
  columnWidths?: number[];
  ranges: PlanRange[];
  enabled: boolean;
  onChangeRanges: (ranges: PlanRange[]) => void;
  onSelect: (rangeId: string | null) => void;
};

function computePreview(state: DragState, slotCount: number) {
  const { mode, anchorSlot, currentSlot, origStart, origEndExclusive } = state;
  if (mode === "create") {
    const start = Math.min(anchorSlot, currentSlot);
    return { startSlot: start, endExclusiveSlot: Math.max(anchorSlot, currentSlot) + 1 };
  }
  if (mode === "resize-start") {
    return {
      startSlot: Math.max(0, Math.min(currentSlot, origEndExclusive)),
      endExclusiveSlot: origEndExclusive,
    };
  }
  if (mode === "resize-end") {
    return {
      startSlot: origStart,
      endExclusiveSlot: Math.max(origStart, Math.min(slotCount, currentSlot + 1)),
    };
  }
  const span = origEndExclusive - origStart;
  let start = origStart + (currentSlot - anchorSlot);
  start = Math.max(0, Math.min(Math.max(slotCount - span, 0), start));
  return { startSlot: start, endExclusiveSlot: start + span };
}

export function getPlanBarDragMode(
  clientX: number,
  rect: DOMRect,
): Exclude<PlanDragMode, "create"> {
  const handle = 6;
  const x = clientX - rect.left;
  if (x <= handle) return "resize-start";
  if (x >= rect.width - handle) return "resize-end";
  return "move";
}

export function usePlanDrag({
  columns,
  columnWidth,
  columnWidths,
  ranges,
  enabled,
  onChangeRanges,
  onSelect,
}: UsePlanDragOptions) {
  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const pendingRef = useRef<PendingBar | null>(null);
  const rangesRef = useRef(ranges);
  const onChangeRef = useRef(onChangeRanges);
  const onSelectRef = useRef(onSelect);
  rangesRef.current = ranges;
  onChangeRef.current = onChangeRanges;
  onSelectRef.current = onSelect;

  const [previewPlacement, setPreviewPlacement] =
    useState<PlanBarPlacement | null>(null);
  const [draggingRangeId, setDraggingRangeId] = useState<string | null>(null);

  const slotCount = getPlanDaySlotCount(columns);

  const slotAt = useCallback(
    (clientX: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return 0;
      return xToPlanDaySlot(clientX, rect.left, columnWidth, columns, columnWidths);
    },
    [columnWidth, columnWidths, columns],
  );

  const showPreview = useCallback(
    (state: DragState) => {
      const preview = computePreview(state, slotCount);
      if (preview.endExclusiveSlot <= preview.startSlot) {
        setPreviewPlacement(null);
        return;
      }
      const dates = planSlotsToDates(columns, preview.startSlot, preview.endExclusiveSlot);
      setPreviewPlacement(
        dates
          ? getPlanBarPlacement(
              dates.startDate,
              dates.endDate,
              columns,
              columnWidth,
              columnWidths,
            )
          : null,
      );
    },
    [columnWidth, columnWidths, columns, slotCount],
  );

  const endDrag = useCallback(() => {
    const state = dragRef.current;
    dragRef.current = null;
    setPreviewPlacement(null);
    setDraggingRangeId(null);
    if (!state) return;
    const preview = computePreview(state, slotCount);
    const current = rangesRef.current;
    if (preview.endExclusiveSlot <= preview.startSlot) {
      onChangeRef.current(current.filter((range) => range.id !== state.rangeId));
      onSelectRef.current(null);
      return;
    }
    const dates = planSlotsToDates(columns, preview.startSlot, preview.endExclusiveSlot);
    if (!dates) return;
    if (state.mode === "create") {
      onChangeRef.current([
        ...current,
        { id: state.rangeId, startDate: dates.startDate, endDate: dates.endDate },
      ]);
    } else {
      onChangeRef.current(
        current.map((range) =>
          range.id === state.rangeId
            ? { ...range, startDate: dates.startDate, endDate: dates.endDate }
            : range,
        ),
      );
    }
    onSelectRef.current(state.rangeId);
  }, [columns, slotCount]);

  useEffect(() => {
    if (!enabled) return;

    const onMove = (e: PointerEvent) => {
      const pending = pendingRef.current;
      if (pending && !dragRef.current) {
        const dx = e.clientX - pending.startX;
        const dy = e.clientY - pending.startY;
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
        pendingRef.current = null;
        const state: DragState = {
          mode: pending.mode,
          rangeId: pending.rangeId,
          anchorSlot: pending.anchorSlot,
          currentSlot: pending.anchorSlot,
          origStart: pending.origStart,
          origEndExclusive: pending.origEndExclusive,
        };
        dragRef.current = state;
        setDraggingRangeId(pending.rangeId);
        showPreview(state);
        return;
      }
      const state = dragRef.current;
      if (!state) return;
      state.currentSlot = slotAt(e.clientX);
      showPreview(state);
    };

    const onUp = () => {
      const pending = pendingRef.current;
      if (pending && !dragRef.current) {
        pendingRef.current = null;
        onSelectRef.current(pending.rangeId);
        return;
      }
      if (!dragRef.current) return;
      endDrag();
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [enabled, endDrag, showPreview, slotAt]);

  const startCreate = useCallback(
    (clientX: number) => {
      if (!enabled || dragRef.current || pendingRef.current) return;
      const slot = slotAt(clientX);
      const state: DragState = {
        mode: "create",
        rangeId: newPlanRangeId(),
        anchorSlot: slot,
        currentSlot: slot,
        origStart: slot,
        origEndExclusive: slot + 1,
      };
      dragRef.current = state;
      setDraggingRangeId(state.rangeId);
      showPreview(state);
    },
    [enabled, showPreview, slotAt],
  );

  const startBarPointerDown = useCallback(
    (
      rangeId: string,
      mode: Exclude<PlanDragMode, "create">,
      clientX: number,
      clientY: number,
    ) => {
      if (!enabled || dragRef.current) return;
      const range = rangesRef.current.find((item) => item.id === rangeId);
      if (!range) return;
      const slots = datesToPlanSlotRange(range.startDate, range.endDate, columns);
      if (!slots) return;
      onSelectRef.current(rangeId);
      pendingRef.current = {
        mode,
        rangeId,
        anchorSlot: slotAt(clientX),
        origStart: slots.startSlot,
        origEndExclusive: slots.endExclusiveSlot,
        startX: clientX,
        startY: clientY,
      };
    },
    [columns, enabled, slotAt],
  );

  return {
    containerRef,
    previewPlacement,
    draggingRangeId,
    startCreate,
    startBarPointerDown,
  };
}
