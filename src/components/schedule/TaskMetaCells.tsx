"use client";

import {
  getLastVisibleMetaKey,
  getMetaStickyLefts,
  type ColumnKey,
  type MetaColumnKey,
} from "@/components/schedule/schedule-board-state";
import { totalWorkLogHours } from "@/lib/schedule/timeline-utils";
import {
  STATUS_COLORS,
  STATUS_LABELS,
  TASK_STATUSES,
  type ProjectMember,
  type Task,
  type TaskStatus,
} from "@/lib/schedule/types";
import {
  type DragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";

type TaskMetaCellsProps = {
  task: Task;
  members: ProjectMember[];
  visibleColumns: Record<ColumnKey, boolean>;
  columnWidths: Record<MetaColumnKey, number>;
  onEdit: (task: Task) => void;
  /** draft: 제목/상태/담당자 패치 */
  onPatchTask?: (
    taskId: string,
    patch: Partial<Pick<Task, "title" | "status" | "assigneeId" | "assignee">>,
  ) => void;
  /** board reorder: HTML5 DnD / hierarchy nest: 제목 pointer 드래그 */
  dragMode?: "none" | "reorder" | "nest";
  dragTitle?: string;
  depth?: number;
  hasChildren?: boolean;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  showDropIndicatorAbove?: boolean;
  showDropIndicatorBelow?: boolean;
  nestHighlight?: boolean;
  onDragHandleStart?: () => void;
  onDragHandleEnd?: () => void;
  onNestPointerDown?: (e: ReactPointerEvent) => void;
  /** Replay: 제어 컴포넌트로 상태 반영, 편집 비활성 */
  readOnly?: boolean;
  /** 인라인 제목 편집 모드 (더블클릭 / 신규 추가 직후) */
  isEditingTitle?: boolean;
  onStartTitleEdit?: () => void;
  onEndTitleEdit?: () => void;
};

const cellClass =
  "border border-zinc-300 px-2 py-1 text-xs dark:border-zinc-700";

/** appearance-none: 네이티브 아래 화살표를 숨긴다. 셀 패딩만 쓰려고 select 패딩은 없앤다. */
const selectChrome =
  "w-full cursor-pointer appearance-none bg-transparent p-0 font-semibold outline-none disabled:cursor-default disabled:opacity-100";

const workerSelectClass = `${selectChrome} text-sm text-zinc-950 dark:text-zinc-50`;

/** 색이 깔린 State는 어두운 글자, ToDo(planned)만 배경에 맞춰 밝기를 바꾼다. */
const statusSelectClass = `${selectChrome} text-xs text-zinc-950`;

const statusPlainClass = `${selectChrome} text-xs text-zinc-950 dark:text-zinc-50`;

/** border 틈을 막기 위해 배경을 1px 바깥까지 깔음 */
const stickyShell =
  "sticky z-10 relative before:pointer-events-none before:absolute before:-inset-px before:-z-10";

const stickyEdge =
  "after:pointer-events-none after:absolute after:inset-y-0 after:-right-px after:z-[1] after:w-px after:bg-zinc-400/90 after:content-[''] dark:after:bg-zinc-500 shadow-[4px_0_10px_-6px_rgba(0,0,0,0.28)] dark:shadow-[4px_0_10px_-6px_rgba(0,0,0,0.55)]";

function stickyStyle(
  key: MetaColumnKey,
  lefts: Partial<Record<MetaColumnKey, number>>,
  widths: Record<MetaColumnKey, number>,
) {
  const width = widths[key];
  return {
    left: lefts[key] ?? 0,
    width,
    minWidth: width,
    maxWidth: width,
  };
}

function stickyCellClass(
  key: MetaColumnKey,
  lastKey: MetaColumnKey,
  bg: string,
  beforeBg: string,
  extra = "",
) {
  const edge = key === lastKey ? stickyEdge : "";
  return `${cellClass} ${stickyShell} ${bg} ${beforeBg} ${edge} ${extra}`.trim();
}

/** planned은 간트와 같이 채움 없음 → sticky용 불투명 배경만 */
function stateCellBg(status: TaskStatus) {
  if (status === "planned") return "bg-white dark:bg-black";
  return STATUS_COLORS[status];
}

function stateBeforeBg(status: TaskStatus) {
  if (status === "planned") return "before:bg-white dark:before:bg-black";
  if (status === "doing") return "before:bg-orange-400";
  if (status === "done") return "before:bg-green-500";
  return "before:bg-zinc-400";
}

export default function TaskMetaCells({
  task,
  members,
  visibleColumns,
  columnWidths,
  onEdit,
  onPatchTask,
  dragMode = "none",
  dragTitle = "Drag to reorder",
  depth = 0,
  hasChildren = false,
  collapsed = false,
  onToggleCollapse,
  showDropIndicatorAbove = false,
  showDropIndicatorBelow = false,
  nestHighlight = false,
  onDragHandleStart,
  onDragHandleEnd,
  onNestPointerDown,
  readOnly = false,
  isEditingTitle = false,
  onStartTitleEdit,
  onEndTitleEdit,
}: TaskMetaCellsProps) {
  const stickyLefts = getMetaStickyLefts(visibleColumns, columnWidths);
  const cellStyle = (key: MetaColumnKey) =>
    stickyStyle(key, stickyLefts, columnWidths);
  const lastMetaKey = getLastVisibleMetaKey(visibleColumns);
  // 셀 배경은 즉시 반영; draft props와 동기화
  const [status, setStatus] = useState(task.status);
  const [titleDraft, setTitleDraft] = useState(task.title);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const titleClickTimerRef = useRef<number | null>(null);
  const skipTitleBlurRef = useRef(false);
  useEffect(() => {
    setStatus(task.status);
  }, [task.status]);
  useEffect(() => {
    setTitleDraft(task.title);
  }, [task.title]);
  useEffect(() => {
    if (!isEditingTitle) return;
    const el = titleInputRef.current;
    if (!el) return;
    el.focus();
    el.select();
  }, [isEditingTitle]);
  useEffect(() => {
    return () => {
      if (titleClickTimerRef.current) {
        window.clearTimeout(titleClickTimerRef.current);
      }
    };
  }, []);

  const commitTitleEdit = () => {
    const next = titleDraft.trim();
    onEndTitleEdit?.();
    if (!next || next === task.title) {
      setTitleDraft(task.title);
      return;
    }
    onPatchTask?.(task.id, { title: next });
  };

  const cancelTitleEdit = () => {
    setTitleDraft(task.title);
    onEndTitleEdit?.();
  };

  const onTitleKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commitTitleEdit();
    } else if (e.key === "Escape") {
      e.preventDefault();
      skipTitleBlurRef.current = true;
      cancelTitleEdit();
    }
  };

  const dropLine =
    showDropIndicatorAbove && showDropIndicatorBelow
      ? "shadow-[inset_0_2px_0_0_#0ea5e9,inset_0_-2px_0_0_#0ea5e9]"
      : showDropIndicatorAbove
        ? "shadow-[inset_0_2px_0_0_#0ea5e9]"
        : showDropIndicatorBelow
          ? "shadow-[inset_0_-2px_0_0_#0ea5e9]"
          : "";

  const titleBg = nestHighlight
    ? "bg-sky-100 ring-2 ring-inset ring-sky-400 dark:bg-sky-950/50 dark:ring-sky-500"
    : "bg-white dark:bg-black";
  const titleBefore = nestHighlight
    ? "before:bg-sky-100 dark:before:bg-sky-950"
    : "before:bg-white dark:before:bg-black";

  const isNest = dragMode === "nest";
  const plainBg = "bg-white dark:bg-black";
  const plainBefore = "before:bg-white dark:before:bg-black";

  return (
    <>
      <td
        className={stickyCellClass(
          "title",
          lastMetaKey,
          titleBg,
          titleBefore,
          dropLine,
        )}
        style={cellStyle("title")}
      >
        <div
          className="flex items-center gap-1"
          style={{ paddingLeft: depth > 0 ? depth * 12 : undefined }}
        >
          {isNest ? (
            <button
              type="button"
              disabled={!hasChildren}
              onClick={(e) => {
                e.stopPropagation();
                if (hasChildren) onToggleCollapse?.();
              }}
              className={`flex h-5 w-2 shrink-0 items-center justify-center text-lg leading-none ${hasChildren
                ? "text-zinc-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-zinc-100"
                : "cursor-default text-zinc-300 dark:text-zinc-600"
                }`}
              aria-label={
                hasChildren ? (collapsed ? "Expand" : "Collapse") : undefined
              }
              title={hasChildren ? (collapsed ? "Expand" : "Collapse") : undefined}
            >
              {hasChildren ? (collapsed ? "▸" : "▾") : "▸"}
            </button>
          ) : null}

          {dragMode === "reorder" ? (
            <span
              draggable
              onDragStart={(e: DragEvent) => {
                e.stopPropagation();
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", task.id);
                onDragHandleStart?.();
              }}
              onDragEnd={(e: DragEvent) => {
                e.stopPropagation();
                onDragHandleEnd?.();
              }}
              className="cursor-grab select-none px-0.5 text-zinc-400 hover:text-zinc-600 active:cursor-grabbing dark:hover:text-zinc-300"
              title={dragTitle}
              aria-label={dragTitle}
            >
              ⋮⋮
            </span>
          ) : null}

          {isEditingTitle && !readOnly ? (
            <input
              ref={titleInputRef}
              type="text"
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={() => {
                if (skipTitleBlurRef.current) {
                  skipTitleBlurRef.current = false;
                  return;
                }
                commitTitleEdit();
              }}
              onKeyDown={onTitleKeyDown}
              className="min-w-0 flex-1 rounded bg-transparent px-0.5 text-left font-medium outline-none ring-1 ring-sky-400"
              aria-label="Task name"
            />
          ) : (
            <button
              type="button"
              title={isNest ? dragTitle : undefined}
              disabled={readOnly}
              onPointerDown={
                isNest && !readOnly
                  ? (e) => onNestPointerDown?.(e)
                  : undefined
              }
              onClick={() => {
                if (readOnly) return;
                // 더블클릭 인라인 편집과 충돌하지 않도록 지연
                if (titleClickTimerRef.current) {
                  window.clearTimeout(titleClickTimerRef.current);
                }
                titleClickTimerRef.current = window.setTimeout(() => {
                  titleClickTimerRef.current = null;
                  onEdit(task);
                }, 250);
              }}
              onDoubleClick={(e) => {
                if (readOnly) return;
                e.preventDefault();
                e.stopPropagation();
                if (titleClickTimerRef.current) {
                  window.clearTimeout(titleClickTimerRef.current);
                  titleClickTimerRef.current = null;
                }
                onStartTitleEdit?.();
              }}
              className={`min-w-0 flex-1 text-left font-medium hover:underline disabled:cursor-default disabled:no-underline ${isNest
                ? "cursor-grab touch-none select-none active:cursor-grabbing"
                : ""
                }`}
            >
              {task.title}
            </button>
          )}
        </div>
      </td>

      {visibleColumns.worker ? (
        <td
          className={stickyCellClass("worker", lastMetaKey, plainBg, plainBefore)}
          style={cellStyle("worker")}
        >
          <select
            {...(readOnly
              ? { value: task.assigneeId ?? "", disabled: true }
              : { value: task.assigneeId ?? "" })}
            disabled={readOnly}
            onChange={(e) => {
              if (readOnly) return;
              const nextId = e.target.value || null;
              const profile =
                members.find((m) => m.userId === nextId)?.profile ?? null;
              onPatchTask?.(task.id, {
                assigneeId: nextId,
                assignee: profile,
              });
            }}
            className={workerSelectClass}
          >
            <option value="">-</option>
            {members.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.profile.displayName}
              </option>
            ))}
          </select>
        </td>
      ) : null}

      {visibleColumns.state ? (
        <td
          className={stickyCellClass(
            "state",
            lastMetaKey,
            stateCellBg(status),
            stateBeforeBg(status),
          )}
          style={cellStyle("state")}
        >
          <select
            value={status}
            disabled={readOnly}
            onChange={(e) => {
              if (readOnly) return;
              const next = e.target.value as TaskStatus;
              setStatus(next);
              onPatchTask?.(task.id, { status: next });
            }}
            className={status === "planned" ? statusPlainClass : statusSelectClass}
          >
            {TASK_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </td>
      ) : null}

      {visibleColumns.priority ? (
        <td
          className={stickyCellClass(
            "priority",
            lastMetaKey,
            plainBg,
            plainBefore,
            "text-center",
          )}
          style={cellStyle("priority")}
        >
          {task.priority}
        </td>
      ) : null}

      {visibleColumns.tags ? (
        <td
          className={stickyCellClass("tags", lastMetaKey, plainBg, plainBefore)}
          style={cellStyle("tags")}
        >
          <div className="flex flex-wrap gap-1">
            {task.tags.map((tag) => (
              <span
                key={tag.id}
                className="rounded px-1 py-0.5 text-[10px] text-white"
                style={{ backgroundColor: tag.color }}
              >
                {tag.name}
              </span>
            ))}
          </div>
        </td>
      ) : null}

      {visibleColumns.workHours ? (
        <td
          className={stickyCellClass(
            "workHours",
            lastMetaKey,
            plainBg,
            plainBefore,
            "text-center",
          )}
          style={cellStyle("workHours")}
        >
          {totalWorkLogHours(task.workLogs)}h
        </td>
      ) : null}
    </>
  );
}
