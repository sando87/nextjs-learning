import type { PlanRange } from "@/lib/schedule/types";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

function addDaysStr(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const next = new Date(y, m - 1, d + days);
  const yy = next.getFullYear();
  const mm = String(next.getMonth() + 1).padStart(2, "0");
  const dd = String(next.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function newPlanRangeId(): string {
  return crypto.randomUUID();
}

/** 시작·종료를 한 세트로 맞추고, 같은 id는 마지막 값만 남긴다 */
export function normalizePlanRanges(value: unknown): PlanRange[] {
  if (!Array.isArray(value)) return [];
  const byId = new Map<string, PlanRange>();
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const rawStart = typeof rec.startDate === "string" ? rec.startDate.slice(0, 10) : "";
    const rawEnd = typeof rec.endDate === "string" ? rec.endDate.slice(0, 10) : "";
    if (!DAY.test(rawStart) || !DAY.test(rawEnd)) continue;
    const startDate = rawStart <= rawEnd ? rawStart : rawEnd;
    const endDate = rawStart <= rawEnd ? rawEnd : rawStart;
    const id =
      typeof rec.id === "string" && rec.id
        ? rec.id
        : `legacy-${startDate}-${endDate}`;
    byId.set(id, { id, startDate, endDate });
  }
  return [...byId.values()].sort(
    (a, b) =>
      a.startDate.localeCompare(b.startDate) ||
      a.endDate.localeCompare(b.endDate) ||
      a.id.localeCompare(b.id),
  );
}

export function planRangesEqual(a: PlanRange[], b: PlanRange[]): boolean {
  const left = normalizePlanRanges(a);
  const right = normalizePlanRanges(b);
  if (left.length !== right.length) return false;
  return left.every(
    (range, index) =>
      range.id === right[index].id &&
      range.startDate === right[index].startDate &&
      range.endDate === right[index].endDate,
  );
}

/** 변경 이력용. 세트가 없으면 null */
export function serializePlanRanges(ranges: PlanRange[]): string | null {
  const normalized = normalizePlanRanges(ranges);
  return normalized.length > 0 ? JSON.stringify(normalized) : null;
}

/** 이어진 날짜는 하나의 시작~종료 세트로 묶는다. 예전 날짜 목록 복원용 */
export function rangesFromDates(dates: Iterable<string>): PlanRange[] {
  const sorted = [
    ...new Set(
      [...dates]
        .map((date) => date.slice(0, 10))
        .filter((date) => DAY.test(date)),
    ),
  ].sort();
  const ranges: PlanRange[] = [];
  let start = "";
  let prev = "";
  const push = () => {
    if (!start) return;
    ranges.push({
      id: `legacy-${start}-${prev}`,
      startDate: start,
      endDate: prev,
    });
  };
  for (const date of sorted) {
    if (!start) {
      start = prev = date;
      continue;
    }
    if (date === addDaysStr(prev, 1)) {
      prev = date;
      continue;
    }
    push();
    start = prev = date;
  }
  push();
  return ranges;
}

/** 예전 업무 시작/종료는 날짜를 펼치지 않고 세트 하나로 둔다 */
export function rangeFromStartEnd(
  start: string | null | undefined,
  end: string | null | undefined,
): PlanRange[] {
  if (!start || !end) return [];
  const startDate = start.slice(0, 10);
  const endDate = end.slice(0, 10);
  if (!DAY.test(startDate) || !DAY.test(endDate) || endDate < startDate) return [];
  return [{ id: `legacy-${startDate}-${endDate}`, startDate, endDate }];
}

export function parsePlanRanges(value: unknown): PlanRange[] {
  if (value == null || value === "") return [];
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      try {
        return normalizePlanRanges(JSON.parse(trimmed) as unknown);
      } catch {
        return [];
      }
    }
    return rangesFromDates(trimmed.split(","));
  }
  return normalizePlanRanges(value);
}
