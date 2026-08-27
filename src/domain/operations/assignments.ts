import type { BandwidthExportV5, WorkItem } from '../entities/models';

export function withCompatibleAssignment(
  task: WorkItem,
  patch: Pick<WorkItem, 'areaId' | 'projectId'>,
  state: BandwidthExportV5,
): WorkItem {
  const next = { ...task, ...patch };
  if (next.projectId) {
    const project = state.projects.find((candidate) => candidate.id === next.projectId);
    if (!project) throw new Error('The selected project does not exist.');
    next.areaId = project.areaId;
  }
  if (next.areaId !== task.areaId && next.projectId) {
    const project = state.projects.find((candidate) => candidate.id === next.projectId);
    if (project?.areaId !== next.areaId) next.projectId = null;
  }
  if (next.areaId || next.projectId) next.unsorted = false;
  return next;
}
