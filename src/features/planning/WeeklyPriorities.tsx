import { useState } from 'react';
import type { WeeklyPriority } from '../../domain/entities/models';
import { usePlannerStore } from '../../store/usePlannerStore';
import styles from '../../components/planner.module.css';

export function WeeklyPriorities({ week }: { week: string }) {
  const {
    data,
    addPriority,
    updatePriority,
    removePriority,
    movePriority,
    copyPriorityToNextWeek,
    createPriorityGroup,
    updatePriorityGroup,
    deletePriorityGroup,
    openItem,
  } = usePlannerStore();
  const [type, setType] = useState<WeeklyPriority['type']>('text');
  const [value, setValue] = useState('');
  const [groupId, setGroupId] = useState('');
  const [groupName, setGroupName] = useState('');
  const [groupMax, setGroupMax] = useState('');
  if (!data) return null;
  const priorities = data.weeklyPriorities
    .filter((priority) => priority.week === week)
    .sort((left, right) => left.position - right.position);
  const tasks = data.tasks.filter((task) => task.kind === 'task' && task.status === 'actionable');
  const milestones = data.projects
    .filter((project) => project.status === 'active')
    .flatMap((project) =>
      project.milestones
        .filter((milestone) => !milestone.done)
        .map((milestone) => ({ project, milestone })),
    );
  const label = (priority: WeeklyPriority) => {
    if (priority.type === 'task')
      return data.tasks.find((task) => task.id === priority.taskId)?.title ?? priority.text;
    if (priority.type === 'milestone')
      return (
        data.projects
          .find((project) => project.id === priority.projectId)
          ?.milestones.find((milestone) => milestone.id === priority.milestoneId)?.title ??
        priority.text
      );
    return priority.text;
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!value) return;
    if (type === 'text')
      await addPriority({
        week,
        type,
        taskId: null,
        projectId: null,
        milestoneId: null,
        text: value.trim(),
        groupId: groupId || null,
        done: false,
      });
    if (type === 'task') {
      const task = tasks.find((candidate) => candidate.id === value);
      if (task)
        await addPriority({
          week,
          type,
          taskId: task.id,
          projectId: null,
          milestoneId: null,
          text: task.title,
          groupId: groupId || null,
          done: false,
        });
    }
    if (type === 'milestone') {
      const selected = milestones.find(({ milestone }) => milestone.id === value);
      if (selected)
        await addPriority({
          week,
          type,
          taskId: null,
          projectId: selected.project.id,
          milestoneId: selected.milestone.id,
          text: selected.milestone.title,
          groupId: groupId || null,
          done: false,
        });
    }
    setValue('');
  };
  const createGroup = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!groupName.trim()) return;
    await createPriorityGroup(groupName, groupMax ? Number(groupMax) : null);
    setGroupName('');
    setGroupMax('');
  };
  return (
    <section className={styles.section}>
      <div className={styles.sectionHeader}>
        <h2>Weekly priorities</h2>
        <span>{priorities.length}</span>
      </div>
      <div className={`${styles.card} ${styles.padded}`}>
        {data.priorityGroups.map((group) => {
          const grouped = priorities.filter((priority) => priority.groupId === group.id);
          const over = group.max !== null && grouped.length > group.max;
          return (
            <section className={styles.priorityGroup} key={group.id}>
              <header>
                <input
                  aria-label={`${group.name} group name`}
                  defaultValue={group.name}
                  onBlur={(event) => {
                    if (event.target.value.trim())
                      void updatePriorityGroup(group.id, { name: event.target.value.trim() });
                  }}
                />
                <label>
                  max{' '}
                  <input
                    aria-label={`${group.name} maximum`}
                    type="number"
                    min="1"
                    defaultValue={group.max ?? ''}
                    onBlur={(event) =>
                      void updatePriorityGroup(group.id, {
                        max: event.target.value ? Number(event.target.value) : null,
                      })
                    }
                  />
                </label>
                <button
                  aria-label={`Delete ${group.name} group`}
                  onClick={() => void deletePriorityGroup(group.id)}
                >
                  ×
                </button>
              </header>
              {over && (
                <p className={styles.gentleWarning}>
                  There are {grouped.length} priorities here; your gentle maximum is {group.max}.
                  Nothing was removed.
                </p>
              )}
              {grouped.map((priority) => (
                <PriorityRow
                  key={priority.id}
                  priority={priority}
                  text={label(priority)}
                  onOpen={() => priority.taskId && openItem(priority.taskId)}
                />
              ))}
            </section>
          );
        })}
        {priorities
          .filter((priority) => !priority.groupId)
          .map((priority) => (
            <PriorityRow
              key={priority.id}
              priority={priority}
              text={label(priority)}
              onOpen={() => priority.taskId && openItem(priority.taskId)}
            />
          ))}
        {!priorities.length && (
          <p className={styles.quiet}>Choose a few outcomes that deserve protection this week.</p>
        )}
        <form className={styles.priorityComposer} onSubmit={(event) => void submit(event)}>
          <select
            aria-label="Priority type"
            value={type}
            onChange={(event) => {
              setType(event.target.value as WeeklyPriority['type']);
              setValue('');
            }}
          >
            <option value="text">Plain text</option>
            <option value="task">Task</option>
            <option value="milestone">Project milestone</option>
          </select>
          {type === 'text' ? (
            <input
              aria-label="Priority text"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              placeholder="What matters most?"
            />
          ) : (
            <select
              aria-label="Priority selection"
              value={value}
              onChange={(event) => setValue(event.target.value)}
            >
              <option value="">Choose…</option>
              {type === 'task'
                ? tasks.map((task) => (
                    <option key={task.id} value={task.id}>
                      {task.title}
                    </option>
                  ))
                : milestones.map(({ project, milestone }) => (
                    <option key={milestone.id} value={milestone.id}>
                      {project.name} — {milestone.title}
                    </option>
                  ))}
            </select>
          )}
          <select
            aria-label="Priority group"
            value={groupId}
            onChange={(event) => setGroupId(event.target.value)}
          >
            <option value="">No group</option>
            {data.priorityGroups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name}
              </option>
            ))}
          </select>
          <button type="submit">Add</button>
        </form>
        <details>
          <summary>Manage groups</summary>
          <form className={styles.inlineCreate} onSubmit={(event) => void createGroup(event)}>
            <input
              aria-label="New priority group"
              value={groupName}
              onChange={(event) => setGroupName(event.target.value)}
              placeholder="Group name"
            />
            <input
              aria-label="Group advisory maximum"
              className={styles.shortInput}
              type="number"
              min="1"
              value={groupMax}
              onChange={(event) => setGroupMax(event.target.value)}
              placeholder="Max"
            />
            <button type="submit">Create</button>
          </form>
        </details>
      </div>
    </section>
  );

  function PriorityRow({
    priority,
    text,
    onOpen,
  }: {
    priority: WeeklyPriority;
    text: string;
    onOpen: () => void;
  }) {
    return (
      <div className={styles.priorityRow}>
        <button
          className={styles.check}
          aria-label={`${priority.done ? 'Reopen' : 'Complete'} priority ${text}`}
          onClick={() => void updatePriority(priority.id, { done: !priority.done })}
        >
          {priority.done ? '✓' : ''}
        </button>
        <button className={styles.priorityTitle} onClick={onOpen}>
          {text}
        </button>
        <select
          aria-label={`Group for ${text}`}
          value={priority.groupId ?? ''}
          onChange={(event) =>
            void updatePriority(priority.id, { groupId: event.target.value || null })
          }
        >
          <option value="">No group</option>
          {data?.priorityGroups.map((group) => (
            <option key={group.id} value={group.id}>
              {group.name}
            </option>
          ))}
        </select>
        <div className={styles.rowActions}>
          <button aria-label={`Move ${text} up`} onClick={() => void movePriority(priority.id, -1)}>
            ↑
          </button>
          <button
            aria-label={`Move ${text} down`}
            onClick={() => void movePriority(priority.id, 1)}
          >
            ↓
          </button>
          <button
            aria-label={`Copy ${text} to next week`}
            onClick={() => void copyPriorityToNextWeek(priority.id)}
          >
            Next
          </button>
          <button
            aria-label={`Remove priority ${text}`}
            onClick={() => void removePriority(priority.id)}
          >
            ×
          </button>
        </div>
      </div>
    );
  }
}
