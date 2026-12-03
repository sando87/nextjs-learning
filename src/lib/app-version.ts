/**
 * 배포 확인용 앱 버전. src/ 변경 시 scripts/bump-app-version.mjs 가 자동 갱신합니다.
 */
export const APP_VERSION = {
  version: "0.1.33",
  releasedAt: "2026-12-03",
  notes: "components/schedule/ScheduleBoard.tsx, components/schedule/ScheduleToolbar.tsx and 2 more",
  sourceHash: "0b8bed8afd7f",
} as const;
