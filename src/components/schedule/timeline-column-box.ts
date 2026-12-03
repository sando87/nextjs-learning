/**
 * 헤더와 차트는 같은 칸 박스여야 세로선이 이어진다.
 * 마지막 칸의 오른쪽 선은 표 셀 border가 그린다.
 * :last-child는 쓸 수 없다. 차트 칸 뒤에 바가 붙어 마지막 칸이 아니게 된다.
 */
const COLUMN_BOX = "relative box-border shrink-0";
const COLUMN_RULE = "border-r border-zinc-300 dark:border-zinc-700";

export function timelineColumnClass(isLast: boolean) {
  return isLast ? COLUMN_BOX : `${COLUMN_BOX} ${COLUMN_RULE}`;
}

export function timelineColumnBox(width: number) {
  return {
    width,
    minWidth: width,
    maxWidth: width,
    flex: `0 0 ${width}px`,
  };
}
