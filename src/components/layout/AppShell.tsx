import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { TaskEditor } from '../../features/tasks/TaskEditor';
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
  const { createCapturedTask, editor, closeEditor, toast, clearToast, openNewItem } =
    usePlannerStore();
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!capture.trim()) return;
    await createCapturedTask(capture);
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
            <input
              id="quick-capture"
              value={capture}
              onChange={(event) => setCapture(event.target.value)}
              placeholder="Capture something…"
            />
            <button type="submit">Add</button>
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
