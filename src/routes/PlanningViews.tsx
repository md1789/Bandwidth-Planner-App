import { useState } from 'react';
import { addDays, addWeeks, format, startOfWeek } from 'date-fns';
import { Link } from 'react-router-dom';
import { calculateCapacity, capacitySummary, formatDuration } from '../domain/capacity/capacity';
import { recommend } from '../domain/recommendations/recommendations';
import { blocksOnDate } from '../domain/capacity/capacity';
import { TaskList } from '../features/tasks/TaskList';
import { WeeklyPriorities } from '../features/planning/WeeklyPriorities';
import { usePlannerStore } from '../store/usePlannerStore';
import { toIsoDate } from '../utils/dates';
import { PageTitle } from './TaskViews';
import styles from '../components/planner.module.css';

export function TodayView() {
  const { data, setEnergy, openNewItem, openItem } = usePlannerStore();
  if (!data) return null;
  const date = toIsoDate(new Date());
  const capacity = calculateCapacity({
    date,
    profiles: data.capacityProfiles,
    overrides: data.capacityOverrides,
    blocks: data.blocks,
    blockExceptions: data.blockExceptions,
    tasks: data.tasks,
    energy: data.settings.energy,
  });
  const planned = data.tasks.filter(
    (item) => item.plannedDate === date && item.status !== 'archived',
  );
  const suggestions = recommend({
    state: data,
    date,
    energy: data.settings.energy,
    remainingMin: capacity.remainingMin,
    excludeIds: planned.map((item) => item.id),
  });
  return (
    <>
      <PageTitle
        eyebrow={format(new Date(), 'EEEE, MMMM d')}
        title="Today"
        detail="A plan that respects what is already fixed."
      >
        <button onClick={() => openNewItem('reminder', { plannedDate: date })}>+ Reminder</button>
        <button
          className={styles.primaryButton}
          onClick={() => openNewItem('task', { plannedDate: date })}
        >
          + Task
        </button>
      </PageTitle>
      <div className={`${styles.card} ${styles.capacityCard}`}>
        <div className={styles.capacityNumbers}>
          <div>
            <strong>{formatDuration(capacity.availableMin)}</strong>
            <span>available</span>
          </div>
          <div>
            <strong>{formatDuration(capacity.plannedMin)}</strong>
            <span>planned</span>
          </div>
          <div>
            <strong>{formatDuration(capacity.remainingMin)}</strong>
            <span>still open</span>
          </div>
        </div>
        <div className={styles.meter}>
          <span
            style={{
              width: `${Math.min(100, capacity.availableMin ? (capacity.plannedMin / capacity.availableMin) * 100 : 0)}%`,
            }}
          />
        </div>
        <div className={styles.quiet}>{capacitySummary(capacity)}</div>
      </div>
      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <h2>Your plan</h2>
          <span>{planned.length} items</span>
        </div>
        <TaskList items={planned} empty="Nothing is planned for today yet." />
      </section>
      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <h2>Energy right now</h2>
        </div>
        <div className={styles.energy}>
          {(['depleted', 'functional', 'focused'] as const).map((energy) => (
            <button
              aria-pressed={data.settings.energy === energy}
              key={energy}
              onClick={() => void setEnergy(energy)}
            >
              {energy.charAt(0).toUpperCase() + energy.slice(1)}
            </button>
          ))}
        </div>
      </section>
      {suggestions.length > 0 && (
        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <h2>Could fit next</h2>
            <span>Suggestions only — nothing moves automatically</span>
          </div>
          <div className={`${styles.card} ${styles.itemList}`}>
            {suggestions.map((suggestion) => (
              <div className={styles.recommendation} key={suggestion.task.id}>
                <strong>
                  <button
                    className={styles.disclosure}
                    onClick={() => openItem(suggestion.task.id)}
                  >
                    {suggestion.task.title}
                  </button>
                </strong>
                <p>{suggestion.explanation}</p>
              </div>
            ))}
          </div>
        </section>
      )}
      {capacity.blocks.length > 0 && (
        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <h2>Fixed commitments</h2>
          </div>
          <div className={styles.card}>
            {capacity.blocks.map((block) => (
              <div className={styles.blockRow} key={block.id}>
                <span>
                  {block.start}–{block.end}
                </span>
                <span>{block.title}</span>
                <span className={styles.tag}>
                  {block.subtractsCapacity ? 'subtracts time' : 'context only'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

export function WeekView() {
  const { data, openNewItem, planTask } = usePlannerStore();
  const [weekOffset, setWeekOffset] = useState(0);
  if (!data) return null;
  const start = addWeeks(startOfWeek(new Date(), { weekStartsOn: 1 }), weekOffset);
  const days = Array.from({ length: 7 }, (_, index) => addDays(start, index));
  const weekKey = format(start, "RRRR-'W'II");
  return (
    <>
      <PageTitle
        eyebrow="A gentle overview"
        title="This Week"
        detail={`${format(start, 'MMM d')}–${format(days.at(-1) ?? start, 'MMM d')}`}
      >
        <button aria-label="Previous week" onClick={() => setWeekOffset((value) => value - 1)}>
          ←
        </button>
        <button onClick={() => setWeekOffset(0)}>This week</button>
        <button aria-label="Next week" onClick={() => setWeekOffset((value) => value + 1)}>
          →
        </button>
        <button onClick={() => openNewItem('task')}>+ Add</button>
      </PageTitle>
      <WeeklyPriorities week={weekKey} />
      <div className={styles.weekScroller}>
        <div className={styles.weekGrid}>
          {days.map((day) => {
            const date = toIsoDate(day);
            const items = data.tasks.filter(
              (item) => item.plannedDate === date && item.status !== 'archived',
            );
            const blocks = blocksOnDate(date, data.blocks, data.blockExceptions);
            return (
              <section
                className={styles.dayColumn}
                key={date}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  const id = event.dataTransfer.getData('text/bandwidth-task');
                  if (id) void planTask(id, date);
                }}
              >
                <div className={styles.dayHeader}>
                  <span>{format(day, 'EEE')}</span>
                  <strong>{format(day, 'd')}</strong>
                </div>
                {blocks.map((block) => (
                  <div className={styles.weekItem} key={`block-${block.id}`}>
                    {block.start} {block.title}
                  </div>
                ))}
                {items.map((item) => (
                  <div
                    className={styles.weekItem}
                    key={item.id}
                    draggable
                    onDragStart={(event) =>
                      event.dataTransfer.setData('text/bandwidth-task', item.id)
                    }
                    onClick={() => usePlannerStore.getState().openItem(item.id)}
                  >
                    {item.kind === 'reminder' ? '○ ' : ''}
                    {item.title}
                    {item.estimateMin ? (
                      <div className={styles.quiet}>{item.estimateMin} min</div>
                    ) : null}
                    <label
                      className={styles.moveControl}
                      onClick={(event) => event.stopPropagation()}
                    >
                      <span>Move</span>
                      <select
                        aria-label={`Move ${item.title}`}
                        value={item.plannedDate ?? ''}
                        onChange={(event) => void planTask(item.id, event.target.value || null)}
                      >
                        <option value="">Unplanned</option>
                        {days.map((targetDay) => {
                          const targetDate = toIsoDate(targetDay);
                          return (
                            <option value={targetDate} key={targetDate}>
                              {format(targetDay, 'EEE d')}
                            </option>
                          );
                        })}
                      </select>
                    </label>
                  </div>
                ))}
                <div className={styles.dayAdd}>
                  <button
                    aria-label={`Add task on ${date}`}
                    onClick={() => openNewItem('task', { plannedDate: date })}
                  >
                    Task
                  </button>
                  <button
                    aria-label={`Add reminder on ${date}`}
                    onClick={() => openNewItem('reminder', { plannedDate: date })}
                  >
                    Remind
                  </button>
                  <Link
                    className={styles.tag}
                    aria-label={`Add schedule block on ${date}`}
                    to={`/schedule?date=${date}`}
                  >
                    Block
                  </Link>
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </>
  );
}
