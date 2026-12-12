"use client";

import { clampMetaColumnWidth } from "@/components/schedule/schedule-board-state";
import type { PointerEvent as ReactPointerEvent } from "react";

type MetaFrameResizeHandleProps = {
  label: string;
  width: number;
  onResize: (nextWidth: number) => void;
  onResizeEnd: (nextWidth: number) => void;
};

/** 헤더 오른쪽 경계만 잡는다. 행 전체를 핸들로 두면 셀 클릭·드래그와 겹친다. */
export default function MetaFrameResizeHandle({
  label,
  width,
  onResize,
  onResizeEnd,
}: MetaFrameResizeHandleProps) {
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startWidth = width;
    const handle = event.currentTarget;
    try {
      handle.setPointerCapture(event.pointerId);
    } catch {
      // 캡처가 거절돼도 아래 리스너로 드래그는 이어진다.
    }

    const apply = (clientX: number) =>
      clampMetaColumnWidth(startWidth + clientX - startX);

    const onMove = (ev: PointerEvent) => {
      onResize(apply(ev.clientX));
    };
    const onUp = (ev: PointerEvent) => {
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", onUp);
      handle.removeEventListener("pointercancel", onUp);
      onResizeEnd(apply(ev.clientX));
    };
    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onUp);
    handle.addEventListener("pointercancel", onUp);
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={`Resize ${label}`}
      title="Drag to resize"
      onPointerDown={onPointerDown}
      className="absolute inset-y-0 right-0 z-30 w-1.5 cursor-col-resize touch-none hover:bg-sky-500/80"
    />
  );
}
