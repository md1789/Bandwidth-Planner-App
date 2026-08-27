import { blankExport } from '../domain/entities/defaults';
import { database } from '../db/database';
import { readExport, replacePlannerData } from '../db/repository';
import { usePlannerStore } from './usePlannerStore';

describe('planner store integration', () => {
  beforeEach(async () => {
    database.close();
    await database.delete();
    await database.open();
    const data = blankExport('2026-08-26T12:00:00.000Z');
    data.meta.initialized = true;
    await replacePlannerData(data);
    usePlannerStore.setState({ data, loading: false, error: null, editor: null, toast: null });
  });

  afterAll(async () => {
    database.close();
    await database.delete();
  });

  it('keeps a new task as a draft until Save and Cancel creates nothing', async () => {
    usePlannerStore.getState().openNewItem('task');
    usePlannerStore.getState().updateDraft({ title: 'Draft only' });
    expect((await readExport()).tasks).toHaveLength(0);
    usePlannerStore.getState().closeEditor();
    expect((await readExport()).tasks).toHaveLength(0);

    usePlannerStore.getState().openNewItem('task');
    usePlannerStore.getState().updateDraft({ title: 'Saved task', estimateMin: 30 });
    expect(await usePlannerStore.getState().saveEditor()).toBe(true);
    expect((await readExport()).tasks[0]?.title).toBe('Saved task');
  });

  it('creates projects and milestones, assigns tasks, and adds a valid weekly priority', async () => {
    const area = await usePlannerStore.getState().createArea('Study');
    const project = await usePlannerStore.getState().createProject({
      name: 'Finish course',
      areaId: area.id,
      outcome: 'Certificate earned',
      targetDate: null,
    });
    await usePlannerStore.getState().addMilestone(project.id, 'Submit capstone');
    const milestone = usePlannerStore.getState().data?.projects[0]?.milestones[0];
    expect(milestone).toBeDefined();
    await usePlannerStore.getState().addPriority({
      week: '2026-W35',
      type: 'milestone',
      taskId: null,
      projectId: project.id,
      milestoneId: milestone?.id ?? null,
      text: 'Submit capstone',
      groupId: null,
      done: false,
    });
    usePlannerStore
      .getState()
      .openNewItem('task', { title: 'Outline capstone', areaId: area.id, projectId: project.id });
    await usePlannerStore.getState().saveEditor();
    const state = await readExport();
    expect(state.tasks[0]).toMatchObject({ areaId: area.id, projectId: project.id });
    expect(state.weeklyPriorities[0]?.milestoneId).toBe(milestone?.id);
  });

  it('detaches references when deleting a project and preserves the task', async () => {
    const project = await usePlannerStore
      .getState()
      .createProject({ name: 'Temporary', areaId: null, outcome: '', targetDate: null });
    usePlannerStore.getState().openNewItem('task', { title: 'Keep me', projectId: project.id });
    await usePlannerStore.getState().saveEditor();
    await usePlannerStore.getState().deleteProject(project.id, 'detach');
    const state = await readExport();
    expect(state.projects).toHaveLength(0);
    expect(state.tasks[0]).toMatchObject({ title: 'Keep me', projectId: null });
  });

  it('captures Unsorted and represents Tuesday/Thursday as one recurring block', async () => {
    await usePlannerStore.getState().createCapturedTask('Call the dentist');
    await usePlannerStore.getState().createBlock({
      title: 'Class',
      areaId: null,
      date: null,
      recurrence: {
        freq: 'weekly',
        interval: 1,
        weekdays: [2, 4],
        monthMode: 'day',
        monthDay: 1,
        start: '2026-08-26',
        end: null,
      },
      start: '10:00',
      end: '11:15',
      locationMode: 'campus',
      subtractsCapacity: true,
      notes: '',
    });
    const state = await readExport();
    expect(state.tasks[0]).toMatchObject({ title: 'Call the dentist', unsorted: true });
    expect(state.blocks).toHaveLength(1);
    expect(state.blocks[0]?.recurrence?.weekdays).toEqual([2, 4]);
  });

  it('restores a previously exported state without changing IDs', async () => {
    await usePlannerStore.getState().createCapturedTask('Preserve my ID');
    const exported = await readExport();
    const id = exported.tasks[0]?.id;
    await usePlannerStore.getState().startBlank();
    await usePlannerStore.getState().replaceData(exported);
    expect((await readExport()).tasks[0]?.id).toBe(id);
  });
});
