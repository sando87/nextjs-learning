import type { DayColumnLayout } from "./day-workday-layout";
import {
  dayHourToPixel,
  hourToVisibleDayFrac,
  resolveBaseDayHours,
} from "./day-workday-layout";
import type { TimelineColumn, ViewMode, WorkLog } from "./types";
import {
  DEFAULT_WORKDAY_END_HOUR,
  DEFAULT_WORKDAY_START_HOUR,
} from "./types";

export type DayHoursOptions = {
  workdayStartHour?: number;
  workdayEndHour?: number;
  showFullDayHours?: boolean;
};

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

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function addDaysStr(dateStr: string, days: number): string {
  return formatDateStr(addDays(parseDate(dateStr), days));
}

function parseDateTime(value: string): Date {
  const normalized = value.trim().replace(" ", "T");
  const [datePart, timePart = "00:00:00"] = normalized.split("T");
  const [y, m, d] = datePart.split("-").map(Number);
  const [hh, mm = "0", ss = "0"] = timePart.split(":");
  return new Date(y, m - 1, d, Number(hh), Number(mm), Number(ss));
}

/** 시각 → 하루 안 소수 시 (분·초 반영) */
function dateToHourOfDay(dt: Date): number {
  return (
    dt.getHours() +
    dt.getMinutes() / 60 +
    dt.getSeconds() / 3600 +
    dt.getMilliseconds() / 3_600_000
  );
}

export type WorkLogBarSegment = {
  segmentKey: string;
  workLogId: string;
  left: number;
  width: number;
  startIndex?: number;
  span?: number;
  /** 왼쪽 이웃과 화면에서 붙어 있음 (드래그 대상은 바마다 유지) */
  flushLeft?: boolean;
  /** 오른쪽 이웃과 화면에서 붙어 있음 */
  flushRight?: boolean;
};

/** 고립된 바 끝 여백. 칸 경계와 구분용 */
const BAR_END_INSET = 2;
/** 붙인 경계가 헤어라인으로 다시 갈라지지 않게 1px씩 겹침 */
const SEAM_OVERLAP = 2;

/**
 * 줌아웃으로 칸이 좁을수록, 화면에서 가까운 바 사이 틈까지 메운다.
 * 넓은 칸에서는 시간상 거의 맞닿은 바(인셋 때문에 갈라지던 약 4px)만 붙인다.
 */
export function closeGapThresholdPx(columnWidth: number): number {
  const t = Math.min(1, Math.max(0, (columnWidth - 72) / (280 - 72)));
  return 10 - t * 6;
}

/** 일 뷰: 날짜별 가변 폭 기준 위치/길이 */
function dayViewSegments(
  log: WorkLog,
  columns: TimelineColumn[],
  columnWidth: number,
  dayLayouts?: DayColumnLayout[],
): WorkLogBarSegment[] {
  const startDt = parseDateTime(log.startedAt);
  const endDt = parseDateTime(log.endedAt);

  const startDateStr = formatDateStr(startDt);
  let endDateStr = formatDateStr(endDt);
  let endHour = endDt.getHours();
  let endIsMidnight = false;

  if (
    endDt.getHours() === 0 &&
    endDt.getMinutes() === 0 &&
    endDt.getSeconds() === 0
  ) {
    endDateStr = addDaysStr(endDateStr, -1);
    endHour = 24;
    endIsMidnight = true;
  }

  const startColIdx = columns.findIndex((c) => c.startDate === startDateStr);
  const endColIdx = columns.findIndex((c) => c.startDate === endDateStr);
  if (startColIdx === -1 || endColIdx === -1) return [];

  if (dayLayouts && dayLayouts.length > 0) {
    const startLayout = dayLayouts[startColIdx];
    const endLayout = dayLayouts[endColIdx];
    if (!startLayout || !endLayout) return [];
    const left = dayHourToPixel(startLayout, startDt.getHours());
    const right = dayHourToPixel(
      endLayout,
      endIsMidnight ? endLayout.endHour : endHour,
    );
    return [rawSegment(log.id, left, right)];
  }

  const startFrac = startDt.getHours() / 24;
  const endFrac = endIsMidnight ? 1 : endHour / 24;
  const left = startColIdx * columnWidth + startFrac * columnWidth;
  const right = endColIdx * columnWidth + endFrac * columnWidth;

  return [rawSegment(log.id, left, right)];
}

/** 주 뷰: 실제 시작·종료 시각에 맞춘 연속 바 (일 단위 분할 없음) */
function weekViewSegments(
  log: WorkLog,
  columns: TimelineColumn[],
  columnWidth: number,
  dayHours: { startHour: number; endHour: number },
): WorkLogBarSegment[] {
  return continuousRangeSegments(log, columns, columnWidth, dayHours, (col) => {
    const start = parseDate(col.startDate);
    const endExclusive = addDays(parseDate(col.endDate), 1);
    return { start, endExclusive };
  });
}

/** 월 뷰: 실제 시작·종료 시각에 맞춘 연속 바 (주 단위 분할 없음) */
function monthViewSegments(
  log: WorkLog,
  columns: TimelineColumn[],
  columnWidth: number,
  dayHours: { startHour: number; endHour: number },
): WorkLogBarSegment[] {
  return continuousRangeSegments(log, columns, columnWidth, dayHours, (col) => {
    const start = parseDate(col.startDate);
    const endExclusive = addDays(parseDate(col.endDate), 1);
    return { start, endExclusive };
  });
}

/**
 * 컬럼 구간 안 datetime → 픽셀.
 * 날짜 칸 폭은 달력 일수 기준, 칸 안에서는 표시 시간대(근무/전체)로 매핑.
 */
function dateTimeToPixelInRange(
  dt: Date,
  colIndex: number,
  columnWidth: number,
  rangeStart: Date,
  rangeEndExclusive: Date,
  dayHours: { startHour: number; endHour: number },
): number | null {
  if (dt < rangeStart || dt >= rangeEndExclusive) return null;

  const totalDays = Math.round(
    (rangeEndExclusive.getTime() - rangeStart.getTime()) / 86_400_000,
  );
  if (totalDays <= 0) return null;

  const dayStart = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
  const dayIndex = Math.round(
    (dayStart.getTime() - rangeStart.getTime()) / 86_400_000,
  );
  const fracInDay = hourToVisibleDayFrac(
    dateToHourOfDay(dt),
    dayHours.startHour,
    dayHours.endHour,
  );
  const frac = (dayIndex + fracInDay) / totalDays;
  return colIndex * columnWidth + frac * columnWidth;
}

function continuousRangeSegments(
  log: WorkLog,
  columns: TimelineColumn[],
  columnWidth: number,
  dayHours: { startHour: number; endHour: number },
  rangeOf: (col: TimelineColumn) => { start: Date; endExclusive: Date },
): WorkLogBarSegment[] {
  function dateTimeToPixel(dt: Date): number | null {
    for (let i = 0; i < columns.length; i++) {
      const { start, endExclusive } = rangeOf(columns[i]);
      const px = dateTimeToPixelInRange(
        dt,
        i,
        columnWidth,
        start,
        endExclusive,
        dayHours,
      );
      if (px != null) return px;
    }
    return null;
  }

  const startDt = parseDateTime(log.startedAt);
  const endDt = parseDateTime(log.endedAt);

  const left = dateTimeToPixel(startDt);
  let right = dateTimeToPixel(endDt);

  if (right == null && columns.length > 0) {
    const lastEnd = rangeOf(columns[columns.length - 1]).endExclusive;
    if (endDt.getTime() === lastEnd.getTime()) {
      right = columns.length * columnWidth;
    }
  }

  let clippedLeft = left;
  if (clippedLeft == null && columns.length > 0) {
    const firstStart = rangeOf(columns[0]).start;
    if (startDt < firstStart && endDt > firstStart) {
      clippedLeft = 0;
    }
  }

  let clippedRight = right;
  if (clippedRight == null && columns.length > 0) {
    const lastEnd = rangeOf(columns[columns.length - 1]).endExclusive;
    if (endDt > lastEnd && startDt < lastEnd) {
      clippedRight = columns.length * columnWidth;
    }
  }

  if (clippedLeft == null || clippedRight == null) return [];
  if (clippedRight <= clippedLeft) return [];

  return [rawSegment(log.id, clippedLeft, clippedRight)];
}

function rawSegment(
  workLogId: string,
  left: number,
  right: number,
): WorkLogBarSegment {
  const clampedLeft = Math.max(left, 0);
  return {
    segmentKey: workLogId,
    workLogId,
    left: clampedLeft,
    width: Math.max(right - clampedLeft, 1),
  };
}

export function getWorkLogBarSegments(
  viewMode: ViewMode,
  log: WorkLog,
  columns: TimelineColumn[],
  columnWidth: number,
  dayLayouts?: DayColumnLayout[],
  dayHoursOptions?: DayHoursOptions,
): WorkLogBarSegment[] {
  if (columns.length === 0) return [];

  const dayHours = resolveBaseDayHours(
    dayHoursOptions?.workdayStartHour ?? DEFAULT_WORKDAY_START_HOUR,
    dayHoursOptions?.workdayEndHour ?? DEFAULT_WORKDAY_END_HOUR,
    dayHoursOptions?.showFullDayHours ?? false,
  );

  if (viewMode === "day") {
    return dayViewSegments(log, columns, columnWidth, dayLayouts);
  }
  if (viewMode === "week") {
    return weekViewSegments(log, columns, columnWidth, dayHours);
  }
  if (viewMode === "month") {
    return monthViewSegments(log, columns, columnWidth, dayHours);
  }
  return [];
}

type MutableBar = WorkLogBarSegment & {
  rawLeft: number;
  rawRight: number;
  flushLeft: boolean;
  flushRight: boolean;
};

/**
 * 같은 행의 작업시간 바를 화면에 놓는다.
 * 줌아웃 상태에서 이웃 바가 가까우면 인셋 틈을 없애 이어 붙여 그린다.
 * 좌표만 바꾸고, 바(workLogId)는 나누지 않아서 드래그·선택은 바마다 그대로다.
 */
export function tightenCloseWorkLogBars(
  segments: WorkLogBarSegment[],
  columnWidth: number,
): WorkLogBarSegment[] {
  if (segments.length === 0) return [];

  const threshold = closeGapThresholdPx(columnWidth);
  const items: MutableBar[] = segments
    .map((seg) => ({
      ...seg,
      rawLeft: seg.left,
      rawRight: seg.left + seg.width,
      flushLeft: false,
      flushRight: false,
    }))
    .sort((a, b) => a.rawLeft - b.rawLeft || a.rawRight - b.rawRight);

  for (let i = 0; i < items.length - 1; i++) {
    const prev = items[i];
    const next = items[i + 1];
    const gap = next.rawLeft - prev.rawRight;
    // 많이 겹치면 별개 구간이므로 붙이지 않는다
    if (gap > threshold || gap < -0.75) continue;
    if (gap > 0) {
      const mid = prev.rawRight + gap / 2;
      prev.rawRight = mid;
      next.rawLeft = mid;
    }
    prev.flushRight = true;
    next.flushLeft = true;
  }

  return items.map((item) => {
    let left = item.rawLeft;
    let right = item.rawRight;
    if (!item.flushLeft) left += BAR_END_INSET;
    if (!item.flushRight) right -= BAR_END_INSET;
    // 짧은 바는 인셋이 구간을 삼키므로 실제 시각에 맞춘다
    if (right - left < 2) {
      left = item.rawLeft;
      right = item.rawRight;
    }
    if (item.flushLeft) left -= SEAM_OVERLAP / 2;
    if (item.flushRight) right += SEAM_OVERLAP / 2;
    return {
      segmentKey: item.segmentKey,
      workLogId: item.workLogId,
      left: Math.max(left, 0),
      width: Math.max(right - left, 2),
      startIndex: item.startIndex,
      span: item.span,
      flushLeft: item.flushLeft,
      flushRight: item.flushRight,
    };
  });
}

export function getAllWorkLogBarSegments(
  viewMode: ViewMode,
  workLogs: WorkLog[],
  columns: TimelineColumn[],
  columnWidth: number,
  dayLayouts?: DayColumnLayout[],
  dayHoursOptions?: DayHoursOptions,
): WorkLogBarSegment[] {
  return tightenCloseWorkLogBars(
    workLogs.flatMap((log) =>
      getWorkLogBarSegments(
        viewMode,
        log,
        columns,
        columnWidth,
        dayLayouts,
        dayHoursOptions,
      ),
    ),
    columnWidth,
  );
}

