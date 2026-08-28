import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { TaskEditor } from '../../features/tasks/TaskEditor';
import { parseBlockCapture, parseQuickCapture } from '../../domain/capture/parseQuickCapture';
import { newWorkItem } from '../../domain/entities/defaults';
import type { ItemKind } from '../../domain/entities/models';
import { usePlannerStore } from '../../store/usePlannerStore';
import styles from '../planner.module.css';

const primary = [
  ['/today', 'Today'],
  ['/week', 'This Week'],
  ['/upcoming', 'Upcoming'],
  ['/tasks', 'Tasks'],
] as const;
const secondary = [
  ['/areas', 'Areas'],
  ['/schedule', 'Schedule'],
  ['/someday', 'Someday'],
  ['/data', 'Data & settings'],
] as const;

export function AppShell() {
  const [capture, setCapture] = useState('');
  const [captureKind, setCaptureKind] = useState<ItemKind | 'block'>('task');
  const captureRef = useRef<HTMLInputElement>(null);
  const {
    data,
    createCapturedItem,
    createBlock,
    editor,
    closeEditor,
    toast,
    clearToast,
    openNewItem,
  } = usePlannerStore();
  const blockPreview = useMemo(() => parseBlockCapture(capture), [capture]);
  const itemPreview = useMemo(
    () =>
      parseQuickCapture(
        capture,
        captureKind === 'block' ? 'task' : captureKind,
        data?.areas ?? [],
        data?.projects ?? [],
      ),
    [capture, captureKind, data?.areas, data?.projects],
  );
  const preview = captureKind === 'block' ? blockPreview : itemPreview;
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        event.key.toLowerCase() === 'n' &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !target?.matches('input, textarea, select, [contenteditable=true]')
      ) {
        event.preventDefault();
        captureRef.current?.focus();
      }
    };
    document.addEventListener('keydown', shortcut);
    return () => document.removeEventListener('keydown', shortcut);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(clearToast, 5000);
    return () => window.clearTimeout(timeout);
  }, [clearToast, toast]);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!preview.title) return;
    if (captureKind === 'block') {
      if (!blockPreview.start || !blockPreview.end) return;
      await createBlock({
        title: blockPreview.title,
        areaId: null,
        date: blockPreview.date,
        recurrence: null,
        start: blockPreview.start,
        end: blockPreview.end,
        locationMode: 'unspecified',
        subtractsCapacity: true,
        notes: '',
      });
    } else {
      const plannedDate =
        captureKind === 'reminder'
          ? (itemPreview.patch.plannedDate ?? localToday())
          : (itemPreview.patch.plannedDate ?? null);
      const item = newWorkItem(captureKind, {
        ...itemPreview.patch,
        plannedDate,
        title: itemPreview.title,
        unsorted:
          captureKind === 'task' && !itemPreview.patch.areaId && !itemPreview.patch.projectId,
      });
      await createCapturedItem(item);
    }
    setCapture('');
  };
  return (
    <div className={styles.app}>
      <aside className={styles.sidebar}>
        <NavLink className={styles.brand ?? ''} to="/today">
          <img src="/bandwidth-mark.svg" alt="" />
          Bandwidth
        </NavLink>
        <nav aria-label="Primary navigation">
          {primary.map(([to, text]) => (
            <NavLink key={to} to={to}>
              {text}
            </NavLink>
          ))}
          <div className={styles.navLabel}>Organize</div>
          {secondary.map(([to, text]) => (
            <NavLink key={to} to={to}>
              {text}
            </NavLink>
          ))}
        </nav>
        <p className={styles.localNote}>Stored locally · works offline</p>
      </aside>
      <div className={styles.mainColumn}>
        <header className={styles.topbar}>
          <form className={styles.capture} onSubmit={(event) => void submit(event)}>
            <label className="srOnly" htmlFor="quick-capture">
              Quick capture
            </label>
            <select
              aria-label="Quick capture type"
              value={captureKind}
              onChange={(event) => setCaptureKind(event.target.value as ItemKind | 'block')}
            >
              <option value="task">Task</option>
              <option value="reminder">Reminder</option>
              <option value="block">Block</option>
            </select>
            <input
              ref={captureRef}
              id="quick-capture"
              value={capture}
              onChange={(event) => setCapture(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  setCapture('');
                  event.currentTarget.blur();
                }
              }}
              placeholder={
                captureKind === 'block'
                  ? 'Class @tomorrow 09:00-10:30'
                  : 'Capture… @tomorrow ~30m ! #area'
              }
            />
            <button
              type="submit"
              disabled={
                !preview.title ||
                (captureKind === 'block' && (!blockPreview.start || !blockPreview.end))
              }
            >
              Add
            </button>
            {capture && (
              <div className={styles.capturePreview} role="status">
                {preview.chips.map((chip) => (
                  <span className={styles.tag} key={`${chip.label}-${chip.value}`}>
                    {chip.label}: {chip.value}
                  </span>
                ))}
                {preview.warnings.map((warning) => (
                  <span className={styles.captureWarning} key={warning}>
                    {warning}
                  </span>
                ))}
              </div>
            )}
          </form>
          <button className={styles.addButton} onClick={() => openNewItem('task')}>
            + New task
          </button>
        </header>
        <main className={styles.page}>
          <Outlet />
        </main>
        <nav className={styles.mobileNav} aria-label="Mobile navigation">
          {primary.map(([to, text]) => (
            <NavLink key={to} to={to}>
              {text.replace('This ', '')}
            </NavLink>
          ))}
          <NavLink to="/areas">More</NavLink>
        </nav>
      </div>
      {editor && <TaskEditor onClose={closeEditor} />}
      {toast && (
        <div className={styles.toast} role="status">
          {toast}
          <button aria-label="Dismiss message" onClick={clearToast}>
            ×
          </button>
        </div>
      )}
    </div>
  );
}

function localToday(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
