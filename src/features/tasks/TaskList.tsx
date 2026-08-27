import { Link } from 'react-router-dom';
import type { ExportWorkItem } from '../../domain/entities/models';
import { recurrenceText } from '../../domain/recurrence/recurrence';
import { usePlannerStore } from '../../store/usePlannerStore';
import styles from '../../components/planner.module.css';

export function TaskList({
  items,
  empty = 'Nothing here right now.',
  showPlan = false,
}: {
  items: ExportWorkItem[];
  empty?: string;
  showPlan?: boolean;
}) {
  const { data, openItem, completeTask, planTask } = usePlannerStore();
  if (!items.length) return <div className={styles.empty}>{empty}</div>;
  return (
    <div className={`${styles.card} ${styles.itemList}`}>
      {items.map((item) => {
        const area = data?.areas.find((candidate) => candidate.id === item.areaId);
        const project = data?.projects.find((candidate) => candidate.id === item.projectId);
        return (
          <div
            className={`${styles.taskRow} ${item.status === 'completed' ? styles.completed : ''}`}
            key={item.id}
          >
            <button
              className={styles.check}
              aria-label={
                item.status === 'completed' ? `Reopen ${item.title}` : `Complete ${item.title}`
              }
              onClick={() => void completeTask(item.id)}
            >
              {item.status === 'completed' ? '✓' : ''}
            </button>
            <div
              role="button"
              tabIndex={0}
              className={styles.taskTitle}
              onClick={() => openItem(item.id)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') openItem(item.id);
              }}
            >
              <div>
                {item.kind === 'reminder' ? '○ ' : ''}
                {item.title}
              </div>
              <div className={styles.meta}>
                {item.estimateMin && <span>{item.estimateMin} min</span>}
                {area && <span>{area.name}</span>}
                {project && <span>{project.name}</span>}
                {item.recurrence && <span>{recurrenceText(item.recurrence)}</span>}
                {item.plannedDate && <span>planned {item.plannedDate}</span>}
                {item.deadline && <span>due {item.deadline}</span>}
              </div>
            </div>
            <div className={styles.rowActions}>
              {showPlan && item.status !== 'completed' && (
                <button
                  aria-label={`Plan ${item.title} for today`}
                  onClick={() => void planTask(item.id, isoToday())}
                >
                  Today
                </button>
              )}
              {item.kind === 'task' && item.status !== 'completed' && (
                <Link className={styles.tag} to={`/focus/${item.id}`}>
                  Focus
                </Link>
              )}
              <button aria-label={`Edit ${item.title}`} onClick={() => openItem(item.id)}>
                •••
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function isoToday() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
