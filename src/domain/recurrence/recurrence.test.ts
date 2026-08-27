import type { RecurrenceRule } from '../entities/models';
import { advanceFromCompletion, nextOccurrence, occursOn } from './recurrence';

const weekly = (weekdays: number[], interval = 1): RecurrenceRule => ({
  freq: 'weekly',
  interval,
  weekdays,
  monthMode: 'day',
  monthDay: 1,
  start: '2026-01-05',
  end: null,
});

describe('recurrence calculations', () => {
  it('calculates far-future daily occurrences without a scan limit', () => {
    const rule: RecurrenceRule = {
      ...weekly([]),
      freq: 'daily',
      interval: 17,
      weekdays: [],
    };

    expect(nextOccurrence(rule, '2046-01-01', '2026-01-05')).toBe('2046-01-10');
  });

  it('uses one weekly rule for selected Tuesday and Thursday dates', () => {
    const rule = weekly([2, 4]);

    expect(occursOn(rule, '2026-01-06', '2026-01-05')).toBe(true);
    expect(occursOn(rule, '2026-01-08', '2026-01-05')).toBe(true);
    expect(occursOn(rule, '2026-01-07', '2026-01-05')).toBe(false);
    expect(nextOccurrence(rule, '2026-01-07', '2026-01-05')).toBe('2026-01-08');
  });

  it('respects every-N-week cadence', () => {
    const rule = weekly([2, 4], 2);

    expect(occursOn(rule, '2026-01-13', '2026-01-05')).toBe(false);
    expect(nextOccurrence(rule, '2026-01-09', '2026-01-05')).toBe('2026-01-20');
  });

  it('clamps numbered monthly recurrence to short months', () => {
    const rule: RecurrenceRule = {
      freq: 'monthly',
      interval: 1,
      weekdays: [],
      monthMode: 'day',
      monthDay: 31,
      start: '2024-01-31',
      end: null,
    };

    expect(nextOccurrence(rule, '2024-02-01', '2024-01-31')).toBe('2024-02-29');
    expect(nextOccurrence(rule, '2025-02-01', '2024-01-31')).toBe('2025-02-28');
  });

  it('supports the last day of the month', () => {
    const rule: RecurrenceRule = {
      freq: 'monthly',
      interval: 1,
      weekdays: [],
      monthMode: 'last',
      monthDay: 1,
      start: '2026-01-31',
      end: null,
    };

    expect(nextOccurrence(rule, '2026-04-01', '2026-01-31')).toBe('2026-04-30');
  });

  it('advances completion-based recurrence from the actual completion date', () => {
    const daily: RecurrenceRule = {
      freq: 'daily',
      interval: 3,
      weekdays: [],
      monthMode: 'day',
      monthDay: 1,
      start: '2026-01-01',
      end: null,
    };

    expect(advanceFromCompletion(daily, '2026-03-10')).toBe('2026-03-13');
    expect(advanceFromCompletion(weekly([2, 4]), '2026-01-08')).toBe('2026-01-13');
  });

  it('honors an inclusive series end date', () => {
    const rule = { ...weekly([2]), end: '2026-01-13' };

    expect(nextOccurrence(rule, '2026-01-13', '2026-01-05')).toBe('2026-01-13');
    expect(nextOccurrence(rule, '2026-01-14', '2026-01-05')).toBeNull();
  });
});
