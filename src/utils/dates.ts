import { format, parseISO as parseDateFnsIso } from 'date-fns';

export function parseLocalDate(value: string): Date {
  return parseDateFnsIso(value);
}

export function toIsoDate(value: Date): string {
  return format(value, 'yyyy-MM-dd');
}

export function todayIso(): string {
  return toIsoDate(new Date());
}
