import type { BandwidthExportV5 } from '../entities/models';

export interface IntegrityProblem {
  code: string;
  path: string;
  message: string;
}

export function validateReferences(state: BandwidthExportV5): IntegrityProblem[] {
  const problems: IntegrityProblem[] = [];
  const areaIds = new Set(state.areas.map((area) => area.id));
  const taskIds = new Set(state.tasks.map((task) => task.id));
  const blockIds = new Set(state.blocks.map((block) => block.id));
  const groupIds = new Set(state.priorityGroups.map((group) => group.id));

  checkDuplicateIds(state.areas, 'areas', problems);
  checkDuplicateIds(state.projects, 'projects', problems);
  checkDuplicateIds(state.tasks, 'tasks', problems);
  checkDuplicateIds(state.blocks, 'blocks', problems);
  checkDuplicateIds(state.blockExceptions, 'blockExceptions', problems);
  checkDuplicateIds(state.capacityProfiles, 'capacityProfiles', problems);
  checkDuplicateIds(state.capacityOverrides, 'capacityOverrides', problems);
  checkDuplicateIds(state.priorityGroups, 'priorityGroups', problems);
  checkDuplicateIds(state.weeklyPriorities, 'weeklyPriorities', problems);

  state.projects.forEach((project, projectIndex) => {
    if (project.areaId && !areaIds.has(project.areaId)) {
      add(
        problems,
        'missing_project_area',
        `projects.${projectIndex}.areaId`,
        `Project “${project.name}” points to an area that does not exist.`,
      );
    }
    if (project.nextActionTaskId) {
      const nextAction = state.tasks.find((task) => task.id === project.nextActionTaskId);
      if (!nextAction) {
        add(
          problems,
          'missing_next_action',
          `projects.${projectIndex}.nextActionTaskId`,
          `Project “${project.name}” points to a next-action task that does not exist.`,
        );
      } else if (nextAction.projectId !== project.id) {
        add(
          problems,
          'incompatible_next_action',
          `projects.${projectIndex}.nextActionTaskId`,
          `Project “${project.name}” points to a task from another project.`,
        );
      }
    }
    checkDuplicateIds(project.milestones, `projects.${projectIndex}.milestones`, problems);
    checkDuplicateIds(project.ideas, `projects.${projectIndex}.ideas`, problems);
  });

  state.tasks.forEach((task, taskIndex) => {
    if (task.areaId && !areaIds.has(task.areaId)) {
      add(
        problems,
        'missing_task_area',
        `tasks.${taskIndex}.areaId`,
        `Task “${task.title}” points to an area that does not exist.`,
      );
    }
    if (task.projectId) {
      const project = state.projects.find((candidate) => candidate.id === task.projectId);
      if (!project) {
        add(
          problems,
          'missing_task_project',
          `tasks.${taskIndex}.projectId`,
          `Task “${task.title}” points to a project that does not exist.`,
        );
      } else if (task.areaId !== project.areaId) {
        add(
          problems,
          'incompatible_task_project',
          `tasks.${taskIndex}.projectId`,
          `Task “${task.title}” does not use the same area as its project.`,
        );
      }
    }
    task.dependsOn.forEach((dependencyId, dependencyIndex) => {
      if (!taskIds.has(dependencyId)) {
        add(
          problems,
          'missing_dependency',
          `tasks.${taskIndex}.dependsOn.${dependencyIndex}`,
          `Task “${task.title}” depends on a task that does not exist.`,
        );
      } else if (dependencyId === task.id) {
        add(
          problems,
          'self_dependency',
          `tasks.${taskIndex}.dependsOn.${dependencyIndex}`,
          `Task “${task.title}” cannot depend on itself.`,
        );
      }
    });
    checkDuplicateIds(task.subtasks, `tasks.${taskIndex}.subtasks`, problems);
  });

  state.blocks.forEach((block, index) => {
    if (block.areaId && !areaIds.has(block.areaId)) {
      add(
        problems,
        'missing_block_area',
        `blocks.${index}.areaId`,
        `Schedule block “${block.title}” points to an area that does not exist.`,
      );
    }
  });

  state.blockExceptions.forEach((exception, index) => {
    if (!blockIds.has(exception.blockId)) {
      add(
        problems,
        'missing_exception_block',
        `blockExceptions.${index}.blockId`,
        `Schedule exception on ${exception.date} points to a block that does not exist.`,
      );
    }
  });

  state.weeklyPriorities.forEach((priority, index) => {
    if (priority.groupId && !groupIds.has(priority.groupId)) {
      add(
        problems,
        'missing_priority_group',
        `weeklyPriorities.${index}.groupId`,
        'A weekly priority points to a group that does not exist.',
      );
    }
    if (priority.type === 'task' && priority.taskId && !taskIds.has(priority.taskId)) {
      add(
        problems,
        'missing_priority_task',
        `weeklyPriorities.${index}.taskId`,
        'A weekly priority points to a task that does not exist.',
      );
    }
    if (priority.type === 'milestone' && priority.projectId && priority.milestoneId) {
      const project = state.projects.find((candidate) => candidate.id === priority.projectId);
      if (!project) {
        add(
          problems,
          'missing_priority_project',
          `weeklyPriorities.${index}.projectId`,
          'A milestone priority points to a project that does not exist.',
        );
      } else if (!project.milestones.some((milestone) => milestone.id === priority.milestoneId)) {
        add(
          problems,
          'missing_priority_milestone',
          `weeklyPriorities.${index}.milestoneId`,
          `A weekly priority points to a milestone that does not exist in “${project.name}”.`,
        );
      }
    }
  });

  return problems;
}

function checkDuplicateIds(
  records: Array<{ id: string }>,
  path: string,
  problems: IntegrityProblem[],
) {
  const seen = new Set<string>();
  records.forEach((record, index) => {
    if (seen.has(record.id)) {
      add(
        problems,
        'duplicate_id',
        `${path}.${index}.id`,
        `Duplicate id “${record.id}” in ${path}.`,
      );
    }
    seen.add(record.id);
  });
}

function add(problems: IntegrityProblem[], code: string, path: string, message: string) {
  problems.push({ code, path, message });
}
