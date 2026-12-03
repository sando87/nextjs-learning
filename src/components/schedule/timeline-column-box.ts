/**
 * 헤더와 차트는 같은 칸 박스여야 세로선이 이어진다.
 * th 경계와 colspan 안 div 경계를 섞으면 선이 어긋난다.
 */
export const TIMELINE_COLUMN_CLASS =
  "relative box-border shrink-0 border-r border-zinc-300 last:border-r-0 dark:border-zinc-700";

export function timelineColumnBox(width: number) {
  return {
    width,
    minWidth: width,
    maxWidth: width,
    flex: `0 0 ${width}px`,
  };
}
