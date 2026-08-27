import { addDays, format } from 'date-fns';
import { create } from 'zustand';

import demoFixture from '../db/fixtures/demo-v5.json';
import { createBackup, readExport, replacePlannerData } from '../db/repository';
import { blankExport, newWorkItem } from '../domain/entities/defaults';
import type {
  Area,
  BandwidthExportV5,
  CapacityOverride,
  ExportProject,
  ExportWorkItem,
  ItemKind,
  RecurrenceRule,
  ScheduleBlock,
  WeeklyPriority,
} from '../domain/entities/models';
import { createId } from '../domain/entities/ids';
import { parseAndMigrateImport } from '../domain/migrations/import';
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
  removeBlock: (id: string) => Promise<void>;
  setCapacityOverride: (override: Omit<CapacityOverride, 'id'>) => Promise<void>;
  addPriority: (priority: Omit<WeeklyPriority, 'id' | 'createdAt' | 'position'>) => Promise<void>;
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
        .then((data) => set({ data, loading: false }))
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
      return true;
    },
    createCapturedTask: async (title) => {
      const value = title.trim();
      if (!value) return;
      const item = newWorkItem('task', { title: value, unsorted: true });
      await persist((data) => data.tasks.unshift(item), 'Captured — it is waiting under Unsorted.');
    },
    completeTask: async (id) => {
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
        item.updatedAt = timestamp;
      }, 'Done.');
    },
    deleteTask: async (id) => {
      const current = get().data;
      if (!current) return;
      await get().replaceData(deleteTaskFromState(current, id), 'Deleted.');
      set({ editor: null });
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
    removeBlock: async (id) => {
      const current = get().data;
      if (current)
        await get().replaceData(deleteScheduleBlock(current, id), 'Schedule block deleted.');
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
        data.weeklyPriorities.push({
          id: createId('priority'),
          createdAt: new Date().toISOString(),
          position: data.weeklyPriorities.filter((item) => item.week === priority.week).length,
          ...priority,
        });
      }, 'Priority added.');
    },
    replaceData: async (data, message) => {
      const validation = parseAndMigrateImport(data);
      if (!validation.ok)
        throw new Error(validation.problems[0]?.message ?? 'The data is invalid.');
      await replacePlannerData(validation.data);
      set({ data: validation.data, toast: message ?? null, error: null });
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
