"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { addProjectMember, removeProjectMember } from "@/lib/schedule/members-store";
import {
  requireProjectMember,
  requireProjectOwner,
  requireUser,
} from "@/lib/schedule/permissions";
import { findProfileByEmail } from "@/lib/schedule/profiles-store";
import {
  createProject,
  deleteProject,
  updateProject,
} from "@/lib/schedule/projects-store";
import { createTag, deleteTag, setTaskTags } from "@/lib/schedule/tags-store";
import {
  createTask,
  deleteTask,
  getTasksByProject,
  reorderTask,
  setTaskParent,
  updateTask,
} from "@/lib/schedule/tasks-store";
import {
  diffScheduleDraft,
  isTempId,
} from "@/lib/schedule/schedule-draft-diff";
import { toHourTimestamp } from "@/lib/schedule/work-log-utils";
import {
  createWorkLog,
  deleteWorkLog,
  updateWorkLog,
} from "@/lib/schedule/work-logs-store";
import { getScheduleChangeEvents } from "@/lib/schedule/schedule-change-events-store";
import {
  TASK_STATUSES,
  type ScheduleChangeEvent,
  type Task,
  type TaskStatus,
} from "@/lib/schedule/types";

function revalidateSchedule(projectId?: string) {
  revalidatePath("/schedule");
  if (projectId) {
    revalidatePath(`/schedule/${projectId}`);
    revalidatePath(`/schedule/${projectId}/settings`);
  }
}

export async function createProjectAction(formData: FormData) {
  const user = await requireUser();
  if (!user) redirect("/login");

  const name = formData.get("name");
  const startDate = formData.get("startDate");

  if (typeof name !== "string") return;

  const date =
    typeof startDate === "string" && startDate
      ? startDate
      : new Date().toISOString().slice(0, 10);

  const project = await createProject(name, user.id, date);
  revalidateSchedule();
  redirect(`/schedule/${project.id}`);
}

export async function deleteProjectAction(formData: FormData) {
  const user = await requireUser();
  if (!user) redirect("/login");

  const projectId = formData.get("projectId");
  if (typeof projectId !== "string") return;

  const isOwner = await requireProjectOwner(projectId, user.id);
  if (!isOwner) throw new Error("Only the project owner can delete this project");

  await deleteProject(projectId);
  revalidateSchedule();
  redirect("/schedule");
}

export async function updateProjectAction(formData: FormData) {
  const user = await requireUser();
  if (!user) redirect("/login");

  const projectId = formData.get("projectId");
  const name = formData.get("name");
  const startDate = formData.get("startDate");
  const workdayStartHourRaw = formData.get("workdayStartHour");
  const workdayEndHourRaw = formData.get("workdayEndHour");

  if (typeof projectId !== "string") return;

  const isOwner = await requireProjectOwner(projectId, user.id);
  if (!isOwner) throw new Error("Only the project owner can edit this project");

  const workdayStartHour =
    typeof workdayStartHourRaw === "string" && workdayStartHourRaw !== ""
      ? Number(workdayStartHourRaw)
      : undefined;
  const workdayEndHour =
    typeof workdayEndHourRaw === "string" && workdayEndHourRaw !== ""
      ? Number(workdayEndHourRaw)
      : undefined;

  await updateProject(projectId, {
    name: typeof name === "string" ? name : undefined,
    startDate: typeof startDate === "string" ? startDate : undefined,
    workdayStartHour: Number.isFinite(workdayStartHour)
      ? workdayStartHour
      : undefined,
    workdayEndHour: Number.isFinite(workdayEndHour)
      ? workdayEndHour
      : undefined,
  });

  revalidateSchedule(projectId);
}

export type MemberActionState = {
  error?: string;
};

export async function addMemberAction(
  _prevState: MemberActionState,
  formData: FormData,
): Promise<MemberActionState> {
  const user = await requireUser();
  if (!user) redirect("/login");

  const projectId = formData.get("projectId");
  const email = formData.get("email");

  if (typeof projectId !== "string" || typeof email !== "string") {
    return { error: "The input is not valid." };
  }

  const isOwner = await requireProjectOwner(projectId, user.id);
  if (!isOwner) {
    return { error: "Only the project owner can add members." };
  }

  const profile = await findProfileByEmail(email);
  if (!profile) {
    return {
      error:
        "Only registered users can be added. They need to sign up first.",
    };
  }

  try {
    await addProjectMember(projectId, profile);
  } catch (error) {
    return {
      error:
        error instanceof Error ? error.message : "Could not add the member.",
    };
  }

  revalidateSchedule(projectId);
  return {};
}

export async function removeMemberAction(formData: FormData) {
  const user = await requireUser();
  if (!user) redirect("/login");

  const projectId = formData.get("projectId");
  const memberId = formData.get("memberId");

  if (typeof projectId !== "string" || typeof memberId !== "string") return;

  const isOwner = await requireProjectOwner(projectId, user.id);
  if (!isOwner) throw new Error("Only the project owner can remove members");

  await removeProjectMember(memberId);
  revalidateSchedule(projectId);
}

export async function createTaskAction(formData: FormData) {
  const user = await requireUser();
  if (!user) redirect("/login");

  const projectId = formData.get("projectId");
  const title = formData.get("title");

  if (typeof projectId !== "string" || typeof title !== "string") return;

  const isMember = await requireProjectMember(projectId, user.id);
  if (!isMember) throw new Error("Only project members can add tasks");

  const assigneeId = formData.get("assigneeId");
  const status = formData.get("status");
  const startDate = formData.get("startDate");
  const endDate = formData.get("endDate");
  const priority = formData.get("priority");

  const task = await createTask({
    projectId,
    title,
    assigneeId:
      typeof assigneeId === "string" && assigneeId ? assigneeId : null,
    status:
      typeof status === "string" &&
      TASK_STATUSES.includes(status as TaskStatus)
        ? (status as TaskStatus)
        : "planned",
    startDate:
      typeof startDate === "string" && startDate ? startDate : null,
    endDate: typeof endDate === "string" && endDate ? endDate : null,
    priority:
      typeof priority === "string" && priority ? Number(priority) : 100,
  });

  const tagIds = formData.getAll("tagIds");
  if (tagIds.length > 0) {
    await setTaskTags(
      task.id,
      tagIds.filter((id): id is string => typeof id === "string"),
    );
  }

  revalidateSchedule(projectId);
}

/** 차트 하단 [Add New Work]: 팝업 없이 즉시 생성 (담당자=본인, 상태=예정) */
export async function quickCreateTaskAction(
  projectId: string,
): Promise<{ ok: true; taskId: string } | { ok: false; error: string }> {
  const user = await requireUser();
  if (!user) redirect("/login");

  const isMember = await requireProjectMember(projectId, user.id);
  if (!isMember) {
    return { ok: false, error: "Only project members can add tasks" };
  }

  try {
    const task = await createTask({
      projectId,
      title: "New task",
      assigneeId: user.id,
      status: "planned",
      startDate: null,
      endDate: null,
      priority: 100,
    });
    revalidateSchedule(projectId);
    return { ok: true, taskId: task.id };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Could not add the task",
    };
  }
}

export async function updateTaskAction(formData: FormData) {
  const user = await requireUser();
  if (!user) redirect("/login");

  const projectId = formData.get("projectId");
  const taskId = formData.get("taskId");

  if (typeof projectId !== "string" || typeof taskId !== "string") return;

  const isMember = await requireProjectMember(projectId, user.id);
  if (!isMember) throw new Error("Only project members can edit tasks");

  const title = formData.get("title");
  const assigneeId = formData.get("assigneeId");
  const status = formData.get("status");
  const startDate = formData.get("startDate");
  const endDate = formData.get("endDate");
  const priority = formData.get("priority");

  await updateTask(taskId, {
    title: typeof title === "string" ? title : undefined,
    assigneeId:
      assigneeId === ""
        ? null
        : typeof assigneeId === "string"
          ? assigneeId
          : undefined,
    status:
      typeof status === "string" &&
      TASK_STATUSES.includes(status as TaskStatus)
        ? (status as TaskStatus)
        : undefined,
    startDate:
      startDate === ""
        ? null
        : typeof startDate === "string"
          ? startDate
          : undefined,
    endDate:
      endDate === ""
        ? null
        : typeof endDate === "string"
          ? endDate
          : undefined,
    priority:
      typeof priority === "string" && priority ? Number(priority) : undefined,
  });

  revalidateSchedule(projectId);
}

/** 계획 일정(start_date/end_date)만 갱신. 빈 문자열이면 일정 삭제 */
export async function updateTaskDatesAction(formData: FormData) {
  const user = await requireUser();
  if (!user) redirect("/login");

  const projectId = formData.get("projectId");
  const taskId = formData.get("taskId");
  const startDate = formData.get("startDate");
  const endDate = formData.get("endDate");

  if (typeof projectId !== "string" || typeof taskId !== "string") return;
  if (typeof startDate !== "string" || typeof endDate !== "string") return;

  const isMember = await requireProjectMember(projectId, user.id);
  if (!isMember) throw new Error("Only project members can edit tasks");

  // 드래그로 길이를 없애면 계획 일정 클리어
  if (!startDate && !endDate) {
    await updateTask(taskId, { startDate: null, endDate: null });
    revalidateSchedule(projectId);
    return;
  }

  if (!startDate || !endDate) return;
  if (endDate < startDate) {
    throw new Error("End date must be after the start date");
  }

  await updateTask(taskId, { startDate, endDate });
  revalidateSchedule(projectId);
}

export async function deleteTaskAction(formData: FormData) {
  const user = await requireUser();
  if (!user) redirect("/login");

  const projectId = formData.get("projectId");
  const taskId = formData.get("taskId");

  if (typeof projectId !== "string" || typeof taskId !== "string") return;

  const isMember = await requireProjectMember(projectId, user.id);
  if (!isMember) throw new Error("Only project members can delete tasks");

  await deleteTask(taskId);
  revalidateSchedule(projectId);
}

export async function reorderTaskAction(input: {
  projectId: string;
  taskId: string;
  beforeId: string | null;
  afterId: string | null;
}) {
  const user = await requireUser();
  if (!user) redirect("/login");

  const { projectId, taskId, beforeId, afterId } = input;

  const isMember = await requireProjectMember(projectId, user.id);
  if (!isMember) throw new Error("Only project members can reorder tasks");

  await reorderTask(projectId, taskId, beforeId, afterId);
  revalidateSchedule(projectId);
}

/** Hierarchy 전용: parent_id만 변경 */
export async function setTaskParentAction(input: {
  projectId: string;
  taskId: string;
  parentId: string | null;
}) {
  const user = await requireUser();
  if (!user) redirect("/login");

  const { projectId, taskId, parentId } = input;

  const isMember = await requireProjectMember(projectId, user.id);
  if (!isMember) {
    throw new Error("Only project members can change a task's parent");
  }

  await setTaskParent(projectId, taskId, parentId);
  revalidateSchedule(projectId);
}

export async function createTagAction(formData: FormData) {
  const user = await requireUser();
  if (!user) redirect("/login");

  const projectId = formData.get("projectId");
  const name = formData.get("name");
  const color = formData.get("color");

  if (typeof projectId !== "string" || typeof name !== "string") return;

  const isMember = await requireProjectMember(projectId, user.id);
  if (!isMember) throw new Error("Only project members can add tags");

  await createTag(
    projectId,
    name,
    typeof color === "string" && color ? color : "#71717a",
  );
  revalidateSchedule(projectId);
}

export async function deleteTagAction(formData: FormData) {
  const user = await requireUser();
  if (!user) redirect("/login");

  const projectId = formData.get("projectId");
  const tagId = formData.get("tagId");

  if (typeof projectId !== "string" || typeof tagId !== "string") return;

  const isMember = await requireProjectMember(projectId, user.id);
  if (!isMember) throw new Error("Only project members can delete tags");

  await deleteTag(tagId);
  revalidateSchedule(projectId);
}

export async function setTaskTagsAction(formData: FormData) {
  const user = await requireUser();
  if (!user) redirect("/login");

  const projectId = formData.get("projectId");
  const taskId = formData.get("taskId");
  const tagIds = formData.getAll("tagIds");

  if (typeof projectId !== "string" || typeof taskId !== "string") return;

  const isMember = await requireProjectMember(projectId, user.id);
  if (!isMember) throw new Error("Only project members can set tags");

  await setTaskTags(
    taskId,
    tagIds.filter((id): id is string => typeof id === "string"),
  );
  revalidateSchedule(projectId);
}

export async function quickUpdateTaskAction(formData: FormData) {
  const user = await requireUser();
  if (!user) redirect("/login");

  const projectId = formData.get("projectId");
  const taskId = formData.get("taskId");
  const field = formData.get("field");
  const value = formData.get("value");

  if (
    typeof projectId !== "string" ||
    typeof taskId !== "string" ||
    typeof field !== "string"
  ) {
    return;
  }

  const isMember = await requireProjectMember(projectId, user.id);
  if (!isMember) throw new Error("Only project members can edit tasks");

  const updates: Parameters<typeof updateTask>[1] = {};

  if (field === "title" && typeof value === "string") {
    updates.title = value;
  } else if (field === "status" && typeof value === "string") {
    if (TASK_STATUSES.includes(value as TaskStatus)) {
      updates.status = value as TaskStatus;
    }
  } else if (field === "assigneeId") {
    updates.assigneeId =
      typeof value === "string" && value ? value : null;
  }

  await updateTask(taskId, updates);
  revalidateSchedule(projectId);
}

function parseHourField(value: FormDataEntryValue | null): number | null {
  if (typeof value !== "string" || value === "") return null;
  const hour = Number(value);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return null;
  return hour;
}

export type WorkLogActionResult =
  | { ok: true; workLog: Awaited<ReturnType<typeof createWorkLog>> }
  | { ok: false; error: string };

export async function createWorkLogAction(
  formData: FormData,
): Promise<WorkLogActionResult> {
  const user = await requireUser();
  if (!user) redirect("/login");

  const projectId = formData.get("projectId");
  const taskId = formData.get("taskId");
  const startDate = formData.get("startDate");
  const endDate = formData.get("endDate");
  const startHour = parseHourField(formData.get("startHour"));
  const endHour = parseHourField(formData.get("endHour"));
  const note = formData.get("note");

  if (
    typeof projectId !== "string" ||
    typeof taskId !== "string" ||
    typeof startDate !== "string" ||
    typeof endDate !== "string" ||
    startHour === null ||
    endHour === null
  ) {
    return { ok: false, error: "The work time input is not valid" };
  }

  const isMember = await requireProjectMember(projectId, user.id);
  if (!isMember) {
    return { ok: false, error: "Only project members can record work time" };
  }

  try {
    const workLog = await createWorkLog({
      taskId,
      startedAt: toHourTimestamp(startDate, startHour),
      endedAt: toHourTimestamp(endDate, endHour),
      note: typeof note === "string" ? note : null,
    });
    revalidateSchedule(projectId);
    return { ok: true, workLog };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Could not add work time",
    };
  }
}

export async function updateWorkLogAction(
  formData: FormData,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireUser();
  if (!user) redirect("/login");

  const projectId = formData.get("projectId");
  const workLogId = formData.get("workLogId");
  const startDate = formData.get("startDate");
  const endDate = formData.get("endDate");
  const startHour = parseHourField(formData.get("startHour"));
  const endHour = parseHourField(formData.get("endHour"));
  const note = formData.get("note");

  if (
    typeof projectId !== "string" ||
    typeof workLogId !== "string" ||
    typeof startDate !== "string" ||
    typeof endDate !== "string" ||
    startHour === null ||
    endHour === null
  ) {
    return { ok: false, error: "The work time input is not valid" };
  }

  const isMember = await requireProjectMember(projectId, user.id);
  if (!isMember) {
    return { ok: false, error: "Only project members can edit work time" };
  }

  try {
    await updateWorkLog(workLogId, {
      startedAt: toHourTimestamp(startDate, startHour),
      endedAt: toHourTimestamp(endDate, endHour),
      note: typeof note === "string" ? note : null,
    });
    revalidateSchedule(projectId);
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Could not update work time",
    };
  }
}

export async function deleteWorkLogAction(
  formData: FormData,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireUser();
  if (!user) redirect("/login");

  const projectId = formData.get("projectId");
  const workLogId = formData.get("workLogId");

  if (typeof projectId !== "string" || typeof workLogId !== "string") {
    return { ok: false, error: "The work time input is not valid" };
  }

  const isMember = await requireProjectMember(projectId, user.id);
  if (!isMember) {
    return { ok: false, error: "Only project members can delete work time" };
  }

  try {
    await deleteWorkLog(workLogId);
    revalidateSchedule(projectId);
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Could not delete work time",
    };
  }
}

/** 로컬 draft 전체를 한 번에 DB에 반영 */
export async function applyScheduleDraftAction(
  projectId: string,
  draftTasks: Task[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireUser();
  if (!user) redirect("/login");

  const isMember = await requireProjectMember(projectId, user.id);
  if (!isMember) {
    return { ok: false, error: "Only project members can save the schedule" };
  }

  try {
    const serverTasks = await getTasksByProject(projectId);
    const diff = diffScheduleDraft(serverTasks, draftTasks);
    const idMap = new Map<string, string>();

    const resolveId = (id: string | null): string | null => {
      if (id === null) return null;
      return idMap.get(id) ?? id;
    };

    for (const workLogId of diff.deleteWorkLogIds) {
      await deleteWorkLog(workLogId);
    }

    // 삭제 대상의 자식을 먼저 고아로 만든 뒤 삭제 (FK/계층)
    for (const taskId of diff.deleteTaskIds) {
      for (const t of serverTasks) {
        if (
          t.parentId === taskId &&
          !diff.deleteTaskIds.includes(t.id)
        ) {
          await setTaskParent(projectId, t.id, null);
        }
      }
    }
    for (const taskId of diff.deleteTaskIds) {
      await deleteTask(taskId);
    }

    for (const create of diff.createTasks) {
      const task = await createTask({
        projectId,
        title: create.title,
        assigneeId: create.assigneeId,
        status: create.status,
        startDate: create.startDate,
        endDate: create.endDate,
        priority: create.priority,
        sortOrder: create.sortOrder,
      });
      idMap.set(create.tempId, task.id);
      if (create.tagIds.length > 0) {
        await setTaskTags(task.id, create.tagIds);
      }
    }

    for (const patch of diff.updateTasks) {
      const {
        id,
        tagIds,
        parentId: _parentId,
        ...fields
      } = patch;
      const hasFields =
        fields.title !== undefined ||
        fields.assigneeId !== undefined ||
        fields.status !== undefined ||
        fields.startDate !== undefined ||
        fields.endDate !== undefined ||
        fields.priority !== undefined ||
        fields.sortOrder !== undefined;
      if (hasFields) {
        await updateTask(id, fields);
      }
      if (tagIds !== undefined) {
        await setTaskTags(id, tagIds);
      }
    }

    // parent는 create 이후 id 매핑이 끝난 뒤 일괄 적용
    for (const create of diff.createTasks) {
      const realId = idMap.get(create.tempId);
      if (!realId || create.parentId === null) continue;
      const parentId = resolveId(create.parentId);
      if (parentId && isTempId(parentId)) {
        throw new Error("Could not create the parent task");
      }
      await setTaskParent(projectId, realId, parentId);
    }
    for (const patch of diff.updateTasks) {
      if (patch.parentId === undefined) continue;
      const parentId = resolveId(patch.parentId);
      if (parentId && isTempId(parentId)) {
        throw new Error("Could not find the parent task");
      }
      await setTaskParent(projectId, patch.id, parentId);
    }

    for (const log of diff.updateWorkLogs) {
      await updateWorkLog(log.id, {
        startedAt: log.startedAt,
        endedAt: log.endedAt,
        note: log.note,
      });
    }

    for (const log of diff.createWorkLogs) {
      const taskId = resolveId(log.taskId);
      if (!taskId || isTempId(taskId)) {
        throw new Error("Could not find the task for this work time");
      }
      await createWorkLog({
        taskId,
        startedAt: log.startedAt,
        endedAt: log.endedAt,
        note: log.note,
      });
    }

    revalidateSchedule(projectId);
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Could not save the schedule",
    };
  }
}

export async function getScheduleChangeEventsAction(
  projectId: string,
  fromIso: string,
  toIso: string,
): Promise<{ ok: true; events: ScheduleChangeEvent[] } | { ok: false; error: string }> {
  const user = await requireUser();
  if (!user) redirect("/login");

  const isMember = await requireProjectMember(projectId, user.id);
  if (!isMember) {
    return { ok: false, error: "Only project members can view the change history" };
  }

  try {
    const events = await getScheduleChangeEvents(projectId, fromIso, toIso);
    return { ok: true, events };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Could not load the change history",
    };
  }
}
