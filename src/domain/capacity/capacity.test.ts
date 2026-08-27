import demoFixture from '../../db/fixtures/demo-v5.json';
import { parseAndMigrateImport } from '../migrations/import';
import { calculateCapacity, capacitySummary } from './capacity';

function demo() {
  const parsed = parseAndMigrateImport(demoFixture);
  if (!parsed.ok) throw new Error('Demo fixture must be valid.');
  return parsed.data;
}

describe('capacity calculations', () => {
  it('merges overlapping fixed commitments inside the planning window', () => {
    const state = demo();
    const baseBlock = state.blocks[0]!;
    state.blocks = [
      {
        ...baseBlock,
        id: 'one',
        date: '2026-02-03',
        recurrence: null,
        start: '18:00',
        end: '19:30',
      },
      {
        ...baseBlock,
        id: 'two',
        date: '2026-02-03',
        recurrence: null,
        start: '19:00',
        end: '20:00',
      },
    ];

    const result = calculateCapacity({
      date: '2026-02-03',
      profiles: state.capacityProfiles,
      overrides: [],
      blocks: state.blocks,
      blockExceptions: [],
      tasks: [],
      energy: 'functional',
    });

    expect(result.blockedMin).toBe(120);
    expect(result.availableMin).toBe(105);
  });

  it('does not subtract blocks marked as non-capacity', () => {
    const state = demo();
    state.blocks[0]!.subtractsCapacity = false;

    const result = calculateCapacity({
      date: '2026-02-03',
      profiles: state.capacityProfiles,
      overrides: [],
      blocks: state.blocks,
      blockExceptions: [],
      tasks: [],
      energy: 'functional',
    });

    expect(result.blocks).toHaveLength(1);
    expect(result.blockedMin).toBe(0);
    expect(result.availableMin).toBe(225);
  });

  it('applies date overrides and optional maximum planned time', () => {
    const state = demo();
    const result = calculateCapacity({
      date: '2026-02-03',
      profiles: state.capacityProfiles,
      overrides: [
        {
          id: 'override',
          date: '2026-02-03',
          windowStart: '17:00',
          windowEnd: '23:00',
          reserveMin: 30,
          maxPlannedMin: 90,
          note: 'Short day',
        },
      ],
      blocks: [],
      blockExceptions: [],
      tasks: [],
      energy: 'functional',
    });

    expect(result.availableMin).toBe(90);
    expect(result.override?.note).toBe('Short day');
  });

  it('uses a consistent 15-minute fallback for unknown estimates and ignores reminders', () => {
    const state = demo();
    state.tasks[0]!.estimateMin = null;
    state.tasks[0]!.plannedDate = '2026-02-03';
    state.tasks[1]!.plannedDate = '2026-02-03';

    const result = calculateCapacity({
      date: '2026-02-03',
      profiles: state.capacityProfiles,
      overrides: [],
      blocks: [],
      blockExceptions: [],
      tasks: state.tasks,
      energy: 'functional',
    });

    expect(result.plannedMin).toBe(15);
  });

  it('writes calm overload copy without changing the plan', () => {
    const state = demo();
    state.tasks[0]!.estimateMin = 300;
    const result = calculateCapacity({
      date: '2026-02-03',
      profiles: state.capacityProfiles,
      overrides: [],
      blocks: [],
      blockExceptions: [],
      tasks: state.tasks,
      energy: 'functional',
    });

    expect(capacitySummary(result)).toContain('Nothing has been moved or removed');
  });
});
