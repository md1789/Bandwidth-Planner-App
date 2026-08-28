import { addDays, addWeeks, format, parseISO } from 'date-fns';
import { create } from 'zustand';

import demoFixture from '../db/fixtures/demo-v5.json';
import { createBackup, readExport, replacePlannerData } from '../db/repository';
import { blankExport, newWorkItem } from '../domain/entities/defaults';
import type {
  Area,
  BandwidthExportV5,
  CapacityOverride,
  CapacityProfile,
  ExportProject,
  ExportWorkItem,
  ItemKind,
  RecurrenceRule,
  ScheduleBlock,
  ScheduleBlockException,
  WeeklyPriority,
  WeeklyPriorityGroup,
} from '../domain/entities/models';
import { createId } from '../domain/entities/ids';
import { parseAndMigrateImport } from '../domain/migrations/import';
import {
  cancelNotification,
  scheduleNotification,
  syncNotifications,
} from '../features/notifications/api';
import {
  deleteArea as deleteAreaFromState,
  deleteProject as deleteProjectFromState,
  deleteScheduleBlock,
  deleteTask as deleteTaskFromState,
} from '../domain/operations/deletion';

export interface WorkItemEditorState {
  mode: 'create' | 'edit';
  draft: ExportWorkItem;
}

interface PlannerStore {
  data: BandwidthExportV5 | null;
  loading: boolean;
  error: string | null;
  editor: WorkItemEditorState | null;
  toast: string | null;
  initialize: () => Promise<void>;
  startBlank: () => Promise<void>;
  loadDemo: () => Promise<void>;
  openNewItem: (kind: ItemKind, patch?: Partial<ExportWorkItem>) => void;
  openItem: (id: string) => void;
  updateDraft: (patch: Partial<ExportWorkItem>) => void;
  closeEditor: () => void;
  saveEditor: () => Promise<boolean>;
  createCapturedTask: (title: string) => Promise<void>;
  createCapturedItem: (item: ExportWorkItem) => Promise<void>;
  completeTask: (id: string) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  planTask: (id: string, date: string | null) => Promise<void>;
  setEnergy: (energy: BandwidthExportV5['settings']['energy']) => Promise<void>;
  setTheme: (theme: BandwidthExportV5['settings']['theme']) => Promise<void>;
  createArea: (name: string, description?: string) => Promise<Area>;
  deleteArea: (
    id: string,
    strategy: { type: 'detach' } | { type: 'move'; targetAreaId: string } | { type: 'delete' },
  ) => Promise<void>;
  createProject: (
    patch: Pick<ExportProject, 'name' | 'areaId' | 'outcome' | 'targetDate'>,
  ) => Promise<ExportProject>;
  deleteProject: (id: string, strategy: 'detach' | 'delete') => Promise<void>;
  addMilestone: (projectId: string, title: string) => Promise<void>;
  addIdea: (projectId: string, text: string) => Promise<void>;
  promoteIdea: (projectId: string, ideaId: string) => Promise<void>;
  setNextAction: (projectId: string, taskId: string | null) => Promise<void>;
  createBlock: (patch: Omit<ScheduleBlock, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateBlock: (
    id: string,
    patch: Partial<Omit<ScheduleBlock, 'id' | 'createdAt'>>,
  ) => Promise<void>;
  removeBlock: (id: string) => Promise<void>;
  setBlockException: (exception: Omit<ScheduleBlockException, 'id' | 'createdAt'>) => Promise<void>;
  removeBlockException: (blockId: string, date: string) => Promise<void>;
  createCapacityProfile: (profile: Omit<CapacityProfile, 'id' | 'position'>) => Promise<void>;
  updateCapacityProfile: (id: string, patch: Partial<Omit<CapacityProfile, 'id'>>) => Promise<void>;
  deleteCapacityProfile: (id: string) => Promise<void>;
  moveCapacityProfile: (id: string, direction: -1 | 1) => Promise<void>;
  setCapacityOverride: (override: Omit<CapacityOverride, 'id'>) => Promise<void>;
  addPriority: (priority: Omit<WeeklyPriority, 'id' | 'createdAt' | 'position'>) => Promise<void>;
  updatePriority: (id: string, patch: Partial<WeeklyPriority>) => Promise<void>;
  removePriority: (id: string) => Promise<void>;
  movePriority: (id: string, direction: -1 | 1) => Promise<void>;
  copyPriorityToNextWeek: (id: string) => Promise<void>;
  createPriorityGroup: (name: string, max: number | null) => Promise<void>;
  updatePriorityGroup: (
    id: string,
    patch: Partial<Omit<WeeklyPriorityGroup, 'id'>>,
  ) => Promise<void>;
  deletePriorityGroup: (id: string) => Promise<void>;
  replaceData: (data: BandwidthExportV5, message?: string) => Promise<void>;
  clearToast: () => void;
}

let initializePromise: Promise<void> | null = null;

export const usePlannerStore = create<PlannerStore>((set, get) => {
  const persist = async (
    recipe: (draft: BandwidthExportV5) => void,
    message?: string,
  ): Promise<BandwidthExportV5> => {
    const current = get().data;
    if (!current) throw new Error('Bandwidth is still loading.');
    const draft = structuredClone(current);
    recipe(draft);
    draft.meta.updatedAt = new Date().toISOString();
    const validation = parseAndMigrateImport(draft);
    if (!validation.ok)
      throw new Error(validation.problems[0]?.message ?? 'The change was not valid.');
    await replacePlannerData(validation.data);
    set({ data: validation.data, toast: message ?? null, error: null });
    return validation.data;
  };

  return {
    data: null,
    loading: true,
    error: null,
    editor: null,
    toast: null,
    initialize: async () => {
      if (get().data) return;
      initializePromise ??= readExport()
        .then((data) => {
          set({ data, loading: false });
          void syncNotifications(data.tasks).catch(() => undefined);
        })
        .catch((error: unknown) =>
          set({
            loading: false,
            error: error instanceof Error ? error.message : 'Local storage could not be opened.',
          }),
        );
      await initializePromise;
    },
    startBlank: async () => {
      const current = get().data;
      if (current?.meta.initialized && hasUserData(current)) {
        await createBackup('Before reset to blank');
      }
      const data = blankExport();
      data.meta.initialized = true;
      await replacePlannerData(data);
      set({ data, editor: null, toast: 'Your blank planner is ready.' });
      void syncNotifications([]).catch(() => undefined);
    },
    loadDemo: async () => {
      const current = get().data;
      if (current?.meta.initialized && hasUserData(current)) {
        await createBackup('Before demonstration data replacement');
      }
      const parsed = parseAndMigrateImport(demoFixture);
      if (!parsed.ok) throw new Error('The demonstration fixture is invalid.');
      const data = shiftDemoToToday(parsed.data);
      await replacePlannerData(data);
      set({ data, editor: null, toast: 'Demonstration data loaded.' });
      void syncNotifications(data.tasks).catch(() => undefined);
    },
    openNewItem: (kind, patch = {}) =>
      set({
        editor: {
          mode: 'create',
          draft: newWorkItem(kind, {
            plannedDate: kind === 'reminder' ? today() : null,
            ...patch,
          }),
        },
      }),
    openItem: (id) => {
      const item = get().data?.tasks.find((task) => task.id === id);
      if (item) set({ editor: { mode: 'edit', draft: structuredClone(item) } });
    },
    updateDraft: (patch) => {
      const editor = get().editor;
      if (!editor) return;
      const draft = { ...editor.draft, ...patch };
      if (patch.projectId) {
        const project = get().data?.projects.find((candidate) => candidate.id === patch.projectId);
        if (project) draft.areaId = project.areaId;
      }
      set({ editor: { ...editor, draft } });
    },
    closeEditor: () => set({ editor: null }),
    saveEditor: async () => {
      const editor = get().editor;
      if (!editor || !editor.draft.title.trim()) return false;
      const item = structuredClone(editor.draft);
      const previous = get().data?.tasks.find((candidate) => candidate.id === item.id);
      item.title = item.title.trim();
      item.subtasks = item.subtasks
        .filter((subtask) => subtask.title.trim())
        .map((subtask) => ({ ...subtask, title: subtask.title.trim() }));
      item.updatedAt = new Date().toISOString();
      if (item.projectId) {
        const project = get().data?.projects.find((candidate) => candidate.id === item.projectId);
        item.areaId = project?.areaId ?? null;
      }
      item.unsorted = item.kind === 'task' && !item.areaId && !item.projectId;
      if (item.kind === 'reminder') {
        item.projectId = null;
        item.estimateMin = null;
        item.definitionOfDone = '';
        item.firstAction = '';
        item.minTitle = '';
        item.minEstimateMin = null;
        item.dependsOn = [];
        item.waitingFor = '';
      }
      await persist(
        (data) => {
          const index = data.tasks.findIndex((candidate) => candidate.id === item.id);
          if (index >= 0) data.tasks[index] = item;
          else data.tasks.unshift(item);
        },
        editor.mode === 'create'
          ? `${item.kind === 'reminder' ? 'Reminder' : 'Task'} created.`
          : 'Saved.',
      );
      set({ editor: null });
      if (item.whatsappNotification.enabled) {
        try {
          await scheduleNotification(item);
        } catch (error) {
          set({ toast: notificationWarning(error) });
        }
      } else if (previous?.whatsappNotification.enabled) {
        try {
          await cancelNotification(item.id);
        } catch (error) {
          set({ toast: notificationWarning(error) });
        }
      }
      return true;
    },
    createCapturedTask: async (title) => {
      const value = title.trim();
      if (!value) return;
      const item = newWorkItem('task', { title: value, unsorted: true });
      await persist((data) => data.tasks.unshift(item), 'Captured — it is waiting under Unsorted.');
    },
    createCapturedItem: async (item) => {
      await persist(
        (data) => data.tasks.unshift(item),
        `${item.kind === 'reminder' ? 'Reminder' : 'Task'} captured.`,
      );
    },
    completeTask: async (id) => {
      const hadNotification = Boolean(
        get().data?.tasks.find((task) => task.id === id)?.whatsappNotification.enabled,
      );
      await persist((data) => {
        const item = data.tasks.find((task) => task.id === id);
        if (!item) return;
        const timestamp = new Date().toISOString();
        if (item.recurrence) {
          item.completions.push(timestamp);
          item.lastCompletedAt = timestamp;
          item.status = 'actionable';
        } else if (item.status === 'completed') {
          item.status = 'actionable';
          item.completedAt = null;
        } else {
          item.status = 'completed';
          item.completedAt = timestamp;
        }
        item.whatsappNotification = { enabled: false, scheduledFor: null };
        item.updatedAt = timestamp;
      }, 'Done.');
      if (hadNotification) void cancelNotification(id).catch(() => undefined);
    },
    deleteTask: async (id) => {
      const current = get().data;
      if (!current) return;
      const hadNotification = Boolean(
        current.tasks.find((task) => task.id === id)?.whatsappNotification.enabled,
      );
      await get().replaceData(deleteTaskFromState(current, id), 'Deleted.');
      set({ editor: null });
      if (hadNotification) void cancelNotification(id).catch(() => undefined);
    },
    planTask: async (id, date) => {
      await persist(
        (data) => {
          const item = data.tasks.find((task) => task.id === id);
          if (item) item.plannedDate = date;
        },
        date ? 'Planned date updated. The deadline did not change.' : 'Planned date removed.',
      );
    },
    setEnergy: async (energy) => {
      await persist((data) => {
        data.settings.energy = energy;
      });
    },
    setTheme: async (theme) => {
      await persist((data) => {
        data.settings.theme = theme;
      });
    },
    createArea: async (name, description = '') => {
      const timestamp = new Date().toISOString();
      const area: Area = {
        id: createId('area'),
        name: name.trim(),
        description: description.trim(),
        accent: accentAt(get().data?.areas.length ?? 0),
        position: get().data?.areas.length ?? 0,
        archived: false,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      await persist((data) => data.areas.push(area), 'Area created.');
      return area;
    },
    deleteArea: async (id, strategy) => {
      const current = get().data;
      if (current)
        await get().replaceData(deleteAreaFromState(current, id, strategy), 'Area deleted.');
    },
    createProject: async (patch) => {
      const timestamp = new Date().toISOString();
      const project: ExportProject = {
        id: createId('project'),
        name: patch.name.trim(),
        areaId: patch.areaId,
        outcome: patch.outcome.trim(),
        targetDate: patch.targetDate,
        status: 'active',
        position: get().data?.projects.length ?? 0,
        milestones: [],
        ideas: [],
        nextActionTaskId: null,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      await persist((data) => data.projects.push(project), 'Project created.');
      return project;
    },
    deleteProject: async (id, strategy) => {
      const current = get().data;
      if (current)
        await get().replaceData(deleteProjectFromState(current, id, strategy), 'Project deleted.');
    },
    addMilestone: async (projectId, title) => {
      await persist((data) => {
        const project = data.projects.find((candidate) => candidate.id === projectId);
        if (!project) return;
        project.milestones.push({
          id: createId('milestone'),
          title: title.trim(),
          done: false,
          completedAt: null,
          position: project.milestones.length,
        });
      }, 'Milestone added.');
    },
    addIdea: async (projectId, text) => {
      await persist((data) => {
        data.projects
          .find((project) => project.id === projectId)
          ?.ideas.unshift({
            id: createId('idea'),
            text: text.trim(),
            createdAt: new Date().toISOString(),
          });
      });
    },
    promoteIdea: async (projectId, ideaId) => {
      await persist((data) => {
        const project = data.projects.find((candidate) => candidate.id === projectId);
        const idea = project?.ideas.find((candidate) => candidate.id === ideaId);
        if (!project || !idea) return;
        data.tasks.unshift(
          newWorkItem('task', { title: idea.text, projectId, areaId: project.areaId }),
        );
        project.ideas = project.ideas.filter((candidate) => candidate.id !== ideaId);
      }, 'Promoted to a task.');
    },
    setNextAction: async (projectId, taskId) => {
      await persist((data) => {
        const project = data.projects.find((candidate) => candidate.id === projectId);
        if (project) project.nextActionTaskId = taskId;
      });
    },
    createBlock: async (patch) => {
      const timestamp = new Date().toISOString();
      await persist(
        (data) =>
          data.blocks.push({
            id: createId('block'),
            createdAt: timestamp,
            updatedAt: timestamp,
            ...patch,
          }),
        'Schedule block created.',
      );
    },
    updateBlock: async (id, patch) => {
      await persist((data) => {
        const block = data.blocks.find((candidate) => candidate.id === id);
        if (block) Object.assign(block, patch, { updatedAt: new Date().toISOString() });
      }, 'Schedule series updated.');
    },
    removeBlock: async (id) => {
      const current = get().data;
      if (current)
        await get().replaceData(deleteScheduleBlock(current, id), 'Schedule block deleted.');
    },
    setBlockException: async (exception) => {
      await persist(
        (data) => {
          data.blockExceptions = data.blockExceptions.filter(
            (candidate) =>
              !(candidate.blockId === exception.blockId && candidate.date === exception.date),
          );
          data.blockExceptions.push({
            id: createId('exception'),
            createdAt: new Date().toISOString(),
            ...exception,
          });
        },
        exception.type === 'skip'
          ? 'That occurrence will be skipped.'
          : 'That occurrence was changed.',
      );
    },
    removeBlockException: async (blockId, date) => {
      await persist((data) => {
        data.blockExceptions = data.blockExceptions.filter(
          (candidate) => !(candidate.blockId === blockId && candidate.date === date),
        );
      }, 'Occurrence restored to the series.');
    },
    createCapacityProfile: async (profile) => {
      await persist((data) => {
        data.capacityProfiles.push({
          id: createId('profile'),
          position: data.capacityProfiles.length,
          ...profile,
        });
        data.capacityProfiles
          .sort((left, right) => left.position - right.position)
          .forEach((candidate, position) => {
            candidate.position = position;
          });
      }, 'Capacity profile created.');
    },
    updateCapacityProfile: async (id, patch) => {
      await persist((data) => {
        const profile = data.capacityProfiles.find((candidate) => candidate.id === id);
        if (profile) Object.assign(profile, patch);
      }, 'Capacity profile saved.');
    },
    deleteCapacityProfile: async (id) => {
      await persist((data) => {
        if (data.capacityProfiles.length <= 1)
          throw new Error('Keep at least one capacity profile.');
        data.capacityProfiles = data.capacityProfiles.filter((profile) => profile.id !== id);
        data.capacityProfiles
          .sort((left, right) => left.position - right.position)
          .forEach((profile, position) => {
            profile.position = position;
          });
      }, 'Capacity profile deleted.');
    },
    moveCapacityProfile: async (id, direction) => {
      await persist((data) => {
        const profiles = [...data.capacityProfiles].sort(
          (left, right) => left.position - right.position,
        );
        const index = profiles.findIndex((profile) => profile.id === id);
        const target = index + direction;
        if (index < 0 || target < 0 || target >= profiles.length) return;
        [profiles[index], profiles[target]] = [profiles[target]!, profiles[index]!];
        profiles.forEach((profile, position) => {
          profile.position = position;
        });
        data.capacityProfiles = profiles;
      });
    },
    setCapacityOverride: async (override) => {
      await persist((data) => {
        const index = data.capacityOverrides.findIndex((item) => item.date === override.date);
        const value: CapacityOverride = {
          id:
            index >= 0
              ? (data.capacityOverrides[index]?.id ?? createId('override'))
              : createId('override'),
          ...override,
        };
        if (index >= 0) data.capacityOverrides[index] = value;
        else data.capacityOverrides.push(value);
      }, 'Capacity adjustment saved.');
    },
    addPriority: async (priority) => {
      await persist((data) => {
        if (
          priority.type === 'task' &&
          data.weeklyPriorities.some(
            (item) => item.week === priority.week && item.taskId === priority.taskId,
          )
        )
          return;
        if (
          priority.type === 'milestone' &&
          data.weeklyPriorities.some(
            (item) => item.week === priority.week && item.milestoneId === priority.milestoneId,
          )
        )
          return;
        data.weeklyPriorities.push({
          id: createId('priority'),
          createdAt: new Date().toISOString(),
          position: data.weeklyPriorities.filter((item) => item.week === priority.week).length,
          ...priority,
        });
      }, 'Priority added.');
    },
    updatePriority: async (id, patch) => {
      await persist((data) => {
        const priority = data.weeklyPriorities.find((candidate) => candidate.id === id);
        if (priority) Object.assign(priority, patch);
      });
    },
    removePriority: async (id) => {
      await persist((data) => {
        const removed = data.weeklyPriorities.find((candidate) => candidate.id === id);
        data.weeklyPriorities = data.weeklyPriorities.filter((candidate) => candidate.id !== id);
        if (removed) normalizePriorities(data.weeklyPriorities, removed.week);
      }, 'Priority removed.');
    },
    movePriority: async (id, direction) => {
      await persist((data) => {
        const item = data.weeklyPriorities.find((candidate) => candidate.id === id);
        if (!item) return;
        const list = data.weeklyPriorities
          .filter((candidate) => candidate.week === item.week)
          .sort((left, right) => left.position - right.position);
        const index = list.findIndex((candidate) => candidate.id === id);
        const target = index + direction;
        if (target < 0 || target >= list.length) return;
        [list[index], list[target]] = [list[target]!, list[index]!];
        list.forEach((priority, position) => {
          priority.position = position;
        });
      });
    },
    copyPriorityToNextWeek: async (id) => {
      await persist((data) => {
        const priority = data.weeklyPriorities.find((candidate) => candidate.id === id);
        if (!priority) return;
        const nextWeek = format(addWeeks(parseISO(`${priority.week}-1`), 1), "RRRR-'W'II");
        data.weeklyPriorities.push({
          ...priority,
          id: createId('priority'),
          week: nextWeek,
          position: data.weeklyPriorities.filter((candidate) => candidate.week === nextWeek).length,
          createdAt: new Date().toISOString(),
        });
      }, 'Copied to next week.');
    },
    createPriorityGroup: async (name, max) => {
      await persist((data) => {
        data.priorityGroups.push({
          id: createId('priority-group'),
          name: name.trim(),
          max,
          position: data.priorityGroups.length,
        });
      }, 'Priority group created.');
    },
    updatePriorityGroup: async (id, patch) => {
      await persist((data) => {
        const group = data.priorityGroups.find((candidate) => candidate.id === id);
        if (group) Object.assign(group, patch);
      });
    },
    deletePriorityGroup: async (id) => {
      await persist((data) => {
        data.priorityGroups = data.priorityGroups.filter((candidate) => candidate.id !== id);
        data.weeklyPriorities.forEach((priority) => {
          if (priority.groupId === id) priority.groupId = null;
        });
      }, 'Priority group deleted.');
    },
    replaceData: async (data, message) => {
      const validation = parseAndMigrateImport(data);
      if (!validation.ok)
        throw new Error(validation.problems[0]?.message ?? 'The data is invalid.');
      await replacePlannerData(validation.data);
      set({ data: validation.data, toast: message ?? null, error: null });
      void syncNotifications(validation.data.tasks).catch(() => undefined);
    },
    clearToast: () => set({ toast: null }),
  };
});

export const everydayRule = (weekdays: number[]): RecurrenceRule => ({
  freq: 'weekly',
  interval: 1,
  weekdays,
  monthMode: 'day',
  monthDay: 1,
  start: today(),
  end: null,
});

function today(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

function shiftDemoToToday(source: BandwidthExportV5): BandwidthExportV5 {
  const data = structuredClone(source);
  const current = today();
  data.meta.createdAt = new Date().toISOString();
  data.meta.updatedAt = data.meta.createdAt;
  data.tasks.forEach((item, index) => {
    if (item.plannedDate) item.plannedDate = format(addDays(new Date(), index), 'yyyy-MM-dd');
    if (item.deadline) item.deadline = format(addDays(new Date(), index + 2), 'yyyy-MM-dd');
  });
  data.blocks.forEach((block) => {
    if (block.recurrence) block.recurrence.start = current;
  });
  data.projects.forEach((project) => {
    if (project.targetDate) project.targetDate = format(addDays(new Date(), 90), 'yyyy-MM-dd');
  });
  data.weeklyPriorities.forEach((priority) => {
    priority.week = format(new Date(), "RRRR-'W'II");
  });
  return data;
}

function accentAt(index: number): string {
  const accents = ['#5a76a8', '#8a6592', '#94793c', '#a4664f', '#5f8562', '#9c6478'];
  return accents[index % accents.length] ?? '#5a76a8';
}

function hasUserData(data: BandwidthExportV5): boolean {
  return Boolean(
    data.tasks.length || data.areas.length || data.projects.length || data.blocks.length,
  );
}

function notificationWarning(error: unknown): string {
  const reason = error instanceof Error ? error.message : 'The notification could not be queued.';
  return `Saved locally, but the WhatsApp notification was not scheduled. ${reason}`;
}

function normalizePriorities(priorities: WeeklyPriority[], week: string): void {
  priorities
    .filter((priority) => priority.week === week)
    .sort((left, right) => left.position - right.position)
    .forEach((priority, position) => {
      priority.position = position;
    });
}
