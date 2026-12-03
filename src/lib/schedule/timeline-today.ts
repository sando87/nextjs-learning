import type { DayColumnLayout } from "@/lib/schedule/day-workday-layout";
import type { TimelineColumn } from "@/lib/schedule/types";

function parseDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** 로컬 타임존 기준 오늘 (YYYY-MM-DD) */
export function localTodayStr(now = new Date()): string {
  return formatDateStr(now);
}

export function columnContainsDate(
  col: TimelineColumn,
  dateStr: string,
): boolean {
  return col.startDate <= dateStr && dateStr <= col.endDate;
}

/** 컬럼 안에서 date가 차지하는 시작 비율·너비 비율 (일 뷰는 종일) */
export function todayBandInColumn(
  col: TimelineColumn,
  today: string,
): { leftFrac: number; widthFrac: number } | null {
  if (!columnContainsDate(col, today)) return null;

  const colStart = parseDate(col.startDate);
  const colEndExclusive = parseDate(col.endDate);
  colEndExclusive.setDate(colEndExclusive.getDate() + 1);
  const totalMs = colEndExclusive.getTime() - colStart.getTime();
  if (totalMs <= 0) return { leftFrac: 0, widthFrac: 1 };

  const dayStart = parseDate(today);
  const dayEnd = new Date(dayStart);
  dayEnd.setDate(dayEnd.getDate() + 1);

  const leftMs = Math.max(0, dayStart.getTime() - colStart.getTime());
  const rightMs = Math.min(
    totalMs,
    dayEnd.getTime() - colStart.getTime(),
  );
  const widthMs = Math.max(0, rightMs - leftMs);
  return {
    leftFrac: leftMs / totalMs,
    widthFrac: widthMs / totalMs,
  };
}

/** 타임라인 콘텐츠 좌측 기준 오늘 시작 x (px) */
export function todayLeftInTimeline(
  columns: TimelineColumn[],
  columnWidth: number,
  today: string,
  dayLayouts?: DayColumnLayout[],
): number | null {
  const index = columns.findIndex((c) => columnContainsDate(c, today));
  if (index < 0) return null;

  const col = columns[index];
  const band = todayBandInColumn(col, today);
  if (!band) return null;

  if (dayLayouts && dayLayouts.length === columns.length) {
    const layout = dayLayouts[index];
    return layout.offset + band.leftFrac * layout.width;
  }

  return index * columnWidth + band.leftFrac * columnWidth;
}

/**
 * 오늘 시작을 보이는 간트 너비의 이 비율 지점에 둔다.
 * 창 크기·틀고정 열 너비에 따라 클릭 시점의 실제 간트 폭으로 다시 계산한다.
 */
const TODAY_LEFT_FRACTION = 1 / 5;

/**
 * 오늘이 보이는 간트 영역 왼쪽에서 1/5 지점에 오도록 scrollLeft 계산.
 * chart 폭은 스크롤 컨테이너에서 틀고정(메타 열)을 뺀 값이라, 창이 좁거나
 * 메타 열이 넓어 간트가 좁아지면 그 좁은 너비의 1/5를 쓴다.
 */
export function scrollLeftForTodayDefault(
  scrollEl: HTMLElement,
  todayLeftPx: number,
): number {
  const firstTimeline = scrollEl.querySelector(
    "[data-timeline-zoom]",
  ) as HTMLElement | null;
  const rootRect = scrollEl.getBoundingClientRect();
  const metaWidth =
    firstTimeline != null
      ? firstTimeline.getBoundingClientRect().left -
      rootRect.left +
      scrollEl.scrollLeft
      : 0;
  const chartAreaWidth = Math.max(0, scrollEl.clientWidth - metaWidth);
  const maxScroll = Math.max(0, scrollEl.scrollWidth - scrollEl.clientWidth);
  const pad = chartAreaWidth * TODAY_LEFT_FRACTION;
  const next = todayLeftPx - pad;
  return Math.max(0, Math.min(maxScroll, next));
}
