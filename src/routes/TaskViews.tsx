import { useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { TaskList } from '../features/tasks/TaskList';
import { usePlannerStore } from '../store/usePlannerStore';
import styles from '../components/planner.module.css';

export function TasksView() {
  const { data, openNewItem } = usePlannerStore();
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState('active');
  const [sort, setSort] = useState('created');
  const tasks = useMemo(() => {
    if (!data) return [];
    return [...data.tasks]
      .filter((item) => item.kind === 'task')
      .filter((item) =>
        scope === 'all' || scope === 'unsorted'
          ? item.unsorted
          : scope === 'active'
            ? ['actionable', 'waiting'].includes(item.status)
            : item.status === scope,
      )
      .filter((item) => item.title.toLowerCase().includes(query.toLowerCase()))
      .sort((a, b) =>
        sort === 'title'
          ? a.title.localeCompare(b.title)
          : sort === 'deadline'
            ? (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999')
            : b.createdAt.localeCompare(a.createdAt),
      );
  }, [data, query, scope, sort]);
  const unsorted =
    data?.tasks.filter(
      (item) => item.kind === 'task' && item.unsorted && item.status !== 'completed',
    ).length ?? 0;
  return (
    <>
      <PageTitle
        eyebrow="Everything actionable"
        title="Tasks"
        detail={`${unsorted} waiting in Unsorted`}
      >
        <button className={styles.primaryButton} onClick={() => openNewItem('task')}>
          + New task
        </button>
      </PageTitle>
      <div className={styles.filters}>
        <input
          aria-label="Search tasks"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search tasks"
        />
        <select
          aria-label="Task status filter"
          value={scope}
          onChange={(e) => setScope(e.target.value)}
        >
          <option value="active">Active</option>
          <option value="unsorted">Unsorted</option>
          <option value="waiting">Waiting</option>
          <option value="completed">Completed</option>
          <option value="archived">Archived</option>
          <option value="all">All</option>
        </select>
        <select aria-label="Sort tasks" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="created">Recently captured</option>
          <option value="deadline">Deadline</option>
          <option value="title">Title</option>
        </select>
      </div>
      <TaskList
        items={tasks}
        showPlan
        empty={
          scope === 'unsorted'
            ? 'Quick captures will wait here until you give them a home.'
            : 'No tasks match these filters.'
        }
      />
    </>
  );
}

export function UpcomingView() {
  const data = usePlannerStore((state) => state.data);
  const upcoming = (data?.tasks ?? [])
    .filter((item) => item.status === 'actionable' && (item.plannedDate || item.deadline))
    .sort((a, b) =>
      (a.plannedDate ?? a.deadline ?? '').localeCompare(b.plannedDate ?? b.deadline ?? ''),
    );
  const grouped = upcoming.reduce((groups, item) => {
    const key = item.plannedDate ?? item.deadline ?? 'Later';
    const group = groups.get(key) ?? [];
    group.push(item);
    groups.set(key, group);
    return groups;
  }, new Map<string, typeof upcoming>());
  return (
    <>
      <PageTitle
        eyebrow="What is approaching"
        title="Upcoming"
        detail="Planned work and real deadlines stay visibly distinct."
      />
      {[...grouped].map(([date, items]) => (
        <section className={styles.section} key={date}>
          <div className={styles.sectionHeader}>
            <h2>{date === 'Later' ? date : format(parseISO(date), 'EEEE, MMMM d')}</h2>
          </div>
          <TaskList items={items} />
        </section>
      ))}
      {!upcoming.length && (
        <div className={styles.empty}>Nothing is scheduled ahead. That can be a good thing.</div>
      )}
    </>
  );
}

export function PageTitle({
  eyebrow,
  title,
  detail,
  children,
}: {
  eyebrow: string;
  title: string;
  detail?: string | undefined;
  children?: React.ReactNode;
}) {
  return (
    <header className={styles.pageHeader}>
      <div>
        <span className={styles.eyebrow}>{eyebrow}</span>
        <h1>{title}</h1>
        {detail && <p>{detail}</p>}
      </div>
      {children && <div className={styles.buttonRow}>{children}</div>}
    </header>
  );
}
