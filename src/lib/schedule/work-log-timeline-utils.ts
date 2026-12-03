import type { DayColumnLayout } from "./day-workday-layout";
import { dayHourToPixel, xToDayLayoutIndex } from "./day-workday-layout";
import type { TimelineColumn, ViewMode } from "./types";

function addDaysStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const next = new Date(y, m - 1, d + days);
  const yy = next.getFullYear();
  const mm = String(next.getMonth() + 1).padStart(2, "0");
  const dd = String(next.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function parseDateTime(value: string): Date {
  const normalized = value.trim().replace(" ", "T");
  const [datePart, timePart = "00:00:00"] = normalized.split("T");
  const [y, m, d] = datePart.split("-").map(Number);
  const [hh, mm = "0", ss = "0"] = timePart.split(":");
  return new Date(y, m - 1, d, Number(hh), Number(mm), Number(ss));
}

function formatDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function toHourTimestamp(date: string, hour: number): string {
  return `${date}T${String(hour).padStart(2, "0")}:00:00`;
}

export type DayHourRange = { startHour: number; endHour: number };

/** 타임라인에 보이는 달력 날짜 (일=1열 1일, 주=7일, 월=그달 일수) */
export function listTimelineDates(columns: TimelineColumn[]): string[] {
  const dates: string[] = [];
  for (const col of columns) {
    let cursor = col.startDate;
    while (cursor <= col.endDate) {
      dates.push(cursor);
      cursor = addDaysStr(cursor, 1);
    }
  }
  return dates;
}

function daysInColumn(col: TimelineColumn): number {
  let count = 0;
  let cursor = col.startDate;
  while (cursor <= col.endDate) {
    count += 1;
    cursor = addDaysStr(cursor, 1);
  }
  return Math.max(count, 1);
}

/** 슬롯 = 타임라인 날짜 인덱스 × 24 + 시. 일 뷰는 열이 하루라 기존과 같다. */
export function getSlotCount(
  columns: TimelineColumn[],
  _viewMode: ViewMode,
): number {
  return listTimelineDates(columns).length * 24;
}

/**
 * 월 뷰 드래그는 걸린 날을 표시 시간대 전체(근무시간 또는 0–24)로 맞춘다.
 * 빈 범위는 그대로 두어 삭제 판정이 가능하게 한다.
 */
export function snapSlotsToFullDays(
  startSlot: number,
  endExclusiveSlot: number,
  dayHours: DayHourRange,
): { startSlot: number; endExclusiveSlot: number } {
  if (endExclusiveSlot <= startSlot) {
    return { startSlot, endExclusiveSlot };
  }
  const startDay = Math.floor(startSlot / 24);
  const lastDay = Math.floor((endExclusiveSlot - 1) / 24);
  return {
    startSlot: startDay * 24 + dayHours.startHour,
    endExclusiveSlot: lastDay * 24 + dayHours.endHour,
  };
}

/** 컬럼 시작 시각 (00:00) */
export function columnStartTimestamp(col: TimelineColumn): string {
  return `${col.startDate}T00:00:00`;
}

/** half-open 구간의 종료 시각 (endIndexExclusive 컬럼의 시작) */
export function columnEndExclusiveTimestamp(
  columns: TimelineColumn[],
  endIndexExclusive: number,
): string {
  if (endIndexExclusive < columns.length) {
    return columnStartTimestamp(columns[endIndexExclusive]);
  }

  const last = columns[columns.length - 1];
  return `${addDaysStr(last.endDate, 1)}T00:00:00`;
}

export function indicesToTimestamps(
  columns: TimelineColumn[],
  startIndex: number,
  endIndexExclusive: number,
): { startedAt: string; endedAt: string } {
  return {
    startedAt: columnStartTimestamp(columns[startIndex]),
    endedAt: columnEndExclusiveTimestamp(columns, endIndexExclusive),
  };
}

/**
 * 픽셀 x → 슬롯.
 * 일: 열 안 위치 = 시. 주: 칸(일) 안 위치 = 표시 시간대 시.
 * 월: 칸 안 위치 = 날짜만 (시각은 저장 때 그날 전체로 맞춤).
 */
export function xToSlotIndex(
  clientX: number,
  containerLeft: number,
  columnWidth: number,
  columns: TimelineColumn[],
  viewMode: ViewMode,
  dayLayouts?: DayColumnLayout[],
  dayHours?: DayHourRange,
): number {
  const x = clientX - containerLeft;

  if (viewMode === "day" && dayLayouts && dayLayouts.length > 0) {
    const colIndex = xToDayLayoutIndex(x, dayLayouts);
    const layout = dayLayouts[colIndex];
    const span = Math.max(1, layout.endHour - layout.startHour);
    const fracInCol =
      layout.width > 0
        ? Math.max(0, Math.min(0.9999, (x - layout.offset) / layout.width))
        : 0;
    const hour = Math.max(
      layout.startHour,
      Math.min(
        layout.endHour - 1,
        Math.floor(layout.startHour + fracInCol * span),
      ),
    );
    return colIndex * 24 + hour;
  }

  if (viewMode === "week" || viewMode === "month") {
    return xToMultiDaySlot(x, columnWidth, columns, viewMode, dayHours);
  }

  const colIndex = Math.max(
    0,
    Math.min(columns.length - 1, Math.floor(x / Math.max(columnWidth, 1))),
  );
  const fracInCol = (x - colIndex * columnWidth) / Math.max(columnWidth, 1);
  const hour = Math.max(0, Math.min(23, Math.floor(fracInCol * 24)));
  return colIndex * 24 + hour;
}

function xToMultiDaySlot(
  x: number,
  columnWidth: number,
  columns: TimelineColumn[],
  viewMode: ViewMode,
  dayHours?: DayHourRange,
): number {
  if (columns.length === 0) return 0;
  const hours = dayHours ?? { startHour: 0, endHour: 24 };
  const width = Math.max(columnWidth, 1);
  const colIndex = Math.max(
    0,
    Math.min(columns.length - 1, Math.floor(x / width)),
  );
  const fracInCol = Math.max(
    0,
    Math.min(0.9999, (x - colIndex * width) / width),
  );

  let dayBase = 0;
  for (let i = 0; i < colIndex; i++) {
    dayBase += daysInColumn(columns[i]);
  }
  const dayCount = daysInColumn(columns[colIndex]);

  if (viewMode === "month") {
    const dayInCol = Math.max(
      0,
      Math.min(dayCount - 1, Math.floor(fracInCol * dayCount)),
    );
    return (dayBase + dayInCol) * 24 + hours.startHour;
  }

  const scaled = fracInCol * dayCount;
  const dayInCol = Math.max(0, Math.min(dayCount - 1, Math.floor(scaled)));
  const fracInDay = Math.max(0, Math.min(0.9999, scaled - dayInCol));
  const span = Math.max(1, hours.endHour - hours.startHour);
  const hour = Math.max(
    hours.startHour,
    Math.min(hours.endHour - 1, hours.startHour + Math.floor(fracInDay * span)),
  );
  return (dayBase + dayInCol) * 24 + hour;
}

export function slotsToTimestamps(
  columns: TimelineColumn[],
  startSlot: number,
  endExclusiveSlot: number,
  _viewMode: ViewMode,
): { startedAt: string; endedAt: string } {
  const dates = listTimelineDates(columns);
  const startDay = Math.floor(startSlot / 24);
  const startHour = startSlot % 24;
  const endDay = Math.floor(endExclusiveSlot / 24);
  const endHour = endExclusiveSlot % 24;

  const startDate =
    dates[Math.max(0, Math.min(dates.length - 1, startDay))] ??
    columns[0]?.startDate ??
    "1970-01-01";

  // endHour 0 은 그날 00:00 (전날 24시). 마지막 날 다음은 목록 밖 다음 날.
  let endedAt: string;
  if (endHour === 0) {
    if (endDay >= dates.length) {
      const last = dates[dates.length - 1] ?? startDate;
      endedAt = toHourTimestamp(addDaysStr(last, 1), 0);
    } else {
      endedAt = toHourTimestamp(dates[endDay], 0);
    }
  } else if (endDay >= dates.length) {
    const last = dates[dates.length - 1] ?? startDate;
    endedAt = toHourTimestamp(addDaysStr(last, 1), 0);
  } else {
    endedAt = toHourTimestamp(dates[endDay], endHour);
  }

  return {
    startedAt: toHourTimestamp(startDate, startHour),
    endedAt,
  };
}

export type WorkLogSlotRange = {
  startSlot: number;
  endExclusiveSlot: number;
};

/** 헤더에 보이는 날짜별 근무시만 순서대로 (이동 시 야간 공백 건너뛰기용) */
export function buildVisibleHourSlots(
  dayLayouts: DayColumnLayout[],
): number[] {
  const slots: number[] = [];
  dayLayouts.forEach((layout, dayIndex) => {
    for (let h = layout.startHour; h < layout.endHour; h++) {
      slots.push(dayIndex * 24 + h);
    }
  });
  return slots;
}

function closestVisibleIndex(absSlot: number, visible: number[]): number {
  if (visible.length === 0) return 0;
  let best = 0;
  for (let i = 0; i < visible.length; i++) {
    if (visible[i] <= absSlot) best = i;
    else break;
  }
  return best;
}

/**
 * 연속 슬롯 범위를 날짜 컬럼의 표시 근무시로 잘라 날짜당 1구간씩 반환.
 * 예: 9–18 컬럼에서 전날 16시~다음날 11시 → [16–18), [9–11)
 */
export function splitSlotsByDayWorkHours(
  startSlot: number,
  endExclusiveSlot: number,
  dayLayouts: DayColumnLayout[] | undefined,
  dayCount: number,
  /** 일 뷰 레이아웃이 없을 때(주·월) 표시 시간대로 자른다 */
  fallbackHours?: DayHourRange,
): WorkLogSlotRange[] {
  if (endExclusiveSlot <= startSlot || dayCount <= 0) return [];

  const startDay = Math.floor(startSlot / 24);
  const endDay = Math.floor((endExclusiveSlot - 1) / 24);
  const segments: WorkLogSlotRange[] = [];

  for (let day = startDay; day <= endDay; day++) {
    if (day < 0 || day >= dayCount) continue;

    const layout = dayLayouts?.[day];
    const dayStartHour = layout?.startHour ?? fallbackHours?.startHour ?? 0;
    const dayEndHour = layout?.endHour ?? fallbackHours?.endHour ?? 24;
    const dayMin = day * 24 + dayStartHour;
    const dayMaxExclusive = day * 24 + dayEndHour;

    const segStart = Math.max(startSlot, dayMin);
    const segEnd = Math.min(endExclusiveSlot, dayMaxExclusive);
    if (segEnd > segStart) {
      segments.push({ startSlot: segStart, endExclusiveSlot: segEnd });
    }
  }

  return segments;
}

/** 표시 근무시 기준으로 막대 길이를 유지하며 이동 미리보기 계산 */
export function computeVisibleMoveRange(
  origStart: number,
  origEndExclusive: number,
  anchorSlot: number,
  currentSlot: number,
  dayLayouts: DayColumnLayout[],
): WorkLogSlotRange | null {
  const visible = buildVisibleHourSlots(dayLayouts);
  if (visible.length === 0) return null;

  const origVisible = visible.filter(
    (s) => s >= origStart && s < origEndExclusive,
  );
  const visSpan = Math.max(1, origVisible.length);
  const origStartVis =
    origVisible.length > 0
      ? visible.indexOf(origVisible[0])
      : closestVisibleIndex(origStart, visible);

  const delta =
    closestVisibleIndex(currentSlot, visible) -
    closestVisibleIndex(anchorSlot, visible);
  const newStartVis = Math.max(
    0,
    Math.min(visible.length - visSpan, origStartVis + delta),
  );
  const startSlot = visible[newStartVis];
  const lastSlot = visible[newStartVis + visSpan - 1];
  return { startSlot, endExclusiveSlot: lastSlot + 1 };
}

/** 작업로그 → half-open 슬롯 범위 (일·주·월, 날짜 인덱스 × 24 + 시) */
export function workLogToSlotRange(
  startedAt: string,
  endedAt: string,
  columns: TimelineColumn[],
  _viewMode: ViewMode,
): { startSlot: number; endExclusiveSlot: number } | null {
  const dates = listTimelineDates(columns);
  if (dates.length === 0) return null;

  const start = parseDateTime(startedAt);
  const end = parseDateTime(endedAt);
  const startDay = dates.indexOf(formatDateStr(start));
  if (startDay === -1) return null;

  let endExclusiveSlot: number;
  if (
    end.getHours() === 0 &&
    end.getMinutes() === 0 &&
    end.getSeconds() === 0
  ) {
    const endDate = formatDateStr(end);
    const midnightDay = dates.indexOf(endDate);
    if (midnightDay !== -1) {
      endExclusiveSlot = midnightDay * 24;
    } else if (endDate === addDaysStr(dates[dates.length - 1], 1)) {
      endExclusiveSlot = dates.length * 24;
    } else {
      return null;
    }
  } else {
    const endDay = dates.indexOf(formatDateStr(end));
    if (endDay === -1) return null;
    endExclusiveSlot = endDay * 24 + end.getHours();
  }

  return {
    startSlot: startDay * 24 + start.getHours(),
    endExclusiveSlot,
  };
}

/** 작업로그 → half-open 컬럼 범위 */
export function workLogToColumnRange(
  startedAt: string,
  endedAt: string,
  columns: TimelineColumn[],
): { startIndex: number; endIndexExclusive: number } | null {
  if (columns.length === 0) return null;

  const startDate = startedAt.slice(0, 10);
  let endDay = endedAt.slice(0, 10);
  const endTime = endedAt.slice(11);
  if (endTime === "00:00:00") {
    endDay = addDaysStr(endDay, -1);
  }

  let startIndex = -1;
  let endIndex = -1;

  columns.forEach((col, index) => {
    if (startDate <= col.endDate && endDay >= col.startDate) {
      if (startIndex === -1) startIndex = index;
      endIndex = index;
    }
  });

  if (startIndex === -1) return null;
  return { startIndex, endIndexExclusive: endIndex + 1 };
}

/** 시작·끝이 같거나 역전이면 삭제 대상 */
export function shouldDeleteWorkLog(startedAt: string, endedAt: string): boolean {
  return endedAt <= startedAt;
}

/** 절대 시 슬롯 → 픽셀 (dayLayouts 있을 때) */
export function slotToPixelWithLayouts(
  slot: number,
  dayLayouts: DayColumnLayout[],
): number {
  const col = Math.floor(slot / 24);
  const hour = slot % 24;
  const layout = dayLayouts[Math.max(0, Math.min(dayLayouts.length - 1, col))];
  if (!layout) return 0;
  return dayHourToPixel(layout, hour);
}
