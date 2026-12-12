/**
 * 배포 확인용 앱 버전. src/ 변경 시 scripts/bump-app-version.mjs 가 자동 갱신합니다.
 */
export const APP_VERSION = {
  version: "0.1.38",
  releasedAt: "2026-12-12",
  notes: "components/schedule/PlanGanttBar.tsx, components/schedule/TimelineCells.tsx",
  sourceHash: "08ad5bdaba2b",
} as const;
