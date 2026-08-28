import { z } from 'zod';

import {
  blankExport,
  DEFAULT_RECOMMENDATION_WEIGHTS,
  defaultCapacityProfile,
} from '../entities/defaults';
import type { BandwidthExportV5, ExportWorkItem, RecurrenceRule } from '../entities/models';
import { SCHEMA_VERSION } from '../entities/models';
import { exportV5Schema } from '../schemas/export';
import { validateReferences, type IntegrityProblem } from '../integrity/validateReferences';

export interface ImportProblem {
  code: string;
  path: string;
  message: string;
}

export type ImportResult =
  | { ok: true; data: BandwidthExportV5; problems: []; migratedFrom: 3 | 4 | 5 }
  | { ok: false; problems: ImportProblem[]; migratedFrom: 3 | 4 | 5 | null };

const legacyV3Schema = z
  .object({
    v: z.number().optional(),
    schemaVersion: z.number().optional(),
    projects: z.array(z.record(z.string(), z.unknown())).default([]),
    tasks: z.array(z.record(z.string(), z.unknown())).default([]),
    settings: z.record(z.string(), z.unknown()).default({}),
  })
  .passthrough();

export function parseAndMigrateImport(source: unknown): ImportResult {
  let input: unknown = source;
  if (typeof source === 'string') {
    try {
      input = JSON.parse(source) as unknown;
    } catch (error) {
      return {
        ok: false,
        migratedFrom: null,
        problems: [
          {
            code: 'invalid_json',
            path: '',
            message:
              `That is not valid JSON. ${error instanceof Error ? error.message : ''}`.trim(),
          },
        ],
      };
    }
  }

  if (!isRecord(input)) {
    return failure('invalid_root', '', 'A Bandwidth export must contain a JSON object.');
  }

  const version = readVersion(input);
  if (version !== 3 && version !== 4 && version !== 5) {
    return failure(
      'unsupported_version',
      'schemaVersion',
      version === null
        ? 'This does not identify a supported Bandwidth export version.'
        : `Schema version ${version} is not supported by this build.`,
    );
  }

  const candidate =
    version === 3 ? migrateV3(input) : version === 4 ? migrateV4(input) : normalizeV5(input);
  if (!candidate.ok) return { ...candidate, migratedFrom: version };

  const parsed = exportV5Schema.safeParse(candidate.data);
  if (!parsed.success) {
    return {
      ok: false,
      migratedFrom: version,
      problems: parsed.error.issues.map((issue) => ({
        code: 'invalid_field',
        path: issue.path.join('.'),
        message: issue.message,
      })),
    };
  }

  const referenceProblems = validateReferences(parsed.data as BandwidthExportV5);
  if (referenceProblems.length > 0) {
    return {
      ok: false,
      migratedFrom: version,
      problems: referenceProblems.map(fromIntegrityProblem),
    };
  }

  return {
    ok: true,
    data: parsed.data as BandwidthExportV5,
    problems: [],
    migratedFrom: version,
  };
}

function normalizeV5(input: Record<string, unknown>): CandidateResult {
  const blank = blankExport();
  const meta = isRecord(input.meta) ? input.meta : {};
  const settings = isRecord(input.settings) ? input.settings : {};
  return {
    ok: true,
    data: {
      ...blank,
      ...input,
      schemaVersion: SCHEMA_VERSION,
      meta: { ...blank.meta, ...meta },
      settings: {
        ...blank.settings,
        ...settings,
        recommendationWeights: {
          ...DEFAULT_RECOMMENDATION_WEIGHTS,
          ...(isRecord(settings.recommendationWeights) ? settings.recommendationWeights : {}),
        },
      },
    },
  };
}

function migrateV4(input: Record<string, unknown>): CandidateResult {
  const normalized = normalizeV5({
    ...input,
    schemaVersion: SCHEMA_VERSION,
    weeklyPriorities: input.weeklyPriorities ?? input.weeklyOutcomes ?? [],
    priorityGroups: input.priorityGroups ?? input.outcomeCategories ?? [],
  });
  if (!normalized.ok) return normalized;
  const data = normalized.data as Record<string, unknown>;
  data.tasks = arrayOfRecords(input.tasks).map((task) => ({
    ...taskDefaults(),
    ...task,
    kind: task.kind === 'reminder' ? 'reminder' : 'task',
    status: task.status === 'inbox' ? 'actionable' : task.status,
    unsorted:
      task.status === 'inbox' || (Boolean(task.unsorted) && !task.areaId && !task.projectId),
  }));
  data.weeklyPriorities = arrayOfRecords(data.weeklyPriorities).map((priority) => {
    const next = { ...priority };
    if (next.groupId === undefined && next.categoryId !== undefined) {
      next.groupId = next.categoryId;
      delete next.categoryId;
    }
    return next;
  });
  return { ok: true, data };
}

function migrateV3(input: Record<string, unknown>): CandidateResult {
  const parsed = legacyV3Schema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      problems: parsed.error.issues.map((issue) => ({
        code: 'invalid_v3',
        path: issue.path.join('.'),
        message: issue.message,
      })),
    };
  }

  const timestamp = new Date().toISOString();
  const blank = blankExport(timestamp);
  const areaSlugs = new Set<string>();
  for (const project of parsed.data.projects) {
    if (typeof project.area === 'string' && project.area) areaSlugs.add(project.area);
  }
  for (const task of parsed.data.tasks) {
    if (typeof task.area === 'string' && task.area) areaSlugs.add(task.area);
  }
  const areaMap = new Map<string, string>();
  const areas = [...areaSlugs].map((slug, position) => {
    const id = `area_${safeSlug(slug)}`;
    areaMap.set(slug, id);
    return {
      id,
      name: titleCase(slug),
      description: '',
      accent: accentAt(position),
      position,
      archived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
  });

  const projectMap = new Map<string, string>();
  const projects = parsed.data.projects.map((project, position) => {
    const sourceId = stringValue(project.id) || `project_${position + 1}`;
    projectMap.set(sourceId, sourceId);
    return {
      id: sourceId,
      areaId: areaMap.get(stringValue(project.area)) ?? null,
      name: stringValue(project.name) || 'Untitled project',
      outcome: stringValue(project.outcome),
      targetDate: validDate(project.target) ? project.target : null,
      status: 'active' as const,
      position,
      milestones: arrayOfRecords(project.milestones).map((milestone, milestonePosition) => ({
        id: stringValue(milestone.id) || `${sourceId}_milestone_${milestonePosition + 1}`,
        title: stringValue(milestone.t) || stringValue(milestone.title) || 'Untitled milestone',
        done: Boolean(milestone.done),
        completedAt: null,
        position: milestonePosition,
      })),
      ideas: arrayValue(project.ideas).map((idea, ideaIndex) => ({
        id: `${sourceId}_idea_${ideaIndex + 1}`,
        text: typeof idea === 'string' ? idea : 'Untitled idea',
        createdAt: timestamp,
      })),
      nextActionTaskId: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
  });

  const tasks: ExportWorkItem[] = parsed.data.tasks.map((task, index) => {
    const id = stringValue(task.id) || `task_${index + 1}`;
    const legacyMinimum = isRecord(task.min) ? task.min : {};
    const lastCompleted = validDate(task.lastCompleted)
      ? new Date(`${String(task.lastCompleted)}T00:00:00.000Z`).toISOString()
      : null;
    return {
      ...taskDefaults(timestamp),
      id,
      title: stringValue(task.title) || 'Untitled',
      notes: stringValue(task.notes),
      areaId: areaMap.get(stringValue(task.area)) ?? null,
      projectId: projectMap.get(stringValue(task.project)) ?? null,
      status: legacyStatus(task),
      unsorted: Boolean(task.inbox),
      deadline: validDate(task.deadline) ? task.deadline : null,
      plannedDate: validDate(task.planned) ? task.planned : null,
      estimateMin: numberOrNull(task.est),
      energy: ['low', 'moderate', 'deep'].includes(stringValue(task.energy))
        ? (task.energy as 'low' | 'moderate' | 'deep')
        : 'moderate',
      activation: ['easy', 'normal', 'hard'].includes(stringValue(task.activation))
        ? (task.activation as 'easy' | 'normal' | 'hard')
        : 'normal',
      priority: ['low', 'normal', 'high'].includes(stringValue(task.priority))
        ? (task.priority as 'low' | 'normal' | 'high')
        : 'normal',
      definitionOfDone: stringValue(task.dod),
      firstAction: stringValue(task.first),
      minTitle: stringValue(legacyMinimum.title),
      minEstimateMin: numberOrNull(legacyMinimum.est),
      subtasks: arrayOfRecords(task.subtasks).map((subtask, subtaskIndex) => ({
        id: stringValue(subtask.id) || `${id}_subtask_${subtaskIndex + 1}`,
        title: stringValue(subtask.t) || stringValue(subtask.title) || 'Untitled step',
        done: Boolean(subtask.done),
      })),
      waitingFor: stringValue(task.waitingFor),
      recurrence: legacyRecurrence(task.recurrence, task.lastCompleted),
      lastCompletedAt: lastCompleted,
      completions: lastCompleted ? [lastCompleted] : [],
    };
  });

  const settings = parsed.data.settings;
  const blocks = legacyBlocks(settings, timestamp);
  const exportData: BandwidthExportV5 = {
    ...blank,
    meta: {
      ...blank.meta,
      initialized: true,
      seededFrom: 'migrated from the earlier prototype',
    },
    settings: {
      ...blank.settings,
      theme: ['system', 'light', 'dark'].includes(stringValue(settings.theme))
        ? (settings.theme as 'system' | 'light' | 'dark')
        : 'system',
      energy: ['depleted', 'functional', 'focused'].includes(stringValue(settings.energy))
        ? (settings.energy as 'depleted' | 'functional' | 'focused')
        : 'functional',
    },
    areas,
    projects,
    tasks,
    blocks,
    capacityProfiles: legacyProfiles(settings),
  };
  return { ok: true, data: exportData };
}

function taskDefaults(timestamp = new Date().toISOString()): ExportWorkItem {
  return {
    id: '',
    kind: 'task',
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
  };
}

function legacyStatus(task: Record<string, unknown>): ExportWorkItem['status'] {
  if (task.someday) return 'someday';
  if (task.status === 'done') return 'completed';
  if (task.status === 'waiting') return 'waiting';
  return 'actionable';
}

function legacyRecurrence(value: unknown, lastCompleted: unknown): RecurrenceRule | null {
  if (!isRecord(value)) return null;
  const unit = stringValue(value.unit);
  const freq = unit === 'month' ? 'monthly' : unit === 'week' ? 'weekly' : 'daily';
  return {
    freq,
    interval: Math.max(1, numberValue(value.n, 1)),
    weekdays: freq === 'weekly' ? [1] : [],
    monthMode: 'day',
    monthDay: validDate(lastCompleted) ? Number(String(lastCompleted).slice(8, 10)) : 1,
    start: validDate(lastCompleted) ? lastCompleted : null,
    end: null,
  };
}

function legacyBlocks(settings: Record<string, unknown>, timestamp: string) {
  const blocks: BandwidthExportV5['blocks'] = [];
  for (const [index, course] of arrayOfRecords(settings.courses).entries()) {
    blocks.push({
      id: stringValue(course.id) || `legacy_course_${index + 1}`,
      title: `${stringValue(course.code)} ${stringValue(course.name)}`.trim() || 'Course',
      areaId: null,
      date: null,
      recurrence: {
        freq: 'weekly',
        interval: 1,
        weekdays: arrayValue(course.days).filter(isWeekday),
        monthMode: 'day',
        monthDay: 1,
        start: null,
        end: null,
      },
      start: stringValue(course.start) || '09:00',
      end: stringValue(course.end) || '10:00',
      locationMode:
        course.attend === 'campus' ? 'campus' : course.attend === 'home' ? 'home' : 'work',
      subtractsCapacity: true,
      notes: stringValue(course.source)
        ? `Imported from the earlier prototype. Source: ${stringValue(course.source)}`
        : '',
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  }
  if (typeof settings.workStart === 'string' && typeof settings.workEnd === 'string') {
    blocks.push({
      id: 'legacy_work',
      title: 'Work',
      areaId: null,
      date: null,
      recurrence: {
        freq: 'weekly',
        interval: 1,
        weekdays: arrayValue(settings.workDays).filter(isWeekday),
        monthMode: 'day',
        monthDay: 1,
        start: null,
        end: null,
      },
      start: settings.workStart,
      end: settings.workEnd,
      locationMode: 'work',
      subtractsCapacity: true,
      notes: '',
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  }
  return blocks;
}

function legacyProfiles(settings: Record<string, unknown>): BandwidthExportV5['capacityProfiles'] {
  return [
    {
      id: 'cp_weekday',
      name: 'Weekday evening',
      days: [1, 2, 3, 4, 5],
      windowStart: '17:00',
      windowEnd: stringValue(settings.eveningEnd) || '22:30',
      reserveMin: numberValue(settings.reserveMin, 45),
      maxPlannedMin: null,
      note: '',
      position: 0,
    },
    {
      id: 'cp_weekend',
      name: 'Weekend',
      days: [0, 6],
      windowStart: stringValue(settings.weekendStart) || '10:00',
      windowEnd: stringValue(settings.weekendEnd) || '21:00',
      reserveMin: numberValue(settings.weekendReserveMin, 300),
      maxPlannedMin: null,
      note: '',
      position: 1,
    },
    { ...defaultCapacityProfile(), position: 2 },
  ];
}

type CandidateResult = { ok: true; data: unknown } | { ok: false; problems: ImportProblem[] };

function failure(code: string, path: string, message: string): ImportResult {
  return { ok: false, migratedFrom: null, problems: [{ code, path, message }] };
}

function fromIntegrityProblem(problem: IntegrityProblem): ImportProblem {
  return problem;
}

function readVersion(input: Record<string, unknown>): number | null {
  if (typeof input.schemaVersion === 'number') return input.schemaVersion;
  if (input.v === 3) return 3;
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function arrayValue(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function arrayOfRecords(value: unknown): Array<Record<string, unknown>> {
  return arrayValue(value).filter(isRecord);
}

function stringValue(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function numberValue(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function validDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isWeekday(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 6;
}

function safeSlug(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'unassigned'
  );
}

function titleCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function accentAt(index: number): string {
  const accents = ['#5a76a8', '#8a6592', '#94793c', '#a4664f', '#5f8562', '#9c6478'];
  return accents[index % accents.length] ?? '#5a76a8';
}
