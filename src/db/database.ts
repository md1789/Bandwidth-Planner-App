import Dexie, { type EntityTable } from 'dexie';

import type {
  AppMetadata,
  AppSettings,
  Area,
  BackupRecord,
  CapacityOverride,
  CapacityProfile,
  Project,
  ProjectIdea,
  ProjectMilestone,
  ScheduleBlock,
  ScheduleBlockException,
  Subtask,
  TaskCompletion,
  TaskDependency,
  WeeklyPriority,
  WeeklyPriorityGroup,
  WorkItem,
} from '../domain/entities/models';

export class BandwidthDatabase extends Dexie {
  metadata!: EntityTable<AppMetadata, 'id'>;
  settings!: EntityTable<AppSettings, 'id'>;
  areas!: EntityTable<Area, 'id'>;
  projects!: EntityTable<Project, 'id'>;
  milestones!: EntityTable<ProjectMilestone, 'id'>;
  ideas!: EntityTable<ProjectIdea, 'id'>;
  tasks!: EntityTable<WorkItem, 'id'>;
  subtasks!: EntityTable<Subtask, 'id'>;
  dependencies!: EntityTable<TaskDependency, 'id'>;
  completions!: EntityTable<TaskCompletion, 'id'>;
  blocks!: EntityTable<ScheduleBlock, 'id'>;
  blockExceptions!: EntityTable<ScheduleBlockException, 'id'>;
  capacityProfiles!: EntityTable<CapacityProfile, 'id'>;
  capacityOverrides!: EntityTable<CapacityOverride, 'id'>;
  priorityGroups!: EntityTable<WeeklyPriorityGroup, 'id'>;
  weeklyPriorities!: EntityTable<WeeklyPriority, 'id'>;
  backups!: EntityTable<BackupRecord, 'id'>;

  constructor(name = 'bandwidth-planner') {
    super(name);

    this.version(1).stores(databaseStores);
    this.version(2)
      .stores(databaseStores)
      .upgrade(async (transaction) => {
        await transaction
          .table<WorkItem>('tasks')
          .toCollection()
          .modify((task) => {
            task.whatsappNotification ??= { enabled: false, scheduledFor: null };
          });
      });
  }
}

const databaseStores = {
  metadata: 'id, updatedAt',
  settings: 'id',
  areas: 'id, position, archived, name',
  projects: 'id, areaId, status, position, targetDate',
  milestones: 'id, projectId, [projectId+position], done',
  ideas: 'id, projectId, createdAt',
  tasks:
    'id, sortOrder, kind, areaId, projectId, status, unsorted, plannedDate, deadline, createdAt',
  subtasks: 'id, taskId, [taskId+position]',
  dependencies: 'id, taskId, dependsOnTaskId, [taskId+dependsOnTaskId]',
  completions: 'id, taskId, completedAt',
  blocks: 'id, areaId, date, start',
  blockExceptions: 'id, blockId, date, [blockId+date]',
  capacityProfiles: 'id, position',
  capacityOverrides: 'id, &date',
  priorityGroups: 'id, position',
  weeklyPriorities: 'id, week, [week+position], taskId, projectId, milestoneId, groupId',
  backups: 'id, takenAt',
};

export const database = new BandwidthDatabase();
