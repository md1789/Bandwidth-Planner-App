import type { BandwidthExportV5 } from '../entities/models';

export type ProjectDeletionStrategy = 'detach' | 'delete';
export type AreaDeletionStrategy =
  { type: 'detach' } | { type: 'move'; targetAreaId: string } | { type: 'delete' };

export function deleteTask(state: BandwidthExportV5, taskId: string): BandwidthExportV5 {
  const next = structuredClone(state);
  removeTasksAndReferences(next, new Set([taskId]));
  return next;
}

export function deleteProject(
  state: BandwidthExportV5,
  projectId: string,
  strategy: ProjectDeletionStrategy,
): BandwidthExportV5 {
  const next = structuredClone(state);
  const project = next.projects.find((candidate) => candidate.id === projectId);
  if (!project) return next;

  if (strategy === 'delete') {
    const removedTaskIds = new Set(
      next.tasks.filter((task) => task.projectId === projectId).map((task) => task.id),
    );
    removeTasksAndReferences(next, removedTaskIds);
  } else {
    next.tasks.forEach((task) => {
      if (task.projectId === projectId) task.projectId = null;
    });
  }

  next.weeklyPriorities = next.weeklyPriorities.filter(
    (priority) => !(priority.type === 'milestone' && priority.projectId === projectId),
  );
  next.projects = next.projects.filter((candidate) => candidate.id !== projectId);
  return next;
}

export function deleteArea(
  state: BandwidthExportV5,
  areaId: string,
  strategy: AreaDeletionStrategy,
): BandwidthExportV5 {
  const next = structuredClone(state);
  if (!next.areas.some((area) => area.id === areaId)) return next;

  if (strategy.type === 'move') {
    if (!next.areas.some((area) => area.id === strategy.targetAreaId && area.id !== areaId)) {
      throw new Error('The target area does not exist.');
    }
    next.projects.forEach((project) => {
      if (project.areaId === areaId) project.areaId = strategy.targetAreaId;
    });
    next.tasks.forEach((task) => {
      if (task.areaId === areaId) task.areaId = strategy.targetAreaId;
    });
  } else if (strategy.type === 'delete') {
    const removedProjectIds = new Set(
      next.projects.filter((project) => project.areaId === areaId).map((project) => project.id),
    );
    const removedTaskIds = new Set(
      next.tasks
        .filter(
          (task) =>
            task.areaId === areaId ||
            (task.projectId !== null && removedProjectIds.has(task.projectId)),
        )
        .map((task) => task.id),
    );
    removeTasksAndReferences(next, removedTaskIds);
    next.weeklyPriorities = next.weeklyPriorities.filter(
      (priority) =>
        !(
          priority.type === 'milestone' &&
          priority.projectId &&
          removedProjectIds.has(priority.projectId)
        ),
    );
    next.projects = next.projects.filter((project) => !removedProjectIds.has(project.id));
  } else {
    next.projects.forEach((project) => {
      if (project.areaId === areaId) project.areaId = null;
    });
    next.tasks.forEach((task) => {
      if (task.areaId === areaId) task.areaId = null;
    });
  }

  next.blocks.forEach((block) => {
    if (block.areaId === areaId) block.areaId = null;
  });
  next.areas = next.areas.filter((area) => area.id !== areaId);
  return next;
}

export function deleteMilestone(
  state: BandwidthExportV5,
  projectId: string,
  milestoneId: string,
): BandwidthExportV5 {
  const next = structuredClone(state);
  const project = next.projects.find((candidate) => candidate.id === projectId);
  if (!project) return next;
  project.milestones = project.milestones.filter((milestone) => milestone.id !== milestoneId);
  next.weeklyPriorities = next.weeklyPriorities.filter(
    (priority) => !(priority.type === 'milestone' && priority.milestoneId === milestoneId),
  );
  return next;
}

export function deleteScheduleBlock(state: BandwidthExportV5, blockId: string): BandwidthExportV5 {
  const next = structuredClone(state);
  next.blocks = next.blocks.filter((block) => block.id !== blockId);
  next.blockExceptions = next.blockExceptions.filter((exception) => exception.blockId !== blockId);
  return next;
}

export function pruneWeeklyPriorities(state: BandwidthExportV5): BandwidthExportV5 {
  const next = structuredClone(state);
  const tasks = new Set(next.tasks.map((task) => task.id));
  const groups = new Set(next.priorityGroups.map((group) => group.id));
  next.weeklyPriorities = next.weeklyPriorities.filter((priority) => {
    if (priority.type === 'task' && (!priority.taskId || !tasks.has(priority.taskId))) return false;
    if (priority.type === 'text' && !priority.text.trim()) return false;
    if (priority.type === 'milestone') {
      const project = next.projects.find((candidate) => candidate.id === priority.projectId);
      if (!project?.milestones.some((milestone) => milestone.id === priority.milestoneId))
        return false;
    }
    if (priority.groupId && !groups.has(priority.groupId)) priority.groupId = null;
    return true;
  });
  return next;
}

function removeTasksAndReferences(state: BandwidthExportV5, removedTaskIds: Set<string>) {
  if (removedTaskIds.size === 0) return;
  state.tasks = state.tasks.filter((task) => !removedTaskIds.has(task.id));
  state.tasks.forEach((task) => {
    task.dependsOn = task.dependsOn.filter((dependencyId) => !removedTaskIds.has(dependencyId));
  });
  state.projects.forEach((project) => {
    if (project.nextActionTaskId && removedTaskIds.has(project.nextActionTaskId)) {
      project.nextActionTaskId = null;
    }
  });
  state.weeklyPriorities = state.weeklyPriorities.filter(
    (priority) =>
      !(priority.type === 'task' && priority.taskId && removedTaskIds.has(priority.taskId)),
  );
}
