import { act, renderHook } from '@testing-library/react';
import { usePersistentFocusTimer } from './usePersistentFocusTimer';

describe('persistent focus timer', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-27T12:00:00.000Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('restores running elapsed time after a reload and continues ticking', () => {
    localStorage.setItem(
      'bandwidth-focus:task-1',
      JSON.stringify({ seconds: 12, running: true, savedAt: Date.now() - 5000 }),
    );
    const { result } = renderHook(() => usePersistentFocusTimer('task-1'));
    expect(result.current.seconds).toBe(17);
    expect(result.current.running).toBe(true);
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(result.current.seconds).toBe(19);
    act(() => result.current.toggle());
    expect(result.current.running).toBe(false);
    expect(JSON.parse(localStorage.getItem('bandwidth-focus:task-1') ?? '{}')).toMatchObject({
      seconds: 19,
      running: false,
    });
  });
});
