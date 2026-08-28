import 'fake-indexeddb/auto';
import Dexie from 'dexie';

import demo from './fixtures/demo-v5.json';
import { newWorkItem } from '../domain/entities/defaults';
import { parseAndMigrateImport } from '../domain/migrations/import';
import { BandwidthDatabase } from './database';
import { readExport, readPlannerData, replacePlannerData } from './repository';

describe('Dexie repository', () => {
  let db: BandwidthDatabase;

  beforeEach(() => {
    db = new BandwidthDatabase(`bandwidth-test-${crypto.randomUUID()}`);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  it('initializes a blank normalized database', async () => {
    const data = await readPlannerData(db);

    expect(data.metadata.schemaVersion).toBe(5);
    expect(data.capacityProfiles).toHaveLength(1);
    expect(await db.metadata.count()).toBe(1);
    expect(await db.settings.count()).toBe(1);
  });

  it('atomically replaces and reconstructs an export', async () => {
    const parsed = parseAndMigrateImport(demo);
    if (!parsed.ok) throw new Error('The demonstration fixture must be valid.');

    await replacePlannerData(parsed.data, db);
    const restored = await readExport(db);

    expect(restored).toEqual(parsed.data);
    expect(await db.projects.count()).toBe(1);
    expect(await db.milestones.count()).toBe(1);
    expect(await db.tasks.count()).toBe(2);
    expect(await db.subtasks.count()).toBe(1);
  });

  it('upgrades existing task rows with notifications safely off', async () => {
    const name = db.name;
    db.close();
    const legacy = new Dexie(name);
    legacy.version(1).stores({
      tasks:
        'id, sortOrder, kind, areaId, projectId, status, unsorted, plannedDate, deadline, createdAt',
    });
    const item = newWorkItem('task', { title: 'Existing task' });
    const legacyTask: Record<string, unknown> = {
      ...item,
      sortOrder: 0,
    };
    delete legacyTask.whatsappNotification;
    await legacy.table('tasks').add(legacyTask);
    legacy.close();

    db = new BandwidthDatabase(name);
    await db.open();

    expect((await db.tasks.get(item.id))?.whatsappNotification).toEqual({
      enabled: false,
      scheduledFor: null,
    });
  });
});
