import { useCallback, useEffect, useRef, useState } from 'react';
import type { RecurrenceRule } from '../../domain/entities/models';
import { usePlannerStore } from '../../store/usePlannerStore';
import styles from '../../components/planner.module.css';

const weekdayLabels = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const defaultRule = (): RecurrenceRule => ({
  freq: 'weekly',
  interval: 1,
  weekdays: [new Date().getDay()],
  monthMode: 'day',
  monthDay: new Date().getDate(),
  start: null,
  end: null,
});

export function TaskEditor({ onClose }: { onClose: () => void }) {
  const { editor, data, updateDraft, saveEditor, createProject, deleteTask } = usePlannerStore();
  const [advanced, setAdvanced] = useState(false);
  const [projectName, setProjectName] = useState('');
  const titleRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const initialDraftRef = useRef(editor ? JSON.stringify(editor.draft) : '');
  const requestClose = useCallback(() => {
    const current = usePlannerStore.getState().editor;
    const dirty = current && JSON.stringify(current.draft) !== initialDraftRef.current;
    if (dirty && !window.confirm('Discard unsaved changes? Nothing has been saved.')) return;
    onClose();
  }, [onClose]);
  useEffect(() => {
    triggerRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    titleRef.current?.focus();
    return () => triggerRef.current?.focus();
  }, []);
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if (event.key === 'Escape') requestClose();
      if (event.key === 'Tab' && dialogRef.current) {
        const focusable = [
          ...dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [href], [tabindex]:not([tabindex="-1"])',
          ),
        ];
        const first = focusable.at(0);
        const last = focusable.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, [requestClose]);
  if (!editor || !data) return null;
  const item = editor.draft;
  const recurrence = item.recurrence;
  const setRecurrence = (patch: Partial<RecurrenceRule>) =>
    updateDraft({ recurrence: { ...(recurrence ?? defaultRule()), ...patch } });
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    await saveEditor();
  };
  const addProject = async () => {
    if (!projectName.trim()) return;
    const project = await createProject({
      name: projectName,
      areaId: item.areaId,
      outcome: '',
      targetDate: null,
    });
    updateDraft({ projectId: project.id, areaId: project.areaId });
    setProjectName('');
  };
  const projects = data.projects.filter(
    (project) => (!item.areaId || project.areaId === item.areaId) && project.status === 'active',
  );
  return (
    <div
      className={styles.scrim}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <section
        ref={dialogRef}
        className={styles.editor}
        role="dialog"
        aria-modal="true"
        aria-labelledby="editor-title"
      >
        <header className={styles.editorHeader}>
          <div>
            <span className={styles.eyebrow}>
              {editor.mode === 'create' ? 'New' : 'Edit'} {item.kind}
            </span>
            <h2 id="editor-title">
              {item.kind === 'task' ? 'What needs doing?' : 'What should you remember?'}
            </h2>
          </div>
          <button
            className={styles.iconButton}
            aria-label="Close without saving"
            onClick={requestClose}
          >
            ×
          </button>
        </header>
        <form onSubmit={(event) => void submit(event)}>
          <div className={styles.formBody}>
            <fieldset className={styles.notificationPanel}>
              <legend>Notification</legend>
              <SegmentedToggle
                ariaLabel="Send a WhatsApp notification"
                checked={item.whatsappNotification.enabled}
                label="WhatsApp notification"
                description="Off unless you choose to send one"
                onChange={(checked) =>
                  updateDraft({
                    whatsappNotification: checked
                      ? {
                          enabled: true,
                          scheduledFor:
                            item.whatsappNotification.scheduledFor ??
                            defaultNotificationTime(item.plannedDate, item.plannedStart),
                        }
                      : { enabled: false, scheduledFor: null },
                  })
                }
              />
              {item.whatsappNotification.enabled && (
                <label className={styles.field}>
                  <span>Notification date and time</span>
                  <input
                    type="datetime-local"
                    required
                    value={toDateTimeInput(item.whatsappNotification.scheduledFor)}
                    onChange={(event) =>
                      updateDraft({
                        whatsappNotification: {
                          enabled: true,
                          scheduledFor: event.target.value
                            ? new Date(event.target.value).toISOString()
                            : null,
                        },
                      })
                    }
                  />
                  <small className={styles.quiet}>
                    The local notification service must be running at this time.
                  </small>
                </label>
              )}
            </fieldset>
            <label className={styles.field}>
              <span>Title</span>
              <input
                ref={titleRef}
                required
                value={item.title}
                onChange={(e) => updateDraft({ title: e.target.value })}
              />
            </label>
            <div className={styles.formGrid}>
              <label className={styles.field}>
                <span>{item.kind === 'reminder' ? 'Reminder date' : 'Planned work date'}</span>
                <input
                  type="date"
                  value={item.plannedDate ?? ''}
                  onChange={(e) => updateDraft({ plannedDate: e.target.value || null })}
                />
              </label>
              {item.kind === 'task' && (
                <label className={styles.field}>
                  <span>
                    Actual deadline <small>optional</small>
                  </span>
                  <input
                    type="date"
                    value={item.deadline ?? ''}
                    onChange={(e) => updateDraft({ deadline: e.target.value || null })}
                  />
                </label>
              )}
              <label className={styles.field}>
                <span>
                  Start time <small>optional</small>
                </span>
                <input
                  type="time"
                  value={item.plannedStart ?? ''}
                  onChange={(e) => updateDraft({ plannedStart: e.target.value || null })}
                />
              </label>
              {item.kind === 'task' && (
                <label className={styles.field}>
                  <span>Estimate</span>
                  <select
                    value={item.estimateMin ?? ''}
                    onChange={(e) =>
                      updateDraft({ estimateMin: e.target.value ? Number(e.target.value) : null })
                    }
                  >
                    <option value="">Not set</option>
                    {[15, 30, 45, 60, 90, 120].map((value) => (
                      <option key={value} value={value}>
                        {value < 60 ? `${value} min` : `${value / 60} hours`}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            {item.kind === 'task' && (
              <>
                <div className={styles.formGrid}>
                  <label className={styles.field}>
                    <span>Area</span>
                    <select
                      value={item.areaId ?? ''}
                      onChange={(e) =>
                        updateDraft({ areaId: e.target.value || null, projectId: null })
                      }
                    >
                      <option value="">No area</option>
                      {data.areas
                        .filter((area) => !area.archived)
                        .map((area) => (
                          <option key={area.id} value={area.id}>
                            {area.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className={styles.field}>
                    <span>Project</span>
                    <select
                      value={item.projectId ?? ''}
                      onChange={(e) => updateDraft({ projectId: e.target.value || null })}
                    >
                      <option value="">No project</option>
                      {projects.map((project) => (
                        <option key={project.id} value={project.id}>
                          {project.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <details>
                  <summary>Create a project here</summary>
                  <div className={styles.inlineCreate}>
                    <input
                      aria-label="New project name"
                      value={projectName}
                      onChange={(e) => setProjectName(e.target.value)}
                      placeholder="Project name"
                    />
                    <button type="button" onClick={() => void addProject()}>
                      Create
                    </button>
                  </div>
                </details>
                <label className={styles.field}>
                  <span>Status</span>
                  <select
                    value={item.status}
                    onChange={(e) => updateDraft({ status: e.target.value as typeof item.status })}
                  >
                    <option value="actionable">Actionable</option>
                    <option value="waiting">Waiting</option>
                    <option value="someday">Someday</option>
                    <option value="completed">Completed</option>
                    <option value="archived">Archived</option>
                  </select>
                </label>
              </>
            )}
            <fieldset className={styles.recurrence}>
              <legend>Repeat</legend>
              <SegmentedToggle
                ariaLabel="Make this recurring"
                checked={recurrence !== null}
                label="Make this recurring"
                description="Keep this as one repeating item"
                onChange={(checked) => updateDraft({ recurrence: checked ? defaultRule() : null })}
              />
              {recurrence && (
                <div className={styles.recurrenceOptions}>
                  <div className={styles.inlineCreate}>
                    <select
                      aria-label="Recurrence frequency"
                      value={recurrence.freq}
                      onChange={(e) =>
                        setRecurrence({
                          freq: e.target.value as RecurrenceRule['freq'],
                          weekdays:
                            e.target.value === 'weekly' && !recurrence.weekdays.length
                              ? [new Date().getDay()]
                              : recurrence.weekdays,
                        })
                      }
                    >
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                    </select>
                    <label>
                      Every{' '}
                      <input
                        aria-label="Recurrence interval"
                        className={styles.shortInput}
                        type="number"
                        min="1"
                        value={recurrence.interval}
                        onChange={(e) =>
                          setRecurrence({ interval: Math.max(1, Number(e.target.value)) })
                        }
                      />
                    </label>
                  </div>
                  {recurrence.freq === 'weekly' && (
                    <div className={styles.weekdays}>
                      {weekdayLabels.map((day, index) => (
                        <button
                          type="button"
                          aria-label={`Repeat on ${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][index]}`}
                          aria-pressed={recurrence.weekdays.includes(index)}
                          key={index}
                          onClick={() => {
                            const days = recurrence.weekdays.includes(index)
                              ? recurrence.weekdays.filter((d) => d !== index)
                              : [...recurrence.weekdays, index];
                            if (days.length) setRecurrence({ weekdays: days });
                          }}
                        >
                          {day}
                        </button>
                      ))}
                    </div>
                  )}
                  {recurrence.freq === 'monthly' && (
                    <div className={styles.inlineCreate}>
                      <select
                        value={recurrence.monthMode}
                        onChange={(e) =>
                          setRecurrence({ monthMode: e.target.value as 'day' | 'last' })
                        }
                      >
                        <option value="day">Numbered day</option>
                        <option value="last">Last day</option>
                      </select>
                      {recurrence.monthMode === 'day' && (
                        <input
                          aria-label="Day of month"
                          className={styles.shortInput}
                          type="number"
                          min="1"
                          max="31"
                          value={recurrence.monthDay}
                          onChange={(e) => setRecurrence({ monthDay: Number(e.target.value) })}
                        />
                      )}
                    </div>
                  )}
                  <div className={styles.formGrid}>
                    <label className={styles.field}>
                      <span>Starts</span>
                      <input
                        type="date"
                        value={recurrence.start ?? ''}
                        onChange={(e) => setRecurrence({ start: e.target.value || null })}
                      />
                    </label>
                    <label className={styles.field}>
                      <span>Ends</span>
                      <input
                        type="date"
                        value={recurrence.end ?? ''}
                        onChange={(e) => setRecurrence({ end: e.target.value || null })}
                      />
                    </label>
                  </div>
                  {item.kind === 'task' && (
                    <label>
                      Schedule from{' '}
                      <select
                        value={item.recurrenceBasis}
                        onChange={(e) =>
                          updateDraft({
                            recurrenceBasis: e.target.value as 'scheduled' | 'completion',
                          })
                        }
                      >
                        <option value="scheduled">scheduled date</option>
                        <option value="completion">when I complete it</option>
                      </select>
                    </label>
                  )}
                </div>
              )}
            </fieldset>
            {item.kind === 'task' && (
              <>
                <button
                  className={styles.disclosure}
                  type="button"
                  onClick={() => setAdvanced(!advanced)}
                >
                  {advanced ? 'Hide' : 'Show'} effort, notes & help me start
                </button>
                {advanced && (
                  <div className={styles.advanced}>
                    <div className={styles.formGrid}>
                      <label className={styles.field}>
                        <span>Energy</span>
                        <select
                          value={item.energy}
                          onChange={(e) =>
                            updateDraft({ energy: e.target.value as typeof item.energy })
                          }
                        >
                          <option value="low">Low</option>
                          <option value="moderate">Moderate</option>
                          <option value="deep">Deep focus</option>
                        </select>
                      </label>
                      <label className={styles.field}>
                        <span>Activation</span>
                        <select
                          value={item.activation}
                          onChange={(e) =>
                            updateDraft({ activation: e.target.value as typeof item.activation })
                          }
                        >
                          <option value="easy">Easy</option>
                          <option value="normal">Normal</option>
                          <option value="hard">Hard</option>
                        </select>
                      </label>
                      <label className={styles.field}>
                        <span>Priority</span>
                        <select
                          value={item.priority}
                          onChange={(e) =>
                            updateDraft({ priority: e.target.value as typeof item.priority })
                          }
                        >
                          <option value="low">Low</option>
                          <option value="normal">Normal</option>
                          <option value="high">High</option>
                        </select>
                      </label>
                    </div>
                    <label className={styles.field}>
                      <span>Notes</span>
                      <textarea
                        rows={3}
                        value={item.notes}
                        onChange={(e) => updateDraft({ notes: e.target.value })}
                      />
                    </label>
                    <fieldset className={styles.recurrence}>
                      <legend>Steps</legend>
                      {item.subtasks.map((subtask, index) => (
                        <div className={styles.inlineCreate} key={subtask.id}>
                          <input
                            type="checkbox"
                            aria-label={`Complete step ${index + 1}`}
                            checked={subtask.done}
                            onChange={(event) =>
                              updateDraft({
                                subtasks: item.subtasks.map((candidate) =>
                                  candidate.id === subtask.id
                                    ? { ...candidate, done: event.target.checked }
                                    : candidate,
                                ),
                              })
                            }
                          />
                          <input
                            aria-label={`Step ${index + 1}`}
                            value={subtask.title}
                            onChange={(event) =>
                              updateDraft({
                                subtasks: item.subtasks.map((candidate) =>
                                  candidate.id === subtask.id
                                    ? { ...candidate, title: event.target.value }
                                    : candidate,
                                ),
                              })
                            }
                          />
                          <button
                            type="button"
                            aria-label={`Remove step ${index + 1}`}
                            onClick={() =>
                              updateDraft({
                                subtasks: item.subtasks.filter(
                                  (candidate) => candidate.id !== subtask.id,
                                ),
                              })
                            }
                          >
                            ×
                          </button>
                        </div>
                      ))}
                      <button
                        className={styles.disclosure}
                        type="button"
                        onClick={() =>
                          updateDraft({
                            subtasks: [
                              ...item.subtasks,
                              { id: crypto.randomUUID(), title: '', done: false },
                            ],
                          })
                        }
                      >
                        + Add a step
                      </button>
                    </fieldset>
                    <label className={styles.field}>
                      <span>Definition of done</span>
                      <input
                        value={item.definitionOfDone}
                        onChange={(e) => updateDraft({ definitionOfDone: e.target.value })}
                      />
                    </label>
                    <label className={styles.field}>
                      <span>First physical action</span>
                      <input
                        value={item.firstAction}
                        onChange={(e) => updateDraft({ firstAction: e.target.value })}
                      />
                    </label>
                    <div className={styles.formGrid}>
                      <label className={styles.field}>
                        <span>Minimum version</span>
                        <input
                          value={item.minTitle}
                          onChange={(e) => updateDraft({ minTitle: e.target.value })}
                        />
                      </label>
                      <label className={styles.field}>
                        <span>Minimum estimate</span>
                        <input
                          type="number"
                          min="1"
                          value={item.minEstimateMin ?? ''}
                          onChange={(e) =>
                            updateDraft({
                              minEstimateMin: e.target.value ? Number(e.target.value) : null,
                            })
                          }
                        />
                      </label>
                    </div>
                    {item.status === 'waiting' && (
                      <label className={styles.field}>
                        <span>Waiting for</span>
                        <input
                          value={item.waitingFor}
                          onChange={(e) => updateDraft({ waitingFor: e.target.value })}
                        />
                      </label>
                    )}
                    <fieldset className={styles.recurrence}>
                      <legend>Dependencies</legend>
                      <p className={styles.quiet}>Blocked tasks stay out of recommendations.</p>
                      {data.tasks
                        .filter(
                          (candidate) =>
                            candidate.kind === 'task' &&
                            candidate.id !== item.id &&
                            candidate.status !== 'completed',
                        )
                        .map((candidate) => (
                          <label key={candidate.id}>
                            <input
                              type="checkbox"
                              checked={item.dependsOn.includes(candidate.id)}
                              onChange={(event) =>
                                updateDraft({
                                  dependsOn: event.target.checked
                                    ? [...item.dependsOn, candidate.id]
                                    : item.dependsOn.filter((id) => id !== candidate.id),
                                })
                              }
                            />{' '}
                            {candidate.title}
                          </label>
                        ))}
                    </fieldset>
                  </div>
                )}
              </>
            )}
          </div>
          <footer className={styles.editorFooter}>
            {editor.mode === 'edit' && (
              <button
                className={styles.dangerLink}
                type="button"
                onClick={() => {
                  if (window.confirm('Delete this item?')) void deleteTask(item.id);
                }}
              >
                Delete
              </button>
            )}
            <span />
            <button type="button" onClick={requestClose}>
              Cancel
            </button>
            <button className={styles.primaryButton} type="submit">
              Save
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}

function defaultNotificationTime(plannedDate: string | null, plannedStart: string | null): string {
  if (plannedDate) {
    const value = new Date(`${plannedDate}T${plannedStart ?? '09:00'}`);
    if (!Number.isNaN(value.getTime())) return value.toISOString();
  }
  const value = new Date(Date.now() + 60 * 60 * 1000);
  value.setMinutes(0, 0, 0);
  return value.toISOString();
}

function toDateTimeInput(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function SegmentedToggle({
  ariaLabel,
  checked,
  label,
  description,
  onChange,
}: {
  ariaLabel: string;
  checked: boolean;
  label: string;
  description: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className={styles.notificationToggle}>
      <span className={styles.notificationToggleCopy}>
        <strong>{label}</strong>
        <small>{description}</small>
      </span>
      <input
        className={styles.switchInput}
        type="checkbox"
        aria-label={ariaLabel}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className={styles.notificationSwitch} aria-hidden="true">
        <span className={checked ? styles.notificationSwitchActive : ''}>On</span>
        <span className={!checked ? styles.notificationSwitchActive : ''}>Off</span>
      </span>
    </label>
  );
}
