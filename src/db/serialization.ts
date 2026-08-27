import type {
  BandwidthExportV5,
  ExportProject,
  ExportSubtask,
  ExportWorkItem,
  PlannerData,
  ProjectIdea,
  ProjectMilestone,
  Subtask,
  TaskCompletion,
  TaskDependency,
  WorkItem,
} from '../domain/entities/models';
import { SCHEMA_VERSION } from '../domain/entities/models';
import { relationId } from '../domain/entities/ids';

export function normalizeExport(data: BandwidthExportV5): PlannerData {
  const milestones: ProjectMilestone[] = [];
  const ideas: ProjectIdea[] = [];
  const projects = data.projects.map(
    ({ milestones: nestedMilestones, ideas: nestedIdeas, ...project }) => {
      milestones.push(
        ...nestedMilestones.map((milestone) => ({ ...milestone, projectId: project.id })),
      );
      ideas.push(...nestedIdeas.map((idea) => ({ ...idea, projectId: project.id })));
      return project;
    },
  );

  const subtasks: Subtask[] = [];
  const dependencies: TaskDependency[] = [];
  const completions: TaskCompletion[] = [];
  const tasks = data.tasks.map(
    ({ subtasks: nestedSubtasks, dependsOn, completions: completionDates, ...task }, sortOrder) => {
      subtasks.push(
        ...nestedSubtasks.map((subtask, position) => ({ ...subtask, taskId: task.id, position })),
      );
      dependencies.push(
        ...dependsOn.map((dependencyId) => ({
          id: relationId(task.id, dependencyId),
          taskId: task.id,
          dependsOnTaskId: dependencyId,
        })),
      );
      completions.push(
        ...completionDates.map((completedAt, index) => ({
          id: `${task.id}:${index}:${completedAt}`,
          taskId: task.id,
          completedAt,
          minimal: false,
        })),
      );
      return { ...task, sortOrder };
    },
  );

  return {
    metadata: { id: 'metadata', schemaVersion: SCHEMA_VERSION, ...data.meta },
    settings: { id: 'settings', ...data.settings },
    areas: data.areas,
    projects,
    milestones,
    ideas,
    tasks,
    subtasks,
    dependencies,
    completions,
    blocks: data.blocks,
    blockExceptions: data.blockExceptions,
    capacityProfiles: data.capacityProfiles,
    capacityOverrides: data.capacityOverrides,
    priorityGroups: data.priorityGroups,
    weeklyPriorities: data.weeklyPriorities,
  };
}

export function denormalizeData(data: PlannerData): BandwidthExportV5 {
  const projects: ExportProject[] = data.projects.map((project) => ({
    ...project,
    milestones: data.milestones
      .filter((milestone) => milestone.projectId === project.id)
      .sort((left, right) => left.position - right.position)
      .map((milestone) => ({
        id: milestone.id,
        title: milestone.title,
        done: milestone.done,
        completedAt: milestone.completedAt,
        position: milestone.position,
      })),
    ideas: data.ideas
      .filter((idea) => idea.projectId === project.id)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .map((idea) => ({ id: idea.id, text: idea.text, createdAt: idea.createdAt })),
  }));

  const tasks: ExportWorkItem[] = data.tasks
    .slice()
    .sort((left, right) => left.sortOrder - right.sortOrder)
    .map((task) => {
      const exportTask = { ...task } as Partial<WorkItem>;
      delete exportTask.sortOrder;
      return {
        ...(exportTask as Omit<WorkItem, 'sortOrder'>),
        subtasks: data.subtasks
          .filter((subtask) => subtask.taskId === task.id)
          .sort((left, right) => left.position - right.position)
          .map((subtask): ExportSubtask => ({
            id: subtask.id,
            title: subtask.title,
            done: subtask.done,
          })),
        dependsOn: data.dependencies
          .filter((dependency) => dependency.taskId === task.id)
          .map((dependency) => dependency.dependsOnTaskId),
        completions: data.completions
          .filter((completion) => completion.taskId === task.id)
          .sort((left, right) => left.completedAt.localeCompare(right.completedAt))
          .map((completion) => completion.completedAt),
      };
    });

  return {
    schemaVersion: data.metadata.schemaVersion,
    meta: {
      createdAt: data.metadata.createdAt,
      updatedAt: data.metadata.updatedAt,
      initialized: data.metadata.initialized,
      seededFrom: data.metadata.seededFrom,
    },
    settings: {
      theme: data.settings.theme,
      energy: data.settings.energy,
      weekStartsOn: data.settings.weekStartsOn,
      lastView: data.settings.lastView,
      recommendationWeights: data.settings.recommendationWeights,
    },
    areas: data.areas,
    projects,
    tasks,
    blocks: data.blocks,
    blockExceptions: data.blockExceptions,
    capacityProfiles: data.capacityProfiles,
    capacityOverrides: data.capacityOverrides,
    priorityGroups: data.priorityGroups,
    weeklyPriorities: data.weeklyPriorities,
  };
}
