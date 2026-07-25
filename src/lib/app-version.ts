/**
 * 배포 확인용 앱 버전. src/ 변경 시 scripts/bump-app-version.mjs 가 자동 갱신합니다.
 */
export const APP_VERSION = {
  version: "0.1.26",
  releasedAt: "2026-07-25",
  notes: "components/schedule/TaskForm.tsx, components/schedule/TimelineCells.tsx 외 6개",
  sourceHash: "e842eb7c2889",
} as const;
