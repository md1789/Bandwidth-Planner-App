export const SCHEMA_VERSION = 5 as const;

export const energyLevels = ['low', 'moderate', 'deep'] as const;
export const activationLevels = ['easy', 'normal', 'hard'] as const;
export const taskStatuses = ['actionable', 'waiting', 'completed', 'archived', 'someday'] as const;
export const projectStatuses = ['active', 'paused', 'completed', 'archived'] as const;
export const locationModes = ['unspecified', 'home', 'work', 'campus', 'travel'] as const;
export const currentEnergyStates = ['depleted', 'functional', 'focused'] as const;

export type EnergyLevel = (typeof energyLevels)[number];
export type ActivationLevel = (typeof activationLevels)[number];
export type TaskStatus = (typeof taskStatuses)[number];
export type ProjectStatus = (typeof projectStatuses)[number];
export type LocationMode = (typeof locationModes)[number];
export type CurrentEnergy = (typeof currentEnergyStates)[number];
export type ItemKind = 'task' | 'reminder';
export type IsoDate = string;
export type IsoDateTime = string;

export interface RecommendationWeights {
  plannedForToday: number;
  plannedEarlier: number;
  deadlineProximity: number;
  deadlinePassed: number;
  priorityHigh: number;
  priorityLow: number;
  energyFit: number;
  activationFit: number;
  fitsAvailable: number;
  routineDue: number;
  isProjectNext: number;
}

export interface AppSettings {
  id: 'settings';
  theme: 'system' | 'light' | 'dark';
  energy: CurrentEnergy;
  weekStartsOn: number;
  lastView: string;
  recommendationWeights: RecommendationWeights;
}

export interface AppMetadata {
  id: 'metadata';
  schemaVersion: typeof SCHEMA_VERSION;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
  initialized: boolean;
  seededFrom: string | null;
}

export interface Area {
  id: string;
  name: string;
  description: string;
  accent: string;
  position: number;
  archived: boolean;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export interface Project {
  id: string;
  areaId: string | null;
  name: string;
  outcome: string;
  targetDate: IsoDate | null;
  status: ProjectStatus;
  position: number;
  nextActionTaskId: string | null;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export interface ProjectMilestone {
  id: string;
  projectId: string;
  title: string;
  done: boolean;
  completedAt: IsoDateTime | null;
  position: number;
}

export interface ProjectIdea {
  id: string;
  projectId: string;
  text: string;
  createdAt: IsoDateTime;
}

export interface RecurrenceRule {
  freq: 'daily' | 'weekly' | 'monthly';
  interval: number;
  weekdays: number[];
  monthMode: 'day' | 'last';
  monthDay: number;
  start: IsoDate | null;
  end: IsoDate | null;
}

export interface WorkItem {
  id: string;
  sortOrder: number;
  kind: ItemKind;
  unsorted: boolean;
  title: string;
  notes: string;
  areaId: string | null;
  projectId: string | null;
  status: TaskStatus;
  deadline: IsoDate | null;
  plannedDate: IsoDate | null;
  plannedStart: string | null;
  estimateMin: number | null;
  energy: EnergyLevel;
  activation: ActivationLevel;
  priority: 'low' | 'normal' | 'high';
  definitionOfDone: string;
  firstAction: string;
  minTitle: string;
  minEstimateMin: number | null;
  waitingFor: string;
  recurrence: RecurrenceRule | null;
  recurrenceBasis: 'scheduled' | 'completion';
  lastCompletedAt: IsoDateTime | null;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
  completedAt: IsoDateTime | null;
  whatsappNotification: WhatsAppNotification;
}

export interface WhatsAppNotification {
  enabled: boolean;
  scheduledFor: IsoDateTime | null;
}

export interface Subtask {
  id: string;
  taskId: string;
  title: string;
  done: boolean;
  position: number;
}

export interface TaskDependency {
  id: string;
  taskId: string;
  dependsOnTaskId: string;
}

export interface TaskCompletion {
  id: string;
  taskId: string;
  completedAt: IsoDateTime;
  minimal: boolean;
}

export interface ScheduleBlock {
  id: string;
  title: string;
  areaId: string | null;
  date: IsoDate | null;
  recurrence: RecurrenceRule | null;
  start: string;
  end: string;
  locationMode: LocationMode;
  subtractsCapacity: boolean;
  notes: string;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export interface ScheduleBlockException {
  id: string;
  blockId: string;
  date: IsoDate;
  type: 'skip' | 'override';
  patch: Partial<
    Pick<ScheduleBlock, 'title' | 'start' | 'end' | 'locationMode' | 'subtractsCapacity'>
  >;
  createdAt: IsoDateTime;
}

export interface CapacityProfile {
  id: string;
  name: string;
  days: number[];
  windowStart: string;
  windowEnd: string;
  reserveMin: number;
  maxPlannedMin: number | null;
  note: string;
  position: number;
}

export interface CapacityOverride {
  id: string;
  date: IsoDate;
  windowStart: string | null;
  windowEnd: string | null;
  reserveMin: number | null;
  maxPlannedMin: number | null;
  note: string;
}

export interface WeeklyPriorityGroup {
  id: string;
  name: string;
  max: number | null;
  position: number;
}

export interface WeeklyPriority {
  id: string;
  week: string;
  type: 'task' | 'milestone' | 'text';
  taskId: string | null;
  projectId: string | null;
  milestoneId: string | null;
  text: string;
  groupId: string | null;
  position: number;
  done: boolean;
  createdAt: IsoDateTime;
}

export interface PlannerData {
  metadata: AppMetadata;
  settings: AppSettings;
  areas: Area[];
  projects: Project[];
  milestones: ProjectMilestone[];
  ideas: ProjectIdea[];
  tasks: WorkItem[];
  subtasks: Subtask[];
  dependencies: TaskDependency[];
  completions: TaskCompletion[];
  blocks: ScheduleBlock[];
  blockExceptions: ScheduleBlockException[];
  capacityProfiles: CapacityProfile[];
  capacityOverrides: CapacityOverride[];
  priorityGroups: WeeklyPriorityGroup[];
  weeklyPriorities: WeeklyPriority[];
}

export type ExportMilestone = Omit<ProjectMilestone, 'projectId'>;
export type ExportIdea = Omit<ProjectIdea, 'projectId'>;
export type ExportSubtask = Omit<Subtask, 'taskId' | 'position'>;

export interface ExportProject extends Project {
  milestones: ExportMilestone[];
  ideas: ExportIdea[];
}

export interface ExportWorkItem extends Omit<WorkItem, 'sortOrder'> {
  subtasks: ExportSubtask[];
  dependsOn: string[];
  completions: IsoDateTime[];
}

export interface BandwidthExportV5 {
  schemaVersion: typeof SCHEMA_VERSION;
  meta: Omit<AppMetadata, 'id' | 'schemaVersion'>;
  settings: Omit<AppSettings, 'id'>;
  areas: Area[];
  projects: ExportProject[];
  tasks: ExportWorkItem[];
  blocks: ScheduleBlock[];
  blockExceptions: ScheduleBlockException[];
  capacityProfiles: CapacityProfile[];
  capacityOverrides: CapacityOverride[];
  priorityGroups: WeeklyPriorityGroup[];
  weeklyPriorities: WeeklyPriority[];
}

export interface BackupRecord {
  id: string;
  takenAt: IsoDateTime;
  reason: string;
  state: BandwidthExportV5;
}
