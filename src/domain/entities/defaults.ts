import type {
  AppMetadata,
  AppSettings,
  BandwidthExportV5,
  CapacityProfile,
  RecommendationWeights,
  ExportWorkItem,
  ItemKind,
} from './models';
import { SCHEMA_VERSION } from './models';

export const DEFAULT_RECOMMENDATION_WEIGHTS: RecommendationWeights = {
  plannedForToday: 3,
  plannedEarlier: 2,
  deadlineProximity: 2.2,
  deadlinePassed: 1,
  priorityHigh: 0.8,
  priorityLow: -0.5,
  energyFit: 1,
  activationFit: 0.7,
  fitsAvailable: 0.9,
  routineDue: 1.2,
  isProjectNext: 0.4,
};

export function defaultSettings(): AppSettings {
  return {
    id: 'settings',
    theme: 'system',
    energy: 'functional',
    weekStartsOn: 1,
    lastView: 'today',
    recommendationWeights: { ...DEFAULT_RECOMMENDATION_WEIGHTS },
  };
}

export function defaultCapacityProfile(): CapacityProfile {
  return {
    id: 'cp_default',
    name: 'Default day',
    days: [0, 1, 2, 3, 4, 5, 6],
    windowStart: '17:00',
    windowEnd: '22:00',
    reserveMin: 45,
    maxPlannedMin: null,
    note: 'Applies to any day without a more specific profile.',
    position: 999,
  };
}

export function defaultMetadata(timestamp = new Date().toISOString()): AppMetadata {
  return {
    id: 'metadata',
    schemaVersion: SCHEMA_VERSION,
    createdAt: timestamp,
    updatedAt: timestamp,
    initialized: false,
    seededFrom: null,
  };
}

export function blankExport(timestamp = new Date().toISOString()): BandwidthExportV5 {
  const metadata = defaultMetadata(timestamp);
  const settings = defaultSettings();
  return {
    schemaVersion: metadata.schemaVersion,
    meta: {
      createdAt: metadata.createdAt,
      updatedAt: metadata.updatedAt,
      initialized: metadata.initialized,
      seededFrom: metadata.seededFrom,
    },
    settings: {
      theme: settings.theme,
      energy: settings.energy,
      weekStartsOn: settings.weekStartsOn,
      lastView: settings.lastView,
      recommendationWeights: settings.recommendationWeights,
    },
    areas: [],
    projects: [],
    tasks: [],
    blocks: [],
    blockExceptions: [],
    capacityProfiles: [defaultCapacityProfile()],
    capacityOverrides: [],
    priorityGroups: [],
    weeklyPriorities: [],
  };
}

export function newWorkItem(
  kind: ItemKind,
  patch: Partial<ExportWorkItem> = {},
  timestamp = new Date().toISOString(),
): ExportWorkItem {
  return {
    id: crypto.randomUUID(),
    kind,
    unsorted: false,
    title: '',
    notes: '',
    areaId: null,
    projectId: null,
    status: 'actionable',
    deadline: null,
    plannedDate: null,
    plannedStart: null,
    estimateMin: null,
    energy: 'moderate',
    activation: 'normal',
    priority: 'normal',
    definitionOfDone: '',
    firstAction: '',
    minTitle: '',
    minEstimateMin: null,
    subtasks: [],
    dependsOn: [],
    waitingFor: '',
    recurrence: null,
    recurrenceBasis: 'scheduled',
    lastCompletedAt: null,
    completions: [],
    createdAt: timestamp,
    updatedAt: timestamp,
    completedAt: null,
    whatsappNotification: { enabled: false, scheduledFor: null },
    ...patch,
  };
}
