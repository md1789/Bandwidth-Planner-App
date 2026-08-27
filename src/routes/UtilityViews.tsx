import { useRef, useState } from 'react';
import { format } from 'date-fns';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { createBackup } from '../db/repository';
import type { BandwidthExportV5, RecurrenceRule } from '../domain/entities/models';
import { parseAndMigrateImport, type ImportProblem } from '../domain/migrations/import';
import { recurrenceText } from '../domain/recurrence/recurrence';
import { TaskList } from '../features/tasks/TaskList';
import { everydayRule, usePlannerStore } from '../store/usePlannerStore';
import { toIsoDate } from '../utils/dates';
import { PageTitle } from './TaskViews';
import styles from '../components/planner.module.css';

export function ScheduleView() {
  const { data, createBlock, removeBlock } = usePlannerStore();
  const [params] = useSearchParams();
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(params.get('date') ?? toIsoDate(new Date()));
  const [start, setStart] = useState('09:00');
  const [end, setEnd] = useState('10:00');
  const [repeat, setRepeat] = useState(false);
  const [days, setDays] = useState<number[]>([2, 4]);
  const [subtracts, setSubtracts] = useState(true);
  if (!data) return null;
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return;
    const recurrence: RecurrenceRule | null = repeat
      ? { ...everydayRule(days), start: date }
      : null;
    await createBlock({
      title: title.trim(),
      areaId: null,
      date: repeat ? null : date,
      recurrence,
      start,
      end,
      locationMode: 'unspecified',
      subtractsCapacity: subtracts,
      notes: '',
    });
    setTitle('');
  };
  return (
    <>
      <PageTitle
        eyebrow="Time that is already spoken for"
        title="Schedule"
        detail="Fixed commitments are not tasks."
      />
      <div className={styles.detailGrid}>
        <section>
          <div className={styles.sectionHeader}>
            <h2>Schedule blocks</h2>
          </div>
          <div className={styles.card}>
            {data.blocks.map((block) => (
              <div className={styles.blockRow} key={block.id}>
                <span>
                  {block.start}–{block.end}
                </span>
                <div>
                  <strong>{block.title}</strong>
                  <div className={styles.meta}>
                    {block.date && <span>{block.date}</span>}
                    {block.recurrence && <span>{recurrenceText(block.recurrence)}</span>}
                  </div>
                </div>
                <button
                  className={styles.dangerLink}
                  onClick={() => {
                    if (window.confirm('Delete this schedule block?')) void removeBlock(block.id);
                  }}
                >
                  Delete
                </button>
              </div>
            ))}
            {!data.blocks.length && <div className={styles.empty}>No fixed commitments yet.</div>}
          </div>
        </section>
        <form
          className={`${styles.card} ${styles.padded}`}
          onSubmit={(event) => void submit(event)}
        >
          <h2>Add schedule block</h2>
          <label className={styles.field}>
            <span>Commitment</span>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Class, appointment, commute…"
            />
          </label>
          <div className={styles.formGrid}>
            <label className={styles.field}>
              <span>Date</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            <span />
          </div>
          <div className={styles.formGrid}>
            <label className={styles.field}>
              <span>Starts</span>
              <input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
            </label>
            <label className={styles.field}>
              <span>Ends</span>
              <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
            </label>
          </div>
          <fieldset className={styles.recurrence}>
            <legend>Repeat</legend>
            <label>
              <input
                type="checkbox"
                checked={repeat}
                onChange={(e) => setRepeat(e.target.checked)}
              />{' '}
              Weekly on selected weekdays
            </label>
            {repeat && (
              <div className={styles.weekdays}>
                {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((label, index) => (
                  <button
                    type="button"
                    key={index}
                    aria-label={`Schedule on ${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][index]}`}
                    aria-pressed={days.includes(index)}
                    onClick={() =>
                      setDays(
                        days.includes(index)
                          ? days.filter((day) => day !== index)
                          : [...days, index],
                      )
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </fieldset>
          <label>
            <input
              type="checkbox"
              checked={subtracts}
              onChange={(e) => setSubtracts(e.target.checked)}
            />{' '}
            Subtract this from discretionary capacity
          </label>
          <div className={styles.buttonRow}>
            <button
              className={styles.primaryButton}
              type="submit"
              disabled={repeat && !days.length}
            >
              Add block
            </button>
          </div>
        </form>
      </div>
    </>
  );
}

export function SomedayView() {
  const { data, openNewItem } = usePlannerStore();
  const items = data?.tasks.filter((item) => item.status === 'someday') ?? [];
  return (
    <>
      <PageTitle
        eyebrow="Not now, not lost"
        title="Someday"
        detail="These stay out of recommendations until you make them actionable."
      >
        <button onClick={() => openNewItem('task', { status: 'someday' })}>+ Someday item</button>
      </PageTitle>
      <TaskList items={items} empty="Your Someday shelf is empty." />
    </>
  );
}

export function FocusView() {
  const { taskId } = useParams();
  const { data, completeTask } = usePlannerStore();
  const task = data?.tasks.find((item) => item.id === taskId);
  if (!task) return <Navigate to="/today" replace />;
  return (
    <div style={{ maxWidth: 680 }}>
      <PageTitle
        eyebrow="One thing at a time"
        title={task.title}
        detail={task.definitionOfDone ? `Done means: ${task.definitionOfDone}` : undefined}
      />
      <div className={`${styles.card} ${styles.padded}`}>
        {task.firstAction && (
          <>
            <span className={styles.eyebrow}>First physical action</span>
            <h2>{task.firstAction}</h2>
          </>
        )}
        {task.notes && <p>{task.notes}</p>}
        {task.minTitle && (
          <p className={styles.quiet}>
            Low-bandwidth version: {task.minTitle}
            {task.minEstimateMin ? ` · ${task.minEstimateMin} min` : ''}
          </p>
        )}
        <div className={styles.buttonRow}>
          <button className={styles.primaryButton} onClick={() => void completeTask(task.id)}>
            Mark done
          </button>
          <Link className={styles.button} to="/today">
            Back to today
          </Link>
        </div>
      </div>
    </div>
  );
}

export function DataView() {
  const { data, replaceData, startBlank, loadDemo } = usePlannerStore();
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<BandwidthExportV5 | null>(null);
  const [problems, setProblems] = useState<ImportProblem[]>([]);
  const [sourceVersion, setSourceVersion] = useState<number | null>(null);
  if (!data) return null;
  const exportData = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `bandwidth-${format(new Date(), 'yyyy-MM-dd')}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };
  const inspect = async (file: File | undefined) => {
    if (!file) return;
    try {
      const raw: unknown = JSON.parse(await file.text());
      const result = parseAndMigrateImport(raw);
      setSourceVersion(
        typeof raw === 'object' && raw && 'schemaVersion' in raw ? Number(raw.schemaVersion) : null,
      );
      if (result.ok) {
        setPreview(result.data);
        setProblems([]);
      } else {
        setPreview(null);
        setProblems(result.problems);
      }
    } catch {
      setPreview(null);
      setProblems([{ path: '$', code: 'invalid_json', message: 'This file is not valid JSON.' }]);
    }
  };
  const applyImport = async () => {
    if (
      !preview ||
      !window.confirm(
        'Replace local planner data with this import? A local backup will be created first.',
      )
    )
      return;
    await createBackup('Before import replacement');
    await replaceData(preview, 'Import restored successfully.');
    setPreview(null);
    if (inputRef.current) inputRef.current.value = '';
  };
  return (
    <>
      <PageTitle
        eyebrow="Local data & preferences"
        title="Data & settings"
        detail="Your planner lives in IndexedDB in this browser."
      />
      <div className={styles.dataActions}>
        <article className={styles.card}>
          <h2>Export a backup</h2>
          <p>Download human-readable version 5 JSON with stable IDs.</p>
          <button className={styles.button} onClick={exportData}>
            Download JSON
          </button>
        </article>
        <article className={styles.card}>
          <h2>Restore from JSON</h2>
          <p>Version 3, 4, and 5 exports are validated before anything changes.</p>
          <input
            ref={inputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void inspect(e.target.files?.[0])}
          />
        </article>
        <article className={styles.card}>
          <h2>Demonstration data</h2>
          <p>Replace this planner with a dated example workspace.</p>
          <button
            className={styles.button}
            onClick={() => {
              if (window.confirm('Replace your planner with demonstration data?')) void loadDemo();
            }}
          >
            Load demo data
          </button>
        </article>
        <article className={styles.card}>
          <h2>Reset to blank</h2>
          <p>Remove planning data from normal tables and return to a fresh planner.</p>
          <button
            className={styles.dangerLink}
            onClick={() => {
              if (
                window.confirm(
                  'Reset to blank data? Export first if you may need this planner again.',
                )
              )
                void startBlank();
            }}
          >
            Reset planner
          </button>
        </article>
      </div>
      {preview && (
        <section className={`${styles.card} ${styles.padded} ${styles.section}`}>
          <h2>Import preview</h2>
          <p>
            Valid {sourceVersion ? `version ${sourceVersion}` : 'legacy'} data will become version
            5: {preview.tasks.length} items, {preview.projects.length} projects,{' '}
            {preview.areas.length} areas, and {preview.blocks.length} schedule blocks.
          </p>
          <button className={styles.primaryButton} onClick={() => void applyImport()}>
            Back up current data and restore
          </button>
        </section>
      )}
      {problems.length > 0 && (
        <section className={`${styles.card} ${styles.padded} ${styles.section}`} role="alert">
          <h2>Import needs attention</h2>
          <p>Nothing has changed.</p>
          <ul>
            {problems.slice(0, 12).map((problem, index) => (
              <li key={`${problem.path}-${index}`}>
                <code>{problem.path}</code>: {problem.message}
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className={`${styles.card} ${styles.padded} ${styles.section}`}>
        <h2>Recommendation settings</h2>
        <p className={styles.quiet}>
          Scoring is deterministic. Current weights are stored in exports so future changes remain
          transparent.
        </p>
        <div className={styles.formGrid}>
          {Object.entries(data.settings.recommendationWeights).map(([name, value]) => (
            <label className={styles.field} key={name}>
              <span>{name}</span>
              <input readOnly value={String(value)} />
            </label>
          ))}
        </div>
      </section>
    </>
  );
}
