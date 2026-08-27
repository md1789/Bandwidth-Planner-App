import { z } from 'zod';

import { DEFAULT_RECOMMENDATION_WEIGHTS } from '../entities/defaults';
import { SCHEMA_VERSION } from '../entities/models';
import {
  areaSchema,
  blockExceptionSchema,
  capacityOverrideSchema,
  capacityProfileSchema,
  metadataSchema,
  priorityGroupSchema,
  projectSchema,
  recommendationWeightsSchema,
  scheduleBlockSchema,
  settingsSchema,
  weeklyPrioritySchema,
  workItemSchema,
} from './entities';

export const exportV5Schema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  meta: metadataSchema,
  settings: settingsSchema.extend({
    recommendationWeights: recommendationWeightsSchema.default(DEFAULT_RECOMMENDATION_WEIGHTS),
  }),
  areas: z.array(areaSchema),
  projects: z.array(projectSchema),
  tasks: z.array(workItemSchema),
  blocks: z.array(scheduleBlockSchema),
  blockExceptions: z.array(blockExceptionSchema),
  capacityProfiles: z.array(capacityProfileSchema).min(1),
  capacityOverrides: z.array(capacityOverrideSchema),
  priorityGroups: z.array(priorityGroupSchema),
  weeklyPriorities: z.array(weeklyPrioritySchema),
});

export type ParsedExportV5 = z.infer<typeof exportV5Schema>;
