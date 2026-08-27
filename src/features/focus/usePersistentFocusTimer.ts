import { useEffect, useState } from 'react';

interface StoredTimer {
  seconds: number;
  running: boolean;
  savedAt: number;
}

export function usePersistentFocusTimer(taskId: string | undefined) {
  const key = taskId ? `bandwidth-focus:${taskId}` : null;
  const [timer, setTimer] = useState(() => readTimer(key));

  useEffect(() => {
    if (!timer.running) return;
    const interval = window.setInterval(
      () => setTimer((current) => ({ ...current, seconds: current.seconds + 1 })),
      1000,
    );
    return () => window.clearInterval(interval);
  }, [timer.running]);

  useEffect(() => {
    if (key)
      localStorage.setItem(
        key,
        JSON.stringify({ ...timer, savedAt: Date.now() } satisfies StoredTimer),
      );
  }, [key, timer]);

  return {
    seconds: timer.seconds,
    running: timer.running,
    toggle: () => setTimer((current) => ({ ...current, running: !current.running })),
    reset: () => setTimer({ seconds: 0, running: false, savedAt: Date.now() }),
    clear: () => {
      if (key) localStorage.removeItem(key);
      setTimer({ seconds: 0, running: false, savedAt: Date.now() });
    },
  };
}

function readTimer(key: string | null): StoredTimer {
  if (!key) return { seconds: 0, running: false, savedAt: Date.now() };
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<StoredTimer> | null;
    if (!parsed || typeof parsed.seconds !== 'number')
      return { seconds: 0, running: false, savedAt: Date.now() };
    const running = parsed.running === true;
    const elapsedAway =
      running && typeof parsed.savedAt === 'number'
        ? Math.max(0, Math.floor((Date.now() - parsed.savedAt) / 1000))
        : 0;
    return {
      seconds: Math.max(0, Math.floor(parsed.seconds)) + elapsedAway,
      running,
      savedAt: Date.now(),
    };
  } catch {
    return { seconds: 0, running: false, savedAt: Date.now() };
  }
}
