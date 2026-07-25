/**
 * 배포 확인용 앱 버전. src/ 변경 시 scripts/bump-app-version.mjs 가 자동 갱신합니다.
 */
export const APP_VERSION = {
  version: "0.1.23",
  releasedAt: "2026-07-25",
  notes: "app/schedule/actions.ts, components/schedule/ScheduleBoard.tsx 외 1개",
  sourceHash: "09cb50c3eeae",
} as const;
