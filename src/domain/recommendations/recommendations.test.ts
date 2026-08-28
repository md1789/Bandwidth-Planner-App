import demoFixture from '../../db/fixtures/demo-v5.json';
import type { ExportWorkItem } from '../entities/models';
import { parseAndMigrateImport } from '../migrations/import';
import { explain, recommend } from './recommendations';

function state() {
  const parsed = parseAndMigrateImport(demoFixture);
  if (!parsed.ok) throw new Error('Demo fixture must be valid.');
  parsed.data.tasks = [];
  parsed.data.projects = [];
  return parsed.data;
}

function task(id: string, patch: Partial<ExportWorkItem> = {}): ExportWorkItem {
  return {
    id,
    kind: 'task',
    unsorted: false,
    title: id,
    notes: '',
    areaId: null,
    projectId: null,
    status: 'actionable',
    deadline: null,
    plannedDate: null,
    plannedStart: null,
    estimateMin: 30,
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
    createdAt: '2026-01-01T12:00:00.000Z',
    updatedAt: '2026-01-01T12:00:00.000Z',
    completedAt: null,
    whatsappNotification: { enabled: false, scheduledFor: null },
    ...patch,
  };
}

describe('recommendation ranking', () => {
  it('puts an explicitly planned task ahead of a distant deadline', () => {
    const data = state();
    data.tasks = [
      task('planned', { plannedDate: '2026-02-03' }),
      task('deadline', { deadline: '2026-02-15', priority: 'high' }),
    ];

    const results = recommend({
      state: data,
      date: '2026-02-03',
      energy: 'functional',
      remainingMin: 60,
    });

    expect(results.map((result) => result.task.id)).toEqual(['planned', 'deadline']);
    expect(results[0]?.explanation).toContain('planned it for this day');
  });

  it('uses configured weights and project next-action status', () => {
    const data = state();
    data.settings.recommendationWeights.isProjectNext = 10;
    data.tasks = [task('ordinary'), task('next')];
    data.projects = [
      {
        id: 'project',
        areaId: null,
        name: 'Project',
        outcome: '',
        targetDate: null,
        status: 'active',
        position: 0,
        milestones: [],
        ideas: [],
        nextActionTaskId: 'next',
        createdAt: '2026-01-01T12:00:00.000Z',
        updatedAt: '2026-01-01T12:00:00.000Z',
      },
    ];

    const [first] = recommend({
      state: data,
      date: '2026-02-03',
      energy: 'functional',
      remainingMin: 60,
    });

    expect(first?.task.id).toBe('next');
    expect(first?.explanation).toContain('next action for its project');
  });

  it('excludes reminders and unavailable statuses or dependencies', () => {
    const data = state();
    data.tasks = [
      task('done', { status: 'completed' }),
      task('waiting', { status: 'waiting' }),
      task('someday', { status: 'someday' }),
      task('reminder', { kind: 'reminder' }),
      task('blocker'),
      task('blocked', { dependsOn: ['blocker'] }),
      task('available'),
    ];

    const results = recommend({
      state: data,
      date: '2026-02-03',
      energy: 'functional',
      remainingMin: 60,
    });

    expect(results.map((result) => result.task.id)).toEqual(['available', 'blocker']);
  });

  it('excludes incompatible energy without mutating planned dates', () => {
    const data = state();
    const deep = task('deep', { energy: 'deep', plannedDate: '2026-02-10' });
    data.tasks = [deep, task('low', { energy: 'low' })];
    const before = structuredClone(data.tasks);

    const results = recommend({
      state: data,
      date: '2026-02-03',
      energy: 'depleted',
      remainingMin: 60,
    });

    expect(results.map((result) => result.task.id)).toEqual(['low']);
    expect(data.tasks).toEqual(before);
  });

  it('builds a concise explanation from the strongest named reasons', () => {
    expect(
      explain([
        { key: 'plannedForToday', value: 3, why: 'you planned it for this day' },
        { key: 'energyFit', value: 1, why: 'low energy suits Depleted' },
        { key: 'activationFit', value: 0.7, why: null },
      ]),
    ).toBe('You planned it for this day, and low energy suits Depleted.');
  });
});
