import { normalizePlanRanges, planRangesEqual } from "@/lib/schedule/plan-ranges";
import type { PlanRange, Task, TaskStatus, WorkLog } from "@/lib/schedule/types";

export function isTempId(id: string): boolean {
  return id.startsWith("temp-");
}

export function newTempId(): string {
  return `temp-${crypto.randomUUID()}`;
}

function tagIdsKey(task: Task): string {
  return task.tags
    .map((t) => t.id)
    .sort()
    .join(",");
}

function workLogKey(log: WorkLog): string {
  return `${log.id}|${log.startedAt}|${log.endedAt}|${log.note ?? ""}`;
}

function taskFingerprint(task: Task): string {
  return JSON.stringify({
    id: task.id,
    title: task.title,
    assigneeId: task.assigneeId,
    status: task.status,
    planRanges: normalizePlanRanges(task.planRanges),
    priority: task.priority,
    sortOrder: task.sortOrder,
    parentId: task.parentId,
    tagIds: tagIdsKey(task),
    workLogs: [...task.workLogs]
      .map(workLogKey)
      .sort((a, b) => a.localeCompare(b)),
  });
}

/** 서버 기준선과 draft가 같은지 (적용하기 dirty 판별) */
export function areTaskListsEqual(a: Task[], b: Task[]): boolean {
  if (a.length !== b.length) return false;
  const fa = [...a]
    .sort((x, y) => x.id.localeCompare(y.id))
    .map(taskFingerprint);
  const fb = [...b]
    .sort((x, y) => x.id.localeCompare(y.id))
    .map(taskFingerprint);
  return JSON.stringify(fa) === JSON.stringify(fb);
}

export type DraftCreateTask = {
  tempId: string;
  title: string;
  assigneeId: string | null;
  status: TaskStatus;
  planRanges: PlanRange[];
  priority: number;
  sortOrder: number;
  parentId: string | null;
  tagIds: string[];
};

export type DraftUpdateTask = {
  id: string;
  title?: string;
  assigneeId?: string | null;
  status?: TaskStatus;
  planRanges?: PlanRange[];
  priority?: number;
  sortOrder?: number;
  parentId?: string | null;
  tagIds?: string[];
};

export type DraftCreateWorkLog = {
  tempId: string;
  taskId: string;
  startedAt: string;
  endedAt: string;
  note: string | null;
};

export type DraftUpdateWorkLog = {
  id: string;
  startedAt: string;
  endedAt: string;
  note: string | null;
};

export type ScheduleDraftDiff = {
  deleteWorkLogIds: string[];
  deleteTaskIds: string[];
  createTasks: DraftCreateTask[];
  updateTasks: DraftUpdateTask[];
  createWorkLogs: DraftCreateWorkLog[];
  updateWorkLogs: DraftUpdateWorkLog[];
};

function sameTags(a: Task, b: Task): boolean {
  return tagIdsKey(a) === tagIdsKey(b);
}

/** server 기준선 vs draft 비교 → 적용 payload */
export function diffScheduleDraft(
  server: Task[],
  draft: Task[],
): ScheduleDraftDiff {
  const serverById = new Map(server.map((t) => [t.id, t]));
  const draftById = new Map(draft.map((t) => [t.id, t]));

  const deleteTaskIds: string[] = [];
  for (const t of server) {
    if (!draftById.has(t.id)) deleteTaskIds.push(t.id);
  }

  const createTasks: DraftCreateTask[] = [];
  const updateTasks: DraftUpdateTask[] = [];
  const deleteWorkLogIds: string[] = [];
  const createWorkLogs: DraftCreateWorkLog[] = [];
  const updateWorkLogs: DraftUpdateWorkLog[] = [];

  for (const d of draft) {
    if (isTempId(d.id)) {
      createTasks.push({
        tempId: d.id,
        title: d.title,
        assigneeId: d.assigneeId,
        status: d.status,
        planRanges: normalizePlanRanges(d.planRanges),
        priority: d.priority,
        sortOrder: d.sortOrder,
        parentId: d.parentId,
        tagIds: d.tags.map((t) => t.id),
      });
      for (const log of d.workLogs) {
        createWorkLogs.push({
          tempId: isTempId(log.id) ? log.id : newTempId(),
          taskId: d.id,
          startedAt: log.startedAt,
          endedAt: log.endedAt,
          note: log.note,
        });
      }
      continue;
    }

    const s = serverById.get(d.id);
    if (!s) continue;

    const patch: DraftUpdateTask = { id: d.id };
    let hasField = false;
    if (d.title !== s.title) {
      patch.title = d.title;
      hasField = true;
    }
    if (d.assigneeId !== s.assigneeId) {
      patch.assigneeId = d.assigneeId;
      hasField = true;
    }
    if (d.status !== s.status) {
      patch.status = d.status;
      hasField = true;
    }
    const draftRanges = normalizePlanRanges(d.planRanges);
    const serverRanges = normalizePlanRanges(s.planRanges);
    if (!planRangesEqual(draftRanges, serverRanges)) {
      patch.planRanges = draftRanges;
      hasField = true;
    }
    if (d.priority !== s.priority) {
      patch.priority = d.priority;
      hasField = true;
    }
    if (d.sortOrder !== s.sortOrder) {
      patch.sortOrder = d.sortOrder;
      hasField = true;
    }
    if (d.parentId !== s.parentId) {
      patch.parentId = d.parentId;
      hasField = true;
    }
    if (!sameTags(d, s)) {
      patch.tagIds = d.tags.map((t) => t.id);
      hasField = true;
    }
    if (hasField) updateTasks.push(patch);

    const serverLogs = new Map(s.workLogs.map((l) => [l.id, l]));
    const draftLogs = new Map(d.workLogs.map((l) => [l.id, l]));

    for (const log of s.workLogs) {
      if (!draftLogs.has(log.id)) deleteWorkLogIds.push(log.id);
    }

    for (const log of d.workLogs) {
      if (isTempId(log.id) || !serverLogs.has(log.id)) {
        createWorkLogs.push({
          tempId: isTempId(log.id) ? log.id : newTempId(),
          taskId: d.id,
          startedAt: log.startedAt,
          endedAt: log.endedAt,
          note: log.note,
        });
        continue;
      }
      const prev = serverLogs.get(log.id)!;
      if (
        prev.startedAt !== log.startedAt ||
        prev.endedAt !== log.endedAt ||
        (prev.note ?? null) !== (log.note ?? null)
      ) {
        updateWorkLogs.push({
          id: log.id,
          startedAt: log.startedAt,
          endedAt: log.endedAt,
          note: log.note,
        });
      }
    }
  }

  // 삭제될 업무의 work log는 CASCADE — 별도 delete 목록에서 제외
  const deletedTaskSet = new Set(deleteTaskIds);
  const filteredDeleteWorkLogs = deleteWorkLogIds.filter((id) => {
    for (const t of server) {
      if (deletedTaskSet.has(t.id)) continue;
      if (t.workLogs.some((l) => l.id === id)) return true;
    }
    return false;
  });

  return {
    deleteWorkLogIds: filteredDeleteWorkLogs,
    deleteTaskIds,
    createTasks,
    updateTasks,
    createWorkLogs,
    updateWorkLogs,
  };
}
