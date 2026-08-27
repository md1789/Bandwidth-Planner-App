import { useState } from 'react';
import { format, startOfWeek } from 'date-fns';
import { Link, Navigate, useParams } from 'react-router-dom';
import { TaskList } from '../features/tasks/TaskList';
import { usePlannerStore } from '../store/usePlannerStore';
import { PageTitle } from './TaskViews';
import styles from '../components/planner.module.css';

export function AreasView() {
  const { data, createArea, createProject, openNewItem } = usePlannerStore();
  const [areaName, setAreaName] = useState('');
  const [projectName, setProjectName] = useState('');
  const [projectArea, setProjectArea] = useState('');
  if (!data) return null;
  const addArea = async (event: React.FormEvent) => {
    event.preventDefault();
    if (areaName.trim()) {
      await createArea(areaName);
      setAreaName('');
    }
  };
  const addProject = async (event: React.FormEvent) => {
    event.preventDefault();
    if (projectName.trim()) {
      await createProject({
        name: projectName,
        areaId: projectArea || null,
        outcome: '',
        targetDate: null,
      });
      setProjectName('');
    }
  };
  return (
    <>
      <PageTitle
        eyebrow="The parts of life you maintain"
        title="Areas"
        detail="Projects live inside areas; tasks can stay independent."
      >
        <Link className={styles.button} to="/schedule">
          Schedule
        </Link>
        <Link className={styles.button} to="/someday">
          Someday
        </Link>
        <Link className={styles.button} to="/data">
          Data
        </Link>
        <button onClick={() => openNewItem('task')}>+ Task</button>
      </PageTitle>
      <div className={styles.areaGrid}>
        {data.areas
          .filter((area) => !area.archived)
          .map((area) => (
            <article
              className={`${styles.card} ${styles.areaCard}`}
              key={area.id}
              style={{ borderTopColor: area.accent, borderTopWidth: 3 }}
            >
              <h2>{area.name}</h2>
              <p>{area.description || 'An ongoing part of life.'}</p>
              {data.projects
                .filter((project) => project.areaId === area.id && project.status === 'active')
                .map((project) => (
                  <Link
                    className={styles.projectLink}
                    to={`/projects/${project.id}`}
                    key={project.id}
                  >
                    {project.name}
                  </Link>
                ))}
              <button
                className={styles.button}
                onClick={() => {
                  setProjectArea(area.id);
                  document.getElementById('project-name')?.focus();
                }}
              >
                + Project here
              </button>
            </article>
          ))}
        {!data.areas.length && (
          <div className={styles.empty}>
            Create an area for an ongoing responsibility, such as Home, Study, or Health.
          </div>
        )}
      </div>
      <section className={styles.section}>
        <div className={styles.detailGrid}>
          <form
            className={`${styles.card} ${styles.padded}`}
            onSubmit={(event) => void addArea(event)}
          >
            <h2>New area</h2>
            <div className={styles.inlineCreate}>
              <input
                aria-label="Area name"
                value={areaName}
                onChange={(e) => setAreaName(e.target.value)}
                placeholder="Area name"
              />
              <button type="submit">Create</button>
            </div>
          </form>
          <form
            className={`${styles.card} ${styles.padded}`}
            onSubmit={(event) => void addProject(event)}
          >
            <h2>New project</h2>
            <label className={styles.field}>
              <span>Area</span>
              <select value={projectArea} onChange={(e) => setProjectArea(e.target.value)}>
                <option value="">No area</option>
                {data.areas.map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.name}
                  </option>
                ))}
              </select>
            </label>
            <div className={styles.inlineCreate}>
              <input
                id="project-name"
                aria-label="Project name"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="Project name"
              />
              <button type="submit">Create</button>
            </div>
          </form>
        </div>
      </section>
    </>
  );
}

export function ProjectView() {
  const { projectId } = useParams();
  const {
    data,
    openNewItem,
    addMilestone,
    addIdea,
    promoteIdea,
    setNextAction,
    addPriority,
    deleteProject,
  } = usePlannerStore();
  const [milestone, setMilestone] = useState('');
  const [idea, setIdea] = useState('');
  if (!data) return null;
  const project = data.projects.find((candidate) => candidate.id === projectId);
  if (!project) return <Navigate to="/areas" replace />;
  const tasks = data.tasks.filter(
    (task) => task.projectId === project.id && task.status !== 'archived',
  );
  const week = format(startOfWeek(new Date(), { weekStartsOn: 1 }), "RRRR-'W'II");
  const addMilestoneSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (milestone.trim()) {
      await addMilestone(project.id, milestone);
      setMilestone('');
    }
  };
  const addIdeaSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (idea.trim()) {
      await addIdea(project.id, idea);
      setIdea('');
    }
  };
  return (
    <>
      <PageTitle
        eyebrow="Project"
        title={project.name}
        detail={project.outcome || 'Define the outcome when it becomes useful.'}
      >
        <button
          onClick={() => openNewItem('task', { projectId: project.id, areaId: project.areaId })}
        >
          + Project task
        </button>
      </PageTitle>
      <div className={styles.detailGrid}>
        <div>
          <section>
            <div className={styles.sectionHeader}>
              <h2>Tasks</h2>
              <span>{tasks.length}</span>
            </div>
            <TaskList items={tasks} empty="No actions live in this project yet." />
          </section>
          <section className={styles.section}>
            <div className={styles.sectionHeader}>
              <h2>Milestones</h2>
            </div>
            <div className={`${styles.card} ${styles.padded}`}>
              {project.milestones.map((item) => (
                <div className={styles.blockRow} key={item.id}>
                  <span>{item.done ? '✓' : '○'}</span>
                  <span>{item.title}</span>
                  {!item.done && (
                    <button
                      className={styles.button}
                      onClick={() =>
                        void addPriority({
                          week,
                          type: 'milestone',
                          taskId: null,
                          projectId: project.id,
                          milestoneId: item.id,
                          text: item.title,
                          groupId: null,
                          done: false,
                        })
                      }
                    >
                      Add to week
                    </button>
                  )}
                </div>
              ))}
              <form
                className={styles.inlineCreate}
                onSubmit={(event) => void addMilestoneSubmit(event)}
              >
                <input
                  aria-label="Milestone title"
                  value={milestone}
                  onChange={(e) => setMilestone(e.target.value)}
                  placeholder="Add a milestone"
                />
                <button type="submit">Add</button>
              </form>
            </div>
          </section>
        </div>
        <aside>
          <section className={`${styles.card} ${styles.padded}`}>
            <h2>Next action</h2>
            <p className={styles.quiet}>
              The recommendation engine gives this a small, explainable nudge.
            </p>
            <select
              aria-label="Project next action"
              value={project.nextActionTaskId ?? ''}
              onChange={(e) => void setNextAction(project.id, e.target.value || null)}
            >
              <option value="">Not designated</option>
              {tasks
                .filter((task) => task.status === 'actionable')
                .map((task) => (
                  <option key={task.id} value={task.id}>
                    {task.title}
                  </option>
                ))}
            </select>
          </section>
          <section className={`${styles.card} ${styles.padded} ${styles.section}`}>
            <h2>Ideas shelf</h2>
            <p className={styles.quiet}>Ideas stay here until you intentionally promote them.</p>
            {project.ideas.map((item) => (
              <div className={styles.projectLink} key={item.id}>
                {item.text}
                <button
                  className={styles.button}
                  onClick={() => void promoteIdea(project.id, item.id)}
                >
                  Make task
                </button>
              </div>
            ))}
            <form className={styles.inlineCreate} onSubmit={(event) => void addIdeaSubmit(event)}>
              <input
                aria-label="Project idea"
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
                placeholder="Save an idea"
              />
              <button type="submit">Add</button>
            </form>
          </section>
          <button
            className={`${styles.button} ${styles.dangerLink}`}
            onClick={() => {
              if (window.confirm('Delete this project and detach its tasks?'))
                void deleteProject(project.id, 'detach');
            }}
          >
            Delete project
          </button>
        </aside>
      </div>
    </>
  );
}
