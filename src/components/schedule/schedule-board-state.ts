export type ColumnKey =
  | "worker"
  | "state"
  | "priority"
  | "tags"
  | "workHours";

export type MetaColumnKey = ColumnKey | "title";

export type BoardLayout = "board" | "hierarchy";

export const COLUMN_LABELS: Record<ColumnKey, string> = {
  worker: "Worker",
  state: "State",
  priority: "Priority",
  tags: "Tags",
  workHours: "WorkHours",
};

export const DEFAULT_VISIBLE_COLUMNS: Record<ColumnKey, boolean> = {
  worker: true,
  state: true,
  priority: false,
  tags: true,
  workHours: true,
};

/** sticky left 누적 계산용 — 셀/헤더 min-width와 동일하게 유지 */
export const META_COLUMN_WIDTHS: Record<MetaColumnKey, number> = {
  title: 160,
  worker: 100,
  state: 80,
  priority: 56,
  tags: 120,
  workHours: 64,
};

const META_COLUMN_ORDER: MetaColumnKey[] = [
  "title",
  "worker",
  "state",
  "priority",
  "tags",
  "workHours",
];

/** 헤더 경계를 드래그할 때 열이 사라지거나 화면을 넘지 않게 하는 범위 */
export const MIN_META_COLUMN_WIDTH = 48;
export const MAX_META_COLUMN_WIDTH = 560;

export function clampMetaColumnWidth(width: number): number {
  return Math.min(
    MAX_META_COLUMN_WIDTH,
    Math.max(MIN_META_COLUMN_WIDTH, Math.round(width)),
  );
}

/** 저장값만 덮어쓰고, 없는 열은 기본 너비를 유지한다 */
export function resolveMetaColumnWidths(
  saved?: Partial<Record<MetaColumnKey, number>> | null,
): Record<MetaColumnKey, number> {
  const next = { ...META_COLUMN_WIDTHS };
  if (!saved) return next;
  for (const key of META_COLUMN_ORDER) {
    const value = saved[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      next[key] = clampMetaColumnWidth(value);
    }
  }
  return next;
}

/** 보이는 메타 열마다 sticky `left` (px). 숨긴 열은 맵에 없음 */
export function getMetaStickyLefts(
  visibleColumns: Record<ColumnKey, boolean>,
  widths: Record<MetaColumnKey, number> = META_COLUMN_WIDTHS,
): Partial<Record<MetaColumnKey, number>> {
  let left = 0;
  const result: Partial<Record<MetaColumnKey, number>> = {};
  for (const key of META_COLUMN_ORDER) {
    if (key !== "title" && !visibleColumns[key]) continue;
    result[key] = left;
    // 1px 겹쳐 열 사이 border 틈으로 타임라인이 비치지 않게 함
    left += widths[key] - 1;
  }
  return result;
}

/** 틀 고정 영역 맨 오른쪽 열 — 타임라인과 구분선용 */
export function getLastVisibleMetaKey(
  visibleColumns: Record<ColumnKey, boolean>,
): MetaColumnKey {
  let last: MetaColumnKey = "title";
  for (const key of META_COLUMN_ORDER) {
    if (key !== "title" && !visibleColumns[key]) continue;
    last = key;
  }
  return last;
}

export type SortKey =
  | "sortOrder"
  | "priority"
  | "startDate"
  | "status"
  | "title";

export type BoardFilters = {
  assigneeIds: string[];
  statuses: string[];
  tagIds: string[];
};

export const DEFAULT_FILTERS: BoardFilters = {
  assigneeIds: [],
  statuses: [],
  tagIds: [],
};

/** 일 뷰 줌: 컬럼 기준 너비 (휠로 ±STEP). 눈금 단위는 timeline-utils.ts DAY_HOUR_TICK_* */
export const DEFAULT_DAY_COLUMN_WIDTH = 144;
export const MIN_DAY_COLUMN_WIDTH = 72;
export const MAX_DAY_COLUMN_WIDTH = 480;
export const DAY_COLUMN_WIDTH_STEP = 24;

export const DEFAULT_WEEK_COLUMN_WIDTH = 168;
export const MIN_WEEK_COLUMN_WIDTH = 72;
export const MAX_WEEK_COLUMN_WIDTH = 560;
export const WEEK_COLUMN_WIDTH_STEP = 24;

export const DEFAULT_MONTH_COLUMN_WIDTH = 200;
export const MIN_MONTH_COLUMN_WIDTH = 72;
export const MAX_MONTH_COLUMN_WIDTH = 720;
export const MONTH_COLUMN_WIDTH_STEP = 24;

export type BoardPreferences = {
  viewMode: "day" | "week" | "month";
  boardLayout: BoardLayout;
  sortKey: SortKey;
  visibleColumns: Record<ColumnKey, boolean>;
  filters: BoardFilters;
  dayColumnWidth: number;
  weekColumnWidth: number;
  monthColumnWidth: number;
  /** 왼쪽 고정 열 너비. 헤더 오른쪽 경계를 열마다 드래그해 조절 */
  metaColumnWidths: Record<MetaColumnKey, number>;
  collapsedIds: string[];
  /** true면 헤더를 프로젝트 시작일 기준 상대날짜(0Day 등)로 표기. 기본 false=절대날짜 */
  useRelativeDates: boolean;
};

function clampDayColumnWidth(width: number): number {
  return Math.min(
    MAX_DAY_COLUMN_WIDTH,
    Math.max(MIN_DAY_COLUMN_WIDTH, Math.round(width)),
  );
}

function clampWeekColumnWidth(width: number): number {
  return Math.min(
    MAX_WEEK_COLUMN_WIDTH,
    Math.max(MIN_WEEK_COLUMN_WIDTH, Math.round(width)),
  );
}

function clampMonthColumnWidth(width: number): number {
  return Math.min(
    MAX_MONTH_COLUMN_WIDTH,
    Math.max(MIN_MONTH_COLUMN_WIDTH, Math.round(width)),
  );
}

export function getStorageKey(projectId: string) {
  return `schedule-board-${projectId}`;
}

export function loadBoardPreferences(projectId: string): Partial<BoardPreferences> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(getStorageKey(projectId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as {
      viewMode?: string;
      boardLayout?: string;
      sortKey?: SortKey;
      visibleColumns?: Partial<Record<ColumnKey, boolean>>;
      filters?: BoardFilters;
      dayColumnWidth?: number;
      weekColumnWidth?: number;
      monthColumnWidth?: number;
      metaColumnWidths?: Partial<Record<MetaColumnKey, number>>;
      /** 이전 저장분. 제목 열만 조절하던 값 */
      titleColumnWidth?: number;
      collapsedIds?: string[];
      useRelativeDates?: boolean;
    };
    const result: Partial<BoardPreferences> = {};

    if (parsed.viewMode === "hour" || parsed.viewMode === "day") {
      result.viewMode = "day";
    } else if (parsed.viewMode === "week" || parsed.viewMode === "month") {
      result.viewMode = parsed.viewMode;
    }

    if (parsed.boardLayout === "board" || parsed.boardLayout === "hierarchy") {
      result.boardLayout = parsed.boardLayout;
    }

    if (parsed.sortKey) result.sortKey = parsed.sortKey;
    if (parsed.visibleColumns) {
      const cleaned = { ...parsed.visibleColumns };
      delete (cleaned as { links?: boolean }).links;
      result.visibleColumns = {
        ...DEFAULT_VISIBLE_COLUMNS,
        ...cleaned,
      };
    }
    if (parsed.filters) result.filters = parsed.filters;
    if (typeof parsed.dayColumnWidth === "number") {
      result.dayColumnWidth = clampDayColumnWidth(parsed.dayColumnWidth);
    }
    if (typeof parsed.weekColumnWidth === "number") {
      result.weekColumnWidth = clampWeekColumnWidth(parsed.weekColumnWidth);
    }
    if (typeof parsed.monthColumnWidth === "number") {
      result.monthColumnWidth = clampMonthColumnWidth(parsed.monthColumnWidth);
    }
    const savedWidths: Partial<Record<MetaColumnKey, number>> = {};
    if (parsed.metaColumnWidths && typeof parsed.metaColumnWidths === "object") {
      for (const key of META_COLUMN_ORDER) {
        const value = parsed.metaColumnWidths[key];
        if (typeof value === "number") savedWidths[key] = value;
      }
    }
    if (
      typeof parsed.titleColumnWidth === "number" &&
      savedWidths.title === undefined
    ) {
      savedWidths.title = parsed.titleColumnWidth;
    }
    if (Object.keys(savedWidths).length > 0) {
      result.metaColumnWidths = resolveMetaColumnWidths(savedWidths);
    }
    if (Array.isArray(parsed.collapsedIds)) {
      result.collapsedIds = parsed.collapsedIds.filter(
        (id): id is string => typeof id === "string",
      );
    }
    if (typeof parsed.useRelativeDates === "boolean") {
      result.useRelativeDates = parsed.useRelativeDates;
    }
    return result;
  } catch {
    return {};
  }
}

export function saveBoardPreferences(
  projectId: string,
  prefs: BoardPreferences,
) {
  localStorage.setItem(getStorageKey(projectId), JSON.stringify(prefs));
}

/** 저장된 값 + 기본값에 patch를 합쳐 저장 (설정 페이지 등 부분 갱신용) */
export function patchBoardPreferences(
  projectId: string,
  patch: Partial<BoardPreferences>,
) {
  const saved = loadBoardPreferences(projectId);
  saveBoardPreferences(projectId, {
    viewMode: saved.viewMode ?? "week",
    boardLayout: saved.boardLayout ?? "board",
    sortKey: saved.sortKey ?? "sortOrder",
    visibleColumns: {
      ...DEFAULT_VISIBLE_COLUMNS,
      ...saved.visibleColumns,
    },
    filters: saved.filters ?? DEFAULT_FILTERS,
    dayColumnWidth: saved.dayColumnWidth ?? DEFAULT_DAY_COLUMN_WIDTH,
    weekColumnWidth: saved.weekColumnWidth ?? DEFAULT_WEEK_COLUMN_WIDTH,
    monthColumnWidth: saved.monthColumnWidth ?? DEFAULT_MONTH_COLUMN_WIDTH,
    metaColumnWidths: resolveMetaColumnWidths(saved.metaColumnWidths),
    collapsedIds: saved.collapsedIds ?? [],
    useRelativeDates: saved.useRelativeDates ?? false,
    ...patch,
  });
}

export {
  clampDayColumnWidth,
  clampWeekColumnWidth,
  clampMonthColumnWidth,
};
