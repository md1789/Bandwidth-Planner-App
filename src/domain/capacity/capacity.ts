import type {
  CapacityOverride,
  CapacityProfile,
  CurrentEnergy,
  ExportWorkItem,
  ScheduleBlock,
  ScheduleBlockException,
} from '../entities/models';
import { occursOn } from '../recurrence/recurrence';
import { parseLocalDate } from '../../utils/dates';

export interface EffectiveScheduleBlock extends ScheduleBlock {
  occurrenceDate: string;
  recurring: boolean;
  overridden: boolean;
}

export interface CapacityResult {
  date: string;
  profile: CapacityProfile;
  override: CapacityOverride | null;
  windowStartMin: number;
  windowEndMin: number;
  reserveMin: number;
  maxPlannedMin: number | null;
  blocks: EffectiveScheduleBlock[];
  blockedMin: number;
  availableMin: number;
  plannedMin: number;
  remainingMin: number;
  overMin: number;
}

export interface CapacityInput {
  date: string;
  profiles: CapacityProfile[];
  overrides: CapacityOverride[];
  blocks: ScheduleBlock[];
  blockExceptions: ScheduleBlockException[];
  tasks: ExportWorkItem[];
  energy: CurrentEnergy;
}

export function blocksOnDate(
  date: string,
  blocks: ScheduleBlock[],
  exceptions: ScheduleBlockException[],
): EffectiveScheduleBlock[] {
  return blocks
    .flatMap((block): EffectiveScheduleBlock[] => {
      const occurs = block.recurrence
        ? occursOn(block.recurrence, date, block.recurrence.start ?? block.createdAt.slice(0, 10))
        : block.date === date;
      if (!occurs) return [];
      const exception = exceptions.find(
        (candidate) => candidate.blockId === block.id && candidate.date === date,
      );
      if (exception?.type === 'skip') return [];
      return [
        {
          ...block,
          ...(exception?.type === 'override' ? exception.patch : {}),
          occurrenceDate: date,
          recurring: block.recurrence !== null,
          overridden: exception?.type === 'override',
        },
      ];
    })
    .sort((left, right) => left.start.localeCompare(right.start));
}

export function calculateCapacity(input: CapacityInput): CapacityResult {
  const profile = profileForDate(input.date, input.profiles);
  const override = input.overrides.find((candidate) => candidate.date === input.date) ?? null;
  const windowStartMin = timeToMinutes(override?.windowStart ?? profile.windowStart);
  const windowEndMin = timeToMinutes(override?.windowEnd ?? profile.windowEnd);
  const reserveMin = override?.reserveMin ?? profile.reserveMin;
  const maxPlannedMin = override?.maxPlannedMin ?? profile.maxPlannedMin;
  const blocks = blocksOnDate(input.date, input.blocks, input.blockExceptions);
  const intervals = blocks
    .filter((block) => block.subtractsCapacity)
    .map(
      (block) =>
        [
          Math.max(timeToMinutes(block.start), windowStartMin),
          Math.min(timeToMinutes(block.end), windowEndMin),
        ] as const,
    )
    .filter(([start, end]) => end > start);
  const blockedMin = unionMinutes(intervals);
  const rawAvailable = Math.max(0, windowEndMin - windowStartMin - blockedMin - reserveMin);
  const availableMin =
    maxPlannedMin === null ? rawAvailable : Math.min(rawAvailable, maxPlannedMin);
  const plannedMin = input.tasks
    .filter(
      (task) =>
        task.kind === 'task' && task.status === 'actionable' && task.plannedDate === input.date,
    )
    .reduce((total, task) => total + effectiveEstimate(task, input.energy), 0);
  return {
    date: input.date,
    profile,
    override,
    windowStartMin,
    windowEndMin,
    reserveMin,
    maxPlannedMin,
    blocks,
    blockedMin,
    availableMin,
    plannedMin,
    remainingMin: Math.max(0, availableMin - plannedMin),
    overMin: Math.max(0, plannedMin - availableMin),
  };
}

export function profileForDate(date: string, profiles: CapacityProfile[]): CapacityProfile {
  const weekday = parseLocalDate(date).getDay();
  const sorted = [...profiles].sort((left, right) => left.position - right.position);
  const profile = sorted.find((candidate) => candidate.days.includes(weekday));
  if (!profile) throw new Error('No capacity profile applies to this day.');
  return profile;
}

export function effectiveEstimate(task: ExportWorkItem, energy: CurrentEnergy): number {
  if (energy === 'depleted' && task.minTitle && task.minEstimateMin !== null) {
    return task.minEstimateMin;
  }
  return task.estimateMin ?? 15;
}

export function capacitySummary(capacity: CapacityResult): string {
  if (capacity.overMin > 0) {
    return `Your plan is about ${formatDuration(capacity.overMin)} beyond the ${formatDuration(capacity.availableMin)} available. Nothing has been moved or removed.`;
  }
  if (capacity.remainingMin > 60) {
    return `About ${formatDuration(capacity.remainingMin)} of available time is still unplanned.`;
  }
  return `Your plan and available time are within about ${formatDuration(capacity.remainingMin)} of each other.`;
}

export function formatDuration(minutes: number): string {
  const rounded = Math.round(minutes);
  if (rounded < 60) return `${rounded} min`;
  const hours = Math.floor(rounded / 60);
  const remainder = rounded % 60;
  return remainder === 0 ? `${hours}h` : `${hours}h ${remainder}m`;
}

function timeToMinutes(value: string): number {
  const [hours = 0, minutes = 0] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

function unionMinutes(intervals: ReadonlyArray<readonly [number, number]>): number {
  const sorted = [...intervals].sort((left, right) => left[0] - right[0]);
  let total = 0;
  let current: [number, number] | null = null;
  for (const [start, end] of sorted) {
    if (!current || start > current[1]) {
      if (current) total += current[1] - current[0];
      current = [start, end];
    } else {
      current[1] = Math.max(current[1], end);
    }
  }
  if (current) total += current[1] - current[0];
  return total;
}
