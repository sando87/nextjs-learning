/**
 * 배포 확인용 앱 버전. src/ 변경 시 scripts/bump-app-version.mjs 가 자동 갱신합니다.
 */
export const APP_VERSION = {
  version: "0.1.25",
  releasedAt: "2026-07-25",
  notes: "app/schedule/[projectId]/page.tsx, app/schedule/actions.ts 외 10개",
  sourceHash: "f935655f9221",
} as const;
