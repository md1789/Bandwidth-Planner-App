import demo from '../../db/fixtures/demo-v5.json';
import { parseAndMigrateImport } from '../migrations/import';
import { validateReferences } from '../integrity/validateReferences';
import {
  deleteArea,
  deleteMilestone,
  deleteProject,
  deleteScheduleBlock,
  deleteTask,
  pruneWeeklyPriorities,
} from './deletion';

function demoState() {
  const parsed = parseAndMigrateImport(demo);
  if (!parsed.ok) throw new Error('The demonstration fixture must be valid.');
  return parsed.data;
}

describe('entity deletion policies', () => {
  it('cleans dependencies, next actions, and priorities when deleting a task', () => {
    const state = demoState();
    const dependent = structuredClone(state.tasks[0]!);
    dependent.id = 'dependent-task';
    dependent.title = 'Dependent task';
    dependent.dependsOn = ['task_demo_read'];
    state.tasks.push(dependent);
    state.weeklyPriorities.push({
      id: 'task-priority',
      week: '2026-W06',
      type: 'task',
      taskId: 'task_demo_read',
      projectId: null,
      milestoneId: null,
      text: '',
      groupId: null,
      position: 1,
      done: false,
      createdAt: '2026-01-01T12:00:00.000Z',
    });

    const next = deleteTask(state, 'task_demo_read');

    expect(next.tasks.some((task) => task.id === 'task_demo_read')).toBe(false);
    expect(next.tasks.find((task) => task.id === 'dependent-task')?.dependsOn).toEqual([]);
    expect(next.projects[0]?.nextActionTaskId).toBeNull();
    expect(next.weeklyPriorities.some((priority) => priority.taskId === 'task_demo_read')).toBe(
      false,
    );
    expect(validateReferences(next)).toEqual([]);
  });

  it('can detach project tasks without deleting them', () => {
    const next = deleteProject(demoState(), 'project_demo_course', 'detach');

    expect(next.projects).toHaveLength(0);
    expect(next.tasks.find((task) => task.id === 'task_demo_read')?.projectId).toBeNull();
    expect(next.weeklyPriorities).toHaveLength(0);
    expect(validateReferences(next)).toEqual([]);
  });

  it('moves all area relationships together', () => {
    const state = demoState();
    state.areas.push({
      ...state.areas[0]!,
      id: 'area_target',
      name: 'Target',
      position: 1,
    });

    const next = deleteArea(state, 'area_demo_coursework', {
      type: 'move',
      targetAreaId: 'area_target',
    });

    expect(next.projects[0]?.areaId).toBe('area_target');
    expect(next.tasks.find((task) => task.kind === 'task')?.areaId).toBe('area_target');
    expect(next.blocks[0]?.areaId).toBeNull();
    expect(validateReferences(next)).toEqual([]);
  });

  it('removes milestone priorities with their milestone', () => {
    const next = deleteMilestone(demoState(), 'project_demo_course', 'milestone_demo_assignment');

    expect(next.projects[0]?.milestones).toHaveLength(0);
    expect(next.weeklyPriorities).toHaveLength(0);
  });

  it('removes schedule exceptions with their block', () => {
    const state = demoState();
    state.blockExceptions.push({
      id: 'exception',
      blockId: 'block_demo_class',
      date: '2026-02-03',
      type: 'skip',
      patch: {},
      createdAt: '2026-01-01T12:00:00.000Z',
    });

    const next = deleteScheduleBlock(state, 'block_demo_class');

    expect(next.blocks).toHaveLength(0);
    expect(next.blockExceptions).toHaveLength(0);
  });

  it('prunes invalid weekly priorities and detaches missing groups', () => {
    const state = demoState();
    state.weeklyPriorities[0]!.groupId = 'missing-group';
    state.weeklyPriorities.push({
      ...state.weeklyPriorities[0]!,
      id: 'invalid-task-priority',
      type: 'task',
      taskId: 'missing-task',
      projectId: null,
      milestoneId: null,
    });

    const next = pruneWeeklyPriorities(state);

    expect(next.weeklyPriorities).toHaveLength(1);
    expect(next.weeklyPriorities[0]?.groupId).toBeNull();
  });
});
