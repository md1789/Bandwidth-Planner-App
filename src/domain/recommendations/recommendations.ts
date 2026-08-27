import { differenceInCalendarDays } from 'date-fns';

import type {
  BandwidthExportV5,
  CurrentEnergy,
  ExportWorkItem,
  RecommendationWeights,
} from '../entities/models';
import { effectiveEstimate } from '../capacity/capacity';
import { routineState } from '../recurrence/recurrence';
import { parseLocalDate } from '../../utils/dates';

export interface RecommendationFactor {
  key: keyof RecommendationWeights;
  value: number;
  why: string | null;
}

export interface Recommendation {
  task: ExportWorkItem;
  score: number;
  factors: RecommendationFactor[];
  explanation: string;
}

export interface RecommendationInput {
  state: BandwidthExportV5;
  date: string;
  energy: CurrentEnergy;
  remainingMin: number;
  excludeIds?: string[];
  maximum?: number;
}

const deadlineHorizonDays = 21;

const energyFit: Record<CurrentEnergy, Record<ExportWorkItem['energy'], number | null>> = {
  focused: { deep: 1, moderate: 0.85, low: 0.6 },
  functional: { deep: null, moderate: 1, low: 0.9 },
  depleted: { deep: null, moderate: 0.35, low: 1 },
};

const activationFit: Record<CurrentEnergy, Record<ExportWorkItem['activation'], number | null>> = {
  focused: { easy: 0.7, normal: 1, hard: 1 },
  functional: { easy: 0.95, normal: 1, hard: 0.55 },
  depleted: { easy: 1, normal: 0.4, hard: null },
};

const energyLabels = { low: 'Low', moderate: 'Moderate', deep: 'Deep Focus' } as const;
const stateLabels = { depleted: 'Depleted', functional: 'Functional', focused: 'Focused' } as const;

export function recommend(input: RecommendationInput): Recommendation[] {
  const excluded = new Set(input.excludeIds ?? []);
  const weights = input.state.settings.recommendationWeights;
  return input.state.tasks
    .filter((task) => !excluded.has(task.id) && isEligible(task, input.date, input.state.tasks))
    .filter((task) => !(task.unsorted && !task.plannedDate && !task.deadline))
    .flatMap((task): Recommendation[] => {
      const factors = scoreFactors(
        task,
        input.state,
        input.date,
        input.energy,
        input.remainingMin,
        weights,
      );
      if (factors === null) return [];
      const score = factors.reduce((total, factor) => total + factor.value, 0);
      return [{ task, score, factors, explanation: explain(factors) }];
    })
    .sort(
      (left, right) =>
        right.score - left.score ||
        left.task.createdAt.localeCompare(right.task.createdAt) ||
        left.task.title.localeCompare(right.task.title) ||
        left.task.id.localeCompare(right.task.id),
    )
    .slice(0, input.maximum ?? 3);
}

export function isEligible(
  task: ExportWorkItem,
  date: string,
  allTasks: ExportWorkItem[],
): boolean {
  if (task.kind === 'reminder') return false;
  if (['completed', 'archived', 'someday', 'waiting'].includes(task.status)) return false;
  if (
    task.dependsOn.some((dependencyId) => {
      const dependency = allTasks.find((candidate) => candidate.id === dependencyId);
      return dependency !== undefined && dependency.status !== 'completed';
    })
  ) {
    return false;
  }
  if (task.recurrence) return routineState(task, date)?.available === true;
  return true;
}

export function scoreFactors(
  task: ExportWorkItem,
  state: BandwidthExportV5,
  date: string,
  energy: CurrentEnergy,
  remainingMin: number,
  weights: RecommendationWeights,
): RecommendationFactor[] | null {
  const factors: RecommendationFactor[] = [];
  const add = (key: keyof RecommendationWeights, value: number, why: string | null) => {
    if (value !== 0) factors.push({ key, value, why });
  };

  if (task.plannedDate === date) {
    add('plannedForToday', weights.plannedForToday, 'you planned it for this day');
  } else if (task.plannedDate && task.plannedDate < date) {
    add('plannedEarlier', weights.plannedEarlier, `you planned it for ${task.plannedDate}`);
  }

  if (task.deadline) {
    const days = differenceInCalendarDays(parseLocalDate(task.deadline), parseLocalDate(date));
    if (days < 0) {
      add('deadlinePassed', weights.deadlinePassed, `the deadline was ${task.deadline}`);
    }
    const ramp = clamp(1 - days / deadlineHorizonDays, 0, 1);
    add(
      'deadlineProximity',
      weights.deadlineProximity * ramp,
      days < 0
        ? 'the deadline has passed'
        : days === 0
          ? 'it is due today'
          : days === 1
            ? 'it is due tomorrow'
            : `it is due in ${days} days`,
    );
  }

  if (task.priority === 'high')
    add('priorityHigh', weights.priorityHigh, 'you marked it high priority');
  if (task.priority === 'low')
    add('priorityLow', weights.priorityLow, 'you marked it low priority');

  const taskEnergyFit = energyFit[energy][task.energy];
  const taskActivationFit = activationFit[energy][task.activation];
  if (taskEnergyFit === null || taskActivationFit === null) return null;
  add(
    'energyFit',
    weights.energyFit * taskEnergyFit,
    `${energyLabels[task.energy].toLowerCase()} energy suits ${stateLabels[energy]}`,
  );
  add('activationFit', weights.activationFit * taskActivationFit, null);

  const estimate = effectiveEstimate(task, energy);
  if (estimate <= remainingMin) {
    add('fitsAvailable', weights.fitsAvailable, `${estimate} min fits the time you have`);
  }

  if (task.recurrence) {
    const routine = routineState(task, date);
    if (routine?.available) {
      add(
        'routineDue',
        weights.routineDue,
        routine.daysSince === null
          ? 'it is available again'
          : `last done ${routine.daysSince} days ago`,
      );
    }
  }
  if (state.projects.some((project) => project.nextActionTaskId === task.id)) {
    add('isProjectNext', weights.isProjectNext, 'it is the next action for its project');
  }
  return factors;
}

export function explain(factors: RecommendationFactor[]): string {
  const reasons = factors
    .filter((factor): factor is RecommendationFactor & { why: string } => factor.why !== null)
    .sort((left, right) => right.value - left.value)
    .slice(0, 3)
    .map((factor) => factor.why);
  if (reasons.length === 0) return 'Nothing else is competing for this slot.';
  const sentence = reasons.join(', and ');
  return sentence.charAt(0).toUpperCase() + sentence.slice(1) + '.';
}

export function exceedsEnergy(task: ExportWorkItem, energy: CurrentEnergy): boolean {
  return energyFit[energy][task.energy] === null || activationFit[energy][task.activation] === null;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}
