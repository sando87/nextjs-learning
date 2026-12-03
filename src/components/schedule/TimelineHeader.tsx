import type { DayColumnLayout } from "@/lib/schedule/day-workday-layout";
import type { TimelineColumn, ViewMode } from "@/lib/schedule/types";
import {
  columnContainsDate,
  todayBandInColumn,
} from "@/lib/schedule/timeline-today";
import {
  getDayHourTickStep,
  getDayHourTicksVisible,
  getMonthTickMode,
  getMonthTicks,
  getWeekDayTickVisible,
} from "@/lib/schedule/timeline-utils";

type TimelineHeaderProps = {
  columns: TimelineColumn[];
  columnWidth: number;
  viewMode: ViewMode;
  /** YYYY-MM-DD — 해당 일 포함 열 배경 강조 */
  today: string;
  dayLayouts?: DayColumnLayout[];
  /** Replay: 헤더 클릭 시 해당 x로 시점 이동 */
  onSeekClick?: (clientX: number) => void;
  /**
   * 상대날짜면 주·월 헤더는 0Week / 0Month만 보여 주고,
   * 바로 아래 달력 날짜 눈금은 숨긴다.
   */
  useRelativeDates?: boolean;
};

const TODAY_COL_BG = "bg-rose-50/90 dark:bg-rose-950/45";
const TODAY_BAND_BG = "bg-rose-200/90 dark:bg-rose-800/55";
/** 일요일 날짜 라벨 */
const WEEKEND_TEXT = "text-red-600 dark:text-red-400";
const DEFAULT_TICK_TEXT = "text-zinc-500 dark:text-zinc-400";

/** YYYY-MM-DD → 일요일(0) */
function isSundayDate(dateStr: string): boolean {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return false;
  return new Date(y, m - 1, d).getDay() === 0;
}

function DayHourTicks({
  startHour,
  endHour,
  columnWidth,
}: {
  startHour: number;
  endHour: number;
  columnWidth: number;
}) {
  const span = Math.max(1, endHour - startHour);
  const step = getDayHourTickStep(columnWidth, startHour, endHour);
  const hours: number[] = [];
  for (let h = startHour; h < endHour; h += step) {
    hours.push(h);
  }

  return (
    <div className="relative mt-0.5 h-3.5 border-t border-zinc-300 dark:border-zinc-600">
      {hours.map((hour) => {
        const frac = (hour - startHour) / span;
        return (
          <span
            key={hour}
            className={`absolute top-0.5 text-[9px] leading-none font-normal text-zinc-500 dark:text-zinc-400 ${
              frac === 0 ? "left-0" : "-translate-x-1/2"
            }`}
            style={frac === 0 ? undefined : { left: `${frac * 100}%` }}
          >
            {hour}
          </span>
        );
      })}
    </div>
  );
}

function WeekDayTicks({ startDate }: { startDate: string }) {
  const [y, m, d] = startDate.split("-").map(Number);
  const days: {
    key: string;
    label: number;
    offset: number;
    sunday: boolean;
  }[] = [];
  for (let i = 0; i < 7; i++) {
    const date = new Date(y, m - 1, d + i);
    days.push({
      key: `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`,
      label: date.getDate(),
      offset: i,
      sunday: date.getDay() === 0,
    });
  }

  return (
    <div className="relative mt-0.5 h-3.5 border-t border-zinc-300 dark:border-zinc-600">
      {days.map((day) => (
        <span
          key={day.key}
          className={`absolute top-0.5 text-[9px] leading-none font-normal ${
            day.sunday ? WEEKEND_TEXT : DEFAULT_TICK_TEXT
          } ${day.offset === 0 ? "left-0" : "-translate-x-1/2"}`}
          style={
            day.offset === 0 ? undefined : { left: `${(day.offset / 7) * 100}%` }
          }
        >
          {day.label}
        </span>
      ))}
    </div>
  );
}

function MonthSubTicks({
  startDate,
  endDate,
  mode,
}: {
  startDate: string;
  endDate: string;
  mode: "week" | "day";
}) {
  const ticks = getMonthTicks(startDate, endDate, mode);

  return (
    <div className="relative mt-0.5 h-3.5 border-t border-zinc-300 dark:border-zinc-600">
      {ticks.map((tick) => {
        const sunday = mode === "day" && isSundayDate(tick.key);
        return (
          <span
            key={tick.key}
            className={`absolute top-0.5 text-[9px] leading-none font-normal ${
              sunday ? WEEKEND_TEXT : DEFAULT_TICK_TEXT
            } ${tick.frac === 0 ? "left-0" : "-translate-x-1/2"}`}
            style={
              tick.frac === 0 ? undefined : { left: `${tick.frac * 100}%` }
            }
          >
            {tick.label}
          </span>
        );
      })}
    </div>
  );
}

export default function TimelineHeader({
  columns,
  columnWidth,
  viewMode,
  today,
  dayLayouts,
  onSeekClick,
  useRelativeDates = false,
}: TimelineHeaderProps) {
  const isDayView = viewMode === "day";
  const isWeekView = viewMode === "week";
  const monthTickMode = viewMode === "month" ? getMonthTickMode(columnWidth) : "none";
  const showWeekTicks =
    isWeekView && !useRelativeDates && getWeekDayTickVisible(columnWidth);
  const showMonthTicks = !useRelativeDates && monthTickMode !== "none";
  const useStackedHeader = isDayView || showWeekTicks || showMonthTicks;

  return (
    <>
      {columns.map((col, index) => {
        const layout = dayLayouts?.[index];
        const width = isDayView && layout ? layout.width : columnWidth;
        const startHour = layout?.startHour ?? 0;
        const endHour = layout?.endHour ?? 24;
        const showDayHourTicks =
          isDayView && getDayHourTicksVisible(columnWidth);
        const isTodayCol = columnContainsDate(col, today);
        const todayBand =
          isTodayCol && !isDayView ? todayBandInColumn(col, today) : null;
        // 일 뷰: 열 전체 배경 / 주·월: 날짜 밴드만
        const dayTodayBg = isDayView && isTodayCol;

        return (
          <th
            key={col.key}
            data-timeline-zoom
            className={`relative border border-zinc-300 px-0.5 text-center font-medium dark:border-zinc-700 ${
              dayTodayBg ? TODAY_COL_BG : "bg-zinc-50 dark:bg-zinc-900"
            } ${useStackedHeader ? "py-1 text-xs" : "py-2 text-xs"} ${
              onSeekClick
                ? "cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-800"
                : ""
            }`}
            style={{ minWidth: width, width }}
            onClick={
              onSeekClick
                ? (e) => {
                    onSeekClick(e.clientX);
                  }
                : undefined
            }
          >
            {todayBand ? (
              <span
                aria-hidden
                className={`pointer-events-none absolute inset-y-0 ${TODAY_BAND_BG}`}
                style={{
                  left: `${todayBand.leftFrac * 100}%`,
                  width: `${todayBand.widthFrac * 100}%`,
                }}
              />
            ) : null}
            {isDayView ? (
              <div className="relative flex flex-col overflow-hidden">
                <span
                  className={`leading-tight truncate ${
                    isSundayDate(col.startDate) ? WEEKEND_TEXT : ""
                  }`}
                >
                  {col.label}
                </span>
                {showDayHourTicks ? (
                  <DayHourTicks
                    startHour={startHour}
                    endHour={endHour}
                    columnWidth={width}
                  />
                ) : null}
              </div>
            ) : showWeekTicks ? (
              <div className="relative flex flex-col overflow-hidden">
                <span className="leading-tight">{col.label}</span>
                <WeekDayTicks startDate={col.startDate} />
              </div>
            ) : showMonthTicks ? (
              <div className="relative flex flex-col overflow-hidden">
                <span className="leading-tight">{col.label}</span>
                <MonthSubTicks
                  startDate={col.startDate}
                  endDate={col.endDate}
                  mode={monthTickMode as "week" | "day"}
                />
              </div>
            ) : (
              <span className="relative">{col.label}</span>
            )}
          </th>
        );
      })}
    </>
  );
}
