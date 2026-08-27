import brokenReferences from '../../db/fixtures/broken-references.json';
import invalidData from '../../db/fixtures/invalid-data.json';
import representativeV3 from '../../db/fixtures/representative-v3.json';
import representativeV4 from '../../db/fixtures/representative-v4.json';
import { parseAndMigrateImport } from './import';

describe('import migrations', () => {
  it('migrates v3 while preserving source task and project ids', () => {
    const result = parseAndMigrateImport(representativeV3);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.migratedFrom).toBe(3);
    expect(result.data.projects[0]?.id).toBe('legacy-project-1');
    expect(result.data.tasks[0]?.id).toBe('legacy-task-1');
    expect(result.data.tasks[0]?.projectId).toBe('legacy-project-1');
    expect(result.data.tasks[0]?.areaId).toBe('area_school');
    expect(result.data.blocks.some((block) => block.id === 'legacy_work')).toBe(true);
  });

  it('migrates v4 inbox state and priority group names', () => {
    const result = parseAndMigrateImport(representativeV4);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.migratedFrom).toBe(4);
    expect(result.data.tasks[0]).toMatchObject({
      id: 'v4-task',
      kind: 'task',
      status: 'actionable',
      unsorted: true,
    });
    expect(result.data.weeklyPriorities[0]?.groupId).toBe('v4-group');
  });

  it('reports invalid fields instead of discarding them', () => {
    const result = parseAndMigrateImport(invalidData);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.problems.length).toBeGreaterThan(1);
    expect(result.problems.some((problem) => problem.path.includes('theme'))).toBe(true);
  });

  it('reports broken references', () => {
    const result = parseAndMigrateImport(brokenReferences);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.problems.map((problem) => problem.code)).toEqual(
      expect.arrayContaining(['missing_task_area', 'missing_task_project', 'missing_dependency']),
    );
  });

  it('rejects unknown versions without stamping them current', () => {
    const result = parseAndMigrateImport({ schemaVersion: 99, tasks: [] });

    expect(result).toMatchObject({ ok: false, migratedFrom: null });
    if (result.ok) return;
    expect(result.problems[0]?.code).toBe('unsupported_version');
  });
});
