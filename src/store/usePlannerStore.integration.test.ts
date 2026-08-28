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

  afterEach(() => {
    vi.unstubAllGlobals();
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

  it('keeps WhatsApp notifications opt-in and schedules an enabled item after local save', async () => {
    const fetcher = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        new Response(JSON.stringify({ status: 'scheduled' }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );
    vi.stubGlobal('fetch', fetcher);
    usePlannerStore.getState().openNewItem('reminder');
    usePlannerStore.getState().updateDraft({
      title: 'Take medication',
      whatsappNotification: {
        enabled: true,
        scheduledFor: '2026-08-28T13:00:00.000Z',
      },
    });

    expect(await usePlannerStore.getState().saveEditor()).toBe(true);
    expect((await readExport()).tasks[0]?.whatsappNotification).toEqual({
      enabled: true,
      scheduledFor: '2026-08-28T13:00:00.000Z',
    });
    expect(fetcher).toHaveBeenCalledWith(
      '/api/notifications/schedule',
      expect.objectContaining({ method: 'POST' }),
    );
    const body = fetcher.mock.calls[0]?.[1]?.body;
    if (typeof body !== 'string') throw new Error('Expected a JSON request body.');
    const requestBody: unknown = JSON.parse(body);
    expect(requestBody).toMatchObject({
      title: 'Take medication',
      kind: 'reminder',
      scheduledFor: '2026-08-28T13:00:00.000Z',
    });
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

  it('edits schedule series and manages one-occurrence exceptions without duplicates', async () => {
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
        start: '2026-08-27',
        end: null,
      },
      start: '10:00',
      end: '11:00',
      locationMode: 'campus',
      subtractsCapacity: true,
      notes: '',
    });
    const blockId = usePlannerStore.getState().data?.blocks[0]?.id;
    expect(blockId).toBeDefined();
    await usePlannerStore.getState().updateBlock(blockId ?? '', {
      title: 'Advanced class',
      recurrence: {
        freq: 'weekly',
        interval: 2,
        weekdays: [2, 4],
        monthMode: 'day',
        monthDay: 1,
        start: '2026-08-27',
        end: '2027-05-01',
      },
    });
    await usePlannerStore
      .getState()
      .setBlockException({ blockId: blockId ?? '', date: '2026-09-01', type: 'skip', patch: {} });
    await usePlannerStore.getState().setBlockException({
      blockId: blockId ?? '',
      date: '2026-09-01',
      type: 'override',
      patch: { start: '12:00', end: '13:00' },
    });
    let state = await readExport();
    expect(state.blocks[0]).toMatchObject({
      title: 'Advanced class',
      recurrence: { interval: 2, end: '2027-05-01' },
    });
    expect(state.blockExceptions).toHaveLength(1);
    expect(state.blockExceptions[0]).toMatchObject({ type: 'override', patch: { start: '12:00' } });
    await usePlannerStore.getState().removeBlockException(blockId ?? '', '2026-09-01');
    state = await readExport();
    expect(state.blockExceptions).toHaveLength(0);
  });

  it('creates, edits, orders, and deletes capacity profiles', async () => {
    await usePlannerStore.getState().createCapacityProfile({
      name: 'Weekday evenings',
      days: [1, 2, 3, 4, 5],
      windowStart: '18:00',
      windowEnd: '22:00',
      reserveMin: 30,
      maxPlannedMin: 180,
      note: '',
    });
    const profile = usePlannerStore
      .getState()
      .data?.capacityProfiles.find((candidate) => candidate.name === 'Weekday evenings');
    expect(profile).toBeDefined();
    await usePlannerStore.getState().moveCapacityProfile(profile?.id ?? '', -1);
    await usePlannerStore.getState().updateCapacityProfile(profile?.id ?? '', { reserveMin: 60 });
    let state = await readExport();
    expect(state.capacityProfiles[0]).toMatchObject({
      id: profile?.id,
      reserveMin: 60,
      position: 0,
    });
    await usePlannerStore.getState().deleteCapacityProfile(profile?.id ?? '');
    state = await readExport();
    expect(state.capacityProfiles).toHaveLength(1);
  });

  it('manages grouped weekly priorities and copies them to the next week', async () => {
    await usePlannerStore.getState().createPriorityGroup('Must do', 2);
    const group = usePlannerStore.getState().data?.priorityGroups[0];
    await usePlannerStore.getState().addPriority({
      week: '2026-W35',
      type: 'text',
      taskId: null,
      projectId: null,
      milestoneId: null,
      text: 'Book appointment',
      groupId: group?.id ?? null,
      done: false,
    });
    const priority = usePlannerStore.getState().data?.weeklyPriorities[0];
    await usePlannerStore.getState().updatePriority(priority?.id ?? '', { done: true });
    await usePlannerStore.getState().copyPriorityToNextWeek(priority?.id ?? '');
    let state = await readExport();
    expect(state.weeklyPriorities.map((item) => item.week)).toEqual(['2026-W35', '2026-W36']);
    expect(state.weeklyPriorities[0]?.done).toBe(true);
    await usePlannerStore.getState().deletePriorityGroup(group?.id ?? '');
    state = await readExport();
    expect(state.priorityGroups).toHaveLength(0);
    expect(state.weeklyPriorities.every((item) => item.groupId === null)).toBe(true);
  });
});
