import demo from './fixtures/demo-v5.json';
import { parseAndMigrateImport } from '../domain/migrations/import';
import { denormalizeData, normalizeExport } from './serialization';

describe('normalized persistence serialization', () => {
  it('round-trips a v5 export without changing relationships', () => {
    const parsed = parseAndMigrateImport(demo);
    if (!parsed.ok) throw new Error('The demonstration fixture must be valid.');

    const normalized = normalizeExport(parsed.data);
    const exported = denormalizeData(normalized);

    expect(exported).toEqual(parsed.data);
    expect(normalized.milestones[0]).toMatchObject({
      id: 'milestone_demo_assignment',
      projectId: 'project_demo_course',
    });
    expect(normalized.subtasks[0]).toMatchObject({
      id: 'subtask_demo_abstract',
      taskId: 'task_demo_read',
      position: 0,
    });
  });
});
