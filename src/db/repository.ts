import type { BackupRecord, BandwidthExportV5, PlannerData } from '../domain/entities/models';
import { createId } from '../domain/entities/ids';
import { blankExport } from '../domain/entities/defaults';
import { database } from './database';
import type { BandwidthDatabase } from './database';
import { denormalizeData, normalizeExport } from './serialization';

const dataTableNames = [
  'metadata',
  'settings',
  'areas',
  'projects',
  'milestones',
  'ideas',
  'tasks',
  'subtasks',
  'dependencies',
  'completions',
  'blocks',
  'blockExceptions',
  'capacityProfiles',
  'capacityOverrides',
  'priorityGroups',
  'weeklyPriorities',
] as const;

export async function replacePlannerData(
  state: BandwidthExportV5,
  db: BandwidthDatabase = database,
): Promise<void> {
  const data = normalizeExport(state);
  const tables = dataTableNames.map((name) => db.table(name));

  await db.transaction('rw', tables, async () => {
    await Promise.all(tables.map((table) => table.clear()));
    await db.metadata.add(data.metadata);
    await db.settings.add(data.settings);
    await bulkAddIfAny(db.areas, data.areas);
    await bulkAddIfAny(db.projects, data.projects);
    await bulkAddIfAny(db.milestones, data.milestones);
    await bulkAddIfAny(db.ideas, data.ideas);
    await bulkAddIfAny(db.tasks, data.tasks);
    await bulkAddIfAny(db.subtasks, data.subtasks);
    await bulkAddIfAny(db.dependencies, data.dependencies);
    await bulkAddIfAny(db.completions, data.completions);
    await bulkAddIfAny(db.blocks, data.blocks);
    await bulkAddIfAny(db.blockExceptions, data.blockExceptions);
    await bulkAddIfAny(db.capacityProfiles, data.capacityProfiles);
    await bulkAddIfAny(db.capacityOverrides, data.capacityOverrides);
    await bulkAddIfAny(db.priorityGroups, data.priorityGroups);
    await bulkAddIfAny(db.weeklyPriorities, data.weeklyPriorities);
  });
}

export async function readPlannerData(db: BandwidthDatabase = database): Promise<PlannerData> {
  let metadata = await db.metadata.get('metadata');
  let settings = await db.settings.get('settings');

  if (!metadata || !settings) {
    await replacePlannerData(blankExport(), db);
    metadata = await db.metadata.get('metadata');
    settings = await db.settings.get('settings');
  }

  if (!metadata || !settings) {
    throw new Error('Bandwidth could not initialize local storage.');
  }

  return {
    metadata,
    settings,
    areas: await db.areas.orderBy('position').toArray(),
    projects: await db.projects.orderBy('position').toArray(),
    milestones: await db.milestones.orderBy('[projectId+position]').toArray(),
    ideas: await db.ideas.toArray(),
    tasks: await db.tasks.orderBy('sortOrder').toArray(),
    subtasks: await db.subtasks.orderBy('[taskId+position]').toArray(),
    dependencies: await db.dependencies.toArray(),
    completions: await db.completions.toArray(),
    blocks: await db.blocks.toArray(),
    blockExceptions: await db.blockExceptions.toArray(),
    capacityProfiles: await db.capacityProfiles.orderBy('position').toArray(),
    capacityOverrides: await db.capacityOverrides.toArray(),
    priorityGroups: await db.priorityGroups.orderBy('position').toArray(),
    weeklyPriorities: await db.weeklyPriorities.orderBy('[week+position]').toArray(),
  };
}

export async function readExport(db: BandwidthDatabase = database): Promise<BandwidthExportV5> {
  return denormalizeData(await readPlannerData(db));
}

export async function createBackup(
  reason: string,
  db: BandwidthDatabase = database,
): Promise<BackupRecord> {
  const backup: BackupRecord = {
    id: createId('backup'),
    takenAt: new Date().toISOString(),
    reason,
    state: await readExport(db),
  };
  await db.backups.add(backup);
  return backup;
}

export async function readBackups(db: BandwidthDatabase = database): Promise<BackupRecord[]> {
  return db.backups.orderBy('takenAt').reverse().toArray();
}

export async function mutatePlannerData(
  mutation: (draft: BandwidthExportV5) => BandwidthExportV5,
  db: BandwidthDatabase = database,
): Promise<BandwidthExportV5> {
  const current = await readExport(db);
  const next = mutation(structuredClone(current));
  next.meta.updatedAt = new Date().toISOString();
  await replacePlannerData(next, db);
  return next;
}

async function bulkAddIfAny<T>(table: { bulkAdd(items: T[]): Promise<unknown> }, items: T[]) {
  if (items.length > 0) {
    await table.bulkAdd(items);
  }
}
