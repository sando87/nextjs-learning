/** DB timestamp → 비교/표시용 정규화 (초 단위까지) */
export function normalizeTimestamp(value: string): string {
  const trimmed = value.trim().replace(" ", "T");
  const match = trimmed.match(
    /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/,
  );
  if (!match) {
    throw new Error("The date and time format is not valid");
  }
  const [, date, hh, mm, ss = "00"] = match;
  return `${date}T${hh}:${mm}:${ss}`;
}

export function toHourTimestamp(date: string, hour: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error("The date format is not valid");
  }
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) {
    throw new Error("Start and end hours must be between 0 and 23");
  }
  return `${date}T${String(hour).padStart(2, "0")}:00:00`;
}

export function workLogDurationHours(startedAt: string, endedAt: string): number {
  const start = new Date(normalizeTimestamp(startedAt));
  const end = new Date(normalizeTimestamp(endedAt));
  return (end.getTime() - start.getTime()) / (1000 * 60 * 60);
}

export function assertValidWorkLogRange(startedAt: string, endedAt: string) {
  const start = normalizeTimestamp(startedAt);
  const end = normalizeTimestamp(endedAt);
  if (end <= start) {
    throw new Error("End time must be later than start time");
  }
  const hours = workLogDurationHours(start, end);
  if (!Number.isInteger(hours) || hours < 1) {
    throw new Error("Work time must be entered in whole hours");
  }
  return { start, end };
}
