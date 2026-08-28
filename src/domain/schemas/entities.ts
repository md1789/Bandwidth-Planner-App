import { z } from 'zod';

import {
  activationLevels,
  currentEnergyStates,
  energyLevels,
  locationModes,
  projectStatuses,
  taskStatuses,
} from '../entities/models';
import {
  idSchema,
  isoDateSchema,
  isoDateTimeSchema,
  nullableDateSchema,
  nullableDateTimeSchema,
  timeSchema,
  weekdaySchema,
} from './primitives';

export const recommendationWeightsSchema = z.object({
  plannedForToday: z.number(),
  plannedEarlier: z.number(),
  deadlineProximity: z.number(),
  deadlinePassed: z.number(),
  priorityHigh: z.number(),
  priorityLow: z.number(),
  energyFit: z.number(),
  activationFit: z.number(),
  fitsAvailable: z.number(),
  routineDue: z.number(),
  isProjectNext: z.number(),
});

export const settingsSchema = z.object({
  theme: z.enum(['system', 'light', 'dark']),
  energy: z.enum(currentEnergyStates),
  weekStartsOn: weekdaySchema,
  lastView: z.string(),
  recommendationWeights: recommendationWeightsSchema,
});

export const metadataSchema = z.object({
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
  initialized: z.boolean(),
  seededFrom: z.string().nullable(),
});

export const recurrenceRuleSchema = z
  .object({
    freq: z.enum(['daily', 'weekly', 'monthly']),
    interval: z.number().int().min(1),
    weekdays: z.array(weekdaySchema),
    monthMode: z.enum(['day', 'last']),
    monthDay: z.number().int().min(1).max(31),
    start: nullableDateSchema,
    end: nullableDateSchema,
  })
  .superRefine((rule, context) => {
    if (rule.freq === 'weekly' && rule.weekdays.length === 0) {
      context.addIssue({
        code: 'custom',
        path: ['weekdays'],
        message: 'Weekly recurrence needs at least one selected weekday.',
      });
    }
    if (rule.start && rule.end && rule.end < rule.start) {
      context.addIssue({
        code: 'custom',
        path: ['end'],
        message: 'Recurrence end must not be before its start.',
      });
    }
  });

export const areaSchema = z.object({
  id: idSchema,
  name: z.string().trim().min(1),
  description: z.string(),
  accent: z.string().regex(/^#[0-9a-f]{6}$/i),
  position: z.number().int().min(0),
  archived: z.boolean(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

export const milestoneSchema = z.object({
  id: idSchema,
  title: z.string().trim().min(1),
  done: z.boolean(),
  completedAt: nullableDateTimeSchema,
  position: z.number().int().min(0),
});

export const ideaSchema = z.object({
  id: idSchema,
  text: z.string().trim().min(1),
  createdAt: isoDateTimeSchema,
});

export const projectSchema = z.object({
  id: idSchema,
  areaId: idSchema.nullable(),
  name: z.string().trim().min(1),
  outcome: z.string(),
  targetDate: nullableDateSchema,
  status: z.enum(projectStatuses),
  position: z.number().int().min(0),
  milestones: z.array(milestoneSchema),
  ideas: z.array(ideaSchema),
  nextActionTaskId: idSchema.nullable(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

export const subtaskSchema = z.object({
  id: idSchema,
  title: z.string().trim().min(1),
  done: z.boolean(),
});

export const whatsappNotificationSchema = z
  .object({
    enabled: z.boolean(),
    scheduledFor: nullableDateTimeSchema,
  })
  .default({ enabled: false, scheduledFor: null });

export const workItemSchema = z.object({
  id: idSchema,
  kind: z.enum(['task', 'reminder']),
  unsorted: z.boolean(),
  title: z.string().trim().min(1),
  notes: z.string(),
  areaId: idSchema.nullable(),
  projectId: idSchema.nullable(),
  status: z.enum(taskStatuses),
  deadline: nullableDateSchema,
  plannedDate: nullableDateSchema,
  plannedStart: timeSchema.nullable(),
  estimateMin: z.number().min(0).max(10_000).nullable(),
  energy: z.enum(energyLevels),
  activation: z.enum(activationLevels),
  priority: z.enum(['low', 'normal', 'high']),
  definitionOfDone: z.string(),
  firstAction: z.string(),
  minTitle: z.string(),
  minEstimateMin: z.number().min(0).max(10_000).nullable(),
  subtasks: z.array(subtaskSchema),
  dependsOn: z.array(idSchema),
  waitingFor: z.string(),
  recurrence: recurrenceRuleSchema.nullable(),
  recurrenceBasis: z.enum(['scheduled', 'completion']),
  lastCompletedAt: nullableDateTimeSchema,
  completions: z.array(isoDateTimeSchema),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
  completedAt: nullableDateTimeSchema,
  whatsappNotification: whatsappNotificationSchema,
});

export const scheduleBlockSchema = z
  .object({
    id: idSchema,
    title: z.string().trim().min(1),
    areaId: idSchema.nullable(),
    date: nullableDateSchema,
    recurrence: recurrenceRuleSchema.nullable(),
    start: timeSchema,
    end: timeSchema,
    locationMode: z.enum(locationModes),
    subtractsCapacity: z.boolean(),
    notes: z.string(),
    createdAt: isoDateTimeSchema,
    updatedAt: isoDateTimeSchema,
  })
  .superRefine((block, context) => {
    if (!block.date && !block.recurrence) {
      context.addIssue({
        code: 'custom',
        path: ['date'],
        message: 'A schedule block needs a date or recurrence rule.',
      });
    }
    if (block.date && block.recurrence) {
      context.addIssue({
        code: 'custom',
        path: ['date'],
        message: 'A schedule block cannot be both one-time and recurring.',
      });
    }
    if (block.end <= block.start) {
      context.addIssue({
        code: 'custom',
        path: ['end'],
        message: 'A schedule block must end after it starts.',
      });
    }
  });

export const blockExceptionSchema = z.object({
  id: idSchema,
  blockId: idSchema,
  date: isoDateSchema,
  type: z.enum(['skip', 'override']),
  patch: z
    .object({
      title: z.string().optional(),
      start: timeSchema.optional(),
      end: timeSchema.optional(),
      locationMode: z.enum(locationModes).optional(),
      subtractsCapacity: z.boolean().optional(),
    })
    .partial(),
  createdAt: isoDateTimeSchema,
});

export const capacityProfileSchema = z
  .object({
    id: idSchema,
    name: z.string().trim().min(1),
    days: z.array(weekdaySchema),
    windowStart: timeSchema,
    windowEnd: timeSchema,
    reserveMin: z.number().min(0).max(1440),
    maxPlannedMin: z.number().min(0).max(1440).nullable(),
    note: z.string(),
    position: z.number().int().min(0),
  })
  .refine((profile) => profile.windowEnd > profile.windowStart, {
    path: ['windowEnd'],
    message: 'A capacity window must end after it starts.',
  });

export const capacityOverrideSchema = z.object({
  id: idSchema,
  date: isoDateSchema,
  windowStart: timeSchema.nullable(),
  windowEnd: timeSchema.nullable(),
  reserveMin: z.number().min(0).max(1440).nullable(),
  maxPlannedMin: z.number().min(0).max(1440).nullable(),
  note: z.string(),
});

export const priorityGroupSchema = z.object({
  id: idSchema,
  name: z.string().trim().min(1),
  max: z.number().int().min(1).nullable(),
  position: z.number().int().min(0),
});

export const weeklyPrioritySchema = z
  .object({
    id: idSchema,
    week: z.string().regex(/^\d{4}-W\d{2}$/),
    type: z.enum(['task', 'milestone', 'text']),
    taskId: idSchema.nullable(),
    projectId: idSchema.nullable(),
    milestoneId: idSchema.nullable(),
    text: z.string(),
    groupId: idSchema.nullable(),
    position: z.number().int().min(0),
    done: z.boolean(),
    createdAt: isoDateTimeSchema,
  })
  .superRefine((priority, context) => {
    if (priority.type === 'task' && !priority.taskId) {
      context.addIssue({
        code: 'custom',
        path: ['taskId'],
        message: 'Task priority needs a task.',
      });
    }
    if (priority.type === 'milestone' && (!priority.projectId || !priority.milestoneId)) {
      context.addIssue({
        code: 'custom',
        path: ['milestoneId'],
        message: 'Milestone priority needs a project and milestone.',
      });
    }
    if (priority.type === 'text' && !priority.text.trim()) {
      context.addIssue({
        code: 'custom',
        path: ['text'],
        message: 'Text priority cannot be blank.',
      });
    }
  });
