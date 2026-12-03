import type { TaskStatus } from "@/lib/schedule/types";
import { STATUS_COLORS } from "@/lib/schedule/types";

type GanttBarProps = {
  status: TaskStatus;
  startIndex: number;
  span: number;
  columnWidth: number;
  title?: string;
  /** plan=계획 일정(연한 배경), work=실제 작업시간 */
  variant?: "plan" | "work";
  /** 부모가 위치를 잡을 때 true */
  embedded?: boolean;
  /** 왼쪽 이웃 바와 틈 없이 잇기 위해 왼쪽 모서리·테두리를 없앰 */
  flushLeft?: boolean;
  /** 오른쪽 이웃 바와 틈 없이 잇기 위해 오른쪽 모서리·테두리를 없앰 */
  flushRight?: boolean;
  className?: string;
};

function barShapeClass(flushLeft?: boolean, flushRight?: boolean): string {
  if (flushLeft && flushRight) return "rounded-none border-y border-x-0";
  if (flushLeft) return "rounded-r border-y border-r border-l-0";
  if (flushRight) return "rounded-l border-y border-l border-r-0";
  return "rounded border";
}

export default function GanttBar({
  status,
  startIndex,
  span,
  columnWidth,
  title,
  variant = "work",
  embedded = false,
  flushLeft = false,
  flushRight = false,
  className = "",
}: GanttBarProps) {
  const left = startIndex * columnWidth + 2;
  const width = Math.max(span * columnWidth - 4, 4);
  const isPlan = variant === "plan";

  return (
    <div
      className={`${barShapeClass(flushLeft, flushRight)} ${
        embedded
          ? ""
          : `absolute left-0 ${
              isPlan
                ? "top-1 h-2 pointer-events-none"
                : "top-1/2 h-5 -translate-y-1/2"
            }`
      } ${
        isPlan
          ? "border-dashed border-zinc-400 bg-zinc-200/70 dark:border-zinc-500 dark:bg-zinc-700/50"
          : STATUS_COLORS[status]
      } ${className}`}
      style={embedded ? { width: "100%", height: "100%" } : { left, width }}
      {...(title ? { title } : {})}
    />
  );
}
