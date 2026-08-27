import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell';
import { AreasView, AreaView, ProjectView } from '../routes/AreaProjectViews';
import { DataView, FocusView, SomedayView } from '../routes/UtilityViews';
import { ScheduleManager } from '../features/schedule/ScheduleManager';
import { TodayView, WeekView } from '../routes/PlanningViews';
import { TasksView, UpcomingView } from '../routes/TaskViews';
import { usePlannerStore } from '../store/usePlannerStore';
import styles from './App.module.css';

export function App() {
  const { data, loading, error, initialize, startBlank, loadDemo } = usePlannerStore();
  useEffect(() => {
    void initialize();
  }, [initialize]);
  useEffect(() => {
    if (data) document.documentElement.dataset.theme = data.settings.theme;
  }, [data]);
  if (loading) return <main className={styles.center}>Opening your local planner…</main>;
  if (error || !data)
    return (
      <main className={styles.center}>
        <div>
          <h1>Bandwidth could not open</h1>
          <p>{error ?? 'Local data was unavailable.'}</p>
        </div>
      </main>
    );
  if (!data.meta.initialized)
    return (
      <main className={styles.launch}>
        <section className={styles.content}>
          <img src="/bandwidth-mark.svg" width="44" height="44" alt="" />
          <p className={styles.eyebrow}>A calm capacity planner</p>
          <h1>Bandwidth</h1>
          <p>Plan around the time and energy you actually have left after everything fixed.</p>
          <div className={styles.actions}>
            <button className={styles.primary} onClick={() => void startBlank()}>
              Start with a blank planner
            </button>
            <button onClick={() => void loadDemo()}>Explore demonstration data</button>
          </div>
          <p className={styles.quiet}>Everything stays in this browser unless you export it.</p>
        </section>
      </main>
    );
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<Navigate to="/today" replace />} />
          <Route path="today" element={<TodayView />} />
          <Route path="week" element={<WeekView />} />
          <Route path="upcoming" element={<UpcomingView />} />
          <Route path="tasks" element={<TasksView />} />
          <Route path="areas" element={<AreasView />} />
          <Route path="areas/:areaId" element={<AreaView />} />
          <Route path="projects/:projectId" element={<ProjectView />} />
          <Route path="schedule" element={<ScheduleManager />} />
          <Route path="someday" element={<SomedayView />} />
          <Route path="focus/:taskId" element={<FocusView />} />
          <Route path="data" element={<DataView />} />
          <Route path="*" element={<Navigate to="/today" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
