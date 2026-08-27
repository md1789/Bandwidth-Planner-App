import {
  addDays,
  addMonths,
  addWeeks,
  differenceInCalendarDays,
  differenceInCalendarMonths,
  differenceInCalendarWeeks,
  endOfMonth,
  getDate,
  getDay,
  getDaysInMonth,
  isAfter,
  isBefore,
  max,
  setDate,
  startOfMonth,
  startOfWeek,
} from 'date-fns';

import type { ExportWorkItem, RecurrenceRule } from '../entities/models';
import { parseLocalDate, toIsoDate } from '../../utils/dates';

export interface RoutineState {
  due: string | null;
  lastDone: string | null;
  available: boolean;
  daysSince: number | null;
  dueInDays: number | null;
}

export function occursOn(rule: RecurrenceRule, dateIso: string, anchorIso: string): boolean {
  const anchor = parseLocalDate(rule.start ?? anchorIso);
  const date = parseLocalDate(dateIso);
  if (isBefore(date, anchor)) return false;
  if (rule.end && isAfter(date, parseLocalDate(rule.end))) return false;

  if (rule.freq === 'daily') {
    return differenceInCalendarDays(date, anchor) % rule.interval === 0;
  }

  if (rule.freq === 'weekly') {
    if (!rule.weekdays.includes(getDay(date))) return false;
    const weeks = differenceInCalendarWeeks(date, anchor, { weekStartsOn: 0 });
    return weeks >= 0 && weeks % rule.interval === 0;
  }

  const months = differenceInCalendarMonths(startOfMonth(date), startOfMonth(anchor));
  if (months < 0 || months % rule.interval !== 0) return false;
  const expectedDay =
    rule.monthMode === 'last'
      ? getDate(endOfMonth(date))
      : Math.min(rule.monthDay, getDaysInMonth(date));
  return getDate(date) === expectedDay;
}

export function nextOccurrence(
  rule: RecurrenceRule,
  fromIso: string,
  anchorIso: string,
): string | null {
  const anchor = parseLocalDate(rule.start ?? anchorIso);
  const from = max([parseLocalDate(fromIso), anchor]);
  let candidate: Date;

  if (rule.freq === 'daily') {
    const days = Math.max(0, differenceInCalendarDays(from, anchor));
    const intervals = Math.ceil(days / rule.interval);
    candidate = addDays(anchor, intervals * rule.interval);
  } else if (rule.freq === 'weekly') {
    candidate = nextWeekly(rule, from, anchor);
  } else {
    candidate = nextMonthly(rule, from, anchor);
  }

  const candidateIso = toIsoDate(candidate);
  return rule.end && candidateIso > rule.end ? null : candidateIso;
}

export function advanceFromCompletion(rule: RecurrenceRule, completedIso: string): string | null {
  const completed = parseLocalDate(completedIso);
  if (rule.freq === 'daily') return withinEnd(rule, toIsoDate(addDays(completed, rule.interval)));
  if (rule.freq === 'weekly') {
    const completionAnchoredRule = { ...rule, start: completedIso };
    return nextOccurrence(completionAnchoredRule, toIsoDate(addDays(completed, 1)), completedIso);
  }
  if (rule.monthMode === 'last') {
    return withinEnd(rule, toIsoDate(endOfMonth(addMonths(completed, rule.interval))));
  }
  const targetMonth = addMonths(startOfMonth(completed), rule.interval);
  const target = setDate(targetMonth, Math.min(getDate(completed), getDaysInMonth(targetMonth)));
  return withinEnd(rule, toIsoDate(target));
}

export function routineState(item: ExportWorkItem, dateIso: string): RoutineState | null {
  if (!item.recurrence) return null;
  const anchor = item.recurrence.start ?? item.createdAt.slice(0, 10);
  const lastDone = item.lastCompletedAt?.slice(0, 10) ?? null;
  const due = lastDone
    ? item.recurrenceBasis === 'completion'
      ? advanceFromCompletion(item.recurrence, lastDone)
      : nextOccurrence(item.recurrence, toIsoDate(addDays(parseLocalDate(lastDone), 1)), anchor)
    : nextOccurrence(item.recurrence, anchor, anchor);
  return {
    due,
    lastDone,
    available: due !== null && due <= dateIso,
    daysSince: lastDone
      ? differenceInCalendarDays(parseLocalDate(dateIso), parseLocalDate(lastDone))
      : null,
    dueInDays: due ? differenceInCalendarDays(parseLocalDate(due), parseLocalDate(dateIso)) : null,
  };
}

export function recurrenceText(rule: RecurrenceRule): string {
  if (rule.freq === 'daily')
    return rule.interval === 1 ? 'Every day' : `Every ${rule.interval} days`;
  if (rule.freq === 'weekly') {
    const base = rule.interval === 1 ? 'Every week' : `Every ${rule.interval} weeks`;
    const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return `${base} on ${rule.weekdays.map((day) => names[day]).join(', ')}`;
  }
  const base = rule.interval === 1 ? 'Every month' : `Every ${rule.interval} months`;
  return rule.monthMode === 'last' ? `${base}, last day` : `${base} on day ${rule.monthDay}`;
}

function nextWeekly(rule: RecurrenceRule, from: Date, anchor: Date): Date {
  if (rule.weekdays.length === 0) {
    throw new Error('Weekly recurrence needs at least one selected weekday.');
  }
  const anchorWeek = startOfWeek(anchor, { weekStartsOn: 0 });
  const fromWeek = startOfWeek(from, { weekStartsOn: 0 });
  const elapsedWeeks = Math.max(
    0,
    differenceInCalendarWeeks(fromWeek, anchorWeek, { weekStartsOn: 0 }),
  );
  let cadenceWeek = Math.ceil(elapsedWeeks / rule.interval) * rule.interval;
  const weekdays = [...rule.weekdays].sort((left, right) => left - right);

  for (let pass = 0; pass < 2; pass += 1) {
    const week = addWeeks(anchorWeek, cadenceWeek);
    for (const weekday of weekdays) {
      const candidate = addDays(week, weekday);
      if (!isBefore(candidate, from) && !isBefore(candidate, anchor)) return candidate;
    }
    cadenceWeek += rule.interval;
  }

  throw new Error('Could not calculate a weekly occurrence.');
}

function nextMonthly(rule: RecurrenceRule, from: Date, anchor: Date): Date {
  const anchorMonth = startOfMonth(anchor);
  const elapsedMonths = Math.max(0, differenceInCalendarMonths(startOfMonth(from), anchorMonth));
  let cadenceMonth = Math.ceil(elapsedMonths / rule.interval) * rule.interval;
  let month = addMonths(anchorMonth, cadenceMonth);
  let candidate = monthlyDate(rule, month);
  if (isBefore(candidate, from) || isBefore(candidate, anchor)) {
    cadenceMonth += rule.interval;
    month = addMonths(anchorMonth, cadenceMonth);
    candidate = monthlyDate(rule, month);
  }
  return candidate;
}

function monthlyDate(rule: RecurrenceRule, month: Date): Date {
  return rule.monthMode === 'last'
    ? endOfMonth(month)
    : setDate(month, Math.min(rule.monthDay, getDaysInMonth(month)));
}

function withinEnd(rule: RecurrenceRule, value: string): string | null {
  return rule.end && value > rule.end ? null : value;
}
