"use client";

import {
  getPlanBarDragMode,
  type PlanDragMode,
} from "@/components/schedule/use-plan-drag";

type PlanGanttBarProps = {
  left: number;
  width: number;
  title: string;
  isPreview?: boolean;
  selected?: boolean;
  interactive?: boolean;
  disabled?: boolean;
  onBarPointerDown?: (
    mode: Exclude<PlanDragMode, "create">,
    clientX: number,
    clientY: number,
  ) => void;
};

export default function PlanGanttBar({
  left,
  width,
  title,
  isPreview,
  selected = false,
  interactive = false,
  disabled,
  onBarPointerDown,
}: PlanGanttBarProps) {
  return (
    <div
      className={`absolute top-1 h-2 ${selected ? "z-20" : "z-[1]"} ${
        isPreview ? "pointer-events-none opacity-60" : ""
      }`}
      style={{ left, width: Math.max(width, 3) }}
      title={title}
      onPointerDown={(e) => {
        if (disabled || isPreview || !interactive || !onBarPointerDown) return;
        // 예정바 선택·이동은 우클릭. 좌클릭은 행으로 넘겨 작업바 생성·선택 해제.
        if (e.button !== 2) return;
        e.stopPropagation();
        e.preventDefault();
        const rect = e.currentTarget.getBoundingClientRect();
        const mode = getPlanBarDragMode(e.clientX, rect);
        onBarPointerDown(mode, e.clientX, e.clientY);
      }}
    >
      <div
        className={`h-full w-full rounded border border-dashed ${
          selected
            ? "border-sky-600 bg-sky-300/90 dark:border-sky-400 dark:bg-sky-700/70"
            : "border-zinc-400 bg-zinc-200/70 dark:border-zinc-500 dark:bg-zinc-700/50"
        } ${
          interactive && !disabled ? "cursor-pointer active:cursor-grabbing" : ""
        }`}
      />
      {interactive && !disabled && !isPreview ? (
        <>
          <div className="absolute inset-y-0 left-0 w-1.5 cursor-w-resize" />
          <div className="absolute inset-y-0 right-0 w-1.5 cursor-e-resize" />
        </>
      ) : null}
    </div>
  );
}
